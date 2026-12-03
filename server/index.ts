/**
 * Server SIM Sarpras SMK IT Ibnul Qayyim.
 *
 * Menyajikan aplikasi web (folder dist/) dan API data bersama sehingga
 * seluruh komputer di jaringan sekolah melihat data yang sama.
 *
 * Jalankan:  npm run build && npm start
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addLog,
  createFreshDatabase,
  DATA_DIR,
  getDb,
  hashPassword,
  listBackups,
  replaceDb,
  saveNow,
  saveSoon,
  snapshotBeforeDangerousOp,
  verifyPassword,
  type Database,
  type StoredUser,
} from './db';
import { DEFAULT_PASSWORD } from './seed';
import { ADMIN_ROLE, ALL_ROLES, STORE_META, isAdmin } from '../src/store/keys';
import { diffCollections, itemLabel } from '../src/store/merge';

const PORT = Number(process.env.PORT || 3000);
const SESSION_DAYS = 7;
const COOKIE = 'sarpras_sid';
const USERS_KEY = 'iq-users';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50mb' }));

/* --------------------------------- Helpers --------------------------------- */

function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function publicUser(u: StoredUser) {
  const { passwordHash: _h, ...rest } = u;
  return rest;
}

function usersVersion(db: Database) {
  return db.stores[USERS_KEY]?.version ?? 1;
}

function bumpUsersVersion(db: Database, by: string) {
  db.stores[USERS_KEY] = {
    value: null,
    version: usersVersion(db) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: by,
  };
}

interface AuthedRequest extends Request {
  user?: StoredUser;
}

function currentUser(req: Request): StoredUser | undefined {
  const token = parseCookies(req)[COOKIE];
  if (!token) return undefined;
  const db = getDb();
  const s = db.sessions[token];
  if (!s || s.expiresAt < Date.now()) return undefined;
  const user = db.users.find((u) => u.id === s.userId);
  if (!user || user.status !== 'Aktif') return undefined;
  return user;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sesi berakhir. Silakan login kembali.' });
  req.user = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!isAdmin(req.user!.role)) return res.status(403).json({ error: 'Hanya Super Admin yang dapat melakukan tindakan ini.' });
    next();
  });
}

