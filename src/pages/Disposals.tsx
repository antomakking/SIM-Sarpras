import RupiahInput from '../components/RupiahInput';
import React, { useMemo, useState } from 'react';
import { Plus, Search, FileDown, Eye, ClipboardCheck, CheckCircle2, XCircle, Gavel, AlertTriangle, Wallet } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { initialAssets, initialLoans } from '../store/data';
import {
  initialDisposals,
  Disposal,
  DisposalItem,
  DisposalStatus,
  DisposalReason,
  DisposalMethod,
  DISPOSAL_STATUS_LABEL,
  DISPOSAL_REASON_LABEL,
  DISPOSAL_METHOD_LABEL,
} from '../store/lifecycleData';
import { can } from '../store/permissions';
import { ensureAssetUnits, formatConditionLabel, formatRupiah } from '../lib/assetUtils';
import { downloadDisposalPdf, unitBookValue } from '../utils/lifecyclePdf';
import { Field, Modal, PageHeader, StatCard, StatusBadge, Timeline, nextDocCode, nowStamp, selectCls, textareaCls, todayIso } from '../components/lifecycleUi';

const OPEN_STATUSES: DisposalStatus[] = ['DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI'];

export default function Disposals() {
  const [list, setList] = useLocalStorage<Disposal[]>('iq-disposals', initialDisposals);
  const [assets, setAssets] = useLocalStorage<any[]>('iq-assets', initialAssets);
  const [loans] = useLocalStorage<any[]>('iq-loans', initialLoans);
  const [currentUser] = useLocalStorage<any>('iq-current-user', null);
  const role = currentUser?.role;
  const canManage = can(role, 'disposal.manage');
  const canVerify = can(role, 'disposal.verify');
  const approver = can(role, 'disposal.approve');
  const canProceeds = can(role, 'disposal.proceeds');
  const me = currentUser?.name || 'Petugas';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DisposalStatus>('ALL');
  const [detail, setDetail] = useState<Disposal | null>(null);
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<{ kind: 'verify' | 'approve' | 'reject' | 'execute' | 'proceeds'; doc: Disposal } | null>(null);
  const [actForm, setActForm] = useState<any>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Form usulan baru
  const [reason, setReason] = useState<DisposalReason>('RUSAK_BERAT');
  const [method, setMethod] = useState<DisposalMethod>('PEMUSNAHAN');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<Record<string, string[]>>({}); // assetId -> unitCodes
  const [assetSearch, setAssetSearch] = useState('');
  const [onlyBroken, setOnlyBroken] = useState(true);

  /** Unit yang sedang diusulkan di usulan lain yang belum selesai. */
  const lockedUnits = useMemo(() => {
    const s = new Set<string>();
    list.filter((d) => OPEN_STATUSES.includes(d.status)).forEach((d) => d.items.forEach((it) => it.unitCodes.forEach((u) => s.add(u))));
    return s;
  }, [list]);

  const filtered = list.filter((d) => {
    const t = search.toLowerCase();
    const ok = !t || [d.code, d.proposedBy, d.description, ...d.items.map((i) => i.assetName)].some((v) => String(v).toLowerCase().includes(t));
    return ok && (statusFilter === 'ALL' || d.status === statusFilter);
  });

  const candidateAssets = assets
    .map((a) => ({ ...a, units: ensureAssetUnits(a) }))
    .filter((a) => {
      const t = assetSearch.toLowerCase();
      const okSearch = !t || [a.name, a.assetCode, a.location].some((v) => String(v || '').toLowerCase().includes(t));
      const okBroken = !onlyBroken || a.units.some((u: any) => u.condition === 'RUSAK_BERAT');
      return okSearch && okBroken;
    });

  const toggleUnit = (assetId: string, unitCode: string) =>
    setSelected((prev) => {
      const cur = prev[assetId] || [];
      const next = cur.includes(unitCode) ? cur.filter((u) => u !== unitCode) : [...cur, unitCode];
      const out = { ...prev, [assetId]: next };
      if (!next.length) delete out[assetId];
      return out;
    });

  const openCreate = () => {
    setReason('RUSAK_BERAT');
    setMethod('PEMUSNAHAN');
    setDescription('');
    setSelected({});
    setAssetSearch('');
    setOnlyBroken(true);
    setFormError(null);
    setCreating(true);
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const items: DisposalItem[] = Object.entries(selected).map(([assetId, unitCodes]) => {
      const a = assets.find((x) => String(x.id) === assetId)!;
      const units = ensureAssetUnits(a).filter((u) => unitCodes.includes(u.unitCode));
      const worst = units.some((u) => u.condition === 'RUSAK_BERAT') ? 'RUSAK_BERAT' : units.some((u) => u.condition === 'RUSAK_RINGAN') ? 'RUSAK_RINGAN' : 'BAIK';
      return {
        assetId,
        assetCode: a.assetCode,
        assetName: a.name,
        category: a.category,
        location: a.location,
        unitCodes,
        unitPrice: Number(a.price) || 0,
        bookValue: unitBookValue(a) * unitCodes.length,
        purchaseDate: a.purchaseDate,
        fundingSource: a.fundingSource,
        condition: worst,
      };
    });
    if (!items.length) return setFormError('Pilih minimal satu unit aset yang akan dihapus.');
    if (!description.trim()) return setFormError('Uraikan kondisi / alasan penghapusan.');
    const doc: Disposal = {
      id: `phs-${Date.now()}`,
      code: nextDocCode('PHS', list),
      proposalDate: todayIso(),
      proposedBy: me,
      reason,
      method,
      description,
      items,
      status: 'DIAJUKAN',
      history: [{ at: nowStamp(), by: me, status: 'DIAJUKAN', notes: `${items.reduce((s, i) => s + i.unitCodes.length, 0)} unit diusulkan` }],
    };
    setList((prev) => [doc, ...prev]);
    setCreating(false);
  };

  const openAction = (kind: NonNullable<typeof action>['kind'], doc: Disposal) => {
    setFormError(null);
    setDetail(null);
    setActForm(
      kind === 'verify'
        ? { team: '', notes: '' }
        : kind === 'approve'
          ? { skNumber: '', notes: '' }
          : kind === 'execute'
            ? { date: todayIso(), baNumber: '', proceeds: 0, recipient: '', notes: '' }
            : kind === 'proceeds'
              ? { proceeds: doc.execution?.proceeds || 0, receiptNo: '', notes: '' }
              : { notes: '' },
    );
    setAction({ kind, doc });
  };

  const activeLoanConflicts = (doc: Disposal) =>
    doc.items.filter((it) => loans.some((l) => String(l.itemId) === String(it.assetId) && ['DIPINJAM', 'TERLAMBAT', 'DISETUJUI'].includes(l.status)));

  /** Keluarkan unit dari Inventaris. Aset tanpa unit tersisa dihapus dari daftar. */
  const removeUnitsFromInventory = (doc: Disposal, baNumber: string) => {
    setAssets((prev) =>
      prev.flatMap((a) => {
        const item = doc.items.find((it) => String(it.assetId) === String(a.id));
        if (!item) return [a];
        const remaining = ensureAssetUnits(a).filter((u) => !item.unitCodes.includes(u.unitCode));
        if (!remaining.length) return [];
        const event = {
          id: `ev-${Date.now()}`,
          assetId: a.id,
          timestamp: nowStamp(),
          type: 'MANUAL_NOTE',
          title: 'Penghapusan sebagian unit',
          description: `${item.unitCodes.length} unit dihapus dari inventaris (${item.unitCodes.join(', ')}) berdasarkan BA ${baNumber}.`,
          actor: me,
          ticketNumber: doc.code,
          status: 'Selesai',
        };
        return [{ ...a, quantity: remaining.length, units: remaining, history: [event, ...(a.history || [])] }];
      }),
    );
  };

  const submitAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!action) return;
    const { kind, doc } = action;
    const at = nowStamp();
    const upd = (patch: (d: Disposal) => Disposal) => setList((prev) => prev.map((d) => (d.id === doc.id ? patch(d) : d)));
    if (kind === 'verify') {
      if (!actForm.team.trim()) return setFormError('Tuliskan nama anggota tim pemeriksa.');
      upd((d) => ({ ...d, status: 'DIVERIFIKASI', verification: { by: me, at, team: actForm.team, notes: actForm.notes }, history: [...d.history, { at, by: me, status: 'DIVERIFIKASI', notes: `Tim: ${actForm.team}${actForm.notes ? ' — ' + actForm.notes : ''}` }] }));
    } else if (kind === 'approve') {
      upd((d) => ({ ...d, status: 'DISETUJUI', approval: { by: me, at, skNumber: actForm.skNumber, notes: actForm.notes }, history: [...d.history, { at, by: me, status: 'DISETUJUI', notes: actForm.skNumber ? `SK ${actForm.skNumber}` : actForm.notes }] }));
    } else if (kind === 'reject') {
      if (!actForm.notes.trim()) return setFormError('Alasan penolakan wajib diisi.');
      upd((d) => ({ ...d, status: 'DITOLAK', approval: { by: me, at, notes: actForm.notes }, history: [...d.history, { at, by: me, status: 'DITOLAK', notes: actForm.notes }] }));
    } else if (kind === 'execute') {
      if (!actForm.baNumber.trim()) return setFormError('Nomor Berita Acara wajib diisi.');
      const conflicts = activeLoanConflicts(doc);
      if (conflicts.length) return setFormError(`Aset masih tercatat dipinjam: ${conflicts.map((c) => c.assetName).join(', ')}. Selesaikan peminjamannya dahulu.`);
      removeUnitsFromInventory(doc, actForm.baNumber);
      upd((d) => ({
        ...d,
        status: 'SELESAI',
        execution: { date: actForm.date, baNumber: actForm.baNumber, proceeds: Number(actForm.proceeds) || 0, recipient: actForm.recipient, notes: actForm.notes },
        history: [...d.history, { at, by: me, status: 'SELESAI', notes: `BA ${actForm.baNumber} — unit dikeluarkan dari inventaris` }],
      }));
    } else if (kind === 'proceeds') {
      const amount = Number(actForm.proceeds) || 0;
      if (amount <= 0) return setFormError('Isi nilai hasil penjualan yang diterima.');
      upd((d) => ({
        ...d,
        execution: { ...(d.execution || { date: todayIso(), baNumber: '' }), proceeds: amount, proceedsReceipt: actForm.receiptNo, proceedsBy: me, proceedsAt: at },
        history: [...d.history, { at, by: me, status: 'SELESAI', notes: `Hasil penjualan ${formatRupiah(amount)} diterima Bendahara${actForm.receiptNo ? ' (bukti ' + actForm.receiptNo + ')' : ''}${actForm.notes ? ' — ' + actForm.notes : ''}` }],
      }));
    }
    setAction(null);
  };

  const totalUnits = (d: Disposal) => d.items.reduce((s, i) => s + i.unitCodes.length, 0);
  const totalBook = (d: Disposal) => d.items.reduce((s, i) => s + i.bookValue, 0);
  const selectedCount = Object.values(selected).reduce((s, u) => s + u.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        highlight="Penghapusan"
        title="Barang Inventaris"
        desc="Alur: usulan (aset rusak berat / hilang / usang) → pemeriksaan tim → persetujuan Kepala Sekolah → pelaksanaan & Berita Acara. Unit yang dihapus otomatis keluar dari Buku Inventaris dan KIR."
        actions={
          canManage && <Button onClick={openCreate} className="hero-btn-primary">
            <Plus className="w-4 h-4 mr-1.5" /> Buat Usulan Penghapusan
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Menunggu verifikasi" value={list.filter((d) => d.status === 'DIAJUKAN').length} />
        <StatCard label="Menunggu persetujuan" value={list.filter((d) => d.status === 'DIVERIFIKASI').length} />
        <StatCard label="Siap dilaksanakan" value={list.filter((d) => d.status === 'DISETUJUI').length} />
        <StatCard label="Sudah dihapus" value={`${list.filter((d) => d.status === 'SELESAI').reduce((s, d) => s + totalUnits(d), 0)} unit`} sub={`Nilai buku ${formatRupiah(list.filter((d) => d.status === 'SELESAI').reduce((s, d) => s + totalBook(d), 0))}`} />
      </div>

      <div className="flex flex-col md:flex-row gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-emerald-100 dark:border-slate-800">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Cari kode, nama aset, pengusul…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={selectCls + ' md:w-64'} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
          <option value="ALL">Semua status</option>
          {Object.entries(DISPOSAL_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border border-emerald-100 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto">
        <Table>
          <TableHeader className="bg-emerald-50/50 dark:bg-emerald-900/10">
            <TableRow>
              <TableHead>Kode / Tanggal</TableHead>
              <TableHead>Aset</TableHead>
              <TableHead>Alasan / Cara</TableHead>
              <TableHead className="text-right">Nilai Buku</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right pr-5">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-slate-500">Belum ada usulan penghapusan.</TableCell></TableRow>
            )}
            {filtered.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="whitespace-nowrap"><p className="font-mono text-xs font-bold">{d.code}</p><p className="text-[11px] text-slate-500">{d.proposalDate} • {d.proposedBy}</p></TableCell>
                <TableCell className="text-xs">
                  {d.items.slice(0, 3).map((i) => <p key={i.assetId}><span className="font-semibold">{i.assetName}</span> <span className="text-slate-500">({i.unitCodes.length} unit)</span></p>)}
                  {d.items.length > 3 && <p className="text-slate-500">+{d.items.length - 3} aset lain</p>}
                </TableCell>
                <TableCell className="text-xs"><p>{DISPOSAL_REASON_LABEL[d.reason]}</p><p className="text-slate-500">{DISPOSAL_METHOD_LABEL[d.method]}</p></TableCell>
                <TableCell className="text-right text-xs font-semibold whitespace-nowrap">{formatRupiah(totalBook(d))}</TableCell>
                <TableCell><StatusBadge status={d.status} label={DISPOSAL_STATUS_LABEL[d.status]} /></TableCell>
                <TableCell className="text-right pr-4">
                  <div className="flex justify-end flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" className="h-8 px-2" title="Detail" onClick={() => setDetail(d)}><Eye className="w-3.5 h-3.5" /></Button>
                    {d.status === 'DIAJUKAN' && canVerify && <Button size="sm" className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => openAction('verify', d)}><ClipboardCheck className="w-3.5 h-3.5 mr-1" />Verifikasi Tim</Button>}
                    {d.status === 'DIVERIFIKASI' && approver && (
                      <>
                        <Button size="sm" className="h-8 bg-emerald-700 hover:bg-emerald-800 text-white" onClick={() => openAction('approve', d)}><CheckCircle2 className="w-3.5 h-3.5 mr-1" />Setujui</Button>
                        <Button size="sm" variant="outline" className="h-8 text-rose-700 border-rose-200" onClick={() => openAction('reject', d)}><XCircle className="w-3.5 h-3.5 mr-1" />Tolak</Button>
                      </>
                    )}
                    {d.status === 'DIAJUKAN' && approver && <Button size="sm" variant="outline" className="h-8 text-rose-700 border-rose-200" onClick={() => openAction('reject', d)}><XCircle className="w-3.5 h-3.5" /></Button>}
                    {d.status === 'SELESAI' && d.method === 'PENJUALAN' && canProceeds && <Button size="sm" variant="outline" className="h-8" onClick={() => openAction('proceeds', d)}><Wallet className="w-3.5 h-3.5 mr-1" />{d.execution?.proceedsBy ? 'Ubah Hasil Penjualan' : 'Catat Hasil Penjualan'}</Button>}
                    {d.status === 'DISETUJUI' && canManage && <Button size="sm" className="h-8 bg-slate-800 hover:bg-slate-900 text-white" onClick={() => openAction('execute', d)}><Gavel className="w-3.5 h-3.5 mr-1" />Laksanakan & BA</Button>}
                    <Button size="sm" variant="outline" className="h-8 px-2" title={d.status === 'SELESAI' ? 'Unduh Berita Acara' : 'Unduh usulan'} onClick={() => downloadDisposalPdf(d)}><FileDown className="w-3.5 h-3.5" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {creating && (
        <Modal title="Usulan Penghapusan Barang" onClose={() => setCreating(false)} wide>
          <form onSubmit={submitCreate} className="space-y-4">
            {formError && <p className="text-xs p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">{formError}</p>}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Alasan penghapusan">
                <select className={selectCls} value={reason} onChange={(e) => setReason(e.target.value as DisposalReason)}>
                  {Object.entries(DISPOSAL_REASON_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Cara penghapusan yang diusulkan">
                <select className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as DisposalMethod)}>
                  {Object.entries(DISPOSAL_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Uraian kondisi & alasan *" className="md:col-span-2">
                <textarea className={textareaCls} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="mis. Mainboard terbakar, biaya perbaikan melebihi 50% harga baru menurut teknisi." />
              </Field>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input className="pl-9" placeholder="Cari aset…" value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} />
              </div>
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={onlyBroken} onChange={(e) => setOnlyBroken(e.target.checked)} /> Hanya aset dengan unit rusak berat</label>
              <span className="text-xs font-bold text-emerald-700">{selectedCount} unit dipilih</span>
            </div>
            <div className="max-h-[45vh] overflow-y-auto space-y-2 pr-1">
              {candidateAssets.length === 0 && <p className="text-xs text-slate-500 text-center py-6">Tidak ada aset yang sesuai.</p>}
              {candidateAssets.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <p className="text-sm font-semibold">{a.name} <span className="font-mono text-xs text-slate-500">{a.assetCode}</span></p>
                  <p className="text-[11px] text-slate-500 mb-2">{a.location} • perolehan {a.purchaseDate || '-'} • nilai buku/unit {formatRupiah(unitBookValue(a))}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {a.units.map((u: any) => {
                      const locked = lockedUnits.has(u.unitCode);
                      const on = (selected[a.id] || []).includes(u.unitCode);
                      return (
                        <button
                          type="button"
                          key={u.unitCode}
                          disabled={locked}
                          onClick={() => toggleUnit(String(a.id), u.unitCode)}
                          title={locked ? 'Sudah ada di usulan penghapusan lain' : u.notes || ''}
                          className={`text-[11px] px-2 py-1 rounded-md border font-mono ${on ? 'bg-rose-600 text-white border-rose-600' : u.condition === 'RUSAK_BERAT' ? 'border-rose-300 text-rose-700 bg-rose-50 dark:bg-rose-950/30' : u.condition === 'RUSAK_RINGAN' ? 'border-amber-300 text-amber-800 bg-amber-50 dark:bg-amber-950/30' : 'border-slate-200 text-slate-600'} ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                          {u.unitCode.split('-').pop()} • {formatConditionLabel(u.condition)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>Batal</Button>
              <Button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white">Ajukan Penghapusan</Button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.code} — ${DISPOSAL_STATUS_LABEL[detail.status]}`} onClose={() => setDetail(null)} wide>
          <div className="space-y-4 text-sm">
            <p className="text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50"><strong>{DISPOSAL_REASON_LABEL[detail.reason]}</strong> • {DISPOSAL_METHOD_LABEL[detail.method]}<br />{detail.description}</p>
            <Table>
              <TableHeader><TableRow><TableHead>Aset</TableHead><TableHead>Unit</TableHead><TableHead className="text-right">Perolehan</TableHead><TableHead className="text-right">Nilai Buku</TableHead></TableRow></TableHeader>
              <TableBody>
                {detail.items.map((i) => (
                  <TableRow key={i.assetId}>
                    <TableCell><p className="font-medium">{i.assetName}</p><p className="text-[11px] text-slate-500">{i.assetCode} • {i.location}</p></TableCell>
                    <TableCell className="text-[11px] font-mono">{i.unitCodes.join(', ')}</TableCell>
                    <TableCell className="text-right text-xs">{formatRupiah(i.unitPrice * i.unitCodes.length)}</TableCell>
                    <TableCell className="text-right text-xs">{formatRupiah(i.bookValue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div><p className="text-xs font-bold mb-2">Riwayat</p><Timeline items={detail.history} /></div>
          </div>
        </Modal>
      )}

      {action && (
        <Modal
          title={{ verify: 'Pemeriksaan oleh Tim', approve: 'Persetujuan Penghapusan', reject: 'Tolak Usulan', execute: 'Pelaksanaan & Berita Acara', proceeds: 'Penerimaan Hasil Penjualan' }[action.kind] + ` — ${action.doc.code}`}
          onClose={() => setAction(null)}
        >
          <form onSubmit={submitAction} className="space-y-4">
            {formError && <p className="text-xs p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">{formError}</p>}
            {action.kind === 'verify' && (
              <>
                <Field label="Anggota tim pemeriksa *"><Input value={actForm.team} onChange={(e) => setActForm({ ...actForm, team: e.target.value })} placeholder="mis. Waka Sarpras, Kepala Lab, Bendahara" /></Field>
                <Field label="Hasil pemeriksaan fisik"><textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} placeholder="Kondisi sesuai usulan, tidak dapat diperbaiki secara ekonomis…" /></Field>
              </>
            )}
            {action.kind === 'approve' && (
              <>
                <Field label="Nomor SK / Surat Persetujuan"><Input value={actForm.skNumber} onChange={(e) => setActForm({ ...actForm, skNumber: e.target.value })} /></Field>
                <Field label="Catatan"><textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} /></Field>
              </>
            )}
            {action.kind === 'reject' && (
              <Field label="Alasan penolakan *"><textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} /></Field>
            )}
            {action.kind === 'proceeds' && (
              <>
                <p className="text-xs text-slate-500">Dicatat oleh Bendahara sebagai penerimaan hasil penjualan barang milik sekolah (disetor sesuai ketentuan yayasan/kas daerah).</p>
                <Field label="Nilai diterima (Rp) *"><RupiahInput value={actForm.proceeds} onChange={(n) => setActForm({ ...actForm, proceeds: n ? String(n) : '' })} /></Field>
                <Field label="Nomor bukti setor / kuitansi"><Input value={actForm.receiptNo} onChange={(e) => setActForm({ ...actForm, receiptNo: e.target.value })} /></Field>
                <Field label="Catatan"><Input value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} /></Field>
              </>
            )}
            {action.kind === 'execute' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Tanggal pelaksanaan"><Input type="date" value={actForm.date} onChange={(e) => setActForm({ ...actForm, date: e.target.value })} /></Field>
                  <Field label="Nomor Berita Acara *"><Input value={actForm.baNumber} onChange={(e) => setActForm({ ...actForm, baNumber: e.target.value })} placeholder="mis. 005/BA-PHS/SMKIT/XII/2026" /></Field>
                  {(action.doc.method === 'PENJUALAN') && <Field label="Hasil penjualan (Rp)"><RupiahInput value={actForm.proceeds} onChange={(n) => setActForm({ ...actForm, proceeds: n ? String(n) : '' })} /></Field>}
                  {(action.doc.method === 'HIBAH' || action.doc.method === 'PENJUALAN' || action.doc.method === 'TUKAR_MENUKAR') && <Field label="Penerima / pembeli"><Input value={actForm.recipient} onChange={(e) => setActForm({ ...actForm, recipient: e.target.value })} /></Field>}
                </div>
                <Field label="Catatan"><textarea className={textareaCls} value={actForm.notes} onChange={(e) => setActForm({ ...actForm, notes: e.target.value })} /></Field>
                <p className="text-[11px] p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {totalUnits(action.doc)} unit akan dikeluarkan dari Buku Inventaris. Data penghapusan tetap tersimpan di halaman ini sebagai arsip.
                </p>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setAction(null)}>Batal</Button>
              <Button type="submit" className={action.kind === 'reject' ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'}>Simpan</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
