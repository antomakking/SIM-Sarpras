import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Search, ShieldCheck, UserRound } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { defaultCurrentUser } from '../store/data';
import { PageHeader, StatCard, StatusBadge, nowStamp } from '../components/lifecycleUi';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

export interface InputReview {
  id: string;
  key: string;
  menu: string;
  itemId: string;
  target: string;
  action: string;
  by: string;
  byId?: string;
  at: string;
  status: 'PERLU_DIPERIKSA' | 'SUDAH_DIPERIKSA';
  checkedBy?: string;
  checkedAt?: string;
  /** Ringkasan kolom yang diubah (lama → baru), dicatat server. */
  details?: string;
}

const LINK: Record<string, string> = {
  'iq-assets': '/inventory',
  'iq-consumables': '/consumables',
  'iq-stock-opnames': '/stock-opname',
};

const fmt = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const ALL = '__ALL__';

export default function InputReviews() {
  const [reviews, setReviews] = useLocalStorage<InputReview[]>('iq-reviews', []);
  const [currentUser] = useLocalStorage<any>('iq-current-user', defaultCurrentUser);
  const [tab, setTab] = useState<'PERLU_DIPERIKSA' | 'SUDAH_DIPERIKSA'>('PERLU_DIPERIKSA');
  const [q, setQ] = useState('');
  const [officer, setOfficer] = useState<string>(ALL);
  const [selected, setSelected] = useState<string[]>([]);

  const all = reviews || [];
  const officerKey = (r: InputReview) => r.byId || r.by;

  /** Rekap pekerjaan per petugas pencatat (berdasarkan nama penginput). */
  const perOfficer = useMemo(() => {
    const map = new Map<string, { key: string; name: string; total: number; tambah: number; ubah: number; pending: number; done: number; last: string; menus: Set<string> }>();
    for (const r of all) {
      const k = officerKey(r);
      const row = map.get(k) || { key: k, name: r.by, total: 0, tambah: 0, ubah: 0, pending: 0, done: 0, last: '', menus: new Set<string>() };
      row.name = r.by || row.name;
      row.total++;
      if (r.action === 'Tambah') row.tambah++;
      else row.ubah++;
      if (r.status === 'PERLU_DIPERIKSA') row.pending++;
      else row.done++;
      if (String(r.at) > row.last) row.last = String(r.at);
      row.menus.add(r.menu);
      map.set(k, row);
    }
    return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [all]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all
      .filter((r) => r.status === tab)
      .filter((r) => officer === ALL || officerKey(r) === officer)
      .filter((r) => !term || [r.target, r.by, r.menu, r.details].some((v) => String(v || '').toLowerCase().includes(term)))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }, [all, tab, q, officer]);

  const pending = all.filter((r) => r.status === 'PERLU_DIPERIKSA');

  const markChecked = (ids: string[]) => {
    if (!ids.length) return;
    const at = nowStamp();
    setReviews((prev) =>
      (prev || []).map((r) => (ids.includes(r.id) ? { ...r, status: 'SUDAH_DIPERIKSA', checkedBy: currentUser?.name || 'Waka Sarpras', checkedAt: at } : r)),
    );
    setSelected([]);
  };

  const allSelected = list.length > 0 && list.every((r) => selected.includes(r.id));

  return (
    <div className="space-y-6">
      <PageHeader
        highlight="Verifikasi"
        title="Input Petugas Pencatat Aset"
        desc="Setiap data Inventaris, Bahan Habis Pakai, dan hasil hitung Stok Opname yang diinput Petugas Pencatat Aset langsung tersimpan dan tercatat di sini atas nama penginputnya. Pantau pekerjaan tiap petugas, periksa datanya, lalu tandai sudah diperiksa."
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard label="Perlu diperiksa" value={pending.length} />
        <StatCard label="Petugas aktif" value={perOfficer.length} />
        <StatCard label="Sudah diperiksa" value={all.length - pending.length} />
      </div>

      {/* Rekap per petugas */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Rekap Pekerjaan per Petugas</h3>
          <p className="text-xs text-slate-500">Klik nama petugas untuk melihat rincian input yang dibuatnya.</p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Nama Petugas</TableHead>
              <TableHead className="text-right">Data Baru</TableHead>
              <TableHead className="text-right">Perubahan</TableHead>
              <TableHead className="text-right">Perlu Diperiksa</TableHead>
              <TableHead className="text-right">Sudah Diperiksa</TableHead>
              <TableHead>Menu</TableHead>
              <TableHead className="pr-4">Terakhir Menginput</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {perOfficer.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-sm text-slate-500">Belum ada input dari petugas pencatat aset.</TableCell>
              </TableRow>
            )}
            {perOfficer.map((o) => (
              <TableRow key={o.key} className={officer === o.key ? 'bg-slate-50 dark:bg-slate-800/50' : ''}>
                <TableCell className="pl-4">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:underline"
                    onClick={() => { setOfficer(officer === o.key ? ALL : o.key); setSelected([]); }}
                  >
                    <UserRound className="w-3.5 h-3.5 text-slate-400" /> {o.name}
                  </button>
                </TableCell>
                <TableCell className="text-right text-sm">{o.tambah}</TableCell>
                <TableCell className="text-right text-sm">{o.ubah}</TableCell>
                <TableCell className="text-right text-sm font-semibold text-amber-700 dark:text-amber-400">{o.pending}</TableCell>
                <TableCell className="text-right text-sm text-emerald-700 dark:text-emerald-400">{o.done}</TableCell>
                <TableCell className="text-xs text-slate-500">{[...o.menus].join(', ')}</TableCell>
                <TableCell className="pr-4 text-xs whitespace-nowrap">{fmt(o.last)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Rincian input */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-slate-100 dark:border-slate-800">
          {(['PERLU_DIPERIKSA', 'SUDAH_DIPERIKSA'] as const).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? 'default' : 'outline'} className="h-8" onClick={() => { setTab(t); setSelected([]); }}>
              {t === 'PERLU_DIPERIKSA' ? 'Perlu diperiksa' : 'Riwayat pemeriksaan'}
            </Button>
          ))}
          <select
            aria-label="Filter petugas"
            className="h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
            value={officer}
            onChange={(e) => { setOfficer(e.target.value); setSelected([]); }}
          >
            <option value={ALL}>Semua petugas</option>
            {perOfficer.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
          </select>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari barang / nama petugas" className="pl-8 h-8 text-xs" />
          </div>
          {tab === 'PERLU_DIPERIKSA' && (
            <Button size="sm" className="h-8 bg-emerald-700 hover:bg-emerald-800 text-white" disabled={!selected.length} onClick={() => markChecked(selected)}>
              <CheckCheck className="w-3.5 h-3.5 mr-1" /> Tandai {selected.length || ''} sudah diperiksa
            </Button>
          )}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              {tab === 'PERLU_DIPERIKSA' && (
                <TableHead className="w-10 pl-4">
                  <input type="checkbox" aria-label="Pilih semua" checked={allSelected} onChange={() => setSelected(allSelected ? [] : list.map((r) => r.id))} />
                </TableHead>
              )}
              <TableHead>Waktu</TableHead>
              <TableHead>Penginput</TableHead>
              <TableHead>Menu</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead className="text-right pr-4">{tab === 'PERLU_DIPERIKSA' ? 'Tindakan' : 'Diperiksa oleh'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-sm text-slate-500">
                  <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  {tab === 'PERLU_DIPERIKSA' ? 'Tidak ada input yang menunggu pemeriksaan.' : 'Belum ada riwayat pemeriksaan.'}
                </TableCell>
              </TableRow>
            )}
            {list.map((r) => (
              <TableRow key={r.id}>
                {tab === 'PERLU_DIPERIKSA' && (
                  <TableCell className="pl-4">
                    <input type="checkbox" aria-label={`Pilih ${r.target}`} checked={selected.includes(r.id)} onChange={() => setSelected((s) => (s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id]))} />
                  </TableCell>
                )}
                <TableCell className="text-xs whitespace-nowrap">{fmt(r.at)}</TableCell>
                <TableCell className="text-xs font-semibold">{r.by}</TableCell>
                <TableCell className="text-xs">{r.menu}</TableCell>
                <TableCell className="text-xs">
                  {LINK[r.key] ? <Link to={LINK[r.key]} className="text-emerald-700 dark:text-emerald-300 hover:underline">{r.target}</Link> : r.target}
                  {r.details && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 max-w-md">{r.details}</p>}
                </TableCell>
                <TableCell><StatusBadge status={r.action === 'Hapus' ? 'DITOLAK' : r.action === 'Tambah' ? 'DITERIMA' : 'DIAJUKAN'} label={r.action} /></TableCell>
                <TableCell className="text-right pr-4 text-xs">
                  {tab === 'PERLU_DIPERIKSA' ? (
                    <Button size="sm" variant="outline" className="h-7" onClick={() => markChecked([r.id])}>Sudah benar</Button>
                  ) : (
                    <span className="text-slate-500">{r.checkedBy} • {r.checkedAt}</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
