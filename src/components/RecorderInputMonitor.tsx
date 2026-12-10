import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, PackagePlus, ShieldCheck, ShieldAlert, BadgeDollarSign, CircleDollarSign, ArrowRight } from 'lucide-react';
import { Card } from './ui/card';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { isPriceMissing } from '../lib/assetUtils';
import { can } from '../store/permissions';
import { useCurrentRole } from '../hooks/useCurrentRole';

interface Review {
  id: string;
  key: string;
  itemId: string;
  target: string;
  action: string;
  by: string;
  at: string;
  status: 'PERLU_DIPERIKSA' | 'SUDAH_DIPERIKSA';
  checkedBy?: string;
  checkedAt?: string;
}

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
/** Tanggal + jam:menit:detik (WITA), mis. 9 Des 2026 · 14.32.07 WITA */
const fmtDateTime = (iso?: string) => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  const tgl = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' });
  const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Makassar' });
  return `${tgl} · ${jam} WITA`;
};
const rupiah = (n: number) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

type Filter = 'SEMUA' | 'BELUM_SETUJU' | 'BELUM_HARGA';

/**
 * Pemantauan Kepala Sekolah: barang yang diinput Petugas Pencatat Aset,
 * status persetujuan Waka Sarpras, dan status pemberian nilai oleh Bendahara.
 */
