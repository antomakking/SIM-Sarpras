/**
 * Hak akses berjenjang SIM Sarpras.
 *
 * Dipakai bersama oleh server (penegakan) dan browser (menampilkan menu & tombol
 * sesuai peran). Ubah matriks di sini bila kebijakan sekolah berubah.
 */
import { diffCollections } from './merge';

export const ROLE = {
  ADMIN: 'Admin Utama',
  HEADMASTER: 'Kepala Sekolah',
  WAKA: 'Waka Sarpras',
  BENDAHARA: 'Bendahara',
  LAB: 'Kepala Lab / PJ Ruangan',
  STAFF: 'Guru & Staf',
  RECORDER: 'Petugas Pencatat Aset',
} as const;

export type RoleName = (typeof ROLE)[keyof typeof ROLE];

export const ALL_ROLES: RoleName[] = [
  ROLE.ADMIN,
  ROLE.HEADMASTER,
  ROLE.WAKA,
  ROLE.BENDAHARA,
  ROLE.LAB,
  ROLE.STAFF,
  ROLE.RECORDER,
];

export const ROLE_DESCRIPTION: Record<RoleName, string> = {
  [ROLE.ADMIN]: 'Seluruh menu, kelola pengguna, pengaturan sistem, backup & restore.',
  [ROLE.HEADMASTER]: 'Menyetujui pengadaan & penghapusan, mengesahkan berita acara stok opname, menilai kebersihan sekolah, melihat semua laporan & log.',
  [ROLE.WAKA]: 'Mengelola seluruh siklus aset: usulan pengadaan, penerimaan barang, inventaris, pemeliharaan, stok opname, penghapusan, peminjaman; menilai kebersihan sekolah; memeriksa hasil input petugas pencatat aset.',
  [ROLE.BENDAHARA]: 'Verifikasi anggaran usulan pengadaan, mencatat pembelian & biaya servis, tim pemeriksa & hasil penjualan penghapusan.',
  [ROLE.LAB]: 'Mengelola aset & peminjaman di ruangan/lab yang menjadi tanggung jawabnya, perpustakaan, dan usulan kebutuhan.',
  [ROLE.STAFF]: 'Mengajukan peminjaman barang & ruangan, melapor kerusakan, dan mengusulkan kebutuhan barang.',
  [ROLE.RECORDER]: 'Mencatat & memperbarui data inventaris, BHP, dan hitungan stok opname. Tidak dapat menghapus data dan tidak melihat nilai rupiah. Cocok untuk siswa PKL maupun staf yang ditugaskan; masa berlaku akun bisa diatur.',
};

/** Nama peran versi lama → baru (data yang sudah tersimpan tetap terbaca). */
const LEGACY_ROLE_MAP: Record<string, RoleName> = {
  'Super Admin / IT Admin': ROLE.ADMIN,
  'Kepala Sekolah / Manajemen Eksekutif': ROLE.HEADMASTER,
  'Admin Sarpras / Pengelola Aset Sekolah': ROLE.WAKA,
  'Kepala Lab / Penanggung Jawab Ruangan & Unit': ROLE.LAB,
  'Guru & Staf (User Umum)': ROLE.STAFF,
  'Pencatat Aset (PKL)': ROLE.RECORDER,
};

export function normalizeRole(role?: string): RoleName {
  if (!role) return ROLE.STAFF;
  if ((ALL_ROLES as string[]).includes(role)) return role as RoleName;
  return LEGACY_ROLE_MAP[role] ?? ROLE.STAFF;
}

export type Permission =
  | 'users.manage'
  | 'settings.manage'
  | 'logs.view'
  | 'reports.view'
  | 'review.input'
  | 'assets.edit'
  | 'assets.delete'
  | 'assets.viewValue'
  | 'assets.price'
  | 'consumables.edit'
  | 'facilities.manage'
  | 'rooms.manage'
  | 'books.manage'
  | 'books.add'
  | 'loans.request'
  | 'loans.approve'
  | 'maintenance.report'
  | 'maintenance.manage'
  | 'maintenance.cost'
  | 'opname.count'
  | 'opname.create'
  | 'opname.manage'
  | 'opname.approve'
  | 'procurement.propose'
  | 'procurement.verifyBudget'
  | 'procurement.approve'
  | 'procurement.purchase'
  | 'procurement.receive'
  | 'disposal.manage'
  | 'disposal.verify'
  | 'disposal.approve'
  | 'disposal.proceeds'
  | 'feedback.submit'
  | 'feedback.manage'
  | 'cleaning.inspect'
  | 'cleaning.manage';

