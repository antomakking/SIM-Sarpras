/**
 * Daftar "store" data aplikasi. Dipakai bersama oleh klien (browser) dan server.
 * Setiap key berisi satu koleksi data (biasanya array objek ber-`id`).
 */
export const STORE_META = {
  'iq-assets': { menu: 'Inventaris Sarpras', itemLabel: 'aset' },
  'iq-consumables': { menu: 'Bahan Habis Pakai', itemLabel: 'BHP' },
  'iq-rooms': { menu: 'Fasilitas dan Ruangan', itemLabel: 'ruangan' },
  'iq-bookings': { menu: 'Fasilitas dan Ruangan', itemLabel: 'booking ruangan' },
  'iq-loans': { menu: 'Peminjaman', itemLabel: 'peminjaman' },
  'iq-maintenances': { menu: 'Pemeliharaan', itemLabel: 'tiket pemeliharaan' },
  'iq-books': { menu: 'Perpustakaan', itemLabel: 'buku' },
  'iq-book-loans': { menu: 'Perpustakaan', itemLabel: 'peminjaman buku' },
  'iq-stock-opnames': { menu: 'Stok Opname', itemLabel: 'sesi stok opname' },
  'iq-procurements': { menu: 'Pengadaan', itemLabel: 'usulan pengadaan' },
  'iq-disposals': { menu: 'Penghapusan Aset', itemLabel: 'usulan penghapusan' },
  'iq-signatory-settings': { menu: 'Pengaturan Sistem', itemLabel: 'pengaturan penandatangan' },
  'iq-users': { menu: 'Kelola Pengguna', itemLabel: 'pengguna' },
} as const;

export type StoreKey = keyof typeof STORE_META;

/** Key yang hanya hidup di browser (tidak disimpan ke server). */
export const LOCAL_ONLY_KEYS = new Set(['iq-current-user', 'iq-auth-logged-in']);

export const ADMIN_ROLE = 'Super Admin / IT Admin';
export const HEADMASTER_ROLE = 'Kepala Sekolah / Manajemen Eksekutif';
export const SARPRAS_ROLE = 'Admin Sarpras / Pengelola Aset Sekolah';
export const LAB_ROLE = 'Kepala Lab / Penanggung Jawab Ruangan & Unit';
export const STAFF_ROLE = 'Guru & Staf (User Umum)';

export const ALL_ROLES = [ADMIN_ROLE, HEADMASTER_ROLE, SARPRAS_ROLE, LAB_ROLE, STAFF_ROLE];

export const isAdmin = (role?: string) => role === ADMIN_ROLE;
/** Boleh menyetujui pengadaan / penghapusan / berita acara. */
export const canApprove = (role?: string) => role === ADMIN_ROLE || role === HEADMASTER_ROLE;
/** Boleh mengelola data master aset (tambah/ubah/hapus). */
export const canManageAssets = (role?: string) =>
  role === ADMIN_ROLE || role === SARPRAS_ROLE || role === LAB_ROLE || role === HEADMASTER_ROLE;
