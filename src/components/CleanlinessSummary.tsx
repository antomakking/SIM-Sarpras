import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { SprayCan, ChevronRight, CalendarClock } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useCurrentRole } from '../hooks/useCurrentRole';
import { can } from '../store/permissions';
import { cn } from '../lib/utils';
import { computeIndex, periodStart, bandOf, fmtScore, KEBERSIHAN_APP_URL, type CleanArea, type CleanCheck } from '../lib/cleanliness';

/** Ringkasan indeks kebersihan (30 hari terakhir) untuk beranda SIM Sarpras. */
export default function CleanlinessSummary() {
  const navigate = useNavigate();
  const role = useCurrentRole();
  const [areasRaw] = useLocalStorage<CleanArea[]>('iq-clean-areas', []);
  const [checksRaw] = useLocalStorage<CleanCheck[]>('iq-clean-checks', []);
  const areas = Array.isArray(areasRaw) ? areasRaw : [];
  const checks = Array.isArray(checksRaw) ? checksRaw : [];
  const stats = useMemo(() => computeIndex(areas, checks, periodStart('30')), [areas, checks]);
  const canManage = can(role, 'cleaning.manage');

  if (!stats.totalAreas) {
    if (!canManage) return null;
    return (
      <a
        href={KEBERSIHAN_APP_URL} target="_blank" rel="noopener"
        className="w-full text-left rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 flex items-center gap-3"
      >
        <SprayCan className="w-5 h-5 text-emerald-600 shrink-0" />
        <span className="text-sm text-slate-700 dark:text-slate-200 flex-1">
          <b>Kebersihan Sekolah</b> siap dipakai. Buka Aplikasi Kebersihan dengan akun yang sama untuk menyiapkan daftar area dan mulai menilai.
        </span>
        <ChevronRight className="w-4 h-4 text-slate-400" />
      </a>
    );
  }

  const band = bandOf(stats.overall);
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <SprayCan className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /> Indeks Kebersihan Sekolah
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">30 hari terakhir • {stats.ratedAreas} dari {stats.totalAreas} area dinilai</p>
        </div>
        <button type="button" onClick={() => navigate('/kebersihan')} className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5">
          Buka Kebersihan <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[220px_1fr] items-start">
        <button type="button" onClick={() => navigate('/kebersihan')} className={cn('rounded-xl border p-4 text-left', band.soft)}>
          <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Indeks umum</span>
          <span className="block text-4xl font-extrabold tracking-tight">{fmtScore(stats.overall)}</span>
          <span className="block text-sm font-semibold">{band.label}</span>
          {stats.dueCount > 0 && (
            <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold"><CalendarClock className="w-3.5 h-3.5" />{stats.dueCount} area perlu dicek</span>
          )}
        </button>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {stats.sectionStats.map((s) => {
            const b = bandOf(s.index);
            return (
              <div key={s.section.id}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-200">{s.section.label}</span>
                  <span className={cn('font-bold', b.text)}>{fmtScore(s.index)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={cn('h-full rounded-full', b.bar)} style={{ width: `${s.index === null ? 0 : Math.max(2, s.index)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
