/**
 * Pemantauan kebersihan sekolah.
 *
 * - Setiap area (ruang kelas, ruang guru, toilet, halaman, …) termasuk satu "bagian".
 * - Pemeriksa (Waka Sarpras, Kepala Sekolah, Admin Utama) menilai butir-butir kebersihan
 *   area dengan skala 1–4: Kotor, Kurang bersih, Bersih, Sangat bersih.
 * - Nilai satu pemeriksaan = rata-rata skala butir × 25, sehingga 0–100: semua butir 3 (Bersih) = 75,
 *   semua butir 4 (Sangat bersih) = 100.
 * - Indeks area = rata-rata nilai pemeriksaan area itu dalam periode yang dipilih.
 * - Indeks bagian = rata-rata indeks area di bagian itu; indeks umum = rata-rata indeks semua area
 *   (setiap area berbobot sama). Area yang belum dinilai dalam periode tidak ikut dihitung.
 */
import { localIsoDate } from './utils';

/** Aplikasi Kebersihan (terpisah) tempat penilaian diisi. Datanya tersimpan bersama SIM Sarpras. */
export const KEBERSIHAN_APP_URL = 'https://kebersihan.smk.iqis.sch.id';
import { inferLocationType } from './locationTypes';

export type SectionId = 'KELAS' | 'GURU' | 'PIMPINAN' | 'TOILET' | 'LAB' | 'IBADAH' | 'UMUM' | 'LAIN';
export type Frequency = 'HARIAN' | 'DUA_HARI' | 'MINGGUAN' | 'DUA_MINGGUAN' | 'BULANAN';

export interface CleanArea {
  id: string;
  name: string;
  section: SectionId;
  /** Tautan ke data Ruangan (Fasilitas dan Ruangan), bila diambil dari sana. */
  roomId?: string;
  /** Penanggung jawab kebersihan harian, mis. wali kelas / petugas kebersihan. */
  pic?: string;
  frequency: Frequency;
  active: boolean;
  createdAt?: string;
}

/** Skor butir: 1–4, atau 0 bila butir tidak berlaku untuk area tersebut. */
export type ItemScore = 0 | 1 | 2 | 3 | 4;

