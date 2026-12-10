/**
 * Jenis lokasi di sekolah: ruangan maupun area terbuka (selasar, halaman, parkir, dll.).
 * Satuan kapasitas menyesuaikan jenisnya; area tanpa kapasitas tidak menampilkannya.
 */
export interface LocationType {
  id: string;
  label: string;
  group: 'Ruangan' | 'Area & Fasilitas Umum';
  /** Satuan kapasitas, mis. "orang", "jamaah", "kendaraan". null = tidak memakai kapasitas */
  unit: string | null;
  placeholder?: string;
}

export const LOCATION_TYPES: LocationType[] = [
  { id: 'KELAS', label: 'Ruang Kelas', group: 'Ruangan', unit: 'orang', placeholder: 'Kelas 10-A' },
  { id: 'LAB', label: 'Laboratorium / Bengkel', group: 'Ruangan', unit: 'orang', placeholder: 'Lab Komputer RPL' },
  { id: 'PERPUS', label: 'Perpustakaan', group: 'Ruangan', unit: 'orang', placeholder: 'Perpustakaan' },
  { id: 'PIMPINAN', label: 'Ruang Pimpinan', group: 'Ruangan', unit: 'orang', placeholder: 'Ruang Kepala Sekolah' },
  { id: 'KANTOR', label: 'Kantor / Ruang Guru / TU', group: 'Ruangan', unit: 'orang', placeholder: 'Ruang Guru Putra' },
  { id: 'RAPAT', label: 'Ruang Rapat / Aula', group: 'Ruangan', unit: 'orang', placeholder: 'Aula Serbaguna' },
  { id: 'IBADAH', label: 'Masjid / Musala', group: 'Ruangan', unit: 'jamaah', placeholder: 'Masjid Sekolah' },
  { id: 'UKS', label: 'UKS', group: 'Ruangan', unit: 'tempat tidur', placeholder: 'UKS Putri' },
  { id: 'KEGIATAN', label: 'Ruang OSIS / Ekskul / BK', group: 'Ruangan', unit: 'orang', placeholder: 'Ruang OSIS' },
  { id: 'ASRAMA', label: 'Asrama / Kamar', group: 'Ruangan', unit: 'orang', placeholder: 'Asrama Putra Kamar 1' },
  { id: 'KANTIN', label: 'Kantin / Ruang Makan', group: 'Ruangan', unit: 'orang', placeholder: 'Kantin Sekolah' },
  { id: 'DAPUR', label: 'Dapur / Pantry', group: 'Ruangan', unit: null, placeholder: 'Pantry Kantor' },
  { id: 'GUDANG', label: 'Gudang', group: 'Ruangan', unit: null, placeholder: 'Gudang Sarpras' },
  { id: 'SERVER', label: 'Ruang Server / Panel Listrik', group: 'Ruangan', unit: null, placeholder: 'Ruang Server' },
  { id: 'TOILET', label: 'Toilet / Kamar Mandi', group: 'Area & Fasilitas Umum', unit: 'bilik', placeholder: 'Toilet Putra Lantai 1' },
  { id: 'SELASAR', label: 'Selasar / Koridor / Teras', group: 'Area & Fasilitas Umum', unit: null, placeholder: 'Selasar Lantai 2 Gedung A' },
  { id: 'TANGGA', label: 'Tangga / Lobi', group: 'Area & Fasilitas Umum', unit: null, placeholder: 'Lobi Gedung A' },
  { id: 'HALAMAN', label: 'Halaman / Lapangan', group: 'Area & Fasilitas Umum', unit: 'orang', placeholder: 'Lapangan Upacara' },
  { id: 'TAMAN', label: 'Taman / Kebun', group: 'Area & Fasilitas Umum', unit: null, placeholder: 'Taman Depan' },
  { id: 'PARKIR', label: 'Area Parkir', group: 'Area & Fasilitas Umum', unit: 'kendaraan', placeholder: 'Parkir Motor Guru' },
  { id: 'POS', label: 'Pos Satpam / Gerbang', group: 'Area & Fasilitas Umum', unit: null, placeholder: 'Pos Satpam Gerbang Utama' },
  { id: 'LAINNYA', label: 'Lainnya', group: 'Area & Fasilitas Umum', unit: null },
];

export const LOCATION_GROUPS = ['Ruangan', 'Area & Fasilitas Umum'] as const;

/** Tebak jenis lokasi dari nama (untuk data ruangan lama yang belum berjenis). */
export function inferLocationType(name = ''): string {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/kelas/, 'KELAS'],
    [/lab|bengkel|studio/, 'LAB'],
    [/perpus|pustaka/, 'PERPUS'],
    [/kepala|kepsek|wakil|waka|pimpinan/, 'PIMPINAN'],
    [/guru|ustad|ustaz|ustadz|tu\b|tata usaha|kantor|admin|staf/, 'KANTOR'],
    [/aula|rapat|serbaguna/, 'RAPAT'],
    [/masjid|musal|musholla|mushola/, 'IBADAH'],
    [/uks/, 'UKS'],
    [/osis|ekskul|bk\b|konseling/, 'KEGIATAN'],
    [/asrama|kamar tidur/, 'ASRAMA'],
    [/kantin|makan/, 'KANTIN'],
    [/dapur|pantry/, 'DAPUR'],
    [/gudang/, 'GUDANG'],
    [/server|panel/, 'SERVER'],
    [/toilet|wc|kamar mandi/, 'TOILET'],
    [/selasar|koridor|teras/, 'SELASAR'],
    [/tangga|lobi|lobby/, 'TANGGA'],
    [/halaman|lapangan/, 'HALAMAN'],
    [/taman|kebun/, 'TAMAN'],
    [/parkir/, 'PARKIR'],
    [/pos|satpam|gerbang/, 'POS'],
  ];
  return rules.find(([re]) => re.test(n))?.[1] || 'LAINNYA';
}

export const locationTypeOf = (room: { type?: string; name?: string }) =>
  LOCATION_TYPES.find((t) => t.id === (room.type || inferLocationType(room.name))) || LOCATION_TYPES[LOCATION_TYPES.length - 1];

/** Teks kapasitas sesuai jenis, mis. "30 orang", "50 kendaraan"; kosong bila tidak relevan/tidak diisi. */
export function capacityText(room: { type?: string; name?: string; capacity?: unknown }) {
  const t = locationTypeOf(room);
  const n = parseInt(String(room.capacity ?? ''), 10);
  if (!t.unit || !n) return '';
  return `${n} ${t.unit}`;
}