const ROLE_PERMISSIONS: Record<RoleName, Permission[] | 'ALL'> = {
  [ROLE.ADMIN]: 'ALL',
  [ROLE.HEADMASTER]: [
    'logs.view', 'reports.view', 'assets.viewValue', 'loans.request', 'maintenance.report',
    'opname.approve', 'procurement.approve', 'disposal.approve', 'rooms.manage', 'feedback.submit', 'feedback.manage',
    'cleaning.inspect', 'cleaning.manage',
  ],
  [ROLE.WAKA]: [
    'reports.view', 'review.input', 'assets.edit', 'assets.viewValue', 'consumables.edit',
    'facilities.manage', 'rooms.manage', 'books.manage', 'loans.request', 'loans.approve', 'maintenance.report',
    'maintenance.manage', 'opname.count', 'opname.manage', 'procurement.propose', 'procurement.receive',
    'disposal.manage', 'disposal.verify', 'feedback.submit', 'cleaning.inspect', 'cleaning.manage',
  ],
  [ROLE.BENDAHARA]: [
    'reports.view', 'assets.viewValue', 'assets.price', 'loans.request', 'maintenance.report', 'maintenance.cost',
    'procurement.verifyBudget', 'procurement.purchase', 'disposal.verify', 'disposal.proceeds', 'feedback.submit',
  ],
  [ROLE.LAB]: [
    'reports.view', 'assets.edit', 'assets.viewValue', 'consumables.edit', 'books.manage', 'loans.request',
    'loans.approve', 'maintenance.report', 'maintenance.manage', 'opname.count', 'procurement.propose', 'feedback.submit',
  ],
  [ROLE.STAFF]: ['assets.viewValue', 'loans.request', 'maintenance.report', 'procurement.propose', 'feedback.submit'],
  [ROLE.RECORDER]: ['assets.edit', 'consumables.edit', 'books.add', 'opname.create', 'opname.count', 'maintenance.report', 'feedback.submit'],
};

export function can(role: string | undefined, perm: Permission): boolean {
  const perms = ROLE_PERMISSIONS[normalizeRole(role)];
  return perms === 'ALL' || perms.includes(perm);
}

export const canAny = (role: string | undefined, perms: Permission[]) => perms.some((p) => can(role, p));

export const isAdminRole = (role?: string) => normalizeRole(role) === ROLE.ADMIN;
export const isRecorderRole = (role?: string) => normalizeRole(role) === ROLE.RECORDER;

/* ----------------------------- Akses halaman ----------------------------- */

const ROUTE_ACCESS: Record<string, Permission[] | 'ALL'> = {
  '/': 'ALL',
  '/inventory': 'ALL',
  '/consumables': 'ALL',
  '/books': 'ALL',
  '/maintenance': 'ALL',
  '/facilities': 'ALL',
  '/scanner': 'ALL',
  '/procurement': ['procurement.propose', 'procurement.verifyBudget', 'procurement.approve', 'procurement.purchase', 'procurement.receive'],
  '/stock-opname': ['opname.count', 'opname.manage', 'opname.approve', 'reports.view'],
  '/disposals': ['disposal.manage', 'disposal.verify', 'disposal.approve', 'disposal.proceeds'],
  '/loans': ['loans.request', 'loans.approve'],
  '/reports': ['reports.view'],
  '/activity-log': ['logs.view'],
  '/reviews': ['review.input'],
  '/users': ['users.manage'],
  '/settings': ['settings.manage'],
  '/feedback': 'ALL',
  '/kebersihan': 'ALL',
};

export function canAccessRoute(role: string | undefined, path: string): boolean {
  const base = '/' + (path.split('/')[1] || '');
  const rule = ROUTE_ACCESS[base];
  if (!rule || rule === 'ALL') return true;
  return canAny(role, rule);
}

/* --------------------------- Aturan penulisan data --------------------------- */

type Rec = Record<string, any>;

interface WriteRule {
  /** Izin menambah; bisa bergantung pada isi data baru (mis. hanya status pengajuan). */
  add: Permission[] | ((item: Rec, role: string) => Permission[] | null);
  update: Permission[] | ((before: Rec, after: Rec, role: string) => Permission[] | null);
  remove: Permission[];
}

const PRICE_FIELDS = new Set(['price', 'priceStatus', 'priceSetBy', 'priceSetAt', 'priceNote', 'fundingSource', 'purchaseDate', 'lenderName']);
/** Perubahan aset yang hanya menyentuh kolom nilai satuan. */
function onlyPriceChanged(b: any, a: any) {
  const keys = new Set([...Object.keys(b || {}), ...Object.keys(a || {})]);
  for (const k of keys) {
    if (PRICE_FIELDS.has(k)) continue;
    if (JSON.stringify(b?.[k]) !== JSON.stringify(a?.[k])) return false;
  }
  return true;
}

