/** Ikon mata uang Rupiah ("Rp") pengganti ikon dolar; ukuran & warna mengikuti className seperti ikon lucide. */
export function RupiahIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19V5h4.5a3.5 3.5 0 0 1 0 7H4" />
      <path d="M8.5 12 12 19" />
      <path d="M14 19V9.5h3.5a3 3 0 0 1 0 6H14" />
    </svg>
  );
}
