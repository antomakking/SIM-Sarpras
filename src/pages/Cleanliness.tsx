import React, { useMemo, useState } from 'react';
import {
  SprayCan, ClipboardCheck, Plus, X, Search, CalendarClock, History, LayoutGrid, ListChecks, MapPin, Pencil, Trash2,
  Download, AlertTriangle, CheckCircle2, Info, Building2, ExternalLink,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, Cell } from 'recharts';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useCurrentRole } from '../hooks/useCurrentRole';
import { can } from '../store/permissions';
import { getCurrentUser } from '../store/auth';
import { localIsoDate, cn } from '../lib/utils';
import { useSdmDirectory } from '../lib/sdmDirectory';
import {
  SECTIONS, SCALE, FREQUENCIES, PERIODS, sectionOf, sectionForRoom, frequencyOf, scoreOf, bandOf, fmtScore, periodStart,
  computeIndex, weeklyTrend, newId, KEBERSIHAN_APP_URL,
  type CleanArea, type CleanCheck, type ItemScore, type PeriodId, type SectionId, type AreaStat,
} from '../lib/cleanliness';

type Tab = 'RINGKASAN' | 'RIWAYAT' | 'AREA' | 'BUTIR';

const fmtDate = (iso?: string) => {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
const fmtTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
};

/** Lingkaran indeks 0–100. */
function IndexRing({ value, size = 132, stroke = 12, label }: { value: number | null; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  const band = bandOf(value);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" strokeWidth={stroke} fill="none" className="text-slate-100 dark:text-slate-800" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={band.ring} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={cn('font-extrabold tracking-tight', size >= 120 ? 'text-3xl' : 'text-xl', band.text)}>{fmtScore(value)}</span>
        {label && <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>}
      </div>
    </div>
  );
}

function ScoreBadge({ value, className }: { value: number | null | undefined; className?: string }) {
  const band = bandOf(value);
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', band.soft, className)}>
      {value === null || value === undefined ? 'Belum dinilai' : <>{fmtScore(value)} <span className="font-medium opacity-80">• {band.label}</span></>}
    </span>
  );
}

function Bar100({ value }: { value: number | null }) {
  const band = bandOf(value);
  return (
    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
      <div className={cn('h-full rounded-full transition-all', band.bar)} style={{ width: `${value === null ? 0 : Math.max(2, value)}%` }} />
    </div>
  );
}

const selectCls = 'w-full h-10 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2 text-sm';

/* ------------------------------ Form penilaian ------------------------------ */