const ASSET_WRITERS: Permission[] = ['assets.edit', 'maintenance.manage', 'procurement.receive', 'opname.manage', 'facilities.manage', 'loans.approve'];

const PROCUREMENT_TRANSITIONS: Record<string, Permission[]> = {
  'DIAJUKAN>DIVERIFIKASI_ANGGARAN': ['procurement.verifyBudget'],
  'DIAJUKAN>DITOLAK': ['procurement.verifyBudget', 'procurement.approve'],
  'DIVERIFIKASI_ANGGARAN>DISETUJUI': ['procurement.approve'],
  'DIVERIFIKASI_ANGGARAN>DITOLAK': ['procurement.approve'],
  'DISETUJUI>PROSES_PEMBELIAN': ['procurement.purchase'],
  'PROSES_PEMBELIAN>DITERIMA': ['procurement.receive'],
};

const DISPOSAL_TRANSITIONS: Record<string, Permission[]> = {
  'DIAJUKAN>DIVERIFIKASI': ['disposal.verify'],
  'DIAJUKAN>DITOLAK': ['disposal.approve'],
  'DIVERIFIKASI>DISETUJUI': ['disposal.approve'],
  'DIVERIFIKASI>DITOLAK': ['disposal.approve'],
  'DISETUJUI>SELESAI': ['disposal.manage'],
};

export const WRITE_RULES: Record<string, WriteRule> = {
  'iq-assets': {
    add: ['assets.edit', 'procurement.receive'],
    // Bendahara hanya boleh melengkapi data keuangan barang: nilai satuan, sumber anggaran, tanggal pengadaan
    update: (b, a) => (onlyPriceChanged(b, a) ? [...ASSET_WRITERS, 'assets.price'] : ASSET_WRITERS),
    remove: ['assets.delete', 'disposal.manage'],
  },
  'iq-consumables': { add: ['consumables.edit', 'procurement.receive'], update: ['consumables.edit', 'procurement.receive', 'opname.manage'], remove: ['assets.delete'] },
  // Data ruangan (tambah, ubah, hapus, urutan) hanya Admin Utama, Kepala Sekolah, dan Waka Sarpras
  'iq-rooms': { add: ['rooms.manage'], update: ['rooms.manage'], remove: ['rooms.manage'] },
  // Petugas pencatat boleh menambah judul/eksemplar & melengkapi data buku (masuk antrean verifikasi); hapus & sirkulasi oleh pengelola
  'iq-books': { add: ['books.manage', 'books.add'], update: ['books.manage', 'books.add'], remove: ['books.manage'] },
  'iq-book-loans': {
    // Guru & staf boleh mengajukan pinjam buku (status MENUNGGU); penyerahan buku oleh pengelola perpustakaan
    add: (item) => (item.status === 'MENUNGGU' ? ['loans.request', 'books.manage'] : ['books.manage']),
    update: (b, a) => (b.status === 'MENUNGGU' && a.status === 'DIBATALKAN' ? ['loans.request', 'books.manage'] : ['books.manage']),
    remove: ['books.manage'],
  },
  'iq-loans': { add: (item) => (item.status === 'MENUNGGU' ? ['loans.request', 'loans.approve'] : ['loans.approve']), update: ['loans.approve'], remove: ['loans.approve'] },
  'iq-bookings': { add: (item) => (item.status === 'PENDING' ? ['loans.request', 'loans.approve', 'facilities.manage'] : ['loans.approve', 'facilities.manage']), update: ['loans.approve', 'facilities.manage'], remove: ['loans.approve', 'facilities.manage'] },
  'iq-maintenances': {
    // Semua pengguna berwenang boleh melapor kerusakan (status DILAPORKAN, tanpa biaya); catatan servis oleh pengelola
    add: (item) => (item.status === 'DILAPORKAN' && !Number(item.cost) ? ['maintenance.report'] : ['maintenance.manage']),
    update: ['maintenance.manage', 'maintenance.cost'],
    remove: ['maintenance.manage'],
  },
  'iq-stock-opnames': {
    // Sesi opname dapat dibuat Waka Sarpras atau petugas pencatat aset
    add: ['opname.manage', 'opname.create'],
    update: (b, a) => {
      if (b.status === a.status) return ['opname.count', 'opname.manage', 'opname.approve'];
      if (a.status === 'COMPLETED') return ['opname.approve'];
      if (a.status === 'ADJUSTED') return ['opname.manage'];
      return ['opname.count', 'opname.manage'];
    },
    remove: ['opname.manage'],
  },
  'iq-procurements': {
    add: ['procurement.propose'],
    update: (b, a) => {
      if (b.status === a.status) {
        if (a.status === 'DIAJUKAN') return ['procurement.propose', 'procurement.verifyBudget'];
        if (a.status === 'PROSES_PEMBELIAN') return ['procurement.purchase', 'procurement.receive'];
        return ['procurement.purchase', 'procurement.approve'];
      }
      if (a.status === 'DIBATALKAN') return ['procurement.propose', 'procurement.approve'];
      return PROCUREMENT_TRANSITIONS[`${b.status}>${a.status}`] ?? null;
    },
    remove: ['users.manage'],
  },
  'iq-disposals': {
    add: ['disposal.manage'],
    update: (b, a) => {
      if (b.status === a.status) return a.status === 'SELESAI' ? ['disposal.proceeds', 'disposal.manage'] : ['disposal.manage'];
      return DISPOSAL_TRANSITIONS[`${b.status}>${a.status}`] ?? null;
    },
    remove: ['users.manage'],
  },
  'iq-reviews': { add: ['users.manage'], update: ['review.input'], remove: ['users.manage'] },
  'iq-feedback': {
    // Semua pengguna boleh mengirim masukan (status DIKIRIM) dan membatalkannya sebelum diterima;
    // penerimaan, tindak lanjut, penyelesaian, dan penolakan oleh Admin Utama / Kepala Sekolah
    add: (item) => (item.status === 'DIKIRIM' ? ['feedback.submit', 'feedback.manage'] : ['feedback.manage']),
    update: (b, a) => (b.status === 'DIKIRIM' && a.status === 'DIBATALKAN' ? ['feedback.submit', 'feedback.manage'] : ['feedback.manage']),
    remove: ['feedback.manage'],
  },
  // Kebersihan: area & jadwal dikelola Waka Sarpras / Kepala Sekolah; penilaian oleh pemeriksa
  'iq-clean-areas': { add: ['cleaning.manage'], update: ['cleaning.manage'], remove: ['cleaning.manage'] },
  'iq-clean-checks': { add: ['cleaning.inspect'], update: ['cleaning.inspect'], remove: ['cleaning.manage'] },
  'iq-signatory-settings': { add: ['settings.manage'], update: ['settings.manage'], remove: ['settings.manage'] },
};