function setSessionCookie(res: Response, token: string, maxAgeSec: number) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`,
  );
}

const logActor = (u: StoredUser) => ({ userId: u.id, user: u.name, role: u.role });

/* ------------------------------ Rate limit login ----------------------------- */

const attempts = new Map<string, { count: number; until: number }>();
function tooManyAttempts(key: string) {
  const a = attempts.get(key);
  return !!a && a.count >= 8 && a.until > Date.now();
}
function recordFailure(key: string) {
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + 5 * 60_000 });
  else a.count++;
}

/* ---------------------------------- Auth ---------------------------------- */

app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'SIM Sarpras', mode: 'server' }));

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const key = `${req.ip}|${email}`;
  if (tooManyAttempts(key)) {
    return res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi dalam 5 menit.' });
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.trim().toLowerCase() === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    recordFailure(key);
    return res.status(401).json({ error: 'Email atau kata sandi salah.' });
  }
  if (user.status !== 'Aktif') {
    return res.status(403).json({ error: 'Akun Anda berstatus Nonaktif. Silakan hubungi Administrator.' });
  }
  attempts.delete(key);
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { userId: user.id, expiresAt: Date.now() + SESSION_DAYS * 86400_000 };
  addLog({ ...logActor(user), menu: 'Sistem Autentikasi', action: 'Login', target: 'Sistem', details: `Login dari ${req.ip}` });
  saveSoon();
  setSessionCookie(res, token, SESSION_DAYS * 86400);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = parseCookies(req)[COOKIE];
  const db = getDb();
  const user = currentUser(req);
  if (token) delete db.sessions[token];
  if (user) addLog({ ...logActor(user), menu: 'Sistem Autentikasi', action: 'Logout', target: 'Sistem', details: 'Keluar dari sistem' });
  saveSoon();
  setSessionCookie(res, '', 0);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Belum login' });
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const user = req.user!;
  if (!verifyPassword(oldPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'Kata sandi lama tidak sesuai.' });
  }
  if (newPassword.length < 8) return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
  if (newPassword === DEFAULT_PASSWORD) return res.status(400).json({ error: 'Gunakan kata sandi selain kata sandi bawaan.' });
  user.passwordHash = hashPassword(newPassword);
  user.defaultPassword = false;
  const db = getDb();
  bumpUsersVersion(db, user.name);
  addLog({ ...logActor(user), menu: 'Sistem Autentikasi', action: 'Ganti Kata Sandi', target: user.email, details: 'Mengganti kata sandi akun sendiri' });
  saveSoon();
  res.json({ user: publicUser(user) });
});

/* ---------------------------------- Data ---------------------------------- */

function readStore(db: Database, key: string) {
  if (key === USERS_KEY) return { value: db.users.map(publicUser), version: usersVersion(db) };
  const s = db.stores[key];
  return s ? { value: s.value, version: s.version } : undefined;
}

app.get('/api/data', requireAuth, (req, res) => {
  const db = getDb();
  const wanted = typeof req.query.keys === 'string' ? req.query.keys.split(',') : Object.keys(STORE_META);
  const stores: Record<string, { value: unknown; version: number }> = {};
  for (const key of wanted) {
    const s = readStore(db, key);
    if (s) stores[key] = s;
  }
  res.json({ stores, dataMode: db.meta.dataMode });
});

app.get('/api/data/versions', requireAuth, (_req, res) => {
  const db = getDb();
  const versions: Record<string, number> = {};
  for (const key of Object.keys(STORE_META)) {
    versions[key] = key === USERS_KEY ? usersVersion(db) : db.stores[key]?.version ?? 0;
  }
  res.json({ versions });
});

function summarizeChange(key: string, before: unknown, after: unknown) {
  const meta = STORE_META[key as keyof typeof STORE_META];
  const label = meta?.itemLabel ?? key;
  const diff = diffCollections(before, after);
  if (!diff) return [{ action: 'Ubah', target: meta?.menu ?? key, details: `Memperbarui ${label}` }];
  const out: { action: string; target: string; details: string }[] = [];
  for (const a of diff.added) out.push({ action: 'Tambah', target: itemLabel(a), details: `Menambahkan ${label} baru` });
  for (const r of diff.removed) out.push({ action: 'Hapus', target: itemLabel(r), details: `Menghapus ${label}` });
  for (const u of diff.updated) {
    const changed = Object.keys({ ...u.before, ...u.after }).filter(
      (k) => JSON.stringify(u.before[k]) !== JSON.stringify(u.after[k]),
    );
    const status = 'status' in u.after && u.before.status !== u.after.status ? ` • status: ${u.before.status ?? '-'} → ${u.after.status}` : '';
    out.push({
      action: 'Ubah',
      target: itemLabel(u.after),
      details: `Memperbarui ${label} (${changed.slice(0, 6).join(', ')}${changed.length > 6 ? ', …' : ''})${status}`,
    });
  }
  return out;
}

function saveUsers(req: AuthedRequest, res: Response, incoming: unknown) {
  const actor = req.user!;
  if (!isAdmin(actor.role)) return res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola pengguna.' });
  if (!Array.isArray(incoming)) return res.status(400).json({ error: 'Format data pengguna tidak valid.' });
  const db = getDb();
  const existing = new Map(db.users.map((u) => [u.id, u]));
  const emails = new Set<string>();
  const next: StoredUser[] = [];
  for (const raw of incoming as Record<string, unknown>[]) {
    const id = String(raw.id || crypto.randomUUID());
    const email = String(raw.email || '').trim().toLowerCase();
    const name = String(raw.name || '').trim();
    if (!email || !name) return res.status(400).json({ error: 'Nama dan email pengguna wajib diisi.' });
    if (emails.has(email)) return res.status(400).json({ error: `Email ${email} dipakai lebih dari satu akun.` });
    emails.add(email);
    const role = ALL_ROLES.includes(String(raw.role)) ? String(raw.role) : String(raw.role || 'Guru & Staf (User Umum)');
    const prev = existing.get(id);
    const newPassword = typeof raw.password === 'string' ? raw.password : '';
    if (!prev && newPassword.length < 8) {
      return res.status(400).json({ error: `Kata sandi untuk ${name} minimal 8 karakter.` });
    }
    if (prev && newPassword && newPassword.length < 8) {
      return res.status(400).json({ error: `Kata sandi baru untuk ${name} minimal 8 karakter.` });
    }
    const { password: _p, passwordHash: _h, defaultPassword: _d, ...rest } = raw as Record<string, unknown>;
    next.push({
      ...(rest as object),
      id,
      name,
      email,
      role,
      status: raw.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      passwordHash: newPassword ? hashPassword(newPassword) : prev!.passwordHash,
      // Password yang di-reset admin wajib diganti sendiri oleh pemilik akun.
      defaultPassword: newPassword ? id !== actor.id : prev?.defaultPassword,
    } as StoredUser);
  }
  if (!next.some((u) => u.role === ADMIN_ROLE && u.status === 'Aktif')) {
    return res.status(400).json({ error: 'Minimal harus ada satu Super Admin yang aktif.' });
  }
  const self = next.find((u) => u.id === actor.id);
  if (!self || self.status !== 'Aktif' || self.role !== ADMIN_ROLE) {
    return res.status(400).json({ error: 'Anda tidak dapat menghapus, menonaktifkan, atau menurunkan peran akun Anda sendiri.' });
  }
  const before = db.users.map(publicUser);
  db.users = next;
  // Putuskan sesi pengguna yang dihapus / dinonaktifkan
  const activeIds = new Set(next.filter((u) => u.status === 'Aktif').map((u) => u.id));
  for (const [t, s] of Object.entries(db.sessions)) if (!activeIds.has(s.userId)) delete db.sessions[t];
  bumpUsersVersion(db, actor.name);
  for (const c of summarizeChange(USERS_KEY, before, next.map(publicUser))) {
    addLog({ ...logActor(actor), menu: 'Kelola Pengguna', ...c });
  }
  saveSoon();
  res.json(readStore(db, USERS_KEY));
}

app.put('/api/data/:key', requireAuth, (req: AuthedRequest, res) => {
  const key = req.params.key;
  if (!(key in STORE_META)) return res.status(404).json({ error: `Data "${key}" tidak dikenal.` });
  const db = getDb();
  const baseVersion = Number(req.body?.baseVersion);
  const current = readStore(db, key);
  if (current && Number.isFinite(baseVersion) && baseVersion !== current.version) {
    return res.status(409).json({ error: 'Data telah diubah pengguna lain.', ...current });
  }
  const value = req.body?.value;
  if (value === undefined) return res.status(400).json({ error: 'Nilai data kosong.' });
  if (key === USERS_KEY) return saveUsers(req, res, value);

  const actor = req.user!;
  const prev = db.stores[key];
  db.stores[key] = {
    value,
    version: (prev?.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.name,
  };
  const menu = STORE_META[key as keyof typeof STORE_META].menu;
  const changes = summarizeChange(key, prev?.value, value);
  for (const c of changes.slice(0, 50)) addLog({ ...logActor(actor), menu, ...c });
  if (changes.length > 50) {
    addLog({ ...logActor(actor), menu, action: 'Ubah', target: menu, details: `… dan ${changes.length - 50} perubahan lain` });
  }
  saveSoon();
  res.json({ version: db.stores[key].version });
});

/* --------------------------------- Log -------------------------------------- */

app.get('/api/logs', requireAuth, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 1000, 10000);
  res.json({ logs: getDb().logs.slice(0, limit), total: getDb().logs.length });
});

app.post('/api/logs', requireAuth, (req: AuthedRequest, res) => {
  const { menu, action, target, details } = req.body || {};
  if (!menu || !action) return res.status(400).json({ error: 'menu & action wajib diisi' });
  addLog({ ...logActor(req.user!), menu: String(menu), action: String(action), target: String(target || '-'), details: String(details || '') });
  res.json({ ok: true });
});

/* ------------------------------ Administrasi ------------------------------ */

app.get('/api/admin/info', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({
    dataDir: DATA_DIR,
    createdAt: db.meta.createdAt,
    dataMode: db.meta.dataMode,
    backups: listBackups(),
    counts: Object.fromEntries(
      Object.entries(db.stores).map(([k, v]) => [k, Array.isArray(v.value) ? v.value.length : 1]),
    ),
    users: db.users.length,
    logs: db.logs.length,
  });
});

app.get('/api/admin/backup', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const { sessions: _s, ...exportable } = db;
  addLog({ ...logActor(req.user!), menu: 'Pengaturan Sistem', action: 'Backup', target: 'Database', details: 'Mengunduh backup database' });
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="backup-sim-sarpras-${stamp}.json"`);
  res.json({ ...exportable, sessions: {} });
});

