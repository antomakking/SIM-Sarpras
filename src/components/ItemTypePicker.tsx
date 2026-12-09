import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ChevronDown } from 'lucide-react';
import { ITEM_TYPES, ITEM_TYPE_GROUPS, findItemType, type ItemType } from '../lib/itemTypes';

/** Kata kunci tambahan agar pencarian mengenali sebutan sehari-hari. */
const ALIASES: Record<string, string> = {
  AC: 'air conditioner pendingin',
  KP: 'kipas',
  PC: 'komputer cpu desktop',
  LP: 'notebook laptop',
  PRN: 'printer pencetak',
  PR: 'proyektor projector lcd infocus',
  SB: 'speaker sound salon',
  MK: 'mic mikrofon',
  WB: 'papan tulis whiteboard',
  LM: 'lemari almari',
  RT: 'router wifi modem',
  AP: 'wifi hotspot',
  DSP: 'dispenser galon',
  KLK: 'kulkas freezer',
  CCTV: 'kamera keamanan',
  APR: 'apar pemadam',
  MBL: 'mobil bus',
  MOT: 'motor',
  AQ: 'quran alquran mushaf',
  SJD: 'sajadah karpet',
};

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ');
const optionText = (t: ItemType) => (t.label.startsWith(t.code + ' ') || t.label.includes(`(${t.code})`) ? t.label : `${t.label} (${t.code})`);


/**
 * Pilihan jenis barang dengan pencarian cepat: ketik beberapa huruf (mis. "lem", "kur", "ac")
 * dan pilihan yang cocok langsung muncul. Bisa juga membuka daftar lengkap per golongan.
 */
export default function ItemTypePicker({ value, onChange, compact }: { value?: string; onChange: (code: string) => void; compact?: boolean }) {
  const selected = findItemType(value);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        setOpen(false);
        setBrowse(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const term = norm(q).trim();
  // Pilihan muncul setelah 3 huruf; kode jenis 2 huruf (AC, TV, PC) langsung dikenali
  const active = term.length >= 3 || (term.length === 2 && ITEM_TYPES.some((t) => t.code.toLowerCase() === term));
  const matches = useMemo(() => {
    if (!active) return [];
    const words = term.split(/\s+/).filter(Boolean);
    return ITEM_TYPES.map((t) => {
      const hay = norm(`${t.label} ${t.code} ${t.group} ${ALIASES[t.code] || ''}`);
      const tokens = hay.split(/\s+/);
      if (!words.every((w) => tokens.some((tk) => tk.startsWith(w)))) return null;
      const label = norm(t.label);
      const score = t.code.toLowerCase() === term ? 0 : label.startsWith(term) ? 1 : label.split(' ').some((w) => w.startsWith(words[0])) ? 2 : 3;
      return { t, score };
    })
      .filter(Boolean)
      .sort((a, b) => a!.score - b!.score)
      .slice(0, 12)
      .map((x) => x!.t);
  }, [term, active]);

  const pick = (t: ItemType) => {
    onChange(t.id);
    setQ('');
    setOpen(false);
    setBrowse(false);
  };

  const h = compact ? 'h-9 text-xs' : 'h-10 text-sm';

  return (
    <div ref={box} className="relative">
      {selected && !open && !browse ? (
        <div className={`flex items-center justify-between gap-2 w-full rounded-md border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 px-3 ${h}`}>
          <span className="truncate font-medium text-slate-800 dark:text-slate-100">
            {optionText(selected)}
            <span className="ml-2 text-[11px] font-normal text-slate-400">{selected.group}</span>
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setTimeout(() => input.current?.focus(), 0);
              }}
              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 px-1.5"
            >
              Ganti
            </button>
            <button type="button" onClick={() => onChange('')} aria-label="Hapus pilihan" className="p-1 text-slate-400 hover:text-rose-600">
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        </div>
      ) : (
        <div className={`flex items-center w-full rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 focus-within:ring-2 focus-within:ring-emerald-500 ${h}`}>
          <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setBrowse(false);
              setHi(0);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHi((i) => Math.min(i + 1, matches.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHi((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                if (matches[hi]) {
                  e.preventDefault();
                  pick(matches[hi]);
                }
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            placeholder="Ketik jenis barang, mis. lem, kur, AC…"
            className="flex-1 min-w-0 bg-transparent px-2 outline-none placeholder:text-slate-400"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={() => {
              setBrowse(!browse);
              setOpen(false);
            }}
            className="flex items-center gap-0.5 px-2.5 h-full border-l border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
            title="Lihat semua jenis barang"
          >
            Semua <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {open && !browse && term.length > 0 && (
        <div className="absolute z-30 mt-1 w-full max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl">
          {!active ? (
            <p className="px-3 py-2.5 text-xs text-slate-400">Ketik minimal 3 huruf…</p>
          ) : matches.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-slate-500">
              Tidak ditemukan. Tekan <b>Semua</b> untuk melihat daftar lengkap, atau kosongkan dan isi kode manual.
            </p>
          ) : (
            matches.map((t, i) => (
              <button
                key={t.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(t)}
                onMouseEnter={() => setHi(i)}
                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 ${i === hi ? 'bg-emerald-50 dark:bg-emerald-950/40' : ''}`}
              >
                <span className="text-sm text-slate-800 dark:text-slate-100">{t.label}</span>
                <span className="text-[10px] text-slate-400 shrink-0">
                  <b className="font-mono text-slate-600 dark:text-slate-300">{t.code}</b> · {t.category}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {browse && (
        <div className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl">
          {ITEM_TYPE_GROUPS.map((g) => (
            <div key={g}>
              <p className="sticky top-0 bg-slate-100 dark:bg-slate-900 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{g}</p>
              {ITEM_TYPES.filter((t) => t.group === g).map((t) => (
                <button key={t.id} type="button" onClick={() => pick(t)} className="w-full text-left px-3 py-2 text-sm flex justify-between gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40">
                  <span>{t.label}</span>
                  <b className="font-mono text-[11px] text-slate-500">{t.code}</b>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
