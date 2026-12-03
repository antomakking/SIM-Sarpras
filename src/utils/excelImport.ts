/**
 * Impor data dari Excel (.xlsx / .xls / .csv) dengan templat baku.
 * Judul kolom tidak peka huruf besar/kecil dan mendukung beberapa nama alternatif.
 */
import * as XLSX from 'xlsx';
import { ensureAssetUnits } from '../lib/assetUtils';

type Row = Record<string, unknown>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export async function readSheetRows(file: File): Promise<Row[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Row>(ws, { defval: '' });
  return raw.map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r)) out[norm(k)] = typeof v === 'string' ? v.trim() : v;
    return out;
  });
}

function pick(row: Row, ...names: string[]): string {
  for (const n of names) {
    const v = row[norm(n)];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      return String(v).trim();
    }
  }
  return '';
}

const num = (v: string, d = 0) => {
  const n = Number(String(v).replace(/[^0-9,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) && v !== '' ? n : d;
};

function toIsoDate(v: string): string {
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{4}$/.test(v)) return `${v}-01-01`;
  const serial = Number(v);
  if (Number.isFinite(serial) && serial > 20000) {
    const d = XLSX.SSF.parse_date_code(serial);
    if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  }
  return v;
}

function toCondition(v: string): 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT' {
  const s = norm(v);
  if (s.includes('berat') || s === 'rb') return 'RUSAK_BERAT';
  if (s.includes('ringan') || s === 'rr' || s === 'rusak') return 'RUSAK_RINGAN';
  return 'BAIK';
}

function codePrefix(category: string) {
  const map: Record<string, string> = { elektronik: 'ELK', furnitur: 'FRN', kendaraan: 'KND', alatpraktik: 'PRK', bangunan: 'BGN' };
  return map[norm(category)] || (norm(category).slice(0, 3).toUpperCase() || 'UMM');
}

