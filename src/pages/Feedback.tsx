import React, { useMemo, useState } from 'react';
import {
  MessageSquarePlus, Send, CheckCircle2, Clock, Wrench, XCircle, Inbox, Search, X, Lightbulb, Bug, Sparkles, HelpCircle, Ban,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useCurrentRole } from '../hooks/useCurrentRole';
import { can } from '../store/permissions';
import { getCurrentUser } from '../store/auth';
import { localIsoDate } from '../lib/utils';

/**
 * Masukan & usulan fitur dari seluruh pengguna.
 * Alur status: DIKIRIM → DITERIMA → DITINDAKLANJUTI → SELESAI (atau DITOLAK / DIBATALKAN).
 * Ditinjau Admin Utama & Kepala Sekolah; pengirim dapat melacak statusnya.
 */
type FeedbackStatus = 'DIKIRIM' | 'DITERIMA' | 'DITINDAKLANJUTI' | 'SELESAI' | 'DITOLAK' | 'DIBATALKAN';
type FeedbackCategory = 'FITUR_BARU' | 'PERBAIKAN' | 'MASALAH' | 'LAINNYA';

interface FeedbackHistory { status: FeedbackStatus; by: string; at: string; note?: string }
interface FeedbackItem {
  id: string;
  code: string;
  category: FeedbackCategory;
  menu: string;
  title: string;
  description: string;
  urgency: 'RENDAH' | 'SEDANG' | 'TINGGI';
  submittedBy: string;
  submittedById?: string;
  submitterRole?: string;
  createdAt: string;
  status: FeedbackStatus;
  response?: string;
  history: FeedbackHistory[];
}

