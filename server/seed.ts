import {
  initialAssets,
  initialConsumables,
  initialRooms,
  initialBookings,
  initialLoans,
  initialMaintenanceRecords,
  initialBooks,
  initialBookLoans,
  initialStockOpnames,
  initialSignatorySettings,
  initialUsers,
} from '../src/store/data';
import { initialProcurements, initialDisposals } from '../src/store/lifecycleData';
import { ROLE, normalizeRole } from '../src/store/permissions';
import { hashPassword } from './password';
import type { StoredUser } from './storage';

export const DEFAULT_PASSWORD = 'password123';

/** Isi awal database baru: `demo` (data contoh, bawaan) atau `empty` (kosong). */
export const seedMode = (): 'demo' | 'empty' => (process.env.SEED_MODE === 'empty' ? 'empty' : 'demo');

/** Data awal untuk setiap store (selain pengguna). */
export function buildSeedStores(mode: 'demo' | 'empty'): Record<string, unknown> {
  if (mode === 'empty') {
    return {
      'iq-assets': [],
      'iq-consumables': [],
      'iq-rooms': [],
      'iq-bookings': [],
      'iq-loans': [],
      'iq-maintenances': [],
      'iq-books': [],
      'iq-book-loans': [],
      'iq-stock-opnames': [],
      'iq-procurements': [],
      'iq-disposals': [],
      'iq-reviews': [],
      'iq-feedback': [],
      'iq-clean-areas': [],
      'iq-clean-checks': [],
      'iq-signatory-settings': initialSignatorySettings,
    };
  }
  return {
    'iq-assets': initialAssets,
    'iq-consumables': initialConsumables,
    'iq-rooms': initialRooms,
    'iq-bookings': initialBookings,
    'iq-loans': initialLoans,
    'iq-maintenances': initialMaintenanceRecords,
    'iq-books': initialBooks,
    'iq-book-loans': initialBookLoans,
    'iq-stock-opnames': initialStockOpnames,
    'iq-procurements': initialProcurements,
    'iq-disposals': initialDisposals,
    'iq-reviews': [],
    'iq-feedback': [],
    'iq-clean-areas': [],
    'iq-clean-checks': [],
    'iq-signatory-settings': initialSignatorySettings,
  };
}

/** Tanggal N hari dari sekarang (YYYY-MM-DD), untuk masa berlaku akun contoh. */
const daysFromNow = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/**
 * Akun awal. Hanya akun "Nonaktif" contoh yang dibuang.
 * Semua akun memakai kata sandi bawaan dan WAJIB diganti saat pertama login.
 */
export function buildSeedUsers(): StoredUser[] {
  const extra = [
    { id: '8', name: 'Bendahara Sekolah (contoh)', email: 'bendahara@smkit.sch.id', niy: '', position: 'Bendahara BOSP', role: ROLE.BENDAHARA, status: 'Aktif' },
    { id: '9', name: 'Petugas Pencatat Aset (contoh)', email: 'pencatat@smkit.sch.id', niy: '', position: 'Petugas Pencatat Aset', role: ROLE.RECORDER, status: 'Aktif', expiresAt: daysFromNow(90) },
  ];
  const users = [...initialUsers, ...extra]
    .filter((u) => u.status !== 'Nonaktif')
    .map(({ password: _pw, ...u }: any) => ({
      ...u,
      role: normalizeRole(u.role),
      passwordHash: hashPassword(DEFAULT_PASSWORD),
      defaultPassword: true,
    }));
  if (!users.some((u) => u.role === ROLE.ADMIN)) {
    throw new Error('Data awal harus memiliki minimal satu Admin Utama.');
  }
  return users;
}