export default function RecorderInputMonitor() {
  const [assets] = useLocalStorage<any[]>('iq-assets', []);
  const [reviews] = useLocalStorage<Review[]>('iq-reviews', []);
  const canReview = can(useCurrentRole(), 'review.input');
  const [filter, setFilter] = useState<Filter>(canReview ? 'BELUM_SETUJU' : 'SEMUA');

  const rows = useMemo(() => {
    const byItem = new Map<string, Review[]>();
    for (const r of reviews || []) {
      if (r.key !== 'iq-assets' || !r.itemId) continue;
      if (!byItem.has(r.itemId)) byItem.set(r.itemId, []);
      byItem.get(r.itemId)!.push(r);
    }
    const out: { asset: any; inputBy: string; inputAt: string; approved: boolean; approvedBy?: string; approvedAt?: string; pendingCount: number }[] = [];
    for (const a of assets || []) {
      const list = byItem.get(String(a.id));
      if (!list?.length) continue;
      const added = list.find((r) => r.action === 'Tambah') || list[list.length - 1];
      const pending = list.filter((r) => r.status === 'PERLU_DIPERIKSA');
      const lastChecked = list.filter((r) => r.status === 'SUDAH_DIPERIKSA').sort((x, y) => String(y.checkedAt).localeCompare(String(x.checkedAt)))[0];
      out.push({
        asset: a,
        inputBy: added.by,
        inputAt: added.at,
        approved: pending.length === 0,
        approvedBy: lastChecked?.checkedBy,
        approvedAt: lastChecked?.checkedAt,
        pendingCount: pending.length,
      });
    }
    return out.sort((x, y) => String(y.inputAt).localeCompare(String(x.inputAt)));
  }, [assets, reviews]);

  const allAssets = assets || [];
  const pricedAll = allAssets.filter((a) => !isPriceMissing(a)).length;
  const stats = {
    total: rows.length,
    approved: rows.filter((r) => r.approved).length,
    notApproved: rows.filter((r) => !r.approved).length,
    priced: pricedAll,
    notPriced: allAssets.length - pricedAll,
  };

  const shown = rows.filter((r) =>
    filter === 'BELUM_SETUJU' ? !r.approved : filter === 'BELUM_HARGA' ? isPriceMissing(r.asset) : true,
  );
  const [limit, setLimit] = useState(8);

  const Stat = ({ icon: Icon, label, value, tone, hint }: { icon: any; label: string; value: number; tone: string; hint: string }) => (
    <div className={`rounded-xl border p-3 ${tone}`}>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide opacity-80">
        <Icon className="w-4 h-4" /> {label}
      </div>
      <p className="text-2xl font-black mt-1">{value}</p>
      <p className="text-[11px] opacity-70">{hint}</p>
    </div>
  );

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-600" /> Pemantauan Input Barang
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Barang yang diinput Petugas Pencatat Aset, persetujuan Waka Sarpras, dan pemberian nilai oleh Bendahara.
          </p>
        </div>
        {canReview && <div className="flex gap-2 text-xs">
          <Link to="/reviews" className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">
            Verifikasi Input <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>}
      </div>

      {canReview && stats.notApproved > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            <b>{stats.notApproved} barang</b> dari Petugas Pencatat Aset menunggu validasi Anda.
          </p>
          <Link to="/reviews" className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold px-3 py-2">
            Validasi Sekarang <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat icon={PackagePlus} label="Diinput pencatat" value={stats.total} tone="border-slate-200 bg-slate-50 text-slate-800 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100" hint="barang induk" />
        <Stat icon={ShieldCheck} label="Disetujui Waka" value={stats.approved} tone="border-emerald-200 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-200" hint="sudah diperiksa" />
        <Stat icon={ShieldAlert} label="Belum disetujui" value={stats.notApproved} tone="border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:border-amber-900 dark:text-amber-200" hint="menunggu Waka Sarpras" />
        <Stat icon={BadgeDollarSign} label="Sudah diberi harga" value={stats.priced} tone="border-sky-200 bg-sky-50 text-sky-900 dark:bg-sky-950/30 dark:border-sky-900 dark:text-sky-200" hint={`dari ${allAssets.length} barang`} />
        <Stat icon={CircleDollarSign} label="Belum diberi harga" value={stats.notPriced} tone="border-rose-200 bg-rose-50 text-rose-900 dark:bg-rose-950/30 dark:border-rose-900 dark:text-rose-200" hint="menunggu Bendahara" />
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ['SEMUA', `Semua (${rows.length})`],
          ['BELUM_SETUJU', `Belum disetujui Waka (${stats.notApproved})`],
          ['BELUM_HARGA', `Belum diberi harga (${rows.filter((r) => isPriceMissing(r.asset)).length})`],
        ] as [Filter, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`text-xs px-3 py-1.5 rounded-full border ${filter === k ? 'bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900' : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">
          {rows.length === 0 ? 'Belum ada barang yang diinput oleh Petugas Pencatat Aset.' : 'Tidak ada barang pada kelompok ini.'}
        </p>
      ) : (
        <div>
          <div className="sm:hidden space-y-2">
            {shown.slice(0, limit).map(({ asset, inputBy, inputAt, approved, approvedBy, approvedAt }) => (
              <div key={asset.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <p className="font-semibold text-sm text-slate-800 dark:text-slate-100">{asset.name}</p>
                <p className="text-[11px] font-mono text-slate-500">{asset.assetCode} · {asset.quantity || 1} unit · {asset.location || '-'}</p>
                <p className="text-[11px] text-slate-500">Diinput {inputBy} · {fmtDateTime(inputAt)}</p>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  {approved ? (
                    <span className="rounded bg-emerald-50 border border-emerald-200 text-emerald-800 px-1.5 py-0.5">✓ Disetujui{approvedBy ? ` ${approvedBy}` : ''} · {fmtDateTime(approvedAt)}</span>
                  ) : (
                    <span className="rounded bg-amber-50 border border-amber-200 text-amber-800 px-1.5 py-0.5">Menunggu Waka Sarpras</span>
                  )}
                  {isPriceMissing(asset) ? (
                    <span className="rounded bg-rose-50 border border-rose-200 text-rose-700 px-1.5 py-0.5">Belum diberi harga</span>
                  ) : (
                    <span className="rounded bg-sky-50 border border-sky-200 text-sky-800 px-1.5 py-0.5">{asset.priceNote ? 'Tanpa nilai' : rupiah(asset.price)}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <table className="hidden sm:table w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 px-1">Barang</th>
                <th className="py-2 px-1">Diinput oleh</th>
                <th className="py-2 px-1">Persetujuan Waka Sarpras</th>
                <th className="py-2 px-1 text-right">Nilai & Anggaran (Bendahara)</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map(({ asset, inputBy, inputAt, approved, approvedBy, approvedAt, pendingCount }) => {
                const noPrice = isPriceMissing(asset);
                return (
                  <tr key={asset.id} className="border-b border-slate-100 dark:border-slate-800/70 align-top">
                    <td className="py-2.5 px-1">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">{asset.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">{asset.assetCode} · {asset.quantity || 1} unit · {asset.location || '-'}</p>
                    </td>
                    <td className="py-2.5 px-1 text-xs text-slate-600 dark:text-slate-300">
                      {inputBy}
                      <br />
                      <span className="text-slate-400">{fmtDateTime(inputAt)}</span>
                    </td>
                    <td className="py-2.5 px-1 text-xs">
                      {approved ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          ✓ Disetujui{approvedBy ? ` · ${approvedBy}` : ''}
                          <br />
                          <span className="font-normal text-slate-400">{fmtDateTime(approvedAt)}</span>
                        </span>
                      ) : (
                        <span className="inline-block rounded bg-amber-50 border border-amber-200 text-amber-800 px-1.5 py-0.5 font-semibold dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300">
                          Menunggu{pendingCount > 1 ? ` (${pendingCount} perubahan)` : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-1 text-xs text-right">
                      {noPrice ? (
                        <span className="inline-block rounded bg-rose-50 border border-rose-200 text-rose-700 px-1.5 py-0.5 font-semibold dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300">Belum diberi harga</span>
                      ) : (
                        <span className="text-slate-700 dark:text-slate-200 font-semibold">
                          {asset.priceNote ? 'Tanpa nilai' : rupiah(asset.price)}
                          <br />
                          <span className="font-normal text-slate-500">{asset.fundingSource || '-'} · {fmtDate(asset.purchaseDate)}</span>
                          {asset.priceSetBy && (
                            <>
                              <br />
                              <span className="font-normal text-slate-400">{asset.priceSetBy} · {fmtDateTime(asset.priceSetAt)}</span>
                            </>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length > limit && (
            <button type="button" onClick={() => setLimit(limit + 20)} className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">
              Tampilkan lebih banyak ({shown.length - limit} lagi)
            </button>
          )}
        </div>
      )}
    </Card>
  );
}