const CATEGORY: Record<FeedbackCategory, { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  FITUR_BARU: { label: 'Usulan Fitur Baru', icon: Sparkles, cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  PERBAIKAN: { label: 'Penyempurnaan Fitur', icon: Lightbulb, cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  MASALAH: { label: 'Laporan Masalah / Error', icon: Bug, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  LAINNYA: { label: 'Masukan Lainnya', icon: HelpCircle, cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const STATUS_META: Record<FeedbackStatus, { label: string; cls: string }> = {
  DIKIRIM: { label: 'Terkirim', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  DITERIMA: { label: 'Diterima', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  DITINDAKLANJUTI: { label: 'Ditindaklanjuti', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  SELESAI: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  DITOLAK: { label: 'Tidak Dilanjutkan', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  DIBATALKAN: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const STEPS: { status: FeedbackStatus; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { status: 'DIKIRIM', label: 'Terkirim', icon: Send },
  { status: 'DITERIMA', label: 'Diterima', icon: Inbox },
  { status: 'DITINDAKLANJUTI', label: 'Ditindaklanjuti', icon: Wrench },
  { status: 'SELESAI', label: 'Selesai', icon: CheckCircle2 },
];

const NEXT: Partial<Record<FeedbackStatus, { to: FeedbackStatus; label: string; ask: string }>> = {
  DIKIRIM: { to: 'DITERIMA', label: 'Terima', ask: 'Catatan penerimaan untuk pengirim (opsional):' },
  DITERIMA: { to: 'DITINDAKLANJUTI', label: 'Tindak Lanjuti', ask: 'Rencana tindak lanjut (mis. dijadwalkan dikerjakan pekan ini):' },
  DITINDAKLANJUTI: { to: 'SELESAI', label: 'Tandai Selesai', ask: 'Hasil penyelesaian (mis. fitur sudah tersedia di menu …):' },
};

const MENUS = [
  'Umum / Seluruh Aplikasi', 'Beranda', 'Pengadaan', 'Inventaris Sarpras', 'Bahan Habis Pakai', 'Perpustakaan', 'Pemeliharaan',
  'Stok Opname', 'Penghapusan Aset', 'Fasilitas dan Ruangan', 'Peminjaman', 'Pindai QR / Barcode', 'Laporan', 'Akun & Login',
];

const fmtDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function Tracer({ item }: { item: FeedbackItem }) {
  const stopped = item.status === 'DITOLAK' || item.status === 'DIBATALKAN';
  const reached = (s: FeedbackStatus) => item.history.some((h) => h.status === s);
  const lastIdx = STEPS.reduce((acc, s, i) => (reached(s.status) ? i : acc), 0);
  return (
    <ol className="flex items-start w-full" aria-label="Status tindak lanjut">
      {STEPS.map((s, i) => {
        const h = item.history.find((x) => x.status === s.status);
        const done = !!h;
        const Icon = s.icon;
        return (
          <li key={s.status} className="flex-1 flex flex-col items-center text-center relative min-w-0">
            {i > 0 && (
              <span className={`absolute top-4 right-1/2 w-full h-0.5 -z-0 ${i <= lastIdx && !(!done && stopped) ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-700'}`} />
            )}
            <span
              className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                done ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <span className={`mt-1.5 text-[11px] font-semibold ${done ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}`}>{s.label}</span>
            <span className="text-[10px] text-slate-500 leading-tight px-1 truncate max-w-full">{h ? fmtDate(h.at) : '—'}</span>
          </li>
        );
      })}
      {stopped && (
        <li className="flex-1 flex flex-col items-center text-center relative min-w-0">
          <span className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center border-2 bg-rose-500 border-rose-500 text-white">
            {item.status === 'DITOLAK' ? <XCircle className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
          </span>
          <span className="mt-1.5 text-[11px] font-semibold text-rose-700">{STATUS_META[item.status].label}</span>
          <span className="text-[10px] text-slate-500 leading-tight px-1 truncate max-w-full">{fmtDate(item.history[item.history.length - 1]?.at)}</span>
        </li>
      )}
    </ol>
  );
}

export default function Feedback() {
  const role = useCurrentRole();
  const me = getCurrentUser();
  const canManage = can(role, 'feedback.manage');
  const canSubmit = can(role, 'feedback.submit') || canManage;
  const [items, setItems] = useLocalStorage<FeedbackItem[]>('iq-feedback', []);
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | 'AKTIF' | FeedbackStatus>('SEMUA');
  const [scope, setScope] = useState<'SEMUA' | 'SAYA'>(canManage ? 'SEMUA' : 'SAYA');
  const [query, setQuery] = useState('');
  const emptyForm = { category: 'FITUR_BARU' as FeedbackCategory, menu: MENUS[0], title: '', description: '', urgency: 'SEDANG' as FeedbackItem['urgency'] };
  const [form, setForm] = useState(emptyForm);

  const isMine = (f: FeedbackItem) => (f.submittedById ? f.submittedById === me?.id : f.submittedBy === me?.name);
  const list = Array.isArray(items) ? items : [];
  // Selain pengelola, pengguna hanya melihat masukan miliknya sendiri
  const visible = list.filter((f) => (canManage ? scope === 'SEMUA' || isMine(f) : isMine(f)));
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visible.filter((f) => {
      if (statusFilter === 'AKTIF' && !['DIKIRIM', 'DITERIMA', 'DITINDAKLANJUTI'].includes(f.status)) return false;
      if (statusFilter !== 'SEMUA' && statusFilter !== 'AKTIF' && f.status !== statusFilter) return false;
      if (!q) return true;
      return [f.code, f.title, f.description, f.submittedBy, f.menu].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [visible, statusFilter, query]);

  const stats = {
    total: visible.length,
    waiting: visible.filter((f) => f.status === 'DIKIRIM').length,
    progress: visible.filter((f) => f.status === 'DITERIMA' || f.status === 'DITINDAKLANJUTI').length,
    done: visible.filter((f) => f.status === 'SELESAI').length,
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) return;
    const now = new Date().toISOString();
    const item: FeedbackItem = {
      id: `fb-${Date.now()}`,
      code: `USL-${localIsoDate().replace(/-/g, '').slice(2)}-${String(Date.now()).slice(-4)}`,
      ...form,
      title: form.title.trim(),
      description: form.description.trim(),
      submittedBy: me?.name || 'Pengguna',
      submittedById: me?.id,
      submitterRole: role,
      createdAt: now,
      status: 'DIKIRIM',
      history: [{ status: 'DIKIRIM', by: me?.name || 'Pengguna', at: now }],
    };
    setItems([item, ...list]);
    setForm(emptyForm);
    setShowForm(false);
    setScope(canManage ? scope : 'SAYA');
    alert(`Terima kasih! Masukan Anda terkirim dengan nomor ${item.code}. Pantau statusnya di halaman ini.`);
  };

  const changeStatus = (f: FeedbackItem, to: FeedbackStatus, note?: string) => {
    const now = new Date().toISOString();
    setItems(list.map((x) => (x.id === f.id
      ? { ...x, status: to, response: note?.trim() ? note.trim() : x.response, history: [...(x.history || []), { status: to, by: me?.name || 'Pengguna', at: now, note: note?.trim() || undefined }] }
      : x)));
  };

  const advance = (f: FeedbackItem) => {
    const step = NEXT[f.status];
    if (!step) return;
    const note = window.prompt(step.ask, '');
    if (note === null) return;
    changeStatus(f, step.to, note);
  };
  const reject = (f: FeedbackItem) => {
    const note = window.prompt('Alasan masukan tidak dilanjutkan (akan dilihat pengirim):', '');
    if (note === null) return;
    if (!note.trim()) return alert('Mohon tuliskan alasannya agar pengirim memahami keputusan ini.');
    changeStatus(f, 'DITOLAK', note);
  };
  const cancel = (f: FeedbackItem) => {
    if (window.confirm(`Batalkan masukan "${f.title}"?`)) changeStatus(f, 'DIBATALKAN');
  };

  const statTiles = [
    { label: canManage && scope === 'SEMUA' ? 'Total Masukan' : 'Masukan Saya', value: stats.total, icon: MessageSquarePlus, cls: 'text-slate-700' },
    { label: 'Menunggu Diterima', value: stats.waiting, icon: Clock, cls: 'text-amber-600' },
    { label: 'Sedang Diproses', value: stats.progress, icon: Wrench, cls: 'text-indigo-600' },
    { label: 'Selesai', value: stats.done, icon: CheckCircle2, cls: 'text-emerald-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="page-hero">
        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="flex-1 min-w-0">
            <h1 className="hero-title">
              <span className="hero-accent">Masukan</span> & Usulan Fitur
            </h1>
            <p className="hero-desc">
              Sampaikan ide, kebutuhan, atau kendala saat memakai SIM Sarpras. Usulan ditinjau Admin dan Kepala Sekolah, dan Anda dapat memantau
              statusnya: terkirim, diterima, ditindaklanjuti, hingga selesai.
            </p>
          </div>
          {canSubmit && (
            <div className="shrink-0">
              <Button onClick={() => setShowForm(true)} className="hero-btn-primary">
                <MessageSquarePlus className="w-4 h-4 mr-1.5" /> Kirim Masukan
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statTiles.map((t) => (
          <div key={t.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t.label}</span>
              <t.icon className={`w-4 h-4 ${t.cls}`} />
            </div>
            <div className={`mt-2 text-2xl font-bold ${t.cls}`}>{t.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative w-full md:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nomor, judul, pengirim…" className="pl-9" />
        </div>
        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
        >
          <option value="SEMUA">Semua status</option>
          <option value="AKTIF">Masih diproses</option>
          {(Object.keys(STATUS_META) as FeedbackStatus[]).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
        {canManage && (
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-white dark:bg-slate-900">
            {(['SEMUA', 'SAYA'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 h-9 text-xs font-semibold rounded-md ${scope === s ? 'bg-[#33475C] text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                {s === 'SEMUA' ? 'Semua pengguna' : 'Masukan saya'}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <MessageSquarePlus className="w-8 h-8 mx-auto text-slate-400" />
          <p className="mt-3 font-semibold text-slate-700 dark:text-slate-200">Belum ada masukan</p>
          <p className="text-sm text-slate-500 mt-1">
            {canManage ? 'Masukan dan usulan dari pengguna akan tampil di sini.' : 'Punya ide agar SIM Sarpras makin memudahkan pekerjaan? Kirimkan masukan Anda.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((f) => {
            const cat = CATEGORY[f.category] || CATEGORY.LAINNYA;
            const next = NEXT[f.status];
            const notes = (f.history || []).filter((h) => h.note);
            return (
              <article key={f.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-start gap-3 justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">{f.code}</span>
                      <Badge className={`border font-medium ${cat.cls}`}><cat.icon className="w-3 h-3 mr-1" />{cat.label}</Badge>
                      <Badge className={`border font-medium ${STATUS_META[f.status].cls}`}>{STATUS_META[f.status].label}</Badge>
                      {f.urgency === 'TINGGI' && <Badge className="border font-medium bg-orange-50 text-orange-700 border-orange-200">Mendesak</Badge>}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{f.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{f.description}</p>
                    <p className="text-xs text-slate-500">
                      Menu: <b>{f.menu}</b> • Dari <b>{f.submittedBy}</b>{f.submitterRole ? ` (${f.submitterRole})` : ''} • {fmtDate(f.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {canManage && next && (
                      <Button size="sm" className="h-8 text-xs" onClick={() => advance(f)}>{next.label}</Button>
                    )}
                    {canManage && next && (
                      <Button size="sm" variant="outline" className="h-8 text-xs text-rose-700" onClick={() => reject(f)}>Tidak Dilanjutkan</Button>
                    )}
                    {!canManage && isMine(f) && f.status === 'DIKIRIM' && (
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => cancel(f)}><X className="w-3.5 h-3.5 mr-1" />Batalkan</Button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 px-3 py-4">
                  <Tracer item={f} />
                </div>

                {notes.length > 0 && (
                  <ul className="space-y-1.5">
                    {notes.map((h, i) => (
                      <li key={i} className="text-xs text-slate-600 dark:text-slate-300 border-l-2 border-slate-300 dark:border-slate-600 pl-2.5">
                        <b>{STATUS_META[h.status].label}</b> oleh {h.by} • {fmtDate(h.at)}
                        <span className="block text-slate-700 dark:text-slate-200">{h.note}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start sm:items-center-safe justify-center z-50 p-3 overflow-y-auto">
          <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg my-6 p-5 space-y-4 border border-slate-100 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Kirim Masukan / Usulan</h3>
                <p className="text-xs text-slate-500 mt-1">Diteruskan ke Admin Utama dan Kepala Sekolah. Anda akan melihat perkembangan statusnya di halaman ini.</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="space-y-1.5">
              <span className="text-sm font-medium">Jenis masukan</span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(CATEGORY) as FeedbackCategory[]).map((c) => {
                  const C = CATEGORY[c];
                  return (
                    <label key={c} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${form.category === c ? 'border-[#33475C] bg-slate-50 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-700'}`}>
                      <input type="radio" name="fb-cat" className="sr-only" checked={form.category === c} onChange={() => setForm({ ...form, category: c })} />
                      <C.icon className="w-4 h-4 text-slate-500" /> {C.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fb-menu" className="text-sm font-medium">Menu terkait</label>
                <select id="fb-menu" value={form.menu} onChange={(e) => setForm({ ...form, menu: e.target.value })} className="w-full h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2 text-sm">
                  {MENUS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="fb-urg" className="text-sm font-medium">Tingkat kebutuhan</label>
                <select id="fb-urg" value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value as any })} className="w-full h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2 text-sm">
                  <option value="RENDAH">Rendah</option>
                  <option value="SEDANG">Sedang</option>
                  <option value="TINGGI">Tinggi (menghambat kerja)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fb-title" className="text-sm font-medium">Judul singkat *</label>
              <Input id="fb-title" required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Ekspor KIR ruangan ke Excel" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="fb-desc" className="text-sm font-medium">Uraian *</label>
              <textarea
                id="fb-desc"
                required
                rows={5}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Jelaskan kebutuhan atau kendalanya, dan bagaimana fitur ini membantu pekerjaan Anda."
                className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
              <Button type="submit"><Send className="w-4 h-4 mr-1.5" />Kirim Masukan</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
