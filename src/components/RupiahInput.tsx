import { cn } from '../lib/utils';

/** Ambil angka bulat dari teks berformat (1.250.000 → 1250000). */
export const parseRupiah = (v: unknown) => parseInt(String(v ?? '').replace(/\D/g, ''), 10) || 0;
export const formatThousands = (n: number) => (n ? n.toLocaleString('id-ID') : '');

/**
 * Isian nominal rupiah: otomatis memberi titik pemisah ribuan saat mengetik,
 * tanpa angka 0 di depan, dan memunculkan papan angka di HP.
 */
export default function RupiahInput({
  value,
  onChange,
  className,
  placeholder = '0',
  size = 'md',
  required,
  disabled,
  ariaLabel,
}: {
  value: number | string | undefined;
  onChange: (n: number) => void;
  className?: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const n = parseRupiah(value);
  return (
    <div
      className={cn(
        'flex items-center w-full rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 focus-within:ring-2 focus-within:ring-emerald-500',
        size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm',
        disabled && 'opacity-50',
        className,
      )}
    >
      <span className="pl-3 pr-1.5 text-slate-400 font-semibold select-none">Rp</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        value={formatThousands(n)}
        onChange={(e) => onChange(parseRupiah(e.target.value))}
        className="flex-1 min-w-0 h-full bg-transparent pr-3 font-semibold tabular-nums text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-300 placeholder:font-normal"
      />
    </div>
  );
}
