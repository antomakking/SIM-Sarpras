/**
 * Riwayat pengeditan data barang (Inventaris & Bahan Habis Pakai).
 *
 * Dipakai bersama oleh server (menghitung & menyimpan perubahan per kolom setiap
 * kali data disimpan) dan browser (menampilkan riwayat di halaman barang).
 * Riwayat disimpan server di store `sarpras-edit-history` yang tidak bisa ditulis
 * dari browser, sehingga tidak dapat diubah oleh pengguna.
 */
import { canAny, can } from './permissions';

/** Store yang perubahannya dicatat per kolom. */
export const EDIT_HISTORY_KEYS = new Set(['iq-assets', 'iq-consumables']);
/** Nama store penyimpanan riwayat di server (bukan bagian STORE_META, tidak disinkron ke browser). */
export const EDIT_HISTORY_STORE = 'sarpras-edit-history';
/** Jumlah entri riwayat terbaru yang disimpan. */
export const EDIT_HISTORY_MAX = 3000;

export interface EditChange {
  field: string;
  label: string;
  from: string;
  to: string;
  /** Perubahan nilai rupiah/keuangan (disembunyikan bagi peran yang tidak boleh melihat nilai). */
  money?: boolean;
}

export interface EditEntry {
  id: string;
  key: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  action: 'Tambah' | 'Ubah';
  at: string;
  by: string;
  byId?: string;
  role: string;
  changes: EditChange[];
}

/** Peran yang boleh melihat riwayat pengeditan: pengelola/pencatat data, pemeriksa, Kepala Sekolah, Bendahara. */
export const canViewEditHistory = (role?: string) =>
  canAny(role, ['assets.edit', 'consumables.edit', 'review.input', 'logs.view', 'assets.price']);

/* ------------------------------ Label kolom ------------------------------ */

const ASSET_LABELS: Record<string, string> = {
  assetCode: 'Kode aset',
  itemType: 'Jenis barang',
  itemTypeId: 'Rincian jenis barang',
  name: 'Nama barang',
  category: 'Kategori',
  location: 'Lokasi',
  condition: 'Kondisi',
  quantity: 'Jumlah unit',
  price: 'Nilai satuan',
  purchaseDate: 'Tanggal pengadaan',
  responsible: 'Penanggung jawab',
  isBorrowable: 'Boleh dipinjam',
  fundingSource: 'Sumber dana',
  lenderName: 'Pemberi pinjaman',
  loanDate: 'Tanggal pinjam',
  loanDueDate: 'Batas pengembalian',
  loanNotes: 'No. BA / perjanjian pinjam',
  depreciationGroup: 'Kelompok penyusutan',
  lastServiceDate: 'Servis terakhir',
  maintenanceIntervalDays: 'Interval servis (hari)',
  priceNote: 'Catatan nilai',
  photos: 'Foto',
  notes: 'Catatan',
  brand: 'Merek',
  specification: 'Spesifikasi',
};

const CONSUMABLE_LABELS: Record<string, string> = {
  itemCode: 'Kode BHP',
  name: 'Nama barang',
  category: 'Kategori',
  subcategory: 'Subkategori',
  stock: 'Stok',
  unit: 'Satuan',
  reorderPoint: 'Batas stok menipis',
  location: 'Lokasi',
  price: 'Harga satuan',
  notes: 'Catatan',
};

const UNIT_LABELS: Record<string, string> = {
  unitCode: 'Kode unit',
  condition: 'Kondisi',
  location: 'Lokasi',
  notes: 'Catatan',
  serialNumber: 'Nomor seri',
  isBorrowable: 'Boleh dipinjam',
};

/** Kolom keuangan: hanya terlihat oleh peran yang boleh melihat nilai rupiah. */
const MONEY_FIELDS = new Set(['price', 'fundingSource', 'purchaseDate', 'priceNote', 'lenderName', 'loanDate', 'loanDueDate', 'loanNotes']);