app.post('/api/admin/restore', requireAdmin, (req: AuthedRequest, res) => {
  const incoming = req.body as Database;
  if (!incoming || typeof incoming !== 'object' || !incoming.stores || !Array.isArray(incoming.users)) {
    return res.status(400).json({ error: 'File backup tidak valid.' });
  }
  if (!incoming.users.some((u) => u.role === ADMIN_ROLE && u.status === 'Aktif' && u.passwordHash)) {
    return res.status(400).json({ error: 'File backup tidak memiliki Super Admin aktif.' });
  }
  snapshotBeforeDangerousOp('restore');
  const db = getDb();
  const keepSessions = db.sessions;
  const next: Database = {
    meta: incoming.meta ?? db.meta,
    stores: incoming.stores,
    users: incoming.users,
    logs: Array.isArray(incoming.logs) ? incoming.logs : [],
    sessions: {},
  };
  // Naikkan versi seluruh store agar semua klien memuat ulang data.
  for (const [k, s] of Object.entries(next.stores)) {
    s.version = Math.max(s.version || 0, db.stores[k]?.version || 0) + 1;
  }
  // Pertahankan sesi admin yang sedang memulihkan bila akunnya masih ada.
  for (const [t, s] of Object.entries(keepSessions)) {
    if (next.users.some((u) => u.id === s.userId && u.status === 'Aktif')) next.sessions[t] = s;
  }
  replaceDb(next);
  addLog({ ...logActor(req.user!), menu: 'Pengaturan Sistem', action: 'Restore', target: 'Database', details: 'Memulihkan database dari file backup' });
  res.json({ ok: true });
});