/** Kode aset unik berikutnya, mis. INV-ELK-007. */
export function nextAssetCode(existingCodes: string[], category: string) {
  const prefix = `INV-${codePrefix(category)}-`;
  const nums = existingCodes
    .filter((c) => c.startsWith(prefix))
    .map((c) => parseInt(c.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n));
  return `${prefix}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
}

export interface ImportResult<T> {
  items: T[];
  skipped: string[];
}

export function mapAssetRows(rows: Row[], existing: any[]): ImportResult<any> {
  const codes = new Set(existing.map((a) => String(a.assetCode)));
  const items: any[] = [];
  const skipped: string[] = [];
  rows.forEach((row, i) => {
    const name = pick(row, 'Nama Barang', 'Nama Aset', 'Nama');
    if (!name) {
      skipped.push(`Baris ${i + 2}: nama barang kosong`);
      return;
    }
    const category = pick(row, 'Kategori', 'Jenis') || 'Elektronik';
    let code = pick(row, 'Kode Aset', 'Kode Barang', 'Kode Inventaris', 'Kode');
    if (code && codes.has(code)) {
      skipped.push(`Baris ${i + 2}: kode ${code} sudah ada`);
      return;
    }
    if (!code) code = nextAssetCode([...codes], category);
    codes.add(code);
    const borrow = norm(pick(row, 'Bisa Dipinjam', 'Boleh Dipinjam'));
    const asset: any = {
      id: `ast-${Date.now()}-${i}`,
      assetCode: code,
      name,
      category,
      location: pick(row, 'Lokasi', 'Ruangan', 'Lokasi / Ruangan'),
      condition: toCondition(pick(row, 'Kondisi')),
      quantity: Math.max(1, Math.round(num(pick(row, 'Jumlah', 'Qty', 'Kuantitas'), 1))),
      price: num(pick(row, 'Harga Satuan', 'Harga', 'Nilai Perolehan')),
      purchaseDate: toIsoDate(pick(row, 'Tanggal Perolehan', 'Tanggal Pengadaan', 'Tahun Perolehan', 'Tanggal')),
      responsible: pick(row, 'Penanggung Jawab', 'PJ'),
      fundingSource: pick(row, 'Sumber Dana', 'Sumber Anggaran') || 'BOSP Reguler',
      depreciationGroup: pick(row, 'Kelompok Penyusutan') || 'Kelompok 1 (4 Tahun / 25%)',
      isBorrowable: borrow ? ['ya', 'y', 'yes', 'boleh', '1', 'true'].includes(borrow) : false,
    };
    const merk = pick(row, 'Merk', 'Merek', 'Spesifikasi');
    if (merk) asset.notes = merk;
    asset.units = ensureAssetUnits(asset);
    items.push(asset);
  });
  return { items, skipped };
}

export function mapConsumableRows(rows: Row[], existing: any[], actor: string): ImportResult<any> {
  const codes = new Set(existing.map((c) => String(c.itemCode)));
  const items: any[] = [];
  const skipped: string[] = [];
  const now = new Date();
  const dateStr = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  rows.forEach((row, i) => {
    const name = pick(row, 'Nama Barang', 'Nama');
    if (!name) {
      skipped.push(`Baris ${i + 2}: nama barang kosong`);
      return;
    }
    const category = (pick(row, 'Kategori', 'Kode Kategori') || 'BHP-ADM').toUpperCase();
    let code = pick(row, 'Kode Barang', 'Kode');
    if (code && codes.has(code)) {
      skipped.push(`Baris ${i + 2}: kode ${code} sudah ada`);
      return;
    }
    if (!code) {
      const nums = [...codes].filter((c) => c.startsWith(`${category}-`)).map((c) => parseInt(c.slice(category.length + 1), 10)).filter(Number.isFinite);
      code = `${category}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}`;
    }
    codes.add(code);
    const stock = Math.max(0, Math.round(num(pick(row, 'Stok', 'Stok Awal', 'Jumlah'), 0)));
    items.push({
      id: `bhp-${Date.now()}-${i}`,
      itemCode: code,
      name,
      category,
      subcategory: pick(row, 'Subkategori', 'Sub Kategori') || 'Umum',
      unit: pick(row, 'Satuan') || 'pcs',
      stock,
      reorderPoint: Math.max(0, Math.round(num(pick(row, 'Stok Minimum', 'Batas Minimum', 'Reorder'), 5))),
      location: pick(row, 'Lokasi', 'Gudang') || 'Gudang TU',
      history: [{ id: `h-${Date.now()}-${i}`, type: 'Masuk', qty: stock, finalStock: stock, actor, notes: 'Stok awal (impor Excel)', date: dateStr }],
    });
  });
  return { items, skipped };
}

export function downloadTemplate(kind: 'asset' | 'consumable') {
  const rows =
    kind === 'asset'
      ? [
          {
            'Kode Aset': '(kosongkan = otomatis)',
            'Nama Barang': 'Komputer PC Lenovo ThinkCentre',
            Kategori: 'Elektronik',
            Merk: 'Core i5, RAM 8GB, SSD 256GB',
            'Lokasi': 'Lab RPL',
            Jumlah: 10,
            'Harga Satuan': 8500000,
            'Tanggal Perolehan': '2025-07-15',
            'Sumber Dana': 'BOSP Reguler',
            'Penanggung Jawab': 'Kepala Lab',
            Kondisi: 'Baik',
            'Kelompok Penyusutan': 'Kelompok 1 (4 Tahun / 25%)',
            'Bisa Dipinjam': 'Tidak',
          },
        ]
      : [
          {
            'Kode Barang': '(kosongkan = otomatis)',
            'Nama Barang': 'Kertas HVS A4 80gr',
            Kategori: 'BHP-ADM',
            Subkategori: 'Kertas & Cetak',
            Satuan: 'rim',
            Stok: 20,
            'Stok Minimum': 5,
            Lokasi: 'Gudang TU',
          },
        ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = Object.keys(rows[0]).map((k) => ({ wch: Math.max(14, k.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, kind === 'asset' ? 'Templat_Impor_Inventaris.xlsx' : 'Templat_Impor_BHP.xlsx');
}
