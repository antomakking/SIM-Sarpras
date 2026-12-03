import React from 'react';
import { X, Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

export function PageHeader({ title, highlight, desc, actions }: { title: string; highlight: string; desc: string; actions?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#032C24] via-[#02241D] to-[#011813] border border-[#095445]/50 p-6 sm:p-7 rounded-2xl text-white shadow-xl">
      <div className="absolute -right-16 -top-16 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
        <div className="min-w-0">
          <span className="bg-[#064237]/90 text-[#FFB800] border border-[#0F5C4E] text-[11px] font-bold px-3 py-0.5 rounded-full inline-flex items-center gap-1.5 mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Siklus Hidup Aset
          </span>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight">
            <span className="text-[#FFB800]">{highlight}</span> {title}
          </h1>
          <p className="text-emerald-100/90 text-sm mt-1.5 max-w-3xl">{desc}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2.5 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto" onMouseDown={onClose}>
      <div
        className={cn('w-full bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 my-8', wide ? 'max-w-4xl' : 'max-w-xl')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</label>
      {children}
    </div>
  );
}

export const selectCls =
  'flex h-10 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500';
export const textareaCls =
  'w-full min-h-[72px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500';

const STATUS_COLORS: Record<string, string> = {
  DIAJUKAN: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  DIVERIFIKASI: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
  DISETUJUI: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  PROSES_PEMBELIAN: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  DITERIMA: 'bg-teal-600 text-white',
  SELESAI: 'bg-slate-700 text-white',
  DITOLAK: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
  DIBATALKAN: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <span className={cn('inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap', STATUS_COLORS[status] || 'bg-slate-100 text-slate-700')}>{label}</span>;
}

export function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-emerald-100 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

export function Timeline({ items }: { items: { at: string; by: string; status: string; notes?: string }[] }) {
  return (
    <ol className="relative border-l-2 border-emerald-200 dark:border-emerald-900 ml-2 space-y-3">
      {items.map((h, i) => (
        <li key={i} className="ml-4">
          <span className="absolute -left-[7px] w-3 h-3 rounded-full bg-emerald-600 mt-1" />
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{h.status.replace(/_/g, ' ')} <span className="font-normal text-slate-500">• {h.at} • {h.by}</span></p>
          {h.notes && <p className="text-xs text-slate-600 dark:text-slate-400">{h.notes}</p>}
        </li>
      ))}
    </ol>
  );
}

export const nowStamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const todayIso = () => nowStamp().slice(0, 10);

/** Kode dokumen berurutan per tahun, mis. PGD-2026-004. */
export function nextDocCode(prefix: string, existing: { code: string }[]) {
  const year = new Date().getFullYear();
  const head = `${prefix}-${year}-`;
  const nums = existing.filter((x) => x.code?.startsWith(head)).map((x) => parseInt(x.code.slice(head.length), 10)).filter(Number.isFinite);
  return `${head}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
}
