/**
 * Daftar jenis barang sesuai Pedoman Pemberian Kode Aset SMK IT Ibnul Qayyim Makassar.
 * Memilih jenis barang mengisi otomatis: kode induk (INV-[KODE]-[NNN]), kategori, dan kelompok penyusutan.
 *
 * Kelompok penyusutan mengikuti PMK 96/PMK.03/2009 sebagai nilai awal dan tetap bisa diubah:
 *  - Kelompok 1: mebel kayu/rotan, mesin & alat kantor, komputer, elektronik/audio visual, alat komunikasi, tools, sepeda motor
 *  - Kelompok 2: mebel & peralatan logam, alat pengatur udara (AC, kipas), mobil/bus, mesin & instalasi berat
 */

export const DEP_K1 = 'Kelompok 1 (4 Tahun / 25%)';
export const DEP_K2 = 'Kelompok 2 (8 Tahun / 12.5%)';

export interface ItemType {
  code: string;
  label: string;
  group: string;
  category: string;
  depreciation: string;
  /** Nilai awal Status Izin Peminjaman (barang yang mudah dibawa umumnya bisa dipinjam). */
  borrowable: boolean;
}

/** Jenis barang yang secara bawaan boleh dipinjam (portabel/alat kegiatan). Selebihnya terpasang/menetap. */
const BORROWABLE = new Set([
  'LP', 'TB', 'HDD', 'PR', 'LYR', 'SB', 'AMP', 'MK', 'KMR', 'TRP', 'LGT',
  'TKJ', 'MKT', 'BCS', 'GS', 'BOL', 'NET', 'MTS', 'ALR', 'TOA', 'TGA', 'MBL', 'MOT',
]);

const T = (group: string, category: string, depreciation: string, rows: [string, string, string?][]): ItemType[] =>
  rows.map(([code, label, dep]) => ({ code, label, group, category, depreciation: dep || depreciation, borrowable: BORROWABLE.has(code) }));

