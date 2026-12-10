/** Ikon rupiah (lingkaran berisi "Rp"), seukuran ikon lucide. */
export default function RupiahIcon({ className = 'w-4 h-4', badge = false }: { className?: string; badge?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      {badge ? <rect x="2" y="4" width="20" height="16" rx="4" /> : <circle cx="12" cy="12" r="10" />}
      <text x="12" y="15.6" textAnchor="middle" fontSize="10" fontWeight="800" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif" style={{ textTransform: "none", letterSpacing: "-0.3px" }}>
        Rp
      </text>
    </svg>
  );
}
