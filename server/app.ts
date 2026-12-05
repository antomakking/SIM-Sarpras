/**
 * API SIM Sarpras (Express). Dipakai oleh server sekolah (server/index.ts)
 * dan oleh fungsi Vercel (server/vercel.ts).
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import type { BackupFile, LogEntry, Storage, StoredUser } from './storage';
import { hashPassword, verifyPassword } from './password';
import { DEFAULT_PASSWORD, buildSeedStores } from './seed';
import { STORE_META } from '../src/store/keys';
import { ALL_ROLES, ROLE, can, checkWrite, isAdminRole, isPklRole, normalizeRole, type Permission } from '../src/store/permissions';
import { diffCollections, itemLabel } from '../src/store/merge';

const SESSION_DAYS = 7;
const COOKIE = 'sarpras_sid';
const USERS_KEY = 'iq-users';
const DATA_KEYS = Object.keys(STORE_META).filter((k) => k !== USERS_KEY);

type NewLog = Omit<LogEntry, 'id' | 'time'>;

interface AuthedRequest extends Request {
  user?: StoredUser;
  sessionToken?: string;
}

/* --------------------------------- Helpers --------------------------------- */

function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const publicUser = (u: StoredUser) => {
  const { passwordHash: _h, ...rest } = u;
  return { ...rest, role: normalizeRole(u.role) };
};

/** Akun dengan tanggal berakhir (mis. siswa PKL) yang sudah lewat. Tanggal dihitung WITA. */
export function isExpired(u: StoredUser) {
  const until = typeof u.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.expiresAt) ? u.expiresAt : '';
  return !!until && Date.parse(`${until}T23:59:59+08:00`) < Date.now();
}

/** Data yang perubahannya oleh siswa PKL perlu diperiksa Waka Sarpras. */
const PKL_REVIEW_KEYS = new Set(['iq-assets', 'iq-consumables', 'iq-stock-opnames']);

const actor = (u: StoredUser) => ({ userId: u.id, user: u.name, role: u.role });

