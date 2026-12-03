/**
 * Penyimpanan data SIM Sarpras berbasis file JSON.
 *
 * - Satu file `data/db.json` berisi seluruh data aplikasi.
 * - Penulisan bersifat atomik (tulis ke file sementara lalu rename) sehingga
 *   file tidak rusak jika server mati mendadak.
 * - Backup harian otomatis ke `data/backups/` (disimpan 30 hari terakhir).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildSeedStores, buildSeedUsers } from './seed';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  defaultPassword?: boolean;
  niy?: string;
  position?: string;
  role: string;
  status: string;
  isSignatory?: boolean;
  signatoryTitle?: string;
  description?: string;
}

export interface StoreEntry {
  value: unknown;
  version: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface LogEntry {
  id: string;
  time: string;
  userId?: string;
  user: string;
  role: string;
  menu: string;
  action: string;
  target: string;
  details: string;
}

export interface Session {
  userId: string;
  expiresAt: number;
}

export interface Database {
  meta: { schemaVersion: number; createdAt: string; dataMode: 'demo' | 'empty' };
  stores: Record<string, StoreEntry>;
  users: StoredUser[];
  logs: LogEntry[];
  sessions: Record<string, Session>;
}

const MAX_LOGS = 10000;
const BACKUP_KEEP_DAYS = 30;

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

export { hashPassword, verifyPassword } from './password';

/* ------------------------------- Inisialisasi ------------------------------ */

export function createFreshDatabase(mode: 'demo' | 'empty', keepUsers?: StoredUser[]): Database {
  const now = new Date().toISOString();
  const stores: Record<string, StoreEntry> = {};
  for (const [key, value] of Object.entries(buildSeedStores(mode))) {
    stores[key] = { value, version: 1, updatedAt: now, updatedBy: 'Sistem' };
  }
  return {
    meta: { schemaVersion: 1, createdAt: now, dataMode: mode },
    stores,
    users: keepUsers ?? buildSeedUsers(),
    logs: [],
    sessions: {},
  };
}

function loadFromDisk(): Database {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const mode = process.env.SEED_MODE === 'empty' ? 'empty' : 'demo';
    const fresh = createFreshDatabase(mode);
    writeAtomic(fresh);
    console.log(`[db] Database baru dibuat (${mode === 'demo' ? 'dengan data contoh' : 'kosong'}) di ${DB_FILE}`);
    return fresh;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Database;
  parsed.stores ||= {};
  parsed.users ||= [];
  parsed.logs ||= [];
  parsed.sessions ||= {};
  // Lengkapi store baru yang belum ada di database lama (mis. setelah update aplikasi)
  const seed = buildSeedStores('empty');
  for (const [key, value] of Object.entries(seed)) {
    if (!parsed.stores[key]) {
      parsed.stores[key] = { value, version: 1, updatedAt: new Date().toISOString(), updatedBy: 'Sistem' };
    }
  }
  return parsed;
}

function writeAtomic(data: Database) {
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, DB_FILE);
}

let db: Database;
let saveTimer: NodeJS.Timeout | null = null;
let lastBackupDay = '';

export function getDb(): Database {
  if (!db) db = loadFromDisk();
  return db;
}

export function replaceDb(next: Database) {
  db = next;
  saveNow();
}

function dailyBackup() {
  const day = new Date().toISOString().slice(0, 10);
  if (day === lastBackupDay) return;
  lastBackupDay = day;
  const target = path.join(BACKUP_DIR, `db-${day}.json`);
  try {
    if (fs.existsSync(DB_FILE) && !fs.existsSync(target)) fs.copyFileSync(DB_FILE, target);
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - BACKUP_KEEP_DAYS))) {
      fs.unlinkSync(path.join(BACKUP_DIR, f));
    }
  } catch (err) {
    console.error('[db] Gagal membuat backup harian:', err);
  }
}

export function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 250);
}

export function saveNow() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  dailyBackup();
  if (db.logs.length > MAX_LOGS) db.logs = db.logs.slice(0, MAX_LOGS);
  const now = Date.now();
  for (const [token, s] of Object.entries(db.sessions)) {
    if (s.expiresAt < now) delete db.sessions[token];
  }
  writeAtomic(db);
}

export function listBackups() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((f) => ({ name: f, size: fs.statSync(path.join(BACKUP_DIR, f)).size }));
}

export function snapshotBeforeDangerousOp(label: string) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  writeAtomic(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUP_DIR, `sebelum-${label}-${stamp}.json`));
}

export function addLog(entry: Omit<LogEntry, 'id' | 'time'>) {
  getDb().logs.unshift({ id: crypto.randomUUID(), time: new Date().toISOString(), ...entry });
  saveSoon();
}

process.on('SIGINT', () => {
  if (db) saveNow();
  process.exit(0);
});
process.on('SIGTERM', () => {
  if (db) saveNow();
  process.exit(0);
});
