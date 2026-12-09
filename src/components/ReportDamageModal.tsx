import { useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { initialAssets, initialMaintenanceRecords, type MaintenanceRecord } from '../store/data';
import { getCurrentUser } from '../store/auth';
import { ensureAssetUnits } from '../lib/assetUtils';
import { localIsoDate } from '../lib/utils';

const selectCls =
  'w-full h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm text-slate-800 dark:text-slate-100';

/**
 * Formulir "Laporkan Kerusakan" untuk semua pengguna (guru, staf, dll.).
 * Laporan masuk ke antrean perbaikan dan ditindaklanjuti Waka Sarpras / Kepala Lab.
 */
export default function ReportDamageModal({ presetAssetId, presetUnitCode, onClose }: { presetAssetId?: string; presetUnitCode?: string; onClose: () => void }) {
  const [assets] = useLocalStorage<any[]>('iq-assets', initialAssets);
  const [maintenances, setMaintenances] = useLocalStorage<MaintenanceRecord[]>('iq-maintenances', initialMaintenanceRecords as any);
  const [q, setQ] = useState('');
  const [assetId, setAssetId] = useState(presetAssetId || '');
  const [unitCode, setUnitCode] = useState(presetUnitCode || '');
  const [level, setLevel] = useState<'RUSAK_RINGAN' | 'RUSAK_BERAT'>('RUSAK_RINGAN');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const options = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (assets || [])
      .filter((a) => !t || [a.name, a.assetCode, a.location].some((v) => String(v || '').toLowerCase().includes(t)))
      .slice(0, 200);
  }, [assets, q]);
  const asset = (assets || []).find((a) => String(a.id) === String(assetId));
  const units = asset ? ensureAssetUnits(asset) : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!asset) return setError('Pilih barang yang rusak.');
    if (!title.trim()) return setError('Tuliskan kerusakannya secara singkat.');
    const me = getCurrentUser();
    const now = new Date();
    const stamp = `${localIsoDate(now)} ${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    const ticket = `LAP-${localIsoDate(now).replace(/-/g, '').slice(2)}-${String(now.getTime()).slice(-4)}`;
    const unit = units.find((u) => u.unitCode === unitCode);
    const report: MaintenanceRecord = {
      id: `lap-${now.getTime()}`,
      ticketNumber: ticket,
      assetId: asset.id,
      assetCode: asset.assetCode,
      assetName: asset.name,
      unitCode: unitCode || undefined,
      location: unit?.location || asset.location,
      type: 'PERBAIKAN',
      title: title.trim(),
      serviceDate: localIsoDate(now),
      status: 'DILAPORKAN',
      previousCondition: (unit?.condition || asset.condition || 'BAIK') as any,
      resultCondition: level,
      damageLevel: level,
      cost: 0,
      technician: '',
      notes: detail.trim(),
      reportedBy: me?.name || 'Pengguna',
      reportedAt: stamp,
      documentedBy: me?.name || 'Pengguna',
      createdAt: stamp,
    } as MaintenanceRecord;
    setMaintenances([report, ...(maintenances || [])]);
    setDone(ticket);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start sm:items-center-safe justify-center z-50 p-3 sm:p-4 overflow-y-auto print:hidden">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg my-6 border border-slate-100 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-rose-600" /> Laporkan Barang Rusak</h3>
            <p className="text-xs text-slate-500 mt-1">Laporan diteruskan ke Waka Sarpras / Kepala Lab untuk diperiksa dan diperbaiki.</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Tutup"><X className="w-5 h-5" /></Button>
        </div>

        {done ? (
          <div className="p-5 space-y-3">
            <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              Terima kasih, laporan <b>{done}</b> sudah terkirim. Perkembangannya bisa dipantau di menu <b>Pemeliharaan → Antrean Perbaikan Kerusakan</b>.
            </p>
            <div className="flex justify-end"><Button onClick={onClose}>Selesai</Button></div>
          </div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-4">
            {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{error}</p>}
            {!presetAssetId && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="rd-cari">Cari barang</label>
                <Input id="rd-cari" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama, kode, atau ruangan" />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="rd-aset">Barang yang rusak *</label>
              <select id="rd-aset" className={selectCls} value={assetId} onChange={(e) => { setAssetId(e.target.value); setUnitCode(''); }} required disabled={!!presetAssetId}>
                <option value="">-- Pilih barang --</option>
                {(presetAssetId && asset ? [asset] : options).map((a) => (
                  <option key={a.id} value={a.id}>{a.name} — {a.assetCode} ({a.location})</option>
                ))}
              </select>
            </div>
            {units.length > 1 && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="rd-unit">Unit (lihat kode pada label barang)</label>
                <select id="rd-unit" className={selectCls} value={unitCode} onChange={(e) => setUnitCode(e.target.value)}>
                  <option value="">Tidak tahu / semua unit</option>
                  {units.map((u) => <option key={u.unitCode} value={u.unitCode}>{u.unitCode}{u.location ? ` — ${u.location}` : ''}</option>)}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <span className="text-sm font-medium block">Tingkat kerusakan *</span>
              <div className="grid grid-cols-2 gap-2">
                {([['RUSAK_RINGAN', 'Rusak ringan', 'Masih bisa dipakai terbatas'], ['RUSAK_BERAT', 'Rusak berat', 'Tidak bisa dipakai']] as const).map(([v, l, d]) => (
                  <label key={v} className={`cursor-pointer rounded-lg border p-2.5 text-xs ${level === v ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                    <input type="radio" name="rd-level" className="mr-1.5" checked={level === v} onChange={() => setLevel(v)} />
                    <b>{l}</b><span className="block text-slate-500 mt-0.5">{d}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="rd-judul">Kerusakan singkat *</label>
              <Input id="rd-judul" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Proyektor tidak menyala" required />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="rd-detail">Keterangan tambahan</label>
              <textarea id="rd-detail" className="w-full min-h-[80px] rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 text-sm" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Sejak kapan, gejalanya, dll." />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
              <Button type="submit" className="bg-rose-600 hover:bg-rose-700 text-white"><AlertTriangle className="w-4 h-4 mr-1.5" /> Kirim Laporan</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
