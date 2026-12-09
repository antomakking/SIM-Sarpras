import RupiahInput from '../components/RupiahInput';
import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, FileDown, CheckCircle2, XCircle, ShoppingCart, PackageCheck, Pencil, Eye, Ban, Wallet } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { initialAssets, initialConsumables, initialRooms, BHP_CATEGORIES } from '../store/data';
import {
  initialProcurements,
  Procurement as ProcurementDoc,
  ProcurementItem,
  ProcurementStatus,
  PROCUREMENT_STATUS_LABEL,
} from '../store/lifecycleData';
import { can } from '../store/permissions';
import { FUNDING_SOURCES, ensureAssetUnits, formatRupiah } from '../lib/assetUtils';
import { nextAssetCode } from '../utils/excelImport';
import { downloadProcurementPdf } from '../utils/lifecyclePdf';
import { Field, Modal, PageHeader, StatCard, StatusBadge, Timeline, nextDocCode, nowStamp, selectCls, textareaCls, todayIso } from '../components/lifecycleUi';

const ASSET_CATEGORIES = ['Elektronik', 'Furnitur', 'Alat Olahraga', 'Alat Praktik', 'Kendaraan', 'Lainnya'];
const DEP_GROUPS = ['Kelompok 1 (4 Tahun / 25%)', 'Kelompok 2 (8 Tahun / 12.5%)', 'Kelompok 3 (16 Tahun / 6.25%)', 'Kelompok 4 (20 Tahun / 5%)'];

const fiscalYearNow = () => {
  const d = new Date();
  const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}/${y + 1}`;
};

const itemTotal = (it: ProcurementItem, realized = false) =>
  (realized ? it.realizedPrice ?? it.estimatedPrice : it.estimatedPrice) * (realized ? it.receivedQty ?? it.quantity : it.quantity);

const emptyItem = (type: 'ASET' | 'BHP'): ProcurementItem => ({
  id: `pi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  name: '',
  category: type === 'ASET' ? 'Elektronik' : 'BHP-ADM',
  specification: '',
  quantity: 1,
  unit: type === 'ASET' ? 'unit' : 'pcs',
  estimatedPrice: 0,
});

