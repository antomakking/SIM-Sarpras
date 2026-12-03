/**
 * Penyimpanan data di sisi browser yang tersinkron dengan server.
 *
 * Mode "server": data diambil dari & disimpan ke server sekolah, sehingga semua
 *   komputer melihat data yang sama. Perubahan dari pengguna lain dimuat otomatis.
 * Mode "lokal": bila server tidak tersedia (mis. hanya `vite` dev / hosting statis),
 *   data disimpan di localStorage browser seperti versi sebelumnya (mode demo).
 *
 * Semua komponen yang membaca key yang sama berbagi SATU sumber data, sehingga
 * perubahan di satu halaman langsung terlihat di halaman/komponen lain.
 */
import { LOCAL_ONLY_KEYS } from './keys';
import { rebaseChanges } from './merge';

export type SyncMode = 'server' | 'local';
export type SyncStatus = 'idle' | 'saving' | 'error' | 'offline';

interface Entry {
  value: unknown;
  version: number;
  /** Nilai terakhir yang disepakati dengan server (untuk penggabungan konflik). */
  base: unknown;
  dirty: boolean;
}

const cache = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const statusListeners = new Set<() => void>();
const pushTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlight = new Map<string, Promise<void>>();

let mode: SyncMode = 'local';
let status: SyncStatus = 'idle';
let lastError: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let onUnauthorized: (() => void) | null = null;

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function emit(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}
let statusSnapshot: { status: SyncStatus; lastError: string | null } = { status: 'idle', lastError: null };
function setStatus(next: SyncStatus, error: string | null = null) {
  if (status === next && lastError === error) return;
  status = next;
  lastError = error;
  statusSnapshot = { status, lastError };
  statusListeners.forEach((fn) => fn());
}

export const getMode = () => mode;
/** Snapshot stabil (objek sama selama status tidak berubah) untuk useSyncExternalStore. */
export const getStatus = () => statusSnapshot;
export function subscribeStatus(fn: () => void) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export function subscribe(key: string, fn: () => void) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(fn);
  return () => listeners.get(key)!.delete(fn);
}

function readLocal(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}
function writeLocal(key: string, value: unknown) {
  try {
    if (value === undefined || value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Gagal menyimpan ke localStorage', err);
  }
}

/** Ambil nilai saat ini (atau `fallback` bila belum ada). */
export function getValue<T>(key: string, fallback: T): T {
  const e = cache.get(key);
  if (e) return e.value as T;
  if (mode === 'local' || LOCAL_ONLY_KEYS.has(key)) {
    const stored = readLocal(key);
    if (stored !== undefined) {
      cache.set(key, { value: stored, version: 0, base: stored, dirty: false });
      return stored as T;
    }
  }
  return fallback;
}

/** Ubah nilai sebuah key. Perubahan langsung terlihat di semua komponen. */
export function setValue<T>(key: string, next: T | ((prev: T) => T), fallback: T) {
  const prev = getValue<T>(key, fallback);
  const value = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
  if (Object.is(value, prev)) return;
  const existing = cache.get(key);
  cache.set(key, {
    value,
    version: existing?.version ?? 0,
    base: existing ? existing.base : clone(fallback),
    dirty: true,
  });
  emit(key);

  if (mode === 'local' || LOCAL_ONLY_KEYS.has(key)) {
    writeLocal(key, value);
    cache.get(key)!.dirty = false;
    return;
  }
  schedulePush(key);
}

/* ------------------------------ Komunikasi API ------------------------------ */

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: any) {
    super(message);
  }
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...rest,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(rest.headers || {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* bukan JSON */
  }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) onUnauthorized?.();
    throw new ApiError(res.status, body?.error || `Permintaan gagal (${res.status})`, body);
  }
  return body as T;
}

function schedulePush(key: string) {
  clearTimeout(pushTimers.get(key));
  setStatus('saving');
  pushTimers.set(
    key,
    setTimeout(() => {
      pushTimers.delete(key);
      void push(key);
    }, 400),
  );
}