export const ITEM_TYPES: ItemType[] = [
  ...T('A. Furnitur dan Perabot', 'Furnitur', DEP_K1, [
    ['MJ', 'Meja'],
    ['MB', 'Meja baca perpustakaan'],
    ['KS', 'Kursi'],
    ['SF', 'Sofa'],
    ['LM', 'Lemari'],
    ['FC', 'Filing cabinet', DEP_K2],
    ['RK', 'Rak'],
    ['RSP', 'Rak sepatu'],
    ['LK', 'Loker', DEP_K2],
    ['BKS', 'Brankas', DEP_K2],
    ['WB', 'Papan tulis / whiteboard'],
    ['PPG', 'Papan pengumuman / mading'],
    ['JM', 'Jam dinding'],
    ['GD', 'Gorden / tirai'],
    ['KRP', 'Karpet'],
  ]),
  ...T('B. Komputer dan Perangkat TIK', 'Elektronik', DEP_K1, [
    ['PC', 'Komputer / PC desktop'],
    ['LP', 'Laptop'],
    ['TB', 'Tablet'],
    ['MN', 'Monitor'],
    ['PRN', 'Printer'],
    ['SC', 'Scanner dokumen'],
    ['FTK', 'Mesin fotokopi'],
    ['UPS', 'UPS / stabilizer'],
    ['SV', 'Server'],
    ['HDD', 'Hard disk eksternal / NAS'],
    ['ABS', 'Mesin absensi'],
  ]),
  ...T('C. Jaringan dan Internet', 'Elektronik', DEP_K1, [
    ['SN', 'Switch jaringan'],
    ['RT', 'Router'],
    ['AP', 'Access point / WiFi'],
    ['FIBER', 'Jaringan fiber optik / modem ONT'],
    ['RSV', 'Rak server (rack)', DEP_K2],
  ]),
  ...T('D. Audio Visual dan Multimedia', 'Elektronik', DEP_K1, [
    ['PR', 'Proyektor'],
    ['LYR', 'Layar proyektor'],
    ['TV', 'Televisi'],
    ['IFP', 'Panel interaktif / smartboard'],
    ['SB', 'Sound system / speaker'],
    ['AMP', 'Amplifier / mixer'],
    ['MK', 'Mikrofon'],
    ['KMR', 'Kamera foto/video'],
    ['TRP', 'Tripod'],
    ['LGT', 'Lampu studio / ring light'],
  ]),
  ...T('E. Listrik, Pendingin, dan Utilitas', 'Elektronik', DEP_K2, [
    ['AC', 'AC (pendingin ruangan)'],
    ['KP', 'Kipas angin'],
    ['GEN', 'Genset'],
    ['DSP', 'Dispenser air', DEP_K1],
    ['KLK', 'Kulkas / lemari es', DEP_K1],
    ['PMP', 'Pompa air'],
    ['TDN', 'Tandon / tangki air'],
    ['BEL', 'Bel sekolah', DEP_K1],
  ]),
  ...T('F. Alat Praktik Jurusan', 'Alat Praktik', DEP_K1, [
    ['TKJ', 'Toolkit jaringan (crimping, LAN tester)'],
    ['MKT', 'Mikrokontroler / kit IoT'],
    ['POS', 'Mesin kasir / POS'],
    ['BCS', 'Pemindai barcode'],
    ['GS', 'Green screen / backdrop studio'],
  ]),
  ...T('G. Olahraga', 'Alat Olahraga', DEP_K1, [
    ['BOL', 'Bola'],
    ['NET', 'Net / jaring'],
    ['TNM', 'Meja tenis meja'],
    ['MTS', 'Matras'],
    ['GWG', 'Gawang / ring basket', DEP_K2],
    ['ALR', 'Alat olahraga lainnya'],
  ]),
  ...T('H. UKS dan Kesehatan', 'Lainnya', DEP_K1, [
    ['RJ', 'Ranjang / bed UKS', DEP_K2],
    ['TDB', 'Timbangan badan / pengukur tinggi'],
    ['TNS', 'Tensimeter'],
    ['P3K', 'Kotak P3K'],
    ['TDU', 'Tandu'],
  ]),
  ...T('I. Masjid dan Ibadah', 'Lainnya', DEP_K1, [
    ['MBR', 'Mimbar / podium'],
    ['SJD', 'Sajadah / karpet salat'],
    ['AQ', "Mushaf Al-Qur'an"],
    ['RAQ', "Rak Al-Qur'an"],
  ]),
  ...T('J. Keamanan dan Keselamatan', 'Elektronik', DEP_K1, [
    ['CCTV', 'Kamera CCTV / DVR'],
    ['APR', 'APAR (alat pemadam api ringan)'],
    ['TOA', 'Pengeras suara / sirene darurat'],
  ]),
  ...T('K. Kebersihan, Dapur, dan Taman', 'Lainnya', DEP_K1, [
    ['VC', 'Vacuum cleaner'],
    ['MPR', 'Mesin pemotong rumput'],
    ['KMP', 'Kompor'],
    ['RC', 'Rice cooker / alat masak listrik'],
    ['TBR', 'Tiang bendera', DEP_K2],
    ['TGA', 'Tangga lipat'],
  ]),
  ...T('L. Kendaraan', 'Kendaraan', DEP_K2, [
    ['MBL', 'Mobil / bus sekolah'],
    ['MOT', 'Sepeda motor', DEP_K1],
  ]),
];

export const ITEM_TYPE_GROUPS = Array.from(new Set(ITEM_TYPES.map((t) => t.group)));

export const findItemType = (code?: string) => ITEM_TYPES.find((t) => t.code === code);

/** Tebak jenis barang dari kode aset yang sudah ada, mis. INV-MJ-002-01 → MJ. */
export function itemTypeFromAssetCode(assetCode?: string) {
  const m = /^INV-([A-Z0-9]+)-/.exec(String(assetCode || '').toUpperCase());
  return m ? findItemType(m[1]) : undefined;
}

/** Kode induk berikutnya untuk satu jenis barang: INV-MJ-001, INV-MJ-002, … (kode berpenanda ruangan diabaikan). */
export function nextCodeForType(existingCodes: string[], typeCode: string) {
  const re = new RegExp(`^INV-${typeCode}-(\\d{3})(?:-\\d+)?$`, 'i');
  let max = 0;
  for (const c of existingCodes) {
    const m = re.exec(String(c || '').trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `INV-${typeCode}-${String(max + 1).padStart(3, '0')}`;
}
