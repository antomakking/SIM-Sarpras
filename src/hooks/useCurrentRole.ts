import { useLocalStorage } from './useLocalStorage';
import { defaultCurrentUser } from '../store/data';

/** Peran pengguna yang sedang masuk (untuk menampilkan/menyembunyikan tombol sesuai hak akses). */
export function useCurrentRole(): string | undefined {
  const [currentUser] = useLocalStorage<any>('iq-current-user', defaultCurrentUser);
  return currentUser?.role;
}
