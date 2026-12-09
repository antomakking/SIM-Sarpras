import { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, ChevronDown, ChevronUp, Save } from 'lucide-react';
import { Button } from './ui/button';
import { isPriceMissing } from '../lib/assetUtils';
import { getCurrentUser } from '../store/auth';

const rupiah = (n: number) => 'Rp ' + (n || 0).toLocaleString('id-ID');

/**
 * Daftar barang yang nilai satuannya belum diisi (khusus Bendahara/Admin).
 * Tetap tampil di Inventaris sampai semua barang memiliki nilai.
 */
export default function PriceFillPanel({ assets, setAssets, defaultOpen }: { assets: any[]; setAssets: (next: any[]) => void; defaultOpen?: boolean }) {
  const missing = useMemo(() => assets.filter(isPriceMissing), [assets]);
  const [open, setOpen] = useState(!!defaultOpen);
  const [draft, setDraft] = useState<Record<string, { price: string; free: boolean }>>({});
  const [saved, setSaved] = useState(0);

  if (!missing.length) {
    return saved ? (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-900 p-4 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2 print:hidden">
        <CheckCircle2 className="w-5 h-5" /> Semua barang sudah memiliki nilai satuan. Terima kasih.
      </div>
    ) : null;
  }

  const save = (ids: string[]) => {
    const by = getCurrentUser()?.name || 'Bendahara';
    const at = new Date().toISOString();
    let n = 0;
    const next = assets.map((a) => {
      if (!ids.includes(a.id)) return a;
      const d = draft[a.id];
      const price = parseInt(String(d?.price || '').replace(/\D/g, '')) || 0;
      if (!d || (!d.free && price <= 0)) return a;
      n++;
      return { ...a, price: d.free ? 0 : price, priceStatus: 'OK', priceSetBy: by, priceSetAt: at, ...(d.free ? { priceNote: 'Tanpa nilai / hibah' } : {}) };
    });
    if (!n) return alert('Isi nilai satuan (lebih dari 0) atau centang "Tanpa nilai" terlebih dahulu.');
    setAssets(next);
    setSaved((s) => s + n);
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !ids.includes(k))));
  };

  const ready = missing.filter((a) => draft[a.id] && (draft[a.id].free || parseInt(draft[a.id].price.replace(/\D/g, '')) > 0)).map((a) => a.id);

  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-900 print:hidden">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between gap-3 p-4 text-left">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-rose-900 dark:text-rose-200">{missing.length} barang belum memiliki nilai satuan</p>
            <p className="text-xs text-rose-700/80 dark:text-rose-300/80">Barang dicatat oleh petugas tanpa harga. Isi nilai satuan sesuai bukti pembelian/hibah; pengingat ini tetap muncul sampai semua terisi.</p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {open ? 'Tutup' : 'Isi Sekarang'} {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2">
          {missing.map((a) => {
            const d = draft[a.id] || { price: '', free: false };
            const set = (p: Partial<typeof d>) => setDraft((all) => ({ ...all, [a.id]: { ...d, ...p } }));
            const qty = Number(a.quantity) || 1;
            const price = parseInt(d.price.replace(/\D/g, '')) || 0;
            return (
              <div key={a.id} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 grid gap-3 md:grid-cols-[1fr_auto] items-center">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">{a.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{a.assetCode}</p>
                  <p className="text-[11px] text-slate-500">
                    {qty} unit · {a.location || '-'} · {a.fundingSource || '-'}
                    {a.purchaseDate ? ` · ${new Date(a.purchaseDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                  </p>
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
          {ready.length > 1 && (
            <div className="flex justify-end">
              <Button type="button" onClick={() => save(ready)} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Save className="w-4 h-4 mr-1.5" /> Simpan {ready.length} Nilai Sekaligus
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
