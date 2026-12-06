/**
 * Penyimpanan di database Postgres (Supabase) — dipakai saat hosting di Vercel.
 *
 * Tabel dibuat otomatis saat pertama dijalankan (lihat supabase/schema.sql).
 * Semua tabel memakai Row Level Security tanpa policy, sehingga hanya server
 * (koneksi DATABASE_URL) yang dapat membaca/menulis; kunci publik Supabase
 * tidak bisa mengakses data.
 */
import crypto from 'node:crypto';
import pg from 'pg';
import type { BackupFile, LogEntry, Meta, PutResult, Storage, StoreRecord, StoredUser } from './storage';
import { buildSeedStores, buildSeedUsers, seedMode } from './seed';
import type { PegawaiLite } from './storage';
import { SCHEMA_SQL } from './schemaSql';

const MAX_LOGS = 10000;

type Q = Pick<pg.Pool, 'query'> | pg.PoolClient;

function userToRow(u: StoredUser) {
  const { id, email, name, role, status, passwordHash, defaultPassword, ...rest } = u;
  return [id, email.trim().toLowerCase(), name, role, status, passwordHash, !!defaultPassword, JSON.stringify(rest)];
}

function rowToUser(r: any): StoredUser {
  return {
    ...(r.data || {}),
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    status: r.status,
    passwordHash: r.password_hash,
    defaultPassword: r.default_password,
  };
}

export class PostgresStorage implements Storage {
  readonly kind = 'postgres' as const;
  private pool: pg.Pool;
  private ready: Promise<void> | null = null;

  constructor(rawConnectionString: string) {
    const connectionString = cleanConnectionString(rawConnectionString);
    const local = /localhost|127\.0\.0\.1|\/var\/run/.test(connectionString);
    this.pool = new pg.Pool({
      connectionString,
      // Fungsi serverless: satu koneksi per instance sudah cukup
      max: Number(process.env.PG_POOL_MAX || 3),
      idleTimeoutMillis: 10_000,
      ssl: local || process.env.PGSSLMODE === 'disable' ? undefined : { rejectUnauthorized: false },
    });
  }

  init() {
    this.ready ||= this.setup().catch((err) => {
      this.ready = null;
      throw err;
    });
    return this.ready;
  }

  private async setup() {
    await this.pool.query(SCHEMA_SQL);
    const { rows } = await this.pool.query('select count(*)::int as n from sarpras_users');
    if (rows[0].n > 0) {
      // Lengkapi store baru (setelah update aplikasi)
      for (const [key, value] of Object.entries(buildSeedStores('empty'))) {
        await this.pool.query(
          `insert into sarpras_stores (key, value, version, updated_by) values ($1, $2, 1, 'Sistem') on conflict (key) do nothing`,
          [key, JSON.stringify(value)],
        );
      }
      return;
    }
    const mode = seedMode();
    await this.tx(async (c) => {
      // Kunci agar dua instance tidak mengisi data awal bersamaan
      await c.query('select pg_advisory_xact_lock(424242)');
      const again = await c.query('select count(*)::int as n from sarpras_users');
      if (again.rows[0].n > 0) return;
      await this.writeStores(c, { ...buildSeedStores(mode), 'iq-users': null }, () => 1);
      for (const u of buildSeedUsers()) await c.query(INSERT_USER, userToRow(u));
      await c.query(
        `insert into sarpras_meta (key, value) values ('meta', $1) on conflict (key) do update set value = excluded.value`,
        [JSON.stringify({ schemaVersion: 1, createdAt: new Date().toISOString(), dataMode: mode })],
      );
    });
    console.log(`[db] Database Postgres diisi data awal (${mode}).`);
  }

