/**
 * Penyimpanan foto barang di Google Drive sekolah.
 *
 * Server tidak memegang kunci Google: unggahan diteruskan ke Google Apps Script
 * yang dipasang di akun Drive sekolah (lihat docs/google-drive/Code.gs).
 * Diatur lewat variabel lingkungan:
 *   DRIVE_UPLOAD_URL   – URL Web App Apps Script (…/exec)
 *   DRIVE_UPLOAD_TOKEN – token rahasia yang dibuat oleh fungsi setup() di Apps Script
 */

const TIMEOUT_MS = 30_000;

export const driveConfigured = () => !!(process.env.DRIVE_UPLOAD_URL && process.env.DRIVE_UPLOAD_TOKEN);

export class DriveError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!driveConfigured()) throw new DriveError('Penyimpanan foto Google Drive belum diatur oleh pengelola sistem.', 503);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(process.env.DRIVE_UPLOAD_URL!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, action, token: process.env.DRIVE_UPLOAD_TOKEN }),
      redirect: 'follow',
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body: { ok?: boolean; error?: string } & T;
    try {
      body = JSON.parse(text);
    } catch {
      throw new DriveError('Google Drive tidak memberi jawaban yang dikenali. Periksa pemasangan Apps Script (akses "Siapa saja").');
    }
    if (!body.ok) throw new DriveError(`Google Drive menolak permintaan: ${body.error || 'tidak diketahui'}`);
    return body;
  } catch (e) {
    if (e instanceof DriveError) throw e;
    if ((e as Error).name === 'AbortError') throw new DriveError('Google Drive tidak merespons. Coba lagi beberapa saat.', 504);
    throw new DriveError('Tidak dapat terhubung ke Google Drive.');
  } finally {
    clearTimeout(timer);
  }
}

export const drivePing = () => call<{ folderId: string; folderUrl: string; folderName: string }>('ping');

export const driveUpload = (p: { folder: string; name: string; mime: string; data: string; description: string }) =>
  call<{ id: string; url: string }>('upload', p);

export const driveGet = (id: string) => call<{ mime: string; data: string }>('get', { id });

export const driveTrash = (id: string) => call<Record<string, never>>('trash', { id });

/** ID file Google Drive: huruf, angka, '-' dan '_'. */
export const isDriveId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{10,100}$/.test(id);

/* Cache kecil di memori agar foto yang sama tidak diambil berulang dari Drive. */
const cache = new Map<string, { mime: string; buf: Buffer }>();
const CACHE_MAX_BYTES = 40 * 1024 * 1024;
let cacheBytes = 0;

export async function drivePhoto(id: string) {
  const hit = cache.get(id);
  if (hit) {
    cache.delete(id);
    cache.set(id, hit);
    return hit;
  }
  const { mime, data } = await driveGet(id);
  const item = { mime: /^image\//.test(mime) ? mime : 'image/jpeg', buf: Buffer.from(data, 'base64') };
  cache.set(id, item);
  cacheBytes += item.buf.length;
  for (const [k, v] of cache) {
    if (cacheBytes <= CACHE_MAX_BYTES) break;
    cache.delete(k);
    cacheBytes -= v.buf.length;
  }
  return item;
}
