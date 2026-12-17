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
  'iq-reviews': { menu: 'Verifikasi Input Data', itemLabel: 'catatan pemeriksaan' },
  'iq-feedback': { menu: 'Masukan & Usulan', itemLabel: 'masukan/usulan' },
  'iq-clean-areas': { menu: 'Kebersihan', itemLabel: 'area kebersihan' },
  'iq-clean-checks': { menu: 'Kebersihan', itemLabel: 'penilaian kebersihan' },
} as const;

export type StoreKey = keyof typeof STORE_META;

/** Key yang hanya hidup di browser (tidak disimpan ke server). */
export const LOCAL_ONLY_KEYS = new Set(['iq-current-user', 'iq-auth-logged-in']);

export { ROLE, ALL_ROLES, normalizeRole, can, canAny, isAdminRole, isRecorderRole } from './permissions';
import { ROLE, can, isAdminRole } from './permissions';

/* Nama lama dipertahankan agar kode yang sudah ada tetap berjalan. */
export const ADMIN_ROLE = ROLE.ADMIN;
export const HEADMASTER_ROLE = ROLE.HEADMASTER;
export const SARPRAS_ROLE = ROLE.WAKA;
export const LAB_ROLE = ROLE.LAB;
export const STAFF_ROLE = ROLE.STAFF;

export const isAdmin = (role?: string) => isAdminRole(role);
/** Boleh menyetujui pengadaan / penghapusan. */
export const canApprove = (role?: string) => can(role, 'procurement.approve') || can(role, 'disposal.approve');
/** Boleh mengelola data master aset. */
export const canManageAssets = (role?: string) => can(role, 'assets.edit');