export interface CleanCheck {
  id: string;
  /** Nama tampil untuk log aktivitas. */
  name: string;
  areaId: string;
  areaName: string;
  section: SectionId;
  /** Tanggal pemeriksaan (YYYY-MM-DD, waktu setempat). */
  date: string;
  at: string;
  inspectorId?: string;
  inspectorName: string;
  inspectorRole?: string;
  scores: Record<string, ItemScore>;
  /** Nilai pemeriksaan 0–100. */
  score: number;
  note?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Criterion { id: string; label: string }

export interface SectionDef {
  id: SectionId;
  label: string;
  short: string;
  hint: string;
  frequency: Frequency;
  criteria: Criterion[];
}

const ROOM_BASE: Criterion[] = [
  { id: 'lantai', label: 'Lantai bersih: tidak ada sampah, debu, noda, atau bekas sepatu' },
  { id: 'sampah', label: 'Tempat sampah tersedia, tidak penuh, dan tidak berbau' },
  { id: 'dinding', label: 'Dinding, pintu, dan jendela bersih serta bebas coretan' },
  { id: 'atap', label: 'Langit-langit, sudut, dan kipas/lampu bebas debu dan sarang laba-laba' },
  { id: 'udara', label: 'Udara segar, tidak pengap atau berbau' },
];

export const SECTIONS: SectionDef[] = [
  {
    id: 'KELAS',
    label: 'Ruang Kelas',
    short: 'Kelas',
    hint: 'Ruang belajar siswa',
    frequency: 'MINGGUAN',
    criteria: [
      ROOM_BASE[0],
      { id: 'meja', label: 'Meja dan kursi bersih, tidak dicoret, dan tertata rapi' },
      { id: 'papan', label: 'Papan tulis bersih; spidol dan penghapus tertata' },
      { id: 'laci', label: 'Laci meja dan kolong bebas sampah' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      { id: 'rapi', label: 'Pajangan, jadwal, dan perlengkapan kelas tertata rapi' },
      ROOM_BASE[4],
    ],
  },
  {
    id: 'GURU',
    label: 'Ruang Guru & Kantor',
    short: 'Ruang Guru',
    hint: 'Ruang ustadz, ruang ustadzah, TU, kantor',
    frequency: 'MINGGUAN',
    criteria: [
      ROOM_BASE[0],
      { id: 'meja_kerja', label: 'Meja kerja rapi; dokumen dan buku tidak berserakan' },
      { id: 'lemari', label: 'Lemari, rak, dan arsip tertata dan bebas debu' },
      { id: 'perangkat', label: 'Komputer, printer, dan perangkat lain bersih; kabel tertata' },
      { id: 'pantry', label: 'Gelas, piring, dan sisa makanan tidak dibiarkan di meja' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      ROOM_BASE[4],
    ],
  },
  {
    id: 'PIMPINAN',
    label: 'Ruang Pimpinan',
    short: 'Pimpinan',
    hint: 'Ruang kepala sekolah dan wakil',
    frequency: 'MINGGUAN',
    criteria: [
      ROOM_BASE[0],
      { id: 'meja_kerja', label: 'Meja kerja rapi; dokumen tertata' },
      { id: 'tamu', label: 'Meja dan kursi tamu bersih dan rapi' },
      { id: 'lemari', label: 'Lemari, rak, dan arsip tertata dan bebas debu' },
      { id: 'perangkat', label: 'Komputer, printer, dan perangkat lain bersih; kabel tertata' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      ROOM_BASE[4],
    ],
  },
  {
    id: 'TOILET',
    label: 'Toilet & Kamar Mandi',
    short: 'Toilet',
    hint: 'Toilet putra, putri, dan guru',
    frequency: 'MINGGUAN',
    criteria: [
      { id: 'lantai_kering', label: 'Lantai bersih, kering, dan tidak licin' },
      { id: 'kloset', label: 'Kloset/urinoir bersih, tidak berkerak, dan tersiram' },
      { id: 'bau', label: 'Tidak berbau tidak sedap' },
      { id: 'air', label: 'Air mengalir; bak, gayung, atau selang bersih' },
      { id: 'wastafel', label: 'Wastafel dan cermin bersih' },
      { id: 'sabun', label: 'Sabun tersedia' },
      ROOM_BASE[1],
      { id: 'dinding_toilet', label: 'Dinding dan pintu bersih, bebas lumut dan coretan' },
      { id: 'saluran', label: 'Saluran pembuangan lancar, tidak tersumbat' },
    ],
  },
  {
    id: 'LAB',
    label: 'Laboratorium & Perpustakaan',
    short: 'Lab & Perpus',
    hint: 'Lab komputer, bengkel, perpustakaan',
    frequency: 'MINGGUAN',
    criteria: [
      ROOM_BASE[0],
      { id: 'alat', label: 'Meja, komputer, dan peralatan bersih dan tertata' },
      { id: 'kabel', label: 'Kabel dan stopkontak tertata, tidak berserakan' },
      { id: 'rak', label: 'Rak, lemari, dan buku tertata dan bebas debu' },
      { id: 'tata_tertib', label: 'Kursi dikembalikan dan tidak ada sisa makanan atau minuman' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      ROOM_BASE[4],
    ],
  },
  {
    id: 'IBADAH',
    label: 'Masjid & Musala',
    short: 'Masjid',
    hint: 'Masjid, musala, tempat wudhu',
    frequency: 'MINGGUAN',
    criteria: [
      { id: 'karpet', label: 'Lantai, karpet, dan sajadah bersih dan harum' },
      { id: 'wudhu', label: 'Tempat wudhu bersih, tidak licin, dan air mengalir' },
      { id: 'mushaf', label: 'Mushaf, mukena, dan sarung tertata rapi' },
      { id: 'alas_kaki', label: 'Rak alas kaki rapi; alas kaki tidak berserakan' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      { id: 'udara_ibadah', label: 'Udara segar, tidak lembap atau berbau' },
    ],
  },
  {
    id: 'UMUM',
    label: 'Area Umum',
    short: 'Area Umum',
    hint: 'Selasar, tangga, halaman, taman, parkir, gerbang',
    frequency: 'MINGGUAN',
    criteria: [
      { id: 'bebas_sampah', label: 'Bebas sampah dan daun berserakan' },
      { id: 'permukaan', label: 'Lantai atau jalan bersih, tidak berdebu atau berlumpur' },
      ROOM_BASE[1],
      { id: 'got', label: 'Saluran air dan got lancar, tidak ada genangan' },
      { id: 'tanaman', label: 'Tanaman dan pot terawat' },
      { id: 'vandal', label: 'Dinding, pagar, dan fasilitas bebas coretan' },
      { id: 'tertib', label: 'Barang dan kendaraan tidak menghalangi jalan' },
    ],
  },
  {
    id: 'LAIN',
    label: 'Ruang Lainnya',
    short: 'Lainnya',
    hint: 'Aula, UKS, kantin, gudang, ruang OSIS',
    frequency: 'MINGGUAN',
    criteria: [
      ROOM_BASE[0],
      { id: 'perabot', label: 'Meja, kursi, dan perabot bersih dan tertata' },
      { id: 'barang', label: 'Barang tersimpan rapi, tidak menumpuk sembarangan' },
      ROOM_BASE[1],
      ROOM_BASE[2],
      ROOM_BASE[3],
      ROOM_BASE[4],
    ],
  },
];

export const sectionOf = (id?: string): SectionDef => SECTIONS.find((s) => s.id === id) || SECTIONS[SECTIONS.length - 1];

/** Bagian kebersihan untuk jenis lokasi di data Ruangan. */
export function sectionForLocationType(type: string): SectionId {
  switch (type) {
    case 'KELAS': return 'KELAS';
    case 'KANTOR': return 'GURU';
    case 'PIMPINAN': return 'PIMPINAN';
    case 'TOILET': return 'TOILET';
    case 'LAB': case 'PERPUS': case 'SERVER': return 'LAB';
    case 'IBADAH': return 'IBADAH';
    case 'SELASAR': case 'TANGGA': case 'HALAMAN': case 'TAMAN': case 'PARKIR': case 'POS': return 'UMUM';
    default: return 'LAIN';
  }
}

export const sectionForRoom = (room: { type?: string; name?: string }) =>
  sectionForLocationType(room.type || inferLocationType(room.name));

export const SCALE: { value: Exclude<ItemScore, 0>; label: string; short: string; cls: string; activeCls: string }[] = [
  { value: 1, label: 'Kotor', short: '1', cls: 'border-rose-200 text-rose-700', activeCls: 'bg-rose-600 border-rose-600 text-white' },
  { value: 2, label: 'Kurang bersih', short: '2', cls: 'border-amber-200 text-amber-700', activeCls: 'bg-amber-500 border-amber-500 text-white' },
  { value: 3, label: 'Bersih', short: '3', cls: 'border-teal-200 text-teal-700', activeCls: 'bg-teal-600 border-teal-600 text-white' },
  { value: 4, label: 'Sangat bersih', short: '4', cls: 'border-emerald-200 text-emerald-700', activeCls: 'bg-emerald-600 border-emerald-600 text-white' },
];

export const FREQUENCIES: { id: Frequency; label: string; days: number }[] = [
  { id: 'HARIAN', label: 'Setiap hari', days: 1 },
  { id: 'DUA_HARI', label: 'Dua hari sekali', days: 2 },
  { id: 'MINGGUAN', label: 'Sepekan sekali', days: 7 },
  { id: 'DUA_MINGGUAN', label: 'Dua pekan sekali', days: 14 },
  { id: 'BULANAN', label: 'Sebulan sekali', days: 30 },
];
export const frequencyOf = (id?: string) => FREQUENCIES.find((f) => f.id === id) || FREQUENCIES[2];

/** Nilai 0–100 dari skor butir (butir bernilai 0 = tidak berlaku, tidak dihitung). */
export function scoreOf(scores: Record<string, ItemScore>): number | null {
  const vals = Object.values(scores).filter((v) => v >= 1 && v <= 4);
  if (!vals.length) return null;
  const avg = vals.reduce<number>((a, b) => a + b, 0) / vals.length;
  return Math.round(avg * 25 * 10) / 10;
}

export interface Band { label: string; text: string; bar: string; soft: string; ring: string }
export function bandOf(score: number | null | undefined): Band {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return { label: 'Belum dinilai', text: 'text-slate-500', bar: 'bg-slate-300', soft: 'bg-slate-100 text-slate-600 border-slate-200', ring: '#cbd5e1' };
  }
  if (score >= 90) return { label: 'Sangat bersih', text: 'text-emerald-700 dark:text-emerald-400', bar: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-800 border-emerald-200', ring: '#10b981' };
  if (score >= 75) return { label: 'Bersih', text: 'text-teal-700 dark:text-teal-400', bar: 'bg-teal-500', soft: 'bg-teal-50 text-teal-800 border-teal-200', ring: '#14b8a6' };
  if (score >= 60) return { label: 'Cukup', text: 'text-amber-700 dark:text-amber-400', bar: 'bg-amber-500', soft: 'bg-amber-50 text-amber-800 border-amber-200', ring: '#f59e0b' };
  return { label: 'Perlu perhatian', text: 'text-rose-700 dark:text-rose-400', bar: 'bg-rose-500', soft: 'bg-rose-50 text-rose-800 border-rose-200', ring: '#f43f5e' };
}

export const fmtScore = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '–' : (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 });

/* --------------------------------- Periode --------------------------------- */

export type PeriodId = '7' | '30' | 'BULAN' | 'SEMESTER';
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '7', label: '7 hari' },
  { id: '30', label: '30 hari' },
  { id: 'BULAN', label: 'Bulan ini' },
  { id: 'SEMESTER', label: 'Semester ini' },
];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Tanggal awal periode (YYYY-MM-DD, termasuk). Semester: Juli–Desember atau Januari–Juni. */
export function periodStart(p: PeriodId, today = new Date()): string {
  if (p === '7') return localIsoDate(addDays(today, -6));
  if (p === '30') return localIsoDate(addDays(today, -29));
  if (p === 'BULAN') return localIsoDate(new Date(today.getFullYear(), today.getMonth(), 1));
  return localIsoDate(new Date(today.getFullYear(), today.getMonth() >= 6 ? 6 : 0, 1));
}

/* --------------------------------- Indeks ---------------------------------- */

export interface AreaStat {
  area: CleanArea;
  index: number | null;
  checks: number;
  last?: CleanCheck;
  /** Pemeriksaan terakhir sepanjang waktu (untuk jadwal). */
  lastEver?: CleanCheck;
  /** Hari sejak pemeriksaan terakhir; null bila belum pernah. */
  daysSince: number | null;
  due: boolean;
}

export interface SectionStat {
  section: SectionDef;
  index: number | null;
  areas: number;
  rated: number;
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

function daysBetween(fromIso: string, to = new Date()) {
  const [y, m, d] = fromIso.split('-').map(Number);
  const a = new Date(y, m - 1, d).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

const byNewest = (a: CleanCheck, b: CleanCheck) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at));

export function computeIndex(areas: CleanArea[], checks: CleanCheck[], from: string, to: string = localIsoDate()) {
  const active = areas.filter((a) => a.active !== false);
  const byArea = new Map<string, CleanCheck[]>();
  for (const c of checks) {
    if (!byArea.has(c.areaId)) byArea.set(c.areaId, []);
    byArea.get(c.areaId)!.push(c);
  }
  const areaStats: AreaStat[] = active.map((area) => {
    const all = (byArea.get(area.id) || []).slice().sort(byNewest);
    const inPeriod = all.filter((c) => c.date >= from && c.date <= to);
    const lastEver = all[0];
    const daysSince = lastEver ? daysBetween(lastEver.date) : null;
    return {
      area,
      index: avg(inPeriod.map((c) => c.score)),
      checks: inPeriod.length,
      last: inPeriod[0],
      lastEver,
      daysSince,
      due: daysSince === null || daysSince >= frequencyOf(area.frequency).days,
    };
  });
  const sectionStats: SectionStat[] = SECTIONS.map((section) => {
    const list = areaStats.filter((s) => s.area.section === section.id);
    const rated = list.filter((s) => s.index !== null);
    return { section, index: avg(rated.map((s) => s.index as number)), areas: list.length, rated: rated.length };
  }).filter((s) => s.areas > 0);
  const rated = areaStats.filter((s) => s.index !== null);
  return {
    overall: avg(rated.map((s) => s.index as number)),
    areaStats,
    sectionStats,
    ratedAreas: rated.length,
    totalAreas: active.length,
    checksInPeriod: areaStats.reduce((n, s) => n + s.checks, 0),
    dueCount: areaStats.filter((s) => s.due).length,
  };
}

/** Indeks umum per pekan (Senin–Ahad) untuk `weeks` pekan terakhir. */
export function weeklyTrend(areas: CleanArea[], checks: CleanCheck[], weeks = 8, today = new Date()) {
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  return Array.from({ length: weeks }, (_, k) => {
    const start = addDays(monday, -7 * (weeks - 1 - k));
    const end = addDays(start, 6);
    const r = computeIndex(areas, checks, localIsoDate(start), localIsoDate(end));
    return {
      name: start.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      indeks: r.overall,
      pemeriksaan: r.checksInPeriod,
    };
  });
}

export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