function setSessionCookie(req: Request, res: Response, token: string, maxAgeSec: number) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`);
}

/** Bungkus handler async agar error diteruskan ke penangan error Express. */
const h =
  (fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req as AuthedRequest, res, next).catch(next);

function summarizeChange(key: string, before: unknown, after: unknown) {
  const meta = STORE_META[key as keyof typeof STORE_META];
  const label = meta?.itemLabel ?? key;
  const diff = diffCollections(before, after);
  if (!diff) return [{ action: 'Ubah', target: meta?.menu ?? key, details: `Memperbarui ${label}` }];
  const out: { action: string; target: string; details: string }[] = [];
  for (const a of diff.added) out.push({ action: 'Tambah', target: itemLabel(a), details: `Menambahkan ${label} baru` });
  for (const r of diff.removed) out.push({ action: 'Hapus', target: itemLabel(r), details: `Menghapus ${label}` });
  for (const u of diff.updated) {
    const changed = Object.keys({ ...u.before, ...u.after }).filter((k) => JSON.stringify(u.before[k]) !== JSON.stringify(u.after[k]));
    const status = 'status' in u.after && u.before.status !== u.after.status ? ` • status: ${u.before.status ?? '-'} → ${u.after.status}` : '';
    out.push({
      action: 'Ubah',
      target: itemLabel(u.after),
      details: `Memperbarui ${label} (${changed.slice(0, 6).join(', ')}${changed.length > 6 ? ', …' : ''})${status}`,
    });
  }
  return out;
}

/* ------------------------------ Rate limit login ----------------------------- */

const attempts = new Map<string, { count: number; until: number }>();
const tooManyAttempts = (key: string) => {
  const a = attempts.get(key);
  return !!a && a.count >= 8 && a.until > Date.now();
};
function recordFailure(key: string) {
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + 5 * 60_000 });
  else a.count++;
}

/* ----------------------------------- App ----------------------------------- */

export function createApp(storage: Storage) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use('/api', express.json({ limit: '25mb' }));

  // Pastikan penyimpanan siap (membuat tabel & data awal bila perlu)
  app.use('/api', h(async (_req, _res, next) => {
    await storage.init();
    next();
  }));

  const usersVersion = async () => (await storage.getVersions([USERS_KEY]))[USERS_KEY] || 1;
  const readUsersStore = async () => ({
    value: (await storage.listUsers()).map(publicUser),
    version: await usersVersion(),
  });

  async function currentUser(req: AuthedRequest) {
    const token = parseCookies(req)[COOKIE];
    if (!token) return undefined;
    const userId = await storage.getSessionUserId(token);
    if (!userId) return undefined;
    const user = await storage.findUserById(userId);
    if (!user || user.status !== 'Aktif' || isExpired(user)) return undefined;
    user.role = normalizeRole(user.role);
    req.sessionToken = token;
    return user;
  }

  const requireAuth = h(async (req, res, next) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: 'Sesi berakhir. Silakan login kembali.' });
    req.user = user;
    next();
  });

  const requirePerm = (perm: Permission, message: string) =>
    h(async (req, res, next) => {
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: 'Sesi berakhir. Silakan login kembali.' });
      if (!can(user.role, perm)) return res.status(403).json({ error: message });
      req.user = user;
      next();
    });
  const requireAdmin = requirePerm('settings.manage', 'Hanya Admin Utama yang dapat melakukan tindakan ini.');

  /* ---------------------------------- Auth ---------------------------------- */

  app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'SIM Sarpras', mode: 'server', storage: storage.kind }));

  app.post('/api/auth/login', h(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const key = `${req.ip}|${email}`;
    if (tooManyAttempts(key)) return res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi dalam 5 menit.' });
    const user = await storage.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordFailure(key);
      return res.status(401).json({ error: 'Email atau kata sandi salah.' });
    }
    if (user.status !== 'Aktif') return res.status(403).json({ error: 'Akun Anda berstatus Nonaktif. Silakan hubungi Administrator.' });
    if (isExpired(user)) {
      return res.status(403).json({ error: `Masa berlaku akun ini telah berakhir (${user.expiresAt}). Silakan hubungi Admin Utama.` });
    }
    attempts.delete(key);
    const token = crypto.randomBytes(32).toString('hex');
    await storage.createSession(token, user.id, Date.now() + SESSION_DAYS * 86400_000);
    await storage.addLogs([{ ...actor(user), menu: 'Sistem Autentikasi', action: 'Login', target: 'Sistem', details: `Login dari ${req.ip}` }]);
    setSessionCookie(req, res, token, SESSION_DAYS * 86400);
    res.json({ user: publicUser(user) });
  }));

  app.post('/api/auth/logout', h(async (req, res) => {
    const user = await currentUser(req);
    const token = parseCookies(req)[COOKIE];
    if (token) await storage.deleteSession(token);
    if (user) await storage.addLogs([{ ...actor(user), menu: 'Sistem Autentikasi', action: 'Logout', target: 'Sistem', details: 'Keluar dari sistem' }]);
    setSessionCookie(req, res, '', 0);
    res.json({ ok: true });
  }));

  app.get('/api/auth/me', h(async (req, res) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: 'Belum login' });
    res.json({ user: publicUser(user) });
  }));

  app.post('/api/auth/change-password', requireAuth, h(async (req, res) => {
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const user = req.user!;
    if (!verifyPassword(oldPassword, user.passwordHash)) return res.status(400).json({ error: 'Kata sandi lama tidak sesuai.' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
    if (newPassword === DEFAULT_PASSWORD) return res.status(400).json({ error: 'Gunakan kata sandi selain kata sandi bawaan.' });
    const updated = { ...user, passwordHash: hashPassword(newPassword), defaultPassword: false };
    await storage.updateUser(updated);
    await storage.bumpVersion(USERS_KEY, user.name);
    await storage.addLogs([{ ...actor(user), menu: 'Sistem Autentikasi', action: 'Ganti Kata Sandi', target: user.email, details: 'Mengganti kata sandi akun sendiri' }]);
    res.json({ user: publicUser(updated) });
  }));

  /* ---------------------------------- Data ---------------------------------- */

  app.get('/api/data', requireAuth, h(async (req, res) => {
    const wanted = typeof req.query.keys === 'string' ? req.query.keys.split(',') : Object.keys(STORE_META);
    const stores: Record<string, { value: unknown; version: number }> = await storage.getStores(wanted.filter((k) => k !== USERS_KEY));
    if (wanted.includes(USERS_KEY)) stores[USERS_KEY] = await readUsersStore();
    res.json({ stores, dataMode: (await storage.getMeta()).dataMode });
  }));

  app.get('/api/data/versions', requireAuth, h(async (_req, res) => {
    res.json({ versions: await storage.getVersions(Object.keys(STORE_META)) });
  }));

  /** Catat perubahan oleh siswa PKL ke daftar 'Perlu Diperiksa' (iq-reviews). */
  async function recordPklReview(key: string, before: unknown, after: unknown, me: StoredUser) {
    const diff = diffCollections(before ?? [], after);
    if (!diff) return;
    const now = new Date().toISOString();
    const entries = [
      ...diff.added.map((x) => ({ x, action: 'Tambah' })),
      ...diff.updated.map((u) => ({ x: u.after, action: 'Ubah' })),
      ...diff.removed.map((x) => ({ x, action: 'Hapus' })),
    ].slice(0, 100).map(({ x, action }) => ({
      id: crypto.randomUUID(),
      key,
      menu: STORE_META[key as keyof typeof STORE_META]?.menu ?? key,
      itemId: String(x.id ?? ''),
      target: itemLabel(x),
      action,
      by: me.name,
      byId: me.id,
      at: now,
      status: 'PERLU_DIPERIKSA',
    }));
    if (!entries.length) return;
    for (let attempt = 0; attempt < 5; attempt++) {
      const cur = (await storage.getStores(['iq-reviews']))['iq-reviews'];
      const list = Array.isArray(cur?.value) ? (cur!.value as unknown[]) : [];
      const res = await storage.putStore('iq-reviews', [...entries, ...list].slice(0, 2000), cur?.version, 'Sistem');
      if (res.ok) return;
    }
  }

  async function saveUsers(req: AuthedRequest, res: Response, incoming: unknown) {
    const me = req.user!;
    if (!can(me.role, 'users.manage')) return res.status(403).json({ error: 'Hanya Admin Utama yang dapat mengelola pengguna.' });
    if (!Array.isArray(incoming)) return res.status(400).json({ error: 'Format data pengguna tidak valid.' });
    const existingList = await storage.listUsers();
    const existing = new Map(existingList.map((u) => [u.id, u]));
    const emails = new Set<string>();
    const next: StoredUser[] = [];
    for (const raw of incoming as Record<string, unknown>[]) {
      const id = String(raw.id || crypto.randomUUID());
      const email = String(raw.email || '').trim().toLowerCase();
      const name = String(raw.name || '').trim();
      if (!email || !name) return res.status(400).json({ error: 'Nama dan email pengguna wajib diisi.' });
      if (emails.has(email)) return res.status(400).json({ error: `Email ${email} dipakai lebih dari satu akun.` });
      emails.add(email);
      const role = normalizeRole(String(raw.role || ''));
      const expiresAt = typeof raw.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.expiresAt) ? raw.expiresAt : undefined;
      if (role === ROLE.PKL && !expiresAt) {
        return res.status(400).json({ error: `Akun PKL ${name} wajib memiliki tanggal berakhir (masa PKL).` });
      }
      const prev = existing.get(id);
      const newPassword = typeof raw.password === 'string' ? raw.password : '';
      if (!prev && newPassword.length < 8) return res.status(400).json({ error: `Kata sandi untuk ${name} minimal 8 karakter.` });
      if (prev && newPassword && newPassword.length < 8) return res.status(400).json({ error: `Kata sandi baru untuk ${name} minimal 8 karakter.` });
      const { password: _p, passwordHash: _h, defaultPassword: _d, expiresAt: _e, ...rest } = raw;
      next.push({
        ...rest,
        id,
        name,
        email,
        role,
        expiresAt,
        status: raw.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        passwordHash: newPassword ? hashPassword(newPassword) : prev!.passwordHash,
        // Kata sandi yang diatur admin wajib diganti sendiri oleh pemilik akun
        defaultPassword: newPassword ? id !== me.id : prev?.defaultPassword,
      } as StoredUser);
    }
    if (!next.some((u) => u.role === ROLE.ADMIN && u.status === 'Aktif')) {
      return res.status(400).json({ error: 'Minimal harus ada satu Admin Utama yang aktif.' });
    }
    const self = next.find((u) => u.id === me.id);
    if (!self || self.status !== 'Aktif' || self.role !== ROLE.ADMIN) {
      return res.status(400).json({ error: 'Anda tidak dapat menghapus, menonaktifkan, atau menurunkan peran akun Anda sendiri.' });
    }
    await storage.replaceUsers(next);
    await storage.pruneSessions(next.filter((u) => u.status === 'Aktif').map((u) => u.id), req.sessionToken);
    const version = await storage.bumpVersion(USERS_KEY, me.name);
    await storage.addLogs(
      summarizeChange(USERS_KEY, existingList.map(publicUser), next.map(publicUser)).map((c) => ({ ...actor(me), menu: 'Kelola Pengguna', ...c })),
    );
    res.json({ value: next.map(publicUser), version });
  }

  app.put('/api/data/:key', requireAuth, h(async (req, res) => {
    const key = String(req.params.key);
    if (!(key in STORE_META)) return res.status(404).json({ error: `Data "${key}" tidak dikenal.` });
    const value = req.body?.value;
    if (value === undefined) return res.status(400).json({ error: 'Nilai data kosong.' });
    const raw = req.body?.baseVersion;
    const baseVersion = raw === undefined || raw === null || !Number.isFinite(Number(raw)) ? undefined : Number(raw);

    if (key === USERS_KEY) {
      const current = await usersVersion();
      if (baseVersion !== undefined && baseVersion !== current) {
        return res.status(409).json({ error: 'Data telah diubah pengguna lain.', ...(await readUsersStore()) });
      }
      return saveUsers(req, res, value);
    }

    const me = req.user!;
    const current = (await storage.getStores([key]))[key];
    if (current && baseVersion !== undefined && current.version !== baseVersion) {
      return res.status(409).json({ error: 'Data telah diubah pengguna lain.', ...current });
    }
    const denied = checkWrite(key, current?.value, value, me.role);
    if (denied) return res.status(403).json({ error: denied });
    const result = await storage.putStore(key, value, baseVersion, me.name);
    if (!result.ok) {
      const { current } = result as Extract<typeof result, { ok: false }>;
      return res.status(409).json({ error: 'Data telah diubah pengguna lain.', ...current });
    }
    const ok = result as Extract<typeof result, { ok: true }>;
    const menu = STORE_META[key as keyof typeof STORE_META].menu;
    const changes = summarizeChange(key, ok.previous, value);
    const logs: NewLog[] = changes.slice(0, 50).map((c) => ({ ...actor(me), menu, ...c }));
    if (changes.length > 50) logs.push({ ...actor(me), menu, action: 'Ubah', target: menu, details: `… dan ${changes.length - 50} perubahan lain` });
    await storage.addLogs(logs);
    if (isPklRole(me.role) && PKL_REVIEW_KEYS.has(key)) {
      await recordPklReview(key, ok.previous, value, me).catch((err) => console.error('[review]', err));
    }
    res.json({ version: ok.version });
  }));

  /* ----------------------------------- Log ---------------------------------- */

  app.get('/api/logs', requirePerm('logs.view', 'Anda tidak memiliki akses ke log aktivitas.'), h(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 1000, 10000);
    res.json(await storage.listLogs(limit));
  }));

  app.post('/api/logs', requireAuth, h(async (req, res) => {
    const { menu, action, target, details } = req.body || {};
    if (!menu || !action) return res.status(400).json({ error: 'menu & action wajib diisi' });
    await storage.addLogs([{ ...actor(req.user!), menu: String(menu), action: String(action), target: String(target || '-'), details: String(details || '') }]);
    res.json({ ok: true });
  }));

  /* ------------------------------ Administrasi ------------------------------ */

  app.get('/api/admin/info', requireAdmin, h(async (_req, res) => {
    const [meta, info, stores] = await Promise.all([storage.getMeta(), storage.info(), storage.getStores(DATA_KEYS)]);
    res.json({
      storage: storage.kind,
      dataDir: info.location,
      createdAt: meta.createdAt,
      dataMode: meta.dataMode,
      backups: info.backups,
      counts: Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, Array.isArray(v.value) ? v.value.length : 1])),
      users: info.users,
      logs: info.logs,
    });
  }));

  app.get('/api/admin/backup', requireAdmin, h(async (req, res) => {
    await storage.addLogs([{ ...actor(req.user!), menu: 'Pengaturan Sistem', action: 'Backup', target: 'Database', details: 'Mengunduh backup database' }]);
    const data = await storage.exportAll();
    res.setHeader('Content-Disposition', `attachment; filename="backup-sim-sarpras-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(data);
  }));

  app.post('/api/admin/restore', requireAdmin, h(async (req, res) => {
    const incoming = req.body as BackupFile;
    if (!incoming || typeof incoming !== 'object' || !incoming.stores || !Array.isArray(incoming.users)) {
      return res.status(400).json({ error: 'File backup tidak valid.' });
    }
    if (!incoming.users.some((u) => normalizeRole(u.role) === ROLE.ADMIN && u.status === 'Aktif' && u.passwordHash)) {
      return res.status(400).json({ error: 'File backup tidak memiliki Admin Utama aktif.' });
    }
    const meta = incoming.meta ?? (await storage.getMeta());
    await storage.importAll({ ...incoming, meta, logs: Array.isArray(incoming.logs) ? incoming.logs : [] }, req.sessionToken);
    await storage.addLogs([{ ...actor(req.user!), menu: 'Pengaturan Sistem', action: 'Restore', target: 'Database', details: 'Memulihkan database dari file backup' }]);
    res.json({ ok: true });
  }));

  app.post('/api/admin/reset', requireAdmin, h(async (req, res) => {
    const mode = req.body?.mode === 'demo' ? 'demo' : 'empty';
    if (req.body?.confirm !== 'HAPUS') return res.status(400).json({ error: 'Konfirmasi tidak sesuai.' });
    const current = await storage.exportAll();
    const seed = buildSeedStores(mode);
    // Pertahankan pengaturan penandatangan, akun pengguna, dan log
    seed['iq-signatory-settings'] = current.stores['iq-signatory-settings']?.value ?? seed['iq-signatory-settings'];
    const stores: BackupFile['stores'] = Object.fromEntries(
      Object.entries(seed).map(([k, value]) => [k, { value, version: current.stores[k]?.version || 0 }]),
    );
    stores[USERS_KEY] = { value: null, version: current.stores[USERS_KEY]?.version || 1 };
    await storage.importAll({ ...current, meta: { ...current.meta, dataMode: mode }, stores }, req.sessionToken);
    // Catatan: pengguna lain perlu login ulang setelah reset.
    await storage.addLogs([{
      ...actor(req.user!),
      menu: 'Pengaturan Sistem',
      action: 'Reset Data',
      target: 'Database',
      details: mode === 'demo' ? 'Mengisi ulang database dengan data contoh' : 'Mengosongkan seluruh data (akun pengguna dipertahankan)',
    }]);
    res.json({ ok: true });
  }));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

  return app;
}

/** Penangan error terakhir (dipasang setelah rute statis). */
export function errorHandler(err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Data terlalu besar.' });
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server. Periksa koneksi database.' });
}