function InspectModal({
  areas, existing, presetAreaId, onClose, onSave,
}: {
  areas: CleanArea[];
  existing?: CleanCheck;
  presetAreaId?: string;
  onClose: () => void;
  onSave: (c: CleanCheck) => void;
}) {
  const me = getCurrentUser();
  const today = localIsoDate();
  const [areaId, setAreaId] = useState(existing?.areaId || presetAreaId || '');
  const [date, setDate] = useState(existing?.date || today);
  const [scores, setScores] = useState<Record<string, ItemScore>>(existing?.scores || {});
  const [note, setNote] = useState(existing?.note || '');
  const [error, setError] = useState('');
  const area = areas.find((a) => a.id === areaId);
  const section = sectionOf(area?.section);
  const criteria = area ? section.criteria : [];
  const filled = criteria.filter((c) => scores[c.id] !== undefined).length;
  const relevant: Record<string, ItemScore> = {};
  for (const c of criteria) if (scores[c.id] !== undefined) relevant[c.id] = scores[c.id];
  const score = scoreOf(relevant);
  const grouped = SECTIONS.map((s) => ({ s, list: areas.filter((a) => a.section === s.id) })).filter((g) => g.list.length);

  const setAll = (v: ItemScore) => setScores(Object.fromEntries(criteria.map((c) => [c.id, v])) as Record<string, ItemScore>);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!area) return setError('Pilih area yang dinilai.');
    if (date > today) return setError('Tanggal pemeriksaan tidak boleh melewati hari ini.');
    if (filled < criteria.length) return setError(`Masih ada ${criteria.length - filled} butir yang belum dinilai. Pilih "Tidak ada" bila butir tidak berlaku.`);
    if (score === null) return setError('Minimal satu butir harus dinilai 1–4.');
    const now = new Date().toISOString();
    onSave({
      ...(existing || {}),
      id: existing?.id || newId('kb'),
      name: `${area.name} ${date}`,
      areaId: area.id,
      areaName: area.name,
      section: area.section,
      date,
      at: existing?.at || now,
      inspectorId: existing?.inspectorId ?? me?.id,
      inspectorName: existing?.inspectorName || me?.name || 'Pemeriksa',
      inspectorRole: existing?.inspectorRole || me?.role,
      scores: relevant,
      score,
      note: note.trim() || undefined,
      ...(existing ? { updatedAt: now, updatedBy: me?.name } : {}),
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center z-50 p-3 overflow-y-auto">
      <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl my-6 border border-slate-100 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-emerald-600" /> {existing ? 'Ubah Penilaian Kebersihan' : 'Nilai Kebersihan Area'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">Beri nilai setiap butir: 1 Kotor, 2 Kurang bersih, 3 Bersih, 4 Sangat bersih. Nilai area dihitung otomatis menjadi 0–100.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="kb-area" className="text-sm font-medium">Area *</label>
              <select id="kb-area" value={areaId} disabled={!!existing} onChange={(e) => { setAreaId(e.target.value); setScores({}); setError(''); }} className={selectCls}>
                <option value="">Pilih area…</option>
                {grouped.map(({ s, list }) => (
                  <optgroup key={s.id} label={s.label}>
                    {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="kb-date" className="text-sm font-medium">Tanggal *</label>
              <Input id="kb-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          {area ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 px-3 py-2">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  <b>{section.label}</b> • {criteria.length} butir{area.pic ? <> • PJ: <b>{area.pic}</b></> : null}
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  Isi cepat:
                  {SCALE.map((s) => (
                    <button key={s.value} type="button" onClick={() => setAll(s.value)} className={cn('h-7 px-2 rounded-md border font-semibold bg-white dark:bg-slate-900', s.cls)}>
                      Semua {s.value}
                    </button>
                  ))}
                </span>
              </div>

              <ol className="space-y-2.5">
                {criteria.map((c, i) => {
                  const v = scores[c.id];
                  return (
                    <li key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                        <span className="text-slate-400 mr-1.5">{i + 1}.</span>{c.label}
                      </p>
                      <div className="mt-2 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={c.label}>
                        {SCALE.map((s) => (
                          <button
                            key={s.value} type="button" role="radio" aria-checked={v === s.value}
                            onClick={() => setScores({ ...scores, [c.id]: s.value })}
                            className={cn('rounded-lg border px-1 py-1.5 text-center leading-tight transition', v === s.value ? s.activeCls : cn('bg-white dark:bg-slate-900', s.cls))}
                          >
                            <span className="block text-sm font-bold">{s.value}</span>
                            <span className="block text-[10px] font-medium">{s.label}</span>
                          </button>
                        ))}
                        <button
                          type="button" role="radio" aria-checked={v === 0}
                          onClick={() => setScores({ ...scores, [c.id]: 0 })}
                          className={cn('rounded-lg border px-1 py-1.5 text-center leading-tight transition', v === 0 ? 'bg-slate-600 border-slate-600 text-white' : 'bg-white dark:bg-slate-900 border-slate-200 text-slate-500')}
                        >
                          <span className="block text-sm font-bold">–</span>
                          <span className="block text-[10px] font-medium">Tidak ada</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="space-y-1.5">
                <label htmlFor="kb-note" className="text-sm font-medium">Catatan / tindak lanjut</label>
                <textarea
                  id="kb-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)}
                  placeholder="mis. Tempat sampah kelas penuh, mohon wali kelas mengingatkan piket."
                  className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">Pilih area untuk menampilkan butir penilaian.</p>
          )}
          {error && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" />{error}</p>}
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 p-4 border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 rounded-b-2xl">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">Nilai area:</span>
            <ScoreBadge value={score} />
            {area && <span className="text-xs text-slate-400">{filled}/{criteria.length} butir</span>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
            <Button type="submit"><CheckCircle2 className="w-4 h-4 mr-1.5" />Simpan Penilaian</Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* --------------------------- Detail satu penilaian -------------------------- */

function CheckDetail({ check, canEdit, canDelete, onEdit, onDelete, onClose }: {
  check: CleanCheck; canEdit: boolean; canDelete: boolean; onEdit: () => void; onDelete: () => void; onClose: () => void;
}) {
  const section = sectionOf(check.section);
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center z-50 p-3 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg my-6 p-5 space-y-4 border border-slate-100 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">{check.areaName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{section.label} • {fmtDate(check.date)} • dinilai {check.inspectorName}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex items-center gap-4">
          <IndexRing value={check.score} size={88} stroke={9} />
          <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
            <ScoreBadge value={check.score} />
            {check.updatedAt && <p className="text-xs text-slate-500">Diubah {check.updatedBy} • {fmtDate(check.updatedAt.slice(0, 10))} {fmtTime(check.updatedAt)}</p>}
          </div>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          {section.criteria.map((c) => {
            const v = check.scores?.[c.id];
            const s = SCALE.find((x) => x.value === v);
            return (
              <li key={c.id} className="flex items-start justify-between gap-3 py-2">
                <span className="text-slate-700 dark:text-slate-200">{c.label}</span>
                <span className={cn('shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold', s ? s.activeCls : 'border-slate-200 text-slate-500')}>
                  {s ? `${s.value} ${s.label}` : v === 0 ? 'Tidak ada' : '–'}
                </span>
              </li>
            );
          })}
        </ul>
        {check.note && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-sm text-amber-900 dark:text-amber-100 whitespace-pre-line">
            <b className="block text-xs uppercase tracking-wide mb-1">Catatan</b>{check.note}
          </div>
        )}
        <div className="flex justify-between gap-2">
          {canDelete ? (
            <Button type="button" variant="outline" className="text-rose-700" onClick={onDelete}><Trash2 className="w-4 h-4 mr-1.5" />Hapus</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Tutup</Button>
            {canEdit && <Button type="button" onClick={onEdit}><Pencil className="w-4 h-4 mr-1.5" />Ubah</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- Form area -------------------------------- */

function AreaModal({ area, onClose, onSave }: { area?: CleanArea; onClose: () => void; onSave: (a: CleanArea) => void }) {
  const pegawai = useSdmDirectory();
  const [form, setForm] = useState<CleanArea>(
    area || { id: newId('ka'), name: '', section: 'KELAS', frequency: 'MINGGUAN', active: true, pic: '' },
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim(), pic: form.pic?.trim() || undefined, createdAt: form.createdAt || new Date().toISOString() });
  };
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start sm:items-center justify-center z-50 p-3 overflow-y-auto">
      <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md my-6 p-5 space-y-4 border border-slate-100 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white">{area ? 'Ubah Area' : 'Tambah Area'}</h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ka-name" className="text-sm font-medium">Nama area *</label>
          <Input id="ka-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="mis. Toilet Putra Lantai 1" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ka-sec" className="text-sm font-medium">Bagian</label>
          <select id="ka-sec" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value as SectionId })} className={selectCls}>
            {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <p className="text-[11px] text-slate-500">Bagian menentukan butir penilaian dan kelompok indeks di beranda.</p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ka-freq" className="text-sm font-medium">Jadwal pemeriksaan</label>
          <select id="ka-freq" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as CleanArea['frequency'] })} className={selectCls}>
            {FREQUENCIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ka-pic" className="text-sm font-medium">Penanggung jawab kebersihan</label>
          <Input id="ka-pic" list="ka-pic-list" value={form.pic || ''} onChange={(e) => setForm({ ...form, pic: e.target.value })} placeholder="mis. Wali kelas / petugas kebersihan" />
          <datalist id="ka-pic-list">{pegawai.map((p) => <option key={p.id} value={p.nama} />)}</datalist>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active !== false} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Area aktif dinilai (hapus centang bila sementara tidak dipakai)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit">Simpan</Button>
        </div>
      </form>
    </div>
  );
}

/* --------------------------------- Halaman --------------------------------- */

const QUICK_AREAS: { name: string; section: SectionId }[] = [
  { name: 'Toilet Putra', section: 'TOILET' },
  { name: 'Toilet Putri', section: 'TOILET' },
  { name: 'Toilet Guru', section: 'TOILET' },
  { name: 'Masjid / Musala', section: 'IBADAH' },
  { name: 'Tempat Wudhu', section: 'IBADAH' },
  { name: 'Halaman & Lapangan', section: 'UMUM' },
  { name: 'Area Parkir', section: 'UMUM' },
];

export default function Cleanliness() {
  const role = useCurrentRole();
  const me = getCurrentUser();
  // Penilaian dan pengaturan area dilakukan di Aplikasi Kebersihan (terpisah); SIM Sarpras hanya menampilkan hasilnya.
  const isInspector = can(role, 'cleaning.manage');
  const canInspect = false;
  const canManage = false;
  const [areasRaw, setAreas] = useLocalStorage<CleanArea[]>('iq-clean-areas', []);
  const [checksRaw, setChecks] = useLocalStorage<CleanCheck[]>('iq-clean-checks', []);
  const [rooms] = useLocalStorage<any[]>('iq-rooms', []);
  const areas = Array.isArray(areasRaw) ? areasRaw : [];
  const checks = Array.isArray(checksRaw) ? checksRaw : [];

  const [tab, setTab] = useState<Tab>('RINGKASAN');
  const [period, setPeriod] = useState<PeriodId>('30');
  const [sectionFilter, setSectionFilter] = useState<SectionId | 'SEMUA'>('SEMUA');
  const [query, setQuery] = useState('');
  const [inspect, setInspect] = useState<{ areaId?: string; check?: CleanCheck } | null>(null);
  const [detail, setDetail] = useState<CleanCheck | null>(null);
  const [editArea, setEditArea] = useState<CleanArea | 'NEW' | null>(null);
  const [historySection, setHistorySection] = useState<SectionId | 'SEMUA'>('SEMUA');

  const from = periodStart(period);
  const stats = useMemo(() => computeIndex(areas, checks, from), [areas, checks, from]);
  const trend = useMemo(() => weeklyTrend(areas, checks, 8), [areas, checks]);
  const activeAreas = areas.filter((a) => a.active !== false);
  const overallBand = bandOf(stats.overall);

  const linkedRoomIds = new Set(areas.map((a) => a.roomId).filter(Boolean));
  const newRooms = (Array.isArray(rooms) ? rooms : []).filter((r) => r?.id && !linkedRoomIds.has(r.id) && !areas.some((a) => a.name.trim().toLowerCase() === String(r.name || '').trim().toLowerCase()));

  const importRooms = () => {
    if (!newRooms.length) return;
    const now = new Date().toISOString();
    const added: CleanArea[] = newRooms.map((r) => {
      const section = sectionForRoom(r);
      return { id: newId('ka'), name: String(r.name), section, roomId: r.id, frequency: sectionOf(section).frequency, active: true, createdAt: now };
    });
    setAreas((prev) => [...(Array.isArray(prev) ? prev : []), ...added]);
  };

  const addQuick = (q: { name: string; section: SectionId }) =>
    setAreas((prev) => [...(Array.isArray(prev) ? prev : []), { id: newId('ka'), name: q.name, section: q.section, frequency: 'MINGGUAN', active: true, createdAt: new Date().toISOString() }]);

  const saveArea = (a: CleanArea) => {
    setAreas((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a];
    });
    // Nama/bagian baru juga dipakai pada riwayat penilaian area ini
    setChecks((prev) => (Array.isArray(prev) ? prev : []).map((c) => (c.areaId === a.id && (c.areaName !== a.name || c.section !== a.section) ? { ...c, areaName: a.name, section: a.section, name: `${a.name} ${c.date}` } : c)));
    setEditArea(null);
  };

  const removeArea = (a: CleanArea) => {
    const n = checks.filter((c) => c.areaId === a.id).length;
    if (n && !window.confirm(`Area "${a.name}" punya ${n} riwayat penilaian. Riwayatnya tetap disimpan tetapi area tidak lagi tampil. Lanjut hapus? (Bila hanya sementara, cukup nonaktifkan area.)`)) return;
    if (!n && !window.confirm(`Hapus area "${a.name}"?`)) return;
    setAreas((prev) => (Array.isArray(prev) ? prev : []).filter((x) => x.id !== a.id));
  };

  const saveCheck = (c: CleanCheck) => {
    setChecks((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list];
    });
    setInspect(null);
    setDetail(null);
  };

  const deleteCheck = (c: CleanCheck) => {
    if (!window.confirm(`Hapus penilaian ${c.areaName} tanggal ${fmtDate(c.date)}?`)) return;
    setChecks((prev) => (Array.isArray(prev) ? prev : []).filter((x) => x.id !== c.id));
    setDetail(null);
  };

  const canEditCheck = (c: CleanCheck) => canManage || (canInspect && (c.inspectorId ? c.inspectorId === me?.id : c.inspectorName === me?.name));

  const filteredAreaStats = stats.areaStats
    .filter((s) => sectionFilter === 'SEMUA' || s.area.section === sectionFilter)
    .filter((s) => !query.trim() || s.area.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (a.index ?? 999) - (b.index ?? 999) || a.area.name.localeCompare(b.area.name, 'id'));
  const dueList = stats.areaStats.filter((s) => s.due).sort((a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999));

  const history = checks
    .filter((c) => historySection === 'SEMUA' || c.section === historySection)
    .filter((c) => !query.trim() || `${c.areaName} ${c.inspectorName}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)));

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const rows = history.map((c) => {
      const sec = sectionOf(c.section);
      const row: Record<string, string | number> = {
        Tanggal: c.date, Area: c.areaName, Bagian: sec.label, Nilai: c.score, Kategori: bandOf(c.score).label, Pemeriksa: c.inspectorName, Catatan: c.note || '',
      };
      return row;
    });
    const areaRows = stats.areaStats.map((s) => ({
      Area: s.area.name, Bagian: sectionOf(s.area.section).label, [`Indeks (${PERIODS.find((p) => p.id === period)?.label})`]: s.index ?? '',
      'Jumlah pemeriksaan': s.checks, 'Pemeriksaan terakhir': s.lastEver?.date || '', 'Penanggung jawab': s.area.pic || '',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(areaRows), 'Indeks Area');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Riwayat Penilaian');
    XLSX.writeFile(wb, `Kebersihan Sekolah ${localIsoDate()}.xlsx`);
  };

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }[] = [
    { id: 'RINGKASAN', label: 'Beranda Indeks', icon: LayoutGrid, show: true },
    { id: 'RIWAYAT', label: 'Riwayat Penilaian', icon: History, show: true },
    { id: 'AREA', label: 'Area & Jadwal', icon: MapPin, show: true },
    { id: 'BUTIR', label: 'Butir Penilaian', icon: ListChecks, show: true },
  ];

  return (
    <div className="space-y-6">
      <div className="page-hero">
        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="flex-1 min-w-0">
            <h1 className="hero-title"><span className="hero-accent">Kebersihan</span> Sekolah</h1>
            <p className="hero-desc">
              Pemantauan kebersihan ruang kelas, ruang guru, ruang pimpinan, toilet, masjid, dan area umum. Setiap area dinilai berkala oleh
              pemeriksa di Aplikasi Kebersihan, lalu dirangkum menjadi indeks 0–100 untuk sekolah dan setiap bagian.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button variant="outline" className="hero-btn" onClick={exportExcel}><Download className="w-4 h-4 mr-1.5" />Unduh Excel</Button>
            {canInspect && activeAreas.length > 0 && (
              <Button className="hero-btn-primary" onClick={() => setInspect({})}><ClipboardCheck className="w-4 h-4 mr-1.5" />Nilai Kebersihan</Button>
            )}
            {isInspector && (
              <a href={KEBERSIHAN_APP_URL} target="_blank" rel="noopener" className="hero-btn-primary inline-flex items-center justify-center h-10 px-4 rounded-xl text-sm font-semibold">
                <ExternalLink className="w-4 h-4 mr-1.5" />Buka Aplikasi Kebersihan
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {tabs.filter((t) => t.show).map((t) => (
          <button
            key={t.id} type="button" onClick={() => setTab(t.id)}
            className={cn('inline-flex items-center gap-1.5 px-3 h-10 text-sm font-semibold border-b-2 -mb-px', tab === t.id ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400' : 'border-transparent text-slate-500 hover:text-slate-700')}
          >
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {activeAreas.length === 0 && tab !== 'BUTIR' && tab !== 'AREA' && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
          <SprayCan className="w-8 h-8 mx-auto text-slate-400" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">Belum ada area yang dipantau</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {canManage
              ? 'Mulai dengan mengambil daftar ruangan yang sudah ada, lalu tambahkan toilet, masjid, dan area umum.'
              : isInspector
                ? 'Daftar area dan penilaian diisi di Aplikasi Kebersihan dengan akun yang sama. Hasilnya otomatis tampil di sini.'
                : 'Waka Sarpras atau Kepala Sekolah akan menyiapkan daftar area yang dinilai.'}
          </p>
          {canManage && (
            <div className="flex flex-wrap justify-center gap-2">
              {newRooms.length > 0 && <Button onClick={importRooms}><Building2 className="w-4 h-4 mr-1.5" />Ambil {newRooms.length} ruangan dari Fasilitas dan Ruangan</Button>}
              <Button variant="outline" onClick={() => setTab('AREA')}><MapPin className="w-4 h-4 mr-1.5" />Kelola area</Button>
            </div>
          )}
        </div>
      )}

      {tab === 'RINGKASAN' && activeAreas.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Periode:</span>
            {PERIODS.map((p) => (
              <button
                key={p.id} type="button" onClick={() => setPeriod(p.id)}
                className={cn('h-8 px-3 rounded-full text-xs font-semibold border', period === p.id ? 'bg-[#33475C] border-[#33475C] text-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300')}
              >
                {p.label}
              </button>
            ))}
            <span className="text-[11px] text-slate-400">sejak {fmtDate(from)}</span>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-5">
              <IndexRing value={stats.overall} label="Indeks umum" />
              <div className="min-w-0 space-y-2">
                <p className={cn('text-lg font-bold', overallBand.text)}>{overallBand.label}</p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {stats.ratedAreas} dari {stats.totalAreas} area sudah dinilai • {stats.checksInPeriod} pemeriksaan dalam periode ini.
                </p>
                {stats.dueCount > 0 && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />{stats.dueCount} area perlu dicek</p>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-bold text-slate-800 dark:text-white">Indeks umum per pekan</h2>
                <span className="text-[11px] text-slate-400">8 pekan terakhir</span>
              </div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} ticks={[0, 50, 75, 90, 100]} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(v: any) => [v === null ? 'Belum dinilai' : fmtScore(Number(v)), 'Indeks']} />
                    <Bar dataKey="indeks" radius={[6, 6, 0, 0]}>
                      {trend.map((t, i) => <Cell key={i} fill={bandOf(t.indeks).ring} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">Indeks per bagian</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stats.sectionStats.map((s) => (
                <button
                  key={s.section.id} type="button"
                  onClick={() => setSectionFilter(sectionFilter === s.section.id ? 'SEMUA' : s.section.id)}
                  className={cn('text-left rounded-2xl border bg-white dark:bg-slate-900 p-4 space-y-2 transition hover:shadow-md', sectionFilter === s.section.id ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-800')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{s.section.label}</span>
                    <span className={cn('text-2xl font-extrabold', bandOf(s.index).text)}>{fmtScore(s.index)}</span>
                  </div>
                  <Bar100 value={s.index} />
                  <p className="text-[11px] text-slate-500">{bandOf(s.index).label} • {s.rated}/{s.areas} area dinilai</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                  Indeks per area{sectionFilter !== 'SEMUA' ? ` • ${sectionOf(sectionFilter).label}` : ''}
                </h2>
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari area…" className="pl-8 h-9" />
                </div>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAreaStats.map((s) => <AreaRow key={s.area.id} s={s} canInspect={canInspect} onInspect={() => setInspect({ areaId: s.area.id })} onOpen={() => s.last && setDetail(s.last)} />)}
                {filteredAreaStats.length === 0 && <li className="p-6 text-center text-sm text-slate-500">Tidak ada area yang cocok.</li>}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5"><CalendarClock className="w-4 h-4 text-amber-600" />Perlu dicek</h2>
                <p className="text-[11px] text-slate-500">Area yang sudah melewati jadwal pemeriksaannya.</p>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                {dueList.map((s) => (
                  <li key={s.area.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{s.area.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {s.daysSince === null ? 'Belum pernah dinilai' : `Terakhir ${s.daysSince} hari lalu`} • {frequencyOf(s.area.frequency).label.toLowerCase()}
                      </p>
                    </div>
                    {canInspect && <Button size="sm" variant="soft" className="h-8 text-xs shrink-0" onClick={() => setInspect({ areaId: s.area.id })}>Nilai</Button>}
                  </li>
                ))}
                {dueList.length === 0 && <li className="p-6 text-center text-sm text-emerald-700 flex flex-col items-center gap-1"><CheckCircle2 className="w-5 h-5" />Semua area sudah dicek sesuai jadwal.</li>}
              </ul>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            Kategori: 90–100 Sangat bersih • 75–89 Bersih • 60–74 Cukup • di bawah 60 Perlu perhatian. Indeks area adalah rata-rata nilai pemeriksaan dalam periode;
            indeks bagian dan indeks umum adalah rata-rata indeks area yang sudah dinilai.
          </p>
        </>
      )}

      {tab === 'RIWAYAT' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari area atau pemeriksa…" className="pl-9" />
            </div>
            <select aria-label="Bagian" value={historySection} onChange={(e) => setHistorySection(e.target.value as any)} className={cn(selectCls, 'sm:w-60')}>
              <option value="SEMUA">Semua bagian</option>
              {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">Belum ada penilaian.</div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.slice(0, 300).map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setDetail(c)} className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{c.areaName}</p>
                        <p className="text-[11px] text-slate-500">{fmtDate(c.date)} • {sectionOf(c.section).short} • {c.inspectorName}{c.note ? ' • ada catatan' : ''}</p>
                      </div>
                      <ScoreBadge value={c.score} />
                    </button>
                  </li>
                ))}
              </ul>
              {history.length > 300 && <p className="p-3 text-center text-xs text-slate-500">Menampilkan 300 penilaian terbaru. Unduh Excel untuk riwayat lengkap.</p>}
            </div>
          )}
        </div>
      )}

      {tab === 'AREA' && (
        <div className="space-y-4">
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setEditArea('NEW')}><Plus className="w-4 h-4 mr-1.5" />Tambah Area</Button>
              {newRooms.length > 0 && (
                <Button variant="outline" onClick={importRooms}><Building2 className="w-4 h-4 mr-1.5" />Ambil {newRooms.length} ruangan dari Fasilitas dan Ruangan</Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Daftar area dan jadwal diatur Waka Sarpras dan Kepala Sekolah di Aplikasi Kebersihan.</p>
          )}
          {canManage && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 mr-1">Tambah cepat:</span>
              {QUICK_AREAS.filter((q) => !areas.some((a) => a.name.toLowerCase() === q.name.toLowerCase())).map((q) => (
                <button key={q.name} type="button" onClick={() => addQuick(q)} className="h-7 px-2.5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700">
                  + {q.name}
                </button>
              ))}
            </div>
          )}
          {SECTIONS.map((s) => {
            const list = areas.filter((a) => a.section === s.id);
            if (!list.length) return null;
            return (
              <div key={s.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white">{s.label}</h3>
                  <span className="text-[11px] text-slate-500">{list.length} area</span>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className={cn('text-sm font-medium truncate', a.active === false ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100')}>{a.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {frequencyOf(a.frequency).label}{a.pic ? ` • PJ: ${a.pic}` : ''}{a.roomId ? ' • dari daftar Ruangan' : ''}{a.active === false ? ' • nonaktif' : ''}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-1 shrink-0">
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label={`Ubah ${a.name}`} onClick={() => setEditArea(a)}><Pencil className="w-4 h-4" /></Button>
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-rose-600" aria-label={`Hapus ${a.name}`} onClick={() => removeArea(a)}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'BUTIR' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300 space-y-2">
            <p><b>Skala setiap butir:</b> 1 Kotor • 2 Kurang bersih • 3 Bersih • 4 Sangat bersih • "Tidak ada" bila butir tidak berlaku (tidak dihitung).</p>
            <p><b>Nilai area</b> = rata-rata skala butir × 25. Contoh: semua butir 3 (Bersih) → 75; semua butir 4 (Sangat bersih) → 100; separuh butir 2 dan separuh 3 → 62,5.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {SECTIONS.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">{s.label}</h3>
                <p className="text-[11px] text-slate-500 mb-2">{s.hint}</p>
                <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-200">
                  {s.criteria.map((c) => <li key={c.id}>{c.label}</li>)}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}

      {inspect && (
        <InspectModal
          areas={activeAreas.concat(inspect.check ? areas.filter((a) => a.id === inspect.check!.areaId && a.active === false) : [])}
          existing={inspect.check}
          presetAreaId={inspect.areaId}
          onClose={() => setInspect(null)}
          onSave={saveCheck}
        />
      )}
      {detail && (
        <CheckDetail
          check={detail}
          canEdit={canEditCheck(detail)}
          canDelete={canManage}
          onEdit={() => { setInspect({ check: detail }); setDetail(null); }}
          onDelete={() => deleteCheck(detail)}
          onClose={() => setDetail(null)}
        />
      )}
      {editArea && <AreaModal area={editArea === 'NEW' ? undefined : editArea} onClose={() => setEditArea(null)} onSave={saveArea} />}
    </div>
  );
}

function AreaRow({ s, canInspect, onInspect, onOpen }: { s: AreaStat; canInspect: boolean; onInspect: () => void; onOpen: () => void }) {
  return (
    <li className="px-4 py-3 flex items-center gap-3">
      <button type="button" onClick={onOpen} disabled={!s.last} className="min-w-0 flex-1 text-left disabled:cursor-default">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{s.area.name}</p>
          <span className={cn('text-sm font-bold shrink-0', bandOf(s.index).text)}>{fmtScore(s.index)}</span>
        </div>
        <div className="mt-1.5"><Bar100 value={s.index} /></div>
        <p className="mt-1 text-[11px] text-slate-500">
          {sectionOf(s.area.section).short}
          {s.last ? ` • terakhir ${fmtDate(s.last.date)} oleh ${s.last.inspectorName}` : ' • belum dinilai dalam periode ini'}
          {s.checks > 1 ? ` • ${s.checks}× dinilai` : ''}
          {s.due ? ' • perlu dicek' : ''}
        </p>
      </button>
      {canInspect && <Button size="sm" variant="outline" className="h-8 text-xs shrink-0" onClick={onInspect}>Nilai</Button>}
    </li>
  );
}