async function push(key: string, attempt = 0): Promise<void> {
  // Jangan kirim dua permintaan bersamaan untuk key yang sama
  const running = inFlight.get(key);
  if (running) {
    await running;
    if (cache.get(key)?.dirty) return push(key, attempt);
    return;
  }
  const entry = cache.get(key);
  if (!entry || !entry.dirty) return finishIfIdle();
  const sending = entry.value;
  const job = (async () => {
    try {
      const res = await api<{ version: number; value?: unknown }>(`/api/data/${key}`, {
        method: 'PUT',
        json: { value: sending, baseVersion: entry.version },
      });
      const e = cache.get(key)!;
      e.version = res.version;
      e.base = clone(sending);
      if (res.value !== undefined && e.value === sending) {
        // Server mengembalikan versi bersih (mis. daftar pengguna tanpa kata sandi)
        e.value = res.value;
        e.base = clone(res.value);
        emit(key);
      }
      if (e.value === sending) e.dirty = false;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && attempt < 3) {
        // Ada perubahan dari pengguna lain: gabungkan lalu kirim ulang
        const e = cache.get(key)!;
        const serverValue = err.body?.value;
        e.value = rebaseChanges(e.base, e.value, serverValue);
        e.base = clone(serverValue);
        e.version = err.body?.version ?? e.version;
        e.dirty = true;
        emit(key);
        inFlight.delete(key);
        return push(key, attempt + 1);
      }
      const message = err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server. Perubahan akan dikirim ulang.';
      setStatus(err instanceof ApiError ? 'error' : 'offline', message);
      if (!(err instanceof ApiError) || err.status >= 500) {
        // Coba lagi nanti
        setTimeout(() => schedulePush(key), 5000);
      } else if (err.status === 400 || err.status === 403) {
        // Ditolak server: kembalikan ke data server terakhir agar tampilan tidak menyesatkan
        const e = cache.get(key)!;
        e.value = clone(e.base);
        e.dirty = false;
        emit(key);
      }
      throw err;
    }
  })();
  inFlight.set(key, job.then(() => undefined, () => undefined));
  try {
    await job;
  } catch {
    inFlight.delete(key);
    return;
  }
  inFlight.delete(key);
  finishIfIdle();
}

function finishIfIdle() {
  const pending = [...cache.values()].some((e) => e.dirty) || pushTimers.size > 0 || inFlight.size > 0;
  if (!pending && status !== 'idle') setStatus('idle');
}

/** Paksa kirim semua perubahan yang tertunda (dipakai sebelum logout). */
export async function flushAll() {
  for (const [key, t] of pushTimers) {
    clearTimeout(t);
    pushTimers.delete(key);
    await push(key).catch(() => undefined);
  }
  await Promise.all([...inFlight.values()]);
}

/** Muat seluruh data dari server. */
export async function loadAll(keys?: string[]) {
  const query = keys ? `?keys=${keys.join(',')}` : '';
  const res = await api<{ stores: Record<string, { value: unknown; version: number }> }>(`/api/data${query}`);
  for (const [key, s] of Object.entries(res.stores)) {
    const e = cache.get(key);
    if (e?.dirty) continue; // jangan timpa perubahan yang belum terkirim
    cache.set(key, { value: s.value, version: s.version, base: clone(s.value), dirty: false });
    emit(key);
  }
}

async function poll() {
  if (document.hidden) return;
  try {
    const { versions } = await api<{ versions: Record<string, number> }>('/api/data/versions');
    const stale = Object.entries(versions)
      .filter(([k, v]) => {
        const e = cache.get(k);
        return !e || (!e.dirty && e.version !== v);
      })
      .map(([k]) => k);
    if (stale.length) await loadAll(stale);
    if (status === 'offline') setStatus('idle');
  } catch (err) {
    if (!(err instanceof ApiError)) setStatus('offline', 'Koneksi ke server terputus. Mencoba menyambung kembali…');
  }
}

export function startPolling() {
  stopPolling();
  pollTimer = setInterval(poll, 8000);
  window.addEventListener('focus', poll);
}
export function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  window.removeEventListener('focus', poll);
}

/** Hapus seluruh data server dari memori browser (saat logout). */
export function clearServerCache() {
  for (const key of [...cache.keys()]) {
    if (!LOCAL_ONLY_KEYS.has(key)) {
      cache.delete(key);
      emit(key);
    }
  }
}

/** Deteksi apakah aplikasi berjalan bersama server SIM Sarpras. */
export async function detectMode(): Promise<SyncMode> {
  try {
    const res = await fetch('/api/health', { credentials: 'same-origin' });
    const body = res.ok ? await res.json() : null;
    mode = body?.mode === 'server' ? 'server' : 'local';
  } catch {
    mode = 'local';
  }
  return mode;
}

window.addEventListener('beforeunload', (e) => {
  if (mode === 'server' && [...cache.values()].some((x) => x.dirty)) {
    void flushAll();
    e.preventDefault();
  }
});

/**
 * Simpan sebuah key secara langsung dan tunggu hasilnya (melempar error bila
 * ditolak server). Dipakai untuk operasi penting seperti kelola pengguna.
 */
export async function commit<T>(key: string, value: T, fallback: T): Promise<void> {
  if (mode === 'local') {
    setValue(key, value, fallback);
    return;
  }
  const e = cache.get(key);
  try {
    const res = await api<{ version: number; value?: unknown }>(`/api/data/${key}`, {
      method: 'PUT',
      json: { value, baseVersion: e?.version },
    });
    const finalValue = res.value !== undefined ? res.value : value;
    cache.set(key, { value: finalValue, version: res.version, base: clone(finalValue), dirty: false });
    emit(key);
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) {
      await loadAll([key]);
      throw new ApiError(409, 'Data baru saja diubah pengguna lain dan telah dimuat ulang. Silakan ulangi.');
    }
    throw err;
  }
}
