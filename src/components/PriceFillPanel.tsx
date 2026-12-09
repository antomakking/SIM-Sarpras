import { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, ChevronDown, ChevronUp, Save, ImageOff } from 'lucide-react';
import { PhotoLightbox, PhotoThumb } from './AssetPhotos';
import { Button } from './ui/button';
import { isPriceMissing, FUNDING_SOURCES } from '../lib/assetUtils';
import { getCurrentUser } from '../store/auth';

type Draft = { price: string; free: boolean; funding: string; date: string; lender: string };
const num = (v: string) => parseInt(String(v || '').replace(/\D/g, '')) || 0;

const rupiah = (n: number) => 'Rp ' + (n || 0).toLocaleString('id-ID');

/**
 * Daftar barang yang nilai satuannya belum diisi (khusus Bendahara/Admin).
 * Tetap tampil di Inventaris sampai semua barang memiliki nilai.
 */
export default function PriceFillPanel({ assets, setAssets, defaultOpen }: { assets: any[]; setAssets: (next: any[]) => void; defaultOpen?: boolean }) {
  const missing = useMemo(() => assets.filter(isPriceMissing), [assets]);
  const [open, setOpen] = useState(!!defaultOpen);
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const [saved, setSaved] = useState(0);
  const [viewing, setViewing] = useState<any | null>(null);

  const draftOf = (a: any): Draft =>
    draft[a.id] || { price: '', free: false, funding: a.fundingSource || '', date: a.purchaseDate || '', lender: a.lenderName || '' };
  const isReady = (d: Draft) => (d.free || num(d.price) > 0) && !!d.funding && !!d.date && (d.funding !== 'Pinjam' || !!d.lender.trim());

  if (!missing.length) {
    return saved ? (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-900 p-4 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2 print:hidden">
        <CheckCircle2 className="w-5 h-5" /> Semua barang sudah dilengkapi nilai, sumber anggaran, dan tanggal pengadaan. Terima kasih.
      </div>
    ) : null;
  }

  const save = (ids: string[]) => {
    const by = getCurrentUser()?.name || 'Bendahara';
    const at = new Date().toISOString();
    let n = 0;
    const next = assets.map((a) => {
      if (!ids.includes(a.id)) return a;
      const d = draftOf(a);
      if (!isReady(d)) return a;
      n++;
      return {
        ...a,
        price: d.free ? 0 : num(d.price),
        fundingSource: d.funding,
        purchaseDate: d.date,
        ...(d.funding === 'Pinjam' ? { lenderName: d.lender.trim() } : {}),
        priceStatus: 'OK',
        priceSetBy: by,
        priceSetAt: at,
        ...(d.free ? { priceNote: 'Tanpa nilai / hibah' } : {}),
      };
    });
    if (!n) return alert('Lengkapi nilai satuan (atau centang "Tanpa nilai"), sumber anggaran, dan tanggal pengadaan terlebih dahulu.');
    setAssets(next);
    setSaved((s) => s + n);
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !ids.includes(k))));
  };

  const ready = missing.filter((a) => isReady(draftOf(a))).map((a) => a.id);

  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-900 print:hidden">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between gap-3 p-4 text-left">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-rose-900 dark:text-rose-200">{missing.length} barang belum dilengkapi data keuangannya</p>
            <p className="text-xs text-rose-700/80 dark:text-rose-300/80">Isi nilai satuan, sumber anggaran, dan tanggal pengadaan sesuai bukti pembelian/hibah. Pengingat ini tetap muncul sampai semua terisi.</p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {open ? 'Tutup' : 'Isi Sekarang'} {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2">
          {missing.map((a) => {
            const d = draftOf(a);
            const set = (p: Partial<Draft>) => setDraft((all) => ({ ...all, [a.id]: { ...d, ...p } }));
            const qty = Number(a.quantity) || 1;
            const price = num(d.price);
            return (
              <div key={a.id} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-start gap-3">
                  {a.photos?.length ? (
                    <button type="button" onClick={() => setViewing(a)} className="relative shrink-0" title="Lihat foto barang">
                      <PhotoThumb photo={a.photos[0]} className="w-16 h-16 rounded-lg border border-slate-200 dark:border-slate-700" />
                      {a.photos.length > 1 && <span className="absolute bottom-0.5 right-0.5 text-[9px] font-bold bg-black/60 text-white rounded px-1">+{a.photos.length - 1}</span>}
                    </button>
                  ) : (
                    <div className="w-16 h-16 shrink-0 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-[9px] text-slate-400 text-center leading-tight">
                      <ImageOff className="w-4 h-4 mb-0.5" /> Belum ada foto
                    </div>
                  )}
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">{a.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{a.assetCode}</p>
                  <p className="text-[11px] text-slate-500">
                    {qty} unit · {a.location || '-'}
                  </p>
                </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Rp</span>
                    <input
                      inputMode="numeric"
                      disabled={d.free}
                      value={d.price ? Number(d.price.replace(/\D/g, '')).toLocaleString('id-ID') : ''}
                      onChange={(e) => set({ price: e.target.value.replace(/\D/g, '') })}
                      placeholder="Nilai per unit"
                      className="h-9 w-40 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                  <select
                    value={d.funding}
                    onChange={(e) => set({ funding: e.target.value })}
                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    aria-label="Sumber anggaran"
                  >
                    <option value="">Sumber anggaran…</option>
                    {FUNDING_SOURCES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <input
                    type="date"
                    value={d.date}
                    onChange={(e) => set({ date: e.target.value })}
                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    aria-label="Tanggal pengadaan"
                    title="Tanggal pengadaan"
                  />
                  {d.funding === 'Pinjam' && (
                    <input
                      value={d.lender}
                      onChange={(e) => set({ lender: e.target.value })}
                      placeholder="Pemberi pinjaman"
                      className="h-9 w-40 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={d.free} onChange={(e) => set({ free: e.target.checked })} /> Tanpa nilai
                  </label>
                  <Button type="button" size="sm" onClick={() => save([a.id])} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    <Save className="w-3.5 h-3.5 mr-1" /> Simpan
                  </Button>
                  {qty > 1 && price > 0 && <span className="w-full text-[11px] text-slate-500">Total {qty} unit: {rupiah(price * qty)}</span>}
                </div>
              </div>
            );
          })}
          {viewing && <PhotoLightbox photos={viewing.photos} title={`${viewing.assetCode} · ${viewing.name}`} onClose={() => setViewing(null)} />}
          {ready.length > 1 && (
            <div className="flex justify-end">
              <Button type="button" onClick={() => save(ready)} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Save className="w-4 h-4 mr-1.5" /> Simpan {ready.length} Barang Sekaligus
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