/** Kolom teknis yang tidak perlu ditampilkan sebagai perubahan. */
const IGNORED = new Set(['id', 'history', 'units', 'priceStatus', 'priceSetBy', 'priceSetAt', 'lastItemTypeId', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy']);

const CONDITION: Record<string, string> = { BAIK: 'Baik', RUSAK_RINGAN: 'Rusak ringan', RUSAK_BERAT: 'Rusak berat' };

const EMPTY = '(kosong)';
const MAX_TEXT = 160;

function rupiah(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 'Belum diisi';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

function show(field: string, v: unknown): string {
  if (v === undefined || v === null || v === '') return EMPTY;
  if (field === 'price') return rupiah(v);
  if (field === 'condition') return CONDITION[String(v)] ?? String(v);
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak';
  if (Array.isArray(v)) return v.length ? `${v.length} item` : EMPTY;
  if (typeof v === 'object') return JSON.stringify(v).slice(0, MAX_TEXT);
  const s = String(v).trim();
  if (!s) return EMPTY;
  return s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + '…' : s;
}

type Rec = Record<string, any>;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (v: unknown) => v === undefined || v === null || v === '';

function diffFields(before: Rec, after: Rec, labels: Record<string, string>, prefix = '', prefixLabel = ''): EditChange[] {
  const out: EditChange[] = [];
  const keys = [...new Set([...Object.keys(labels), ...Object.keys(before), ...Object.keys(after)])];
  for (const k of keys) {
    if (IGNORED.has(k)) continue;
    const a = before[k];
    const b = after[k];
    if (same(a, b) || (blank(a) && blank(b))) continue;
    // Angka yang sama dalam bentuk teks/angka (mis. "5" dan 5) bukan perubahan
    if (typeof a !== 'object' && typeof b !== 'object' && String(a ?? '') === String(b ?? '')) continue;
    let from = show(k, a);
    let to = show(k, b);
    if (k === 'photos') {
      from = `${Array.isArray(a) ? a.length : 0} foto`;
      to = `${Array.isArray(b) ? b.length : 0} foto`;
      if (from === to) to += ' (diganti)';
    }
    if (from === to) continue;
    out.push({
      field: prefix + k,
      label: (prefixLabel ? prefixLabel + ' · ' : '') + (labels[k] ?? k),
      from,
      to,
      ...(MONEY_FIELDS.has(k) && !prefix ? { money: true } : {}),
    });
  }
  return out;
}

function unitKey(u: Rec, i: number) {
  return String(u?.id ?? u?.unitCode ?? i);
}

function diffUnits(before: unknown, after: unknown): EditChange[] {
  const b: Rec[] = Array.isArray(before) ? before : [];
  const a: Rec[] = Array.isArray(after) ? after : [];
  if (same(b, a)) return [];
  const out: EditChange[] = [];
  const bMap = new Map(b.map((u, i) => [unitKey(u, i), u]));
  const aMap = new Map(a.map((u, i) => [unitKey(u, i), u]));
  const added: string[] = [];
  const removed: string[] = [];
  for (const [id, u] of aMap) {
    const prev = bMap.get(id);
    if (!prev) {
      added.push(String(u.unitCode || id));
      continue;
    }
    if (same(prev, u)) continue;
    const code = String(prev.unitCode || u.unitCode || id);
    out.push(...diffFields(prev, u, UNIT_LABELS, `units.${code}.`, `Unit ${code}`));
  }
  for (const [id, u] of bMap) if (!aMap.has(id)) removed.push(String(u.unitCode || id));
  // Data lama yang belum punya daftar unit: unit pertama kali dibuat otomatis, bukan diedit
  if (!b.length) return out;
  const list = (xs: string[]) => (xs.length > 6 ? `${xs.slice(0, 6).join(', ')} … (+${xs.length - 6})` : xs.join(', '));
  if (added.length) out.push({ field: 'units.+', label: 'Unit ditambah', from: '-', to: list(added) });
  if (removed.length) out.push({ field: 'units.-', label: 'Unit dikurangi', from: list(removed), to: '-' });
  return out;
}

/** Perubahan per kolom antara dua versi satu barang. */
export function diffItem(key: string, before: Rec, after: Rec): EditChange[] {
  if (key === 'iq-assets') {
    return [...diffFields(before, after, ASSET_LABELS), ...diffUnits(before.units, after.units)];
  }
  if (key === 'iq-consumables') {
    const changes = diffFields(before, after, CONSUMABLE_LABELS);
    // Stok yang berubah karena transaksi masuk/keluar sudah tercatat di riwayat transaksi BHP
    const transacted = (after.history?.length ?? 0) !== (before.history?.length ?? 0);
    return transacted ? changes.filter((c) => c.field !== 'stock') : changes;
  }
  return diffFields(before, after, {});
}

export function itemCodeOf(x: Rec) {
  return String(x.assetCode || x.itemCode || x.code || '');
}
export function itemNameOf(x: Rec) {
  return String(x.name || x.title || '');
}

/** Sembunyikan nilai keuangan bagi peran yang tidak berhak melihatnya. */
export function visibleChanges(changes: EditChange[], role?: string) {
  if (can(role, 'assets.viewValue') || can(role, 'assets.price')) return changes;
  return changes.filter((c) => !c.money);
}

/** Ringkasan satu baris, mis. untuk daftar Verifikasi Input. */
export function summarizeChanges(changes: EditChange[], max = 4) {
  const shown = changes.slice(0, max).map((c) => (c.money ? `${c.label} diubah` : `${c.label}: ${c.from} → ${c.to}`));
  if (changes.length > max) shown.push(`+${changes.length - max} perubahan lain`);
  return shown.join('; ');
}
