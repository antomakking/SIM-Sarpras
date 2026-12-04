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
import { ADMIN_ROLE } from '../src/store/keys';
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
    'iq-signatory-settings': initialSignatorySettings,
  };
}

/**
 * Akun awal. Hanya akun "Nonaktif" contoh yang dibuang.
 * Semua akun memakai kata sandi bawaan dan WAJIB diganti saat pertama login.
 */
export function buildSeedUsers(): StoredUser[] {
  const users = initialUsers
    .filter((u) => u.status !== 'Nonaktif')
    .map(({ password: _pw, ...u }) => ({
      ...u,
      passwordHash: hashPassword(DEFAULT_PASSWORD),
      defaultPassword: true,
    }));
  if (!users.some((u) => u.role === ADMIN_ROLE)) {
    throw new Error('Data awal harus memiliki minimal satu Super Admin.');
  }
  return users;
}
