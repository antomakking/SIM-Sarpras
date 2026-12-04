/**
 * Penyimpanan berbasis file JSON (untuk server di sekolah).
 *
 * - Satu file `data/db.json` berisi seluruh data aplikasi.
 * - Penulisan atomik (tulis ke file sementara lalu rename).
 * - Backup harian otomatis ke `data/backups/` (30 hari terakhir).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { BackupFile, LogEntry, Meta, PutResult, Storage, StoreRecord, StoredUser } from './storage';
import { buildSeedStores, buildSeedUsers, seedMode } from './seed';

interface StoreEntry extends StoreRecord {
  updatedAt: string;
  updatedBy?: string;
}

interface Database {
  meta: Meta;
  stores: Record<string, StoreEntry>;
  users: StoredUser[];
  logs: LogEntry[];
  sessions: Record<string, { userId: string; expiresAt: number }>;
}

const MAX_LOGS = 10000;
const BACKUP_KEEP_DAYS = 30;

export class FileStorage implements Storage {
  readonly kind = 'file' as const;
  private db!: Database;
  private saveTimer: NodeJS.Timeout | null = null;
  private lastBackupDay = '';
  private readonly file: string;
  private readonly backupDir: string;

  constructor(private readonly dir: string) {
    this.file = path.join(dir, 'db.json');
    this.backupDir = path.join(dir, 'backups');
  }

  private initialized = false;

  async init() {
    if (this.initialized) return;
    this.initialized = true;
    fs.mkdirSync(this.backupDir, { recursive: true });
    if (!fs.existsSync(this.file)) {
      const mode = seedMode();
      this.db = freshDatabase(mode);
      this.writeAtomic();
      console.log(`[db] Database baru dibuat (${mode === 'demo' ? 'dengan data contoh' : 'kosong'}) di ${this.file}`);
    } else {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Database;
      parsed.stores ||= {};
      parsed.users ||= [];
      parsed.logs ||= [];
      parsed.sessions ||= {};
      // Lengkapi store baru yang belum ada (mis. setelah update aplikasi)
      for (const [key, value] of Object.entries(buildSeedStores('empty'))) {
        parsed.stores[key] ||= { value, version: 1, updatedAt: new Date().toISOString(), updatedBy: 'Sistem' };
      }
      this.db = parsed;
    }
    this.saveNow();
    const flush = () => {
      this.saveNow();
      process.exit(0);
    };
    process.once('SIGINT', flush);
    process.once('SIGTERM', flush);
  }

  /* ------------------------------ persistensi ------------------------------ */

  private writeAtomic() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db));
    fs.renameSync(tmp, this.file);
  }

  private dailyBackup() {
    const day = new Date().toISOString().slice(0, 10);
    if (day === this.lastBackupDay) return;
    this.lastBackupDay = day;
    const target = path.join(this.backupDir, `db-${day}.json`);
    try {
      if (fs.existsSync(this.file) && !fs.existsSync(target)) fs.copyFileSync(this.file, target);
      const files = fs.readdirSync(this.backupDir).filter((f) => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
      for (const f of files.slice(0, Math.max(0, files.length - BACKUP_KEEP_DAYS))) fs.unlinkSync(path.join(this.backupDir, f));
    } catch (err) {
      console.error('[db] Gagal membuat backup harian:', err);
    }
  }

  private saveSoon() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 250);
  }

  private saveNow() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.dailyBackup();
    if (this.db.logs.length > MAX_LOGS) this.db.logs = this.db.logs.slice(0, MAX_LOGS);
    const now = Date.now();
    for (const [t, s] of Object.entries(this.db.sessions)) if (s.expiresAt < now) delete this.db.sessions[t];
    this.writeAtomic();
  }

  private snapshot(label: string) {
    this.writeAtomic();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(this.file, path.join(this.backupDir, `sebelum-${label}-${stamp}.json`));
  }

  /* --------------------------------- data ---------------------------------- */

  async getMeta() {
    return this.db.meta;
  }

  async getStores(keys: string[]) {
    const out: Record<string, StoreRecord> = {};
    for (const k of keys) {
      const s = this.db.stores[k];
      if (s) out[k] = { value: s.value, version: s.version };
    }
    return out;
  }

  async getVersions(keys: string[]) {
    return Object.fromEntries(keys.map((k) => [k, this.db.stores[k]?.version ?? 0]));
  }

  async putStore(key: string, value: unknown, baseVersion: number | undefined, by: string): Promise<PutResult> {
    const prev = this.db.stores[key];
    if (prev && baseVersion !== undefined && prev.version !== baseVersion) {
      return { ok: false, current: { value: prev.value, version: prev.version } };
    }
    const version = (prev?.version ?? 0) + 1;
    this.db.stores[key] = { value, version, updatedAt: new Date().toISOString(), updatedBy: by };
    this.saveSoon();
    return { ok: true, version, previous: prev?.value };
  }

  async bumpVersion(key: string, by: string) {
    const prev = this.db.stores[key];
    const version = (prev?.version ?? 0) + 1;
    this.db.stores[key] = { value: prev?.value ?? null, version, updatedAt: new Date().toISOString(), updatedBy: by };
    this.saveSoon();
    return version;
  }

  /* -------------------------------- pengguna ------------------------------- */

  async listUsers() {
    return this.db.users;
  }
  async findUserByEmail(email: string) {
    const e = email.trim().toLowerCase();
    return this.db.users.find((u) => u.email.trim().toLowerCase() === e);
  }
  async findUserById(id: string) {
    return this.db.users.find((u) => u.id === id);
  }
  async updateUser(user: StoredUser) {
    this.db.users = this.db.users.map((u) => (u.id === user.id ? user : u));
    this.saveSoon();
  }
  async replaceUsers(users: StoredUser[]) {
    this.db.users = users;
    this.saveSoon();
  }

  /* ---------------------------------- sesi --------------------------------- */

  async createSession(token: string, userId: string, expiresAt: number) {
    this.db.sessions[token] = { userId, expiresAt };
    this.saveSoon();
  }
  async getSessionUserId(token: string) {
    const s = this.db.sessions[token];
    return s && s.expiresAt > Date.now() ? s.userId : undefined;
  }
  async deleteSession(token: string) {
    delete this.db.sessions[token];
    this.saveSoon();
  }
  async pruneSessions(activeUserIds: string[], keepToken?: string) {
    const active = new Set(activeUserIds);
    for (const [t, s] of Object.entries(this.db.sessions)) {
      if (t !== keepToken && !active.has(s.userId)) delete this.db.sessions[t];
    }
    this.saveSoon();
  }

  /* ----------------------------------- log --------------------------------- */

  async addLogs(entries: Omit<LogEntry, 'id' | 'time'>[]) {
    const time = new Date().toISOString();
    this.db.logs.unshift(...entries.map((e) => ({ id: crypto.randomUUID(), time, ...e })));
    this.saveSoon();
  }
  async listLogs(limit: number) {
    return { logs: this.db.logs.slice(0, limit), total: this.db.logs.length };
  }

  /* ------------------------------ backup/restore --------------------------- */

  async exportAll(): Promise<BackupFile> {
    const { sessions: _s, ...rest } = this.db;
    return { ...rest, sessions: {} };
  }

  async importAll(data: BackupFile, keepToken?: string) {
    this.snapshot('restore');
    const keep = keepToken ? this.db.sessions[keepToken] : undefined;
    const stores: Record<string, StoreEntry> = {};
    for (const [k, s] of Object.entries(data.stores)) {
      stores[k] = {
        value: s.value,
        version: Math.max(s.version || 0, this.db.stores[k]?.version || 0) + 1,
        updatedAt: new Date().toISOString(),
        updatedBy: s.updatedBy,
      };
    }
    this.db = { meta: data.meta, stores, users: data.users, logs: data.logs || [], sessions: {} };
    if (keepToken && keep && data.users.some((u) => u.id === keep.userId && u.status === 'Aktif')) {
      this.db.sessions[keepToken] = keep;
    }
    this.saveNow();
  }

  async info() {
    const backups = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse()
      .map((f) => ({ name: f, size: fs.statSync(path.join(this.backupDir, f)).size }));
    return { location: this.dir, backups, users: this.db.users.length, logs: this.db.logs.length };
  }
}

function freshDatabase(mode: 'demo' | 'empty'): Database {
  const now = new Date().toISOString();
  const stores: Record<string, StoreEntry> = {};
  for (const [key, value] of Object.entries(buildSeedStores(mode))) {
    stores[key] = { value, version: 1, updatedAt: now, updatedBy: 'Sistem' };
  }
  stores['iq-users'] = { value: null, version: 1, updatedAt: now, updatedBy: 'Sistem' };
  return {
    meta: { schemaVersion: 1, createdAt: now, dataMode: mode },
    stores,
    users: buildSeedUsers(),
    logs: [],
    sessions: {},
  };
}