export default function Procurement() {
  const [list, setList] = useLocalStorage<ProcurementDoc[]>('iq-procurements', initialProcurements);
  const [, setAssets] = useLocalStorage<any[]>('iq-assets', initialAssets);
  const [consumables, setConsumables] = useLocalStorage<any[]>('iq-consumables', initialConsumables);
  const [rooms] = useLocalStorage<any[]>('iq-rooms', initialRooms);
  const [currentUser] = useLocalStorage<any>('iq-current-user', null);
  const role = currentUser?.role;
  const canPropose = can(role, 'procurement.propose');
  const canVerifyBudget = can(role, 'procurement.verifyBudget');
  const canApproveP = can(role, 'procurement.approve');
  const canPurchase = can(role, 'procurement.purchase');
  const canReceive = can(role, 'procurement.receive');
  const me = currentUser?.name || 'Petugas';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProcurementStatus>('ALL');
  const [editing, setEditing] = useState<ProcurementDoc | null>(null);
  const [detail, setDetail] = useState<ProcurementDoc | null>(null);
  const [action, setAction] = useState<{ kind: 'verifyBudget' | 'approve' | 'reject' | 'purchase' | 'receive' | 'cancel'; doc: ProcurementDoc } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      list.filter((p) => {
        const t = search.toLowerCase();
        const okSearch = !t || [p.code, p.title, p.requestedBy, p.workUnit].some((v) => String(v).toLowerCase().includes(t));
        return okSearch && (statusFilter === 'ALL' || p.status === statusFilter);
      }),
    [list, search, statusFilter],
  );

  const sum = (pred: (p: ProcurementDoc) => boolean, realized = false) =>
    list.filter(pred).reduce((s, p) => s + p.items.reduce((a, it) => a + itemTotal(it, realized), 0), 0);

  const update = (id: string, patch: (p: ProcurementDoc) => ProcurementDoc) => {
    setList((prev) => prev.map((p) => (p.id === id ? patch(p) : p)));
  };

  /* ----------------------------- Buat / edit ----------------------------- */

  const openNew = () => {
    setFormError(null);
    setEditing({
      id: '',
      code: nextDocCode('PGD', list),
      title: '',
      type: 'ASET',
      requestDate: todayIso(),
      requestedBy: me,
      workUnit: currentUser?.position || '',
      fiscalYear: fiscalYearNow(),
      fundingSource: 'BOSP Reguler',
      priority: 'SEDANG',
      justification: '',
      items: [emptyItem('ASET')],
      status: 'DIAJUKAN',
      history: [],
    });
  };

  const saveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const items = editing.items.filter((it) => it.name.trim());
    if (!editing.title.trim()) return setFormError('Judul usulan wajib diisi.');
    if (items.length === 0) return setFormError('Tambahkan minimal satu barang.');
    if (items.some((it) => it.quantity <= 0)) return setFormError('Jumlah barang harus lebih dari 0.');
    const doc = { ...editing, items };
    if (!doc.id) {
      const created = { ...doc, id: `pgd-${Date.now()}`, history: [{ at: nowStamp(), by: me, status: 'DIAJUKAN', notes: 'Usulan dibuat' }] };
      setList((prev) => [created, ...prev]);
    } else {
      update(doc.id, () => ({ ...doc, history: [...doc.history, { at: nowStamp(), by: me, status: doc.status, notes: 'Usulan diperbarui' }] }));
    }
    setEditing(null);
  };

  const setItem = (idx: number, patch: Partial<ProcurementItem>) =>
    setEditing((d) => (d ? { ...d, items: d.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) } : d));

  /* ------------------------------ Tindakan ------------------------------- */

  const [actForm, setActForm] = useState<any>({});
  const openAction = (kind: NonNullable<typeof action>['kind'], doc: ProcurementDoc) => {
    setFormError(null);
    setDetail(null);
    if (kind === 'purchase') {
      setActForm({ vendor: '', purchaseDate: todayIso(), invoiceNo: '', notes: '', prices: Object.fromEntries(doc.items.map((it) => [it.id, it.estimatedPrice])) });
    } else if (kind === 'receive') {
      setActForm({
        receivedAt: todayIso(),
        receivedBy: me,
        location: rooms[0]?.name || '',
        bastNo: '',
        notes: '',
        responsible: '',
        depreciationGroup: DEP_GROUPS[0],
        qty: Object.fromEntries(doc.items.map((it) => [it.id, it.quantity])),
      });
    } else if (kind === 'verifyBudget') {
      setActForm({ budgetLine: '', notes: '' });
    } else {
      setActForm({ notes: '' });
    }
    setAction({ kind, doc });
  };

  const receiveGoods = (doc: ProcurementDoc) => {
    const date = doc.purchase?.purchaseDate || actForm.receivedAt;
    const items: ProcurementItem[] = doc.items.map((it) => ({
      ...it,
      receivedQty: Math.max(0, Number(actForm.qty[it.id]) || 0),
      realizedPrice: it.realizedPrice ?? it.estimatedPrice,
    }));
    if (doc.type === 'ASET') {
      const createdIds: Record<string, string> = {};
      setAssets((prev) => {
        const codes = prev.map((a) => String(a.assetCode));
        const fresh: any[] = [];
        items.forEach((it, i) => {
          if (!it.receivedQty) return;
          const code = nextAssetCode([...codes, ...fresh.map((f) => f.assetCode)], it.category);
          const id = `ast-${Date.now()}-${i}`;
          createdIds[it.id] = id;
          const asset: any = {
            id,
            assetCode: code,
            name: it.name,
            category: it.category,
            location: actForm.location,
            condition: 'BAIK',
            quantity: it.receivedQty,
            price: it.realizedPrice,
            purchaseDate: date,
            responsible: actForm.responsible || doc.workUnit,
            fundingSource: doc.fundingSource,
            isBorrowable: false,
            depreciationGroup: actForm.depreciationGroup,
            notes: it.specification || '',
            history: [
              {
                id: `ev-${Date.now()}-${i}`,
                assetId: id,
                timestamp: nowStamp(),
                type: 'ACQUISITION',
                title: 'Diterima dari pengadaan',
                description: `Diterima melalui ${doc.code} (${doc.title})${doc.purchase?.vendor ? ` dari ${doc.purchase.vendor}` : ''}.`,
                actor: actForm.receivedBy,
                cost: (it.realizedPrice || 0) * it.receivedQty,
                ticketNumber: actForm.bastNo || doc.code,
                location: actForm.location,
                status: 'Selesai',
              },
            ],
          };
          asset.units = ensureAssetUnits(asset);
          fresh.push(asset);
        });
        return [...fresh, ...prev];
      });
      items.forEach((it) => { if (createdIds[it.id]) it.createdAssetId = createdIds[it.id]; });
    } else {
      const d = new Date();
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
      setConsumables((prev) => {
        let next = [...prev];
        items.forEach((it, i) => {
          if (!it.receivedQty) return;
          const idx = it.consumableId ? next.findIndex((c) => c.id === it.consumableId) : -1;
          const histEntry = (finalStock: number) => ({ id: `h-${Date.now()}-${i}`, type: 'Masuk', qty: it.receivedQty, finalStock, actor: actForm.receivedBy, notes: `Pengadaan ${doc.code}`, date: dateStr });
          if (idx >= 0) {
            const c = next[idx];
            const stock = Number(c.stock || 0) + (it.receivedQty || 0);
            next[idx] = { ...c, stock, history: [histEntry(stock), ...(c.history || [])] };
          } else {
            const nums = next.map((c) => String(c.itemCode)).filter((c) => c.startsWith(`${it.category}-`)).map((c) => parseInt(c.split('-').pop() || '', 10)).filter(Number.isFinite);
            next = [
              {
                id: `bhp-${Date.now()}-${i}`,
                itemCode: `${it.category}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}`,
                name: it.name,
                category: it.category,
                subcategory: 'Umum',
                unit: it.unit,
                stock: it.receivedQty,
                reorderPoint: 5,
                location: actForm.location,
                history: [histEntry(it.receivedQty || 0)],
              },
              ...next,
            ];
          }
        });
        return next;
      });
    }
    return items;
  };

  const submitAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!action) return;
    const { kind, doc } = action;
    const at = nowStamp();
    if (kind === 'verifyBudget') {
      if (!actForm.budgetLine?.trim()) return setFormError('Isi pos/kode anggaran (RKAS/BOSP) yang akan digunakan.');
      update(doc.id, (p) => ({
        ...p,
        status: 'DIVERIFIKASI_ANGGARAN',
        budgetCheck: { by: me, at, budgetLine: actForm.budgetLine, notes: actForm.notes },
        history: [...p.history, { at, by: me, status: 'DIVERIFIKASI_ANGGARAN', notes: `Anggaran tersedia: ${actForm.budgetLine}${actForm.notes ? ' — ' + actForm.notes : ''}` }],
      }));
    } else if (kind === 'approve') {
      update(doc.id, (p) => ({ ...p, status: 'DISETUJUI', approval: { by: me, at, notes: actForm.notes }, history: [...p.history, { at, by: me, status: 'DISETUJUI', notes: actForm.notes }] }));
    } else if (kind === 'reject' || kind === 'cancel') {
      if (!actForm.notes?.trim()) return setFormError('Alasan wajib diisi.');
      const status = kind === 'reject' ? 'DITOLAK' : 'DIBATALKAN';
      update(doc.id, (p) => ({ ...p, status, ...(kind === 'reject' ? { approval: { by: me, at, notes: actForm.notes } } : {}), history: [...p.history, { at, by: me, status, notes: actForm.notes }] }));
    } else if (kind === 'purchase') {
      if (!actForm.vendor.trim()) return setFormError('Nama penyedia / toko wajib diisi.');
      update(doc.id, (p) => ({
        ...p,
        status: 'PROSES_PEMBELIAN',
        purchase: { vendor: actForm.vendor, purchaseDate: actForm.purchaseDate, invoiceNo: actForm.invoiceNo, notes: actForm.notes },
        items: p.items.map((it) => ({ ...it, realizedPrice: Number(actForm.prices[it.id]) || 0 })),
        history: [...p.history, { at, by: me, status: 'PROSES_PEMBELIAN', notes: `Dibeli dari ${actForm.vendor}` }],
      }));
    } else if (kind === 'receive') {
      if (!actForm.location) return setFormError('Pilih lokasi penempatan barang.');
      const items = receiveGoods(doc);
      update(doc.id, (p) => ({
        ...p,
        status: 'DITERIMA',
        items,
        receipt: { receivedAt: actForm.receivedAt, receivedBy: actForm.receivedBy, location: actForm.location, bastNo: actForm.bastNo, notes: actForm.notes },
        history: [...p.history, { at, by: me, status: 'DITERIMA', notes: `Barang diterima di ${actForm.location} dan ${p.type === 'ASET' ? 'dicatat ke Inventaris' : 'ditambahkan ke stok BHP'}` }],
      }));
    }
    setAction(null);
  };

  /* -------------------------------- Render -------------------------------- */

  return (
    <div className="space-y-6">
      <PageHeader
        highlight="Pengadaan"
        title="Barang & Perencanaan Kebutuhan"
        desc="Alur: usulan kebutuhan → verifikasi anggaran Bendahara → persetujuan Kepala Sekolah → pembelian → penerimaan barang (BAST). Barang yang diterima otomatis tercatat di Inventaris atau stok BHP."
        actions={
          canPropose && <Button onClick={openNew} className="hero-btn-primary">
            <Plus className="w-4 h-4 mr-1.5" /> Buat Usulan
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Menunggu verifikasi / persetujuan" value={list.filter((p) => ['DIAJUKAN', 'DIVERIFIKASI_ANGGARAN'].includes(p.status)).length} sub={formatRupiah(sum((p) => ['DIAJUKAN', 'DIVERIFIKASI_ANGGARAN'].includes(p.status)))} />
        <StatCard label="Disetujui / proses beli" value={list.filter((p) => ['DISETUJUI', 'PROSES_PEMBELIAN'].includes(p.status)).length} sub={formatRupiah(sum((p) => ['DISETUJUI', 'PROSES_PEMBELIAN'].includes(p.status)))} />
        <StatCard label="Sudah diterima" value={list.filter((p) => p.status === 'DITERIMA').length} sub={`Realisasi ${formatRupiah(sum((p) => p.status === 'DITERIMA', true))}`} />
        <StatCard label="Ditolak / batal" value={list.filter((p) => ['DITOLAK', 'DIBATALKAN'].includes(p.status)).length} />
      </div>

      <div className="flex flex-col md:flex-row gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-emerald-100 dark:border-slate-800">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Cari kode, judul, pengusul…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={selectCls + ' md:w-56'} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
          <option value="ALL">Semua status</option>
          {Object.entries(PROCUREMENT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border border-emerald-100 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto">
        <Table>
          <TableHeader className="bg-emerald-50/50 dark:bg-emerald-900/10">
            <TableRow>
              <TableHead>Kode / Tanggal</TableHead>
              <TableHead>Usulan</TableHead>
              <TableHead>Pengusul</TableHead>
              <TableHead className="text-right">Nilai</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right pr-5">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-slate-500">Belum ada usulan pengadaan.</TableCell></TableRow>
            )}
            {filtered.map((p) => {
              const realized = p.status === 'DITERIMA';
              const total = p.items.reduce((s, it) => s + itemTotal(it, realized), 0);
              return (
                <TableRow key={p.id}>
                  <TableCell className="whitespace-nowrap"><p className="font-mono text-xs font-bold">{p.code}</p><p className="text-[11px] text-slate-500">{p.requestDate}</p></TableCell>
                  <TableCell>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{p.title}</p>
                    <p className="text-[11px] text-slate-500">{p.type === 'ASET' ? 'Aset Tetap' : 'BHP'} • {p.items.length} jenis barang • {p.fundingSource} • Prioritas {p.priority}</p>
                  </TableCell>
                  <TableCell className="text-xs"><p className="font-medium">{p.requestedBy}</p><p className="text-slate-500">{p.workUnit}</p></TableCell>
                  <TableCell className="text-right text-xs font-semibold whitespace-nowrap">{formatRupiah(total)}{realized && <p className="text-[10px] text-slate-500 font-normal">realisasi</p>}</TableCell>
                  <TableCell><StatusBadge status={p.status} label={PROCUREMENT_STATUS_LABEL[p.status]} /></TableCell>
                  <TableCell className="text-right pr-4">
                    <div className="flex justify-end flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" className="h-8 px-2" title="Detail" onClick={() => setDetail(p)}><Eye className="w-3.5 h-3.5" /></Button>
                      {p.status === 'DIAJUKAN' && canPropose && (
                        <Button size="sm" variant="outline" className="h-8 px-2" title="Ubah" onClick={() => { setFormError(null); setEditing(p); }}><Pencil className="w-3.5 h-3.5" /></Button>
                      )}
                      {p.status === 'DIAJUKAN' && canVerifyBudget && (
                        <>
                          <Button size="sm" className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => openAction('verifyBudget', p)}><Wallet className="w-3.5 h-3.5 mr-1" />Verifikasi Anggaran</Button>
                          <Button size="sm" variant="outline" className="h-8 text-rose-700 border-rose-200" title="Anggaran tidak tersedia" onClick={() => openAction('reject', p)}><XCircle className="w-3.5 h-3.5" /></Button>
                        </>
                      )}
                      {p.status === 'DIVERIFIKASI_ANGGARAN' && canApproveP && (
                        <>
                          <Button size="sm" className="h-8 bg-emerald-700 hover:bg-emerald-800 text-white" onClick={() => openAction('approve', p)}><CheckCircle2 className="w-3.5 h-3.5 mr-1" />Setujui</Button>
                          <Button size="sm" variant="outline" className="h-8 text-rose-700 border-rose-200" onClick={() => openAction('reject', p)}><XCircle className="w-3.5 h-3.5 mr-1" />Tolak</Button>
                        </>
                      )}
                      {p.status === 'DISETUJUI' && canPurchase && <Button size="sm" className="h-8 bg-amber-500 hover:bg-amber-600 text-slate-950" onClick={() => openAction('purchase', p)}><ShoppingCart className="w-3.5 h-3.5 mr-1" />Catat Pembelian</Button>}
                      {p.status === 'PROSES_PEMBELIAN' && canReceive && <Button size="sm" className="h-8 bg-teal-700 hover:bg-teal-800 text-white" onClick={() => openAction('receive', p)}><PackageCheck className="w-3.5 h-3.5 mr-1" />Terima Barang</Button>}
                      {['DIAJUKAN', 'DIVERIFIKASI_ANGGARAN', 'DISETUJUI', 'PROSES_PEMBELIAN'].includes(p.status) && (canPropose || canApproveP) && (
                        <Button size="sm" variant="ghost" className="h-8 px-2 text-slate-500" title="Batalkan usulan" onClick={() => openAction('cancel', p)}><Ban className="w-3.5 h-3.5" /></Button>
                      )}
                      <Button size="sm" variant="outline" className="h-8 px-2" title={p.status === 'DITERIMA' ? 'Unduh BAST' : 'Unduh formulir usulan'} onClick={() => downloadProcurementPdf(p)}><FileDown className="w-3.5 h-3.5" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* --------------------------- Form usulan --------------------------- */}
      {editing && (
        <Modal title={editing.id ? `Ubah Usulan ${editing.code}` : 'Usulan Pengadaan Baru'} onClose={() => setEditing(null)} wide>
          <form onSubmit={saveForm} className="space-y-4">
            {formError && <p className="text-xs p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">{formError}</p>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Judul usulan *" className="md:col-span-2"><Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="mis. Penambahan PC Lab RPL" /></Field>
              <Field label="Jenis barang">
                <select className={selectCls} value={editing.type} onChange={(e) => {
                  const type = e.target.value as 'ASET' | 'BHP';
                  setEditing({ ...editing, type, items: editing.items.map((it) => ({ ...emptyItem(type), ...it, category: type === 'ASET' ? 'Elektronik' : 'BHP-ADM', consumableId: undefined })) });
                }}>
                  <option value="ASET">Aset tetap / inventaris</option>
                  <option value="BHP">Bahan habis pakai (BHP)</option>
                </select>
              </Field>
              <Field label="Unit kerja pengusul"><Input value={editing.workUnit} onChange={(e) => setEditing({ ...editing, workUnit: e.target.value })} placeholder="mis. Prodi RPL" /></Field>
              <Field label="Nama pengusul"><Input value={editing.requestedBy} onChange={(e) => setEditing({ ...editing, requestedBy: e.target.value })} /></Field>
              <Field label="Tanggal usulan"><Input type="date" value={editing.requestDate} onChange={(e) => setEditing({ ...editing, requestDate: e.target.value })} /></Field>
              <Field label="Sumber dana">
                <select className={selectCls} value={editing.fundingSource} onChange={(e) => setEditing({ ...editing, fundingSource: e.target.value })}>
                  {FUNDING_SOURCES.filter((f) => f !== 'Pinjam').map((f) => <option key={f}>{f}</option>)}
                </select>
              </Field>
              <Field label="Tahun anggaran"><Input value={editing.fiscalYear} onChange={(e) => setEditing({ ...editing, fiscalYear: e.target.value })} /></Field>
              <Field label="Prioritas">
                <select className={selectCls} value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: e.target.value as any })}>
                  <option value="TINGGI">Tinggi (mendesak)</option><option value="SEDANG">Sedang</option><option value="RENDAH">Rendah</option>
                </select>
              </Field>
              <Field label="Justifikasi kebutuhan" className="md:col-span-3"><textarea className={textareaCls} value={editing.justification} onChange={(e) => setEditing({ ...editing, justification: e.target.value })} placeholder="Alasan kebutuhan, kaitan dengan program/RKAS, dampak bila tidak dipenuhi" /></Field>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-bold">Daftar barang</p>
              {editing.items.map((it, idx) => (
                <div key={it.id} className="grid grid-cols-2 md:grid-cols-[2fr_1.2fr_1.5fr_70px_80px_1.2fr_32px] gap-2 items-end p-2 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800">
                  {editing.type === 'BHP' ? (
                    <Field label="Barang">
                      <select className={selectCls} value={it.consumableId || ''} onChange={(e) => {
                        const c = consumables.find((x) => x.id === e.target.value);
                        setItem(idx, c ? { consumableId: c.id, name: c.name, category: c.category, unit: c.unit } : { consumableId: undefined, name: '' });
                      }}>
                        <option value="">— Barang baru —</option>
                        {consumables.map((c) => <option key={c.id} value={c.id}>{c.name} (stok {c.stock})</option>)}
                      </select>
                      {!it.consumableId && <Input className="mt-1" value={it.name} onChange={(e) => setItem(idx, { name: e.target.value })} placeholder="Nama barang baru" />}
                    </Field>
                  ) : (
                    <Field label="Nama barang"><Input value={it.name} onChange={(e) => setItem(idx, { name: e.target.value })} /></Field>
                  )}
                  <Field label="Kategori">
                    <select className={selectCls} value={it.category} disabled={!!it.consumableId} onChange={(e) => setItem(idx, { category: e.target.value })}>
                      {(editing.type === 'ASET' ? ASSET_CATEGORIES : BHP_CATEGORIES.map((c) => c.code)).map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Spesifikasi"><Input value={it.specification || ''} onChange={(e) => setItem(idx, { specification: e.target.value })} /></Field>
                  <Field label="Jumlah"><Input type="number" min={1} value={it.quantity} onChange={(e) => setItem(idx, { quantity: Number(e.target.value) })} /></Field>
                  <Field label="Satuan"><Input value={it.unit} onChange={(e) => setItem(idx, { unit: e.target.value })} /></Field>
                  <Field label="Harga satuan (Rp)"><RupiahInput value={it.estimatedPrice} onChange={(n) => setItem(idx, { estimatedPrice: n })} /></Field>
                  <button type="button" title="Hapus baris" className="h-10 text-rose-500 disabled:opacity-30" disabled={editing.items.length === 1} onClick={() => setEditing({ ...editing, items: editing.items.filter((_, i) => i !== idx) })}><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <div className="flex justify-between items-center">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing({ ...editing, items: [...editing.items, emptyItem(editing.type)] })}><Plus className="w-3.5 h-3.5 mr-1" />Tambah barang</Button>
                <p className="text-sm font-bold">Total: {formatRupiah(editing.items.reduce((s, it) => s + itemTotal(it), 0))}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Batal</Button>
              <Button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white">Simpan Usulan</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ----------------------------- Detail ------------------------------ */}
      {detail && (
        <Modal title={`${detail.code} — ${detail.title}`} onClose={() => setDetail(null)} wide>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div><p className="text-slate-500">Status</p><StatusBadge status={detail.status} label={PROCUREMENT_STATUS_LABEL[detail.status]} /></div>
              <div><p className="text-slate-500">Pengusul</p><p className="font-semibold">{detail.requestedBy}</p></div>
              <div><p className="text-slate-500">Sumber dana</p><p className="font-semibold">{detail.fundingSource} • {detail.fiscalYear}</p></div>
              <div><p className="text-slate-500">Prioritas</p><p className="font-semibold">{detail.priority}</p></div>
            </div>
            {detail.justification && <p className="text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50">{detail.justification}</p>}
            <Table>
              <TableHeader><TableRow><TableHead>Barang</TableHead><TableHead>Jumlah</TableHead><TableHead className="text-right">Estimasi</TableHead><TableHead className="text-right">Realisasi</TableHead></TableRow></TableHeader>
              <TableBody>
                {detail.items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell><p className="font-medium">{it.name}</p><p className="text-[11px] text-slate-500">{it.category}{it.specification ? ` • ${it.specification}` : ''}</p></TableCell>
                    <TableCell className="text-xs">{it.quantity} {it.unit}{it.receivedQty !== undefined && <p className="text-slate-500">diterima {it.receivedQty}</p>}</TableCell>
                    <TableCell className="text-right text-xs">{formatRupiah(itemTotal(it))}</TableCell>
                    <TableCell className="text-right text-xs">{it.realizedPrice !== undefined ? formatRupiah(itemTotal(it, true)) : '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div><p className="text-xs font-bold mb-2">Riwayat</p><Timeline items={detail.history} /></div>
          </div>
        </Modal>
      )}

      {/* ---------------------------- Tindakan ----------------------------- */}
      {action && (
        <Modal
          title={{ verifyBudget: 'Verifikasi Ketersediaan Anggaran', approve: 'Setujui Usulan', reject: 'Tolak Usulan', cancel: 'Batalkan Usulan', purchase: 'Catat Pembelian', receive: 'Penerimaan Barang (BAST)' }[action.kind] + ` — ${action.doc.code}`}
          onClose={() => setAction(null)}
          wide={action.kind === 'purchase' || action.kind === 'receive'}
        >
          <form onSubmit={submitAction} className="space-y-4">
            {formError && <p className="text-xs p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">{formError}</p>}
            {action.kind === 'verifyBudget' && (
              <>
                <p className="text-xs p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200">
                  Nilai usulan: <strong>{formatRupiah(action.doc.items.reduce((s, it) => s + itemTotal(it), 0))}</strong> • Sumber dana diajukan: <strong>{action.doc.fundingSource}</strong> ({action.doc.fiscalYear}).
                  Setelah diverifikasi, usulan diteruskan ke Kepala Sekolah untuk disetujui.
                </p>
                <Field label="Pos / kode anggaran yang digunakan *">
                  <Input value={actForm.budgetLine} onChange={(e) => setActForm({ ...actForm, budgetLine: e.target.value })} placeholder="mis. BOSP 2026 — 05.02 Pemeliharaan Sarpras" />
                </Field>
                <Field label="Catatan (opsional)">
                  <textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} placeholder="Sisa pagu, penyesuaian jumlah, dll." />
                </Field>
              </>
            )}
            {(action.kind === 'approve' || action.kind === 'reject' || action.kind === 'cancel') && (
              <Field label={action.kind === 'approve' ? 'Catatan persetujuan (opsional)' : 'Alasan *'}>
                <textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} />
              </Field>
            )}
            {action.kind === 'purchase' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Field label="Penyedia / toko *"><Input value={actForm.vendor} onChange={(e) => setActForm({ ...actForm, vendor: e.target.value })} /></Field>
                  <Field label="Tanggal pembelian"><Input type="date" value={actForm.purchaseDate} onChange={(e) => setActForm({ ...actForm, purchaseDate: e.target.value })} /></Field>
                  <Field label="No. faktur / kuitansi"><Input value={actForm.invoiceNo} onChange={(e) => setActForm({ ...actForm, invoiceNo: e.target.value })} /></Field>
                </div>
                <p className="text-xs font-bold">Harga satuan realisasi</p>
                {action.doc.items.map((it) => (
                  <div key={it.id} className="grid grid-cols-[1fr_180px] gap-2 items-center text-sm">
                    <span>{it.name} <span className="text-slate-500 text-xs">({it.quantity} {it.unit}, est. {formatRupiah(it.estimatedPrice)})</span></span>
                    <RupiahInput value={actForm.prices[it.id]} onChange={(n) => setActForm({ ...actForm, prices: { ...actForm.prices, [it.id]: n ? String(n) : '' } })} />
                  </div>
                ))}
              </>
            )}
            {action.kind === 'receive' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Field label="Tanggal diterima"><Input type="date" value={actForm.receivedAt} onChange={(e) => setActForm({ ...actForm, receivedAt: e.target.value })} /></Field>
                  <Field label="Diterima oleh"><Input value={actForm.receivedBy} onChange={(e) => setActForm({ ...actForm, receivedBy: e.target.value })} /></Field>
                  <Field label="No. BAST"><Input value={actForm.bastNo} onChange={(e) => setActForm({ ...actForm, bastNo: e.target.value })} placeholder="mis. 012/BAST/SMKIT/XII/2026" /></Field>
                  <Field label="Lokasi penempatan *">
                    <select className={selectCls} value={actForm.location} onChange={(e) => setActForm({ ...actForm, location: e.target.value })}>
                      <option value="">— pilih —</option>
                      {rooms.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
                      <option value="Gudang">Gudang</option>
                    </select>
                  </Field>
                  {action.doc.type === 'ASET' && (
                    <>
                      <Field label="Penanggung jawab"><Input value={actForm.responsible} onChange={(e) => setActForm({ ...actForm, responsible: e.target.value })} placeholder={action.doc.workUnit} /></Field>
                      <Field label="Kelompok penyusutan">
                        <select className={selectCls} value={actForm.depreciationGroup} onChange={(e) => setActForm({ ...actForm, depreciationGroup: e.target.value })}>
                          {DEP_GROUPS.map((g) => <option key={g}>{g}</option>)}
                        </select>
                      </Field>
                    </>
                  )}
                </div>
                <p className="text-xs font-bold">Jumlah diterima (sesuai fisik)</p>
                {action.doc.items.map((it) => (
                  <div key={it.id} className="grid grid-cols-[1fr_120px] gap-2 items-center text-sm">
                    <span>{it.name} <span className="text-slate-500 text-xs">(dipesan {it.quantity} {it.unit})</span></span>
                    <Input type="number" min={0} value={actForm.qty[it.id]} onChange={(e) => setActForm({ ...actForm, qty: { ...actForm.qty, [it.id]: e.target.value } })} />
                  </div>
                ))}
                <p className="text-[11px] p-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-100">
                  {action.doc.type === 'ASET'
                    ? 'Setelah disimpan, setiap barang otomatis menjadi data Inventaris baru lengkap dengan kode aset & kode unit untuk label QR.'
                    : 'Setelah disimpan, stok BHP otomatis bertambah dan tercatat di kartu stok.'}
                </p>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setAction(null)}>Batal</Button>
              <Button type="submit" className={action.kind === 'reject' || action.kind === 'cancel' ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'}>Simpan</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