  private async tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('begin');
      const out = await fn(c);
      await c.query('commit');
      return out;
    } catch (err) {
      await c.query('rollback').catch(() => undefined);
      throw err;
    } finally {
      c.release();
    }
  }

  private async writeStores(c: Q, stores: Record<string, unknown>, version: (key: string) => number) {
    for (const [key, value] of Object.entries(stores)) {
      await c.query(
        `insert into sarpras_stores (key, value, version, updated_by, updated_at) values ($1, $2, $3, 'Sistem', now())
         on conflict (key) do update set value = excluded.value, version = excluded.version, updated_by = excluded.updated_by, updated_at = now()`,
        [key, JSON.stringify(value), version(key)],
      );
    }
  }

  /* --------------------------------- data ---------------------------------- */

  async getMeta(): Promise<Meta> {
    const { rows } = await this.pool.query(`select value from sarpras_meta where key = 'meta'`);
    return rows[0]?.value ?? { schemaVersion: 1, createdAt: new Date().toISOString(), dataMode: 'demo' };
  }

  async getStores(keys: string[]) {
    const { rows } = await this.pool.query('select key, value, version from sarpras_stores where key = any($1)', [keys]);
    return Object.fromEntries(rows.map((r) => [r.key, { value: r.value, version: r.version } as StoreRecord]));
  }

  async getVersions(keys: string[]) {
    const { rows } = await this.pool.query('select key, version from sarpras_stores where key = any($1)', [keys]);
    const map = new Map(rows.map((r) => [r.key, r.version as number]));
    return Object.fromEntries(keys.map((k) => [k, map.get(k) ?? 0]));
  }

  async putStore(key: string, value: unknown, baseVersion: number | undefined, by: string): Promise<PutResult> {
    return this.tx(async (c) => {
      const cur = await c.query('select value, version from sarpras_stores where key = $1 for update', [key]);
      const row = cur.rows[0];
      if (row && baseVersion !== undefined && row.version !== baseVersion) {
        return { ok: false, current: { value: row.value, version: row.version } };
      }
      const version = (row?.version ?? 0) + 1;
      await c.query(
        `insert into sarpras_stores (key, value, version, updated_by, updated_at) values ($1, $2, $3, $4, now())
         on conflict (key) do update set value = excluded.value, version = excluded.version, updated_by = excluded.updated_by, updated_at = now()`,
        [key, JSON.stringify(value), version, by],
      );
      return { ok: true, version, previous: row?.value };
    });
  }

  async bumpVersion(key: string, by: string) {
    const { rows } = await this.pool.query(
      `insert into sarpras_stores (key, value, version, updated_by) values ($1, 'null', 1, $2)
       on conflict (key) do update set version = sarpras_stores.version + 1, updated_by = $2, updated_at = now()
       returning version`,
      [key, by],
    );
    return rows[0].version as number;
  }

  /* -------------------------------- pengguna ------------------------------- */

  async listUsers() {
    const { rows } = await this.pool.query('select * from sarpras_users order by created_at, name');
    return rows.map(rowToUser);
  }
  async findUserByEmail(email: string) {
    const { rows } = await this.pool.query('select * from sarpras_users where email = $1', [email.trim().toLowerCase()]);
    return rows[0] ? rowToUser(rows[0]) : undefined;
  }
  async findUserById(id: string) {
    const { rows } = await this.pool.query('select * from sarpras_users where id = $1', [id]);
    return rows[0] ? rowToUser(rows[0]) : undefined;
  }
  async updateUser(user: StoredUser) {
    await this.pool.query(UPSERT_USER, userToRow(user));
  }
  async replaceUsers(users: StoredUser[]) {
    await this.tx(async (c) => {
      const ids = users.map((u) => u.id);
      await c.query('delete from sarpras_users where id <> all($1)', [ids]);
      for (const u of users) await c.query(UPSERT_USER, userToRow(u));
      // Akun yang dihapus: lepaskan tautannya dari data pegawai SIM Pegawai
      if (await this.hasSdm(c)) await c.query('update sdm_pegawai set user_id = null where user_id is not null and user_id <> all($1)', [ids]);
    });
  }

  /* ------------------------- integrasi SIM Pegawai ------------------------- */

  private sdmChecked: boolean | null = null;
  private async hasSdm(c: { query: pg.Pool['query'] } = this.pool) {
    if (this.sdmChecked === true) return true;
    const { rows } = await c.query("select to_regclass('public.sdm_pegawai') is not null as ok");
    this.sdmChecked = rows[0].ok ? true : null; // cek ulang nanti bila belum ada
    return !!rows[0].ok;
  }
  async listPegawai(): Promise<PegawaiLite[] | null> {
    if (!(await this.hasSdm())) return null;
    const { rows } = await this.pool.query(
      `select id, user_id, nama, jenis, jabatan, tugas_tambahan, niy, nuptk, email, aktif, urutan
         from sdm_pegawai order by urutan, nama`,
    );
    return rows.map((r) => ({
      id: r.id, userId: r.user_id, nama: r.nama, jenis: r.jenis, jabatan: r.jabatan, tugasTambahan: r.tugas_tambahan,
      niy: r.niy, nuptk: r.nuptk, email: String(r.email || '').trim().toLowerCase(), aktif: !!r.aktif, urutan: r.urutan,
    }));
  }
  async linkPegawai(pegawaiId: string, userId: string | null) {
    if (!(await this.hasSdm())) return;
    await this.pool.query('update sdm_pegawai set user_id = $1, updated_at = now() where id = $2', [userId, pegawaiId]);
  }

  /* ---------------------------------- sesi --------------------------------- */

  async createSession(token: string, userId: string, expiresAt: number) {
    await this.pool.query('insert into sarpras_sessions (token, user_id, expires_at) values ($1, $2, to_timestamp($3 / 1000.0))', [hash(token), userId, expiresAt]);
    // Bersihkan sesi kedaluwarsa sesekali
    if (Math.random() < 0.1) await this.pool.query('delete from sarpras_sessions where expires_at < now()');
  }
  async getSessionUserId(token: string) {
    const { rows } = await this.pool.query('select user_id from sarpras_sessions where token = $1 and expires_at > now()', [hash(token)]);
    return rows[0]?.user_id as string | undefined;
  }
  async deleteSession(token: string) {
    await this.pool.query('delete from sarpras_sessions where token = $1', [hash(token)]);
  }
  async pruneSessions(activeUserIds: string[], keepToken?: string) {
    await this.pool.query('delete from sarpras_sessions where user_id <> all($1) and token <> $2', [activeUserIds, keepToken ? hash(keepToken) : '']);
  }

  /* ----------------------------------- log --------------------------------- */

  async addLogs(entries: Omit<LogEntry, 'id' | 'time'>[]) {
    if (!entries.length) return;
    const values: unknown[] = [];
    const tuples = entries.map((e, i) => {
      values.push(e.userId ?? null, e.user, e.role, e.menu, e.action, e.target, e.details);
      const b = i * 7;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7})`;
    });
    await this.pool.query(
      `insert into sarpras_logs (user_id, user_name, role, menu, action, target, details) values ${tuples.join(',')}`,
      values,
    );
    if (Math.random() < 0.02) {
      await this.pool.query(
        `delete from sarpras_logs where id in (select id from sarpras_logs order by time desc offset ${MAX_LOGS})`,
      );
    }
  }

  async listLogs(limit: number) {
    const [list, count] = await Promise.all([
      this.pool.query('select * from sarpras_logs order by time desc limit $1', [limit]),
      this.pool.query('select count(*)::int as n from sarpras_logs'),
    ]);
    return {
      logs: list.rows.map((r) => ({
        id: String(r.id),
        time: new Date(r.time).toISOString(),
        userId: r.user_id ?? undefined,
        user: r.user_name,
        role: r.role,
        menu: r.menu,
        action: r.action,
        target: r.target,
        details: r.details,
      })),
      total: count.rows[0].n as number,
    };
  }

  /* ------------------------------ backup/restore --------------------------- */

  async exportAll(): Promise<BackupFile> {
    const [meta, stores, users, logs] = await Promise.all([
      this.getMeta(),
      this.pool.query('select key, value, version, updated_at, updated_by from sarpras_stores'),
      this.listUsers(),
      this.listLogs(MAX_LOGS),
    ]);
    return {
      meta,
      stores: Object.fromEntries(
        stores.rows.map((r) => [r.key, { value: r.value, version: r.version, updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.updated_by }]),
      ),
      users,
      logs: logs.logs,
      sessions: {},
    };
  }

  async importAll(data: BackupFile, keepToken?: string) {
    await this.tx(async (c) => {
      const current = await c.query('select key, version from sarpras_stores');
      const prevVersion = new Map(current.rows.map((r) => [r.key, r.version as number]));
      await c.query('delete from sarpras_stores');
      const values = Object.fromEntries(Object.entries(data.stores).map(([k, s]) => [k, s.value]));
      if (!('iq-users' in values)) values['iq-users'] = null;
      await this.writeStores(c, values, (k) => Math.max(data.stores[k]?.version || 0, prevVersion.get(k) || 0) + 1);
      await c.query('delete from sarpras_users');
      for (const u of data.users) await c.query(INSERT_USER, userToRow(u));
      if (await this.hasSdm(c)) {
        await c.query('update sdm_pegawai set user_id = null where user_id is not null and user_id <> all($1)', [data.users.map((u) => u.id)]);
      }
      await c.query('delete from sarpras_logs');
      for (let i = 0; i < (data.logs || []).length; i += 500) {
        const chunk = data.logs.slice(i, i + 500);
        const vals: unknown[] = [];
        const tuples = chunk.map((e, j) => {
          vals.push(e.time, e.userId ?? null, e.user, e.role, e.menu, e.action, e.target, e.details);
          const b = j * 8;
          return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`;
        });
        await c.query(`insert into sarpras_logs (time, user_id, user_name, role, menu, action, target, details) values ${tuples.join(',')}`, vals);
      }
      await c.query(
        `insert into sarpras_meta (key, value) values ('meta', $1) on conflict (key) do update set value = excluded.value`,
        [JSON.stringify(data.meta)],
      );
      const activeIds = data.users.filter((u) => u.status === 'Aktif').map((u) => u.id);
      await c.query('delete from sarpras_sessions where token <> $1 or user_id <> all($2)', [keepToken ? hash(keepToken) : '', activeIds]);
    });
  }

  async info() {
    const [u, l] = await Promise.all([
      this.pool.query('select count(*)::int as n from sarpras_users'),
      this.pool.query('select count(*)::int as n from sarpras_logs'),
    ]);
    return { location: 'Database Supabase (Postgres)', backups: [], users: u.rows[0].n, logs: l.rows[0].n };
  }
}

/**
 * Rapikan alamat koneksi yang disalin dari Supabase/Vercel:
 * - buang spasi & tanda kutip yang ikut tersalin;
 * - buang parameter `sslmode`/`supa`, karena `sslmode=require` di library pg
 *   memaksa verifikasi sertifikat penuh yang ditolak pooler Supabase.
 *   Koneksi tetap terenkripsi (SSL) melalui opsi `ssl` di atas.
 */
export function cleanConnectionString(raw: string) {
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, '');
  try {
    const u = new URL(trimmed);
    for (const k of ['sslmode', 'sslrootcert', 'supa', 'pgbouncer']) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return trimmed;
  }
}

/** Token sesi disimpan dalam bentuk hash, bukan aslinya. */
const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const INSERT_USER = `insert into sarpras_users (id, email, name, role, status, password_hash, default_password, data)
  values ($1, $2, $3, $4, $5, $6, $7, $8)`;
const UPSERT_USER = `${INSERT_USER}
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, status = excluded.status,
    password_hash = excluded.password_hash, default_password = excluded.default_password, data = excluded.data`;
