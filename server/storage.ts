/**
 * Antarmuka penyimpanan data server SIM Sarpras.
 *
 * Dua implementasi:
 * - FileStorage     : file JSON lokal (server sekolah, `npm start`)
 * - PostgresStorage : database Postgres/Supabase (hosting Vercel, `DATABASE_URL`)
 */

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
  [extra: string]: unknown;
}

export interface StoreRecord {
  value: unknown;
  version: number;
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

export interface Meta {
  schemaVersion: number;
  createdAt: string;
  dataMode: 'demo' | 'empty';
}

/** Format file backup (kompatibel dengan versi file JSON). */
export interface BackupFile {
  meta: Meta;
  stores: Record<string, StoreRecord & { updatedAt?: string; updatedBy?: string }>;
  users: StoredUser[];
  logs: LogEntry[];
  sessions?: Record<string, unknown>;
}

/** Data pegawai dari SIM Pegawai (tabel sdm_pegawai di database yang sama). Hanya kolom non-rahasia. */
export interface PegawaiLite {
  id: string;
  userId: string | null;
  nama: string;
  jenis: string;
  jabatan: string;
  tugasTambahan: string;
  niy: string;
  nuptk: string;
  email: string;
  aktif: boolean;
  urutan: number;
}

export type PutResult =
  | { ok: true; version: number; previous: unknown }
  | { ok: false; current: StoreRecord };

export interface Storage {
  readonly kind: 'file' | 'postgres';
  /** Siapkan penyimpanan; isi data awal bila masih kosong. */
  init(): Promise<void>;
  getMeta(): Promise<Meta>;

  getStores(keys: string[]): Promise<Record<string, StoreRecord>>;
  getVersions(keys: string[]): Promise<Record<string, number>>;
  /** Simpan bila `baseVersion` cocok (atau tidak diberikan). */
  putStore(key: string, value: unknown, baseVersion: number | undefined, by: string): Promise<PutResult>;
  bumpVersion(key: string, by: string): Promise<number>;

  listUsers(): Promise<StoredUser[]>;
  findUserByEmail(email: string): Promise<StoredUser | undefined>;
  findUserById(id: string): Promise<StoredUser | undefined>;
  updateUser(user: StoredUser): Promise<void>;
  replaceUsers(users: StoredUser[]): Promise<void>;

  createSession(token: string, userId: string, expiresAt: number): Promise<void>;
  getSessionUserId(token: string): Promise<string | undefined>;
  deleteSession(token: string): Promise<void>;
  /** Hapus sesi milik pengguna yang tidak ada di daftar. */
  pruneSessions(activeUserIds: string[], keepToken?: string): Promise<void>;

  addLogs(entries: Omit<LogEntry, 'id' | 'time'>[]): Promise<void>;
  listLogs(limit: number): Promise<{ logs: LogEntry[]; total: number }>;

  exportAll(): Promise<BackupFile>;
  /** Ganti seluruh data (restore / reset). Sesi `keepToken` dipertahankan bila penggunanya masih aktif. */
  importAll(data: BackupFile, keepToken?: string): Promise<void>;

  info(): Promise<{ location: string; backups: { name: string; size: number }[]; users: number; logs: number }>;

  /* ------------- Integrasi SIM Pegawai (hanya bila tabel sdm_pegawai tersedia) ------------- */
  /** Daftar pegawai SIM Pegawai; `null` bila SIM Pegawai tidak memakai database yang sama. */
  listPegawai?(): Promise<PegawaiLite[] | null>;
  /** Tautkan/lepas akun login ke data pegawai. */
  linkPegawai?(pegawaiId: string, userId: string | null): Promise<void>;
}
