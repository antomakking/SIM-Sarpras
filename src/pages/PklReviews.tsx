import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Search, ShieldCheck } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { defaultCurrentUser } from '../store/data';
import { PageHeader, StatCard, StatusBadge, nowStamp } from '../components/lifecycleUi';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

export interface PklReview {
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
  note?: string;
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

export default function PklReviews() {
  const [reviews, setReviews] = useLocalStorage<PklReview[]>('iq-reviews', []);
  const [currentUser] = useLocalStorage<any>('iq-current-user', defaultCurrentUser);
  const [tab, setTab] = useState<'PERLU_DIPERIKSA' | 'SUDAH_DIPERIKSA'>('PERLU_DIPERIKSA');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return [...(reviews || [])]
      .filter((r) => r.status === tab)
      .filter((r) => !term || [r.target, r.by, r.menu].some((v) => String(v || '').toLowerCase().includes(term)))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }, [reviews, tab, q]);

  const pending = (reviews || []).filter((r) => r.status === 'PERLU_DIPERIKSA');
  const students = new Set(pending.map((r) => r.by)).size;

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
        title="Data Siswa PKL"
        desc="Setiap perubahan Inventaris, Bahan Habis Pakai, dan hasil hitung Stok Opname yang dibuat akun Pencatat Aset (PKL) langsung tersimpan dan masuk daftar ini. Periksa kebenarannya di halaman terkait, lalu tandai sudah diperiksa."
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard label="Perlu diperiksa" value={pending.length} />
        <StatCard label="Siswa PKL yang mengubah data" value={students} />
        <StatCard label="Sudah diperiksa" value={(reviews || []).length - pending.length} />
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-slate-100 dark:border-slate-800">
          {(['PERLU_DIPERIKSA', 'SUDAH_DIPERIKSA'] as const).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? 'default' : 'outline'} className="h-8" onClick={() => { setTab(t); setSelected([]); }}>
              {t === 'PERLU_DIPERIKSA' ? 'Perlu diperiksa' : 'Riwayat pemeriksaan'}
            </Button>
          ))}
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari barang / nama siswa" className="pl-8 h-8 text-xs" />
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
              <TableHead>Siswa PKL</TableHead>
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
                  {tab === 'PERLU_DIPERIKSA' ? 'Tidak ada perubahan data PKL yang menunggu pemeriksaan.' : 'Belum ada riwayat pemeriksaan.'}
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