const label = (x: Rec) => String(x.name || x.title || x.assetName || x.code || x.itemCode || x.assetCode || x.id);

/**
 * Periksa apakah `role` boleh mengubah data `key` dari `before` menjadi `after`.
 * Mengembalikan pesan penolakan, atau null bila diizinkan.
 */
export function checkWrite(key: string, before: unknown, after: unknown, role: string): string | null {
  if (isAdminRole(role)) return null;
  const rule = WRITE_RULES[key];
  if (!rule) return 'Data ini hanya dapat diubah oleh Admin Utama.';
  const r = normalizeRole(role);
  const diff = diffCollections(before ?? [], after);
  if (!diff) {
    // Data bukan koleksi (mis. pengaturan): perlakukan sebagai perubahan
    const perms = typeof rule.update === 'function' ? null : rule.update;
    return perms && canAny(r, perms) ? null : `Peran ${r} tidak berhak mengubah data ini.`;
  }
  for (const item of diff.added) {
    const perms = typeof rule.add === 'function' ? rule.add(item, r) : rule.add;
    if (!perms || !canAny(r, perms)) return `Peran ${r} tidak berhak menambah data (${label(item)}).`;
  }
  for (const item of diff.removed) {
    if (!canAny(r, rule.remove)) return `Peran ${r} tidak berhak menghapus "${label(item)}".`;
  }
  for (const { before: b, after: a } of diff.updated) {
    const perms = typeof rule.update === 'function' ? rule.update(b, a, r) : rule.update;
    if (!perms || !canAny(r, perms)) {
      const transition = b.status !== a.status ? ` (status ${b.status} → ${a.status})` : '';
      return `Peran ${r} tidak berhak mengubah "${label(a)}"${transition}.`;
    }
  }
  return null;
}

/** Apakah peran boleh menghapus item dari koleksi `key` (untuk menyembunyikan tombol hapus). */
export function canRemove(role: string | undefined, key: string): boolean {
  if (isAdminRole(role)) return true;
  const rule = WRITE_RULES[key];
  return !rule || canAny(role, rule.remove);
}

/** Apakah peran boleh menambah item ke koleksi `key`. */
export function canAdd(role: string | undefined, key: string): boolean {
  if (isAdminRole(role)) return true;
  const rule = WRITE_RULES[key];
  return !rule || (typeof rule.add === 'function' ? true : canAny(role, rule.add));
}