app.post('/api/admin/reset', requireAdmin, (req: AuthedRequest, res) => {
  const mode = req.body?.mode === 'demo' ? 'demo' : 'empty';
  if (req.body?.confirm !== 'HAPUS') return res.status(400).json({ error: 'Konfirmasi tidak sesuai.' });
  snapshotBeforeDangerousOp(`reset-${mode}`);
  const db = getDb();
  const fresh = createFreshDatabase(mode, db.users);
  // Pertahankan pengaturan penandatangan, sesi & log
  fresh.stores['iq-signatory-settings'] = db.stores['iq-signatory-settings'] ?? fresh.stores['iq-signatory-settings'];
  fresh.sessions = db.sessions;
  fresh.logs = db.logs;
  for (const [k, s] of Object.entries(fresh.stores)) s.version = (db.stores[k]?.version || 0) + 1;
  fresh.stores[USERS_KEY] = db.stores[USERS_KEY] ?? { value: null, version: 1, updatedAt: '', updatedBy: '' };
  replaceDb(fresh);
  addLog({
    ...logActor(req.user!),
    menu: 'Pengaturan Sistem',
    action: 'Reset Data',
    target: 'Database',
    details: mode === 'demo' ? 'Mengisi ulang database dengan data contoh' : 'Mengosongkan seluruh data (akun pengguna dipertahankan)',
  });
  res.json({ ok: true });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

/* ------------------------------ Frontend statis ----------------------------- */

const distDir = [path.resolve(process.cwd(), 'dist'), path.resolve(__dirname, '../dist')].find((d) =>
  fs.existsSync(path.join(d, 'index.html')),
);
if (distDir) {
  app.use(express.static(distDir, { index: false, maxAge: '7d', setHeaders: (res, file) => {
    if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  } }));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => res.send('Frontend belum dibuild. Jalankan: npm run build'));
}

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

/* --------------------------------- Start ---------------------------------- */

getDb();
saveNow();
app.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i!.address}:${PORT}`);
  console.log('');
  console.log('  SIM Sarpras SMK IT Ibnul Qayyim berjalan');
  console.log(`  - Komputer ini : http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  - Jaringan     : ${ip}`);
  console.log(`  - Folder data  : ${DATA_DIR}`);
  console.log('');
});
