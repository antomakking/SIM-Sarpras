import { Minus, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

const QUICK = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30, 32, 36, 40, 50];
const MAX = 999;

/**
 * Jumlah unit: tombol − / +, angka cepat (1, 2, 3, …) yang tinggal ketuk,
 * dan tetap bisa diketik langsung untuk jumlah lain.
 */
export default function QuantityPicker({ value, onChange, size = 'md' }: { value: number; onChange: (n: number) => void; size?: 'sm' | 'md' }) {
  const n = Math.max(1, Math.min(MAX, Number(value) || 1));
  const set = (v: number) => onChange(Math.max(1, Math.min(MAX, Math.round(v) || 1)));
  const h = size === 'sm' ? 'h-9' : 'h-10';
  return (
    <div className="space-y-2">
      <div className={cn('flex items-stretch w-full rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500', h)}>
        <button type="button" onClick={() => set(n - 1)} disabled={n <= 1} aria-label="Kurangi" className="px-3 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30">
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          aria-label="Jumlah unit"
          value={n}
          onFocus={(e) => e.target.select()}
          onChange={(e) => set(parseInt(e.target.value.replace(/\D/g, ''), 10))}
          className="flex-1 min-w-0 text-center font-bold tabular-nums bg-transparent outline-none text-slate-900 dark:text-slate-100"
        />
        <span className="self-center pr-2 text-xs text-slate-400">unit</span>
        <button type="button" onClick={() => set(n + 1)} aria-label="Tambah" className="px-3 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5" role="listbox" aria-label="Pilih jumlah cepat">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            role="option"
            aria-selected={q === n}
            onClick={() => set(q)}
            className={cn(
              'shrink-0 min-w-9 h-8 px-2 rounded-lg border text-xs font-semibold tabular-nums transition-colors',
              q === n
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700',
            )}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
