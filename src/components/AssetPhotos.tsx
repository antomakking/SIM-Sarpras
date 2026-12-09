import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, ImageOff, Loader2, X, ChevronLeft, ChevronRight, ExternalLink, CloudUpload } from 'lucide-react';
import type { AssetPhoto } from '../lib/assetUtils';
import { MAX_PHOTOS, driveReady, photoSrc, photoThumb, uploadAssetPhoto } from '../lib/photos';
import { getMode } from '../store/sync';

/** Gambar kecil dengan penanda memuat dan pengganti bila gagal. */
export function PhotoThumb({ photo, className = '', alt = 'Foto barang' }: { photo: AssetPhoto; className?: string; alt?: string }) {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  return (
    <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
      {state !== 'error' && (
        <img
          src={photoThumb(photo)}
          alt={alt}
          loading="lazy"
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
          className={`w-full h-full object-cover transition-opacity ${state === 'ok' ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {state === 'loading' && <Loader2 className="absolute inset-0 m-auto w-4 h-4 animate-spin text-slate-400" />}
      {state === 'error' && <ImageOff className="absolute inset-0 m-auto w-4 h-4 text-slate-400" />}
    </div>
  );
}

/** Tampilan foto ukuran penuh dengan navigasi. */
export function PhotoLightbox({ photos, start = 0, title, onClose }: { photos: AssetPhoto[]; start?: number; title?: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [loading, setLoading] = useState(true);
  const p = photos[i];
  useEffect(() => setLoading(true), [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % photos.length);
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photos.length, onClose]);
  if (!p) return null;
  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/90 flex flex-col items-center-safe justify-center p-4 print:hidden" onClick={onClose}>
      <div className="w-full max-w-4xl flex items-center justify-between text-white mb-3" onClick={(e) => e.stopPropagation()}>
        <div className="text-sm">
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-slate-300">
            Foto {i + 1} dari {photos.length}
            {p.uploadedBy ? ` · ${p.uploadedBy}` : ''}
            {p.uploadedAt ? ` · ${new Date(p.uploadedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {p.fileId && (
            <a href={`https://drive.google.com/file/d/${p.fileId}/view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg">
              <ExternalLink className="w-3.5 h-3.5" /> Buka di Drive
            </a>
          )}
          <button type="button" onClick={onClose} className="p-2 rounded-lg bg-white/10 hover:bg-white/20" aria-label="Tutup">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="relative w-full max-w-4xl flex-1 max-h-[80vh] flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {loading && <Loader2 className="absolute w-8 h-8 animate-spin text-white/70" />}
        <img src={photoSrc(p)} alt={title || 'Foto barang'} onLoad={() => setLoading(false)} onError={() => setLoading(false)} className="max-w-full max-h-[80vh] object-contain rounded-xl shadow-2xl" />
        {photos.length > 1 && (
          <>
            <button type="button" onClick={() => setI((i - 1 + photos.length) % photos.length)} className="absolute left-2 p-2 rounded-full bg-black/50 text-white hover:bg-black/70" aria-label="Sebelumnya">
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button type="button" onClick={() => setI((i + 1) % photos.length)} className="absolute right-2 p-2 rounded-full bg-black/50 text-white hover:bg-black/70" aria-label="Berikutnya">
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Deretan foto kecil yang bisa diklik untuk diperbesar. */
export function PhotoStrip({ photos, title, size = 'md' }: { photos?: AssetPhoto[]; title?: string; size?: 'sm' | 'md' | 'lg' }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos?.length) return null;
  const dim = size === 'sm' ? 'w-10 h-10 rounded-lg' : size === 'lg' ? 'w-28 h-28 rounded-xl' : 'w-16 h-16 rounded-lg';
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <button key={p.id} type="button" onClick={() => setOpen(i)} className="focus:outline-none focus:ring-2 focus:ring-emerald-500 rounded-lg" title="Perbesar foto">
            <PhotoThumb photo={p} className={`${dim} border border-slate-200 dark:border-slate-700`} />
          </button>
        ))}
      </div>
      {open !== null && <PhotoLightbox photos={photos} start={open} title={title} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Isian foto pada formulir inventaris: ambil dari kamera atau pilih file, lalu disimpan ke Google Drive sekolah. */
export function PhotoEditor({ photos, onChange, asset }: { photos?: AssetPhoto[]; onChange: (next: AssetPhoto[]) => void; asset: { assetCode?: string; name?: string } }) {
  const list = photos || [];
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState<boolean | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(list);
  latest.current = list;

  useEffect(() => {
    let alive = true;
    driveReady().then((ok) => alive && setReady(ok));
    return () => {
      alive = false;
    };
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    const room = MAX_PHOTOS - latest.current.length - busy;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (picked.length < files.length) setError(`Maksimal ${MAX_PHOTOS} foto per barang.`);
    for (const f of picked) {
      setBusy((b) => b + 1);
      try {
        const photo = await uploadAssetPhoto(f, asset);
        onChange([...latest.current, photo]);
      } catch (e) {
        setError((e as Error).message || 'Foto gagal diunggah.');
      } finally {
        setBusy((b) => b - 1);
      }
    }
  };

  const remove = (id: string) => onChange(list.filter((p) => p.id !== id));
  const server = getMode() === 'server';
  const full = list.length + busy >= MAX_PHOTOS;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium">Foto Barang (maks. {MAX_PHOTOS})</label>
        {server && ready && (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            <CloudUpload className="w-3.5 h-3.5" /> Tersimpan di Google Drive sekolah
          </span>
        )}
      </div>

      {ready === false ? (
        <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300 p-3">
          Penyimpanan foto ke Google Drive belum diaktifkan. Minta pengelola sistem mengatur menu Pengaturan Sistem → Penyimpanan Foto.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {list.map((p, i) => (
            <div key={p.id} className="relative group">
              <button type="button" onClick={() => setOpen(i)} title="Perbesar foto">
                <PhotoThumb photo={p} className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700" />
              </button>
              <button
                type="button"
                onClick={() => remove(p.id)}
                className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                aria-label="Hapus foto"
                title="Hapus foto"
              >
                <X className="w-3 h-3" />
              </button>
              {i === 0 && <span className="absolute bottom-1 left-1 text-[9px] font-bold bg-black/60 text-white px-1.5 py-0.5 rounded">UTAMA</span>}
            </div>
          ))}
          {Array.from({ length: busy }).map((_, i) => (
            <div key={`up-${i}`} className="w-20 h-20 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 flex flex-col items-center justify-center text-[10px] text-emerald-700 gap-1">
              <Loader2 className="w-4 h-4 animate-spin" /> Mengunggah…
            </div>
          ))}
          {!full && ready !== null && (
            <>
              <button type="button" onClick={() => camRef.current?.click()} className="w-20 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 flex flex-col items-center justify-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                <Camera className="w-5 h-5" /> Ambil Foto
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className="w-20 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 flex flex-col items-center justify-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                <ImagePlus className="w-5 h-5" /> Pilih File
              </button>
            </>
          )}
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ''; }} />
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ''; }} />
      {error && <p className="text-xs text-rose-600">{error}</p>}
      <p className="text-[11px] text-slate-400">Foto otomatis diperkecil sebelum dikirim. Foto pertama menjadi foto utama barang.</p>
      {open !== null && <PhotoLightbox photos={list} start={open} title={asset.name} onClose={() => setOpen(null)} />}
    </div>
  );
}
