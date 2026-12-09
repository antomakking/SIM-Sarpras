import { api, getMode } from '../store/sync';
import { getCurrentUser } from '../store/auth';
import type { AssetPhoto } from './assetUtils';

export const MAX_PHOTOS = 4;

/** Perkecil foto di perangkat sebelum diunggah agar hemat kuota dan cepat dikirim. */
export async function resizeImage(file: Blob, maxDim: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File bukan gambar yang dapat dibaca.'));
      el.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

let statusCache: Promise<boolean> | null = null;
/** Apakah penyimpanan Google Drive sudah diatur di server. Mode demo: foto disimpan di browser. */
export function driveReady(): Promise<boolean> {
  if (getMode() !== 'server') return Promise.resolve(true);
  statusCache ??= api<{ configured: boolean }>('/api/photos/status')
    .then((r) => !!r.configured)
    .catch(() => {
      statusCache = null;
      return false;
    });
  return statusCache;
}

/** Unggah satu foto barang. Server: ke Google Drive sekolah (ukuran penuh + versi kecil). Demo: disimpan di data. */
export async function uploadAssetPhoto(file: File, asset: { assetCode?: string; name?: string }): Promise<AssetPhoto> {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error('Pilih file foto (JPG, PNG, atau WEBP).');
  }
  const id = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const uploadedAt = new Date().toISOString();
  const uploadedBy = getCurrentUser()?.name;

  if (getMode() !== 'server') {
    const [dataUrl, thumbUrl] = await Promise.all([resizeImage(file, 900, 0.75), resizeImage(file, 240, 0.7)]);
    return { id, dataUrl, thumbUrl, uploadedAt, uploadedBy };
  }

  const [full, thumb] = await Promise.all([resizeImage(file, 1600, 0.82), resizeImage(file, 320, 0.72)]);
  const meta = { assetCode: asset.assetCode || '', assetName: asset.name || '', mime: 'image/jpeg' };
  const big = await api<{ fileId: string }>('/api/photos', { method: 'POST', json: { ...meta, data: base64Of(full) } });
  let thumbId: string | undefined;
  try {
    thumbId = (await api<{ fileId: string }>('/api/photos', { method: 'POST', json: { ...meta, kind: 'thumb', data: base64Of(thumb) } })).fileId;
  } catch {
    thumbId = undefined; // versi kecil gagal: tampilkan foto penuh saja
  }
  return { id, fileId: big.fileId, thumbId, uploadedAt, uploadedBy };
}

/** Pindahkan file foto ke Sampah Drive (tidak dihapus permanen). Kegagalan diabaikan. */
export async function trashAssetPhoto(photo: AssetPhoto) {
  if (getMode() !== 'server') return;
  for (const fid of [photo.fileId, photo.thumbId]) {
    if (fid) await api(`/api/photos/${fid}`, { method: 'DELETE' }).catch(() => undefined);
  }
}

export const photoSrc = (p: AssetPhoto) => (p.fileId ? `/api/photos/${p.fileId}` : p.dataUrl || '');
export const photoThumb = (p: AssetPhoto) =>
  p.thumbId ? `/api/photos/${p.thumbId}` : p.fileId ? `/api/photos/${p.fileId}` : p.thumbUrl || p.dataUrl || '';
