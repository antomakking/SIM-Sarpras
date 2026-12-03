import { useCallback, useRef, useSyncExternalStore } from 'react';
import { getValue, setValue, subscribe } from '../store/sync';

/**
 * Hook data bersama aplikasi.
 *
 * Nama tetap `useLocalStorage` agar kompatibel dengan seluruh halaman, tetapi kini
 * data disimpan di server sekolah (bila tersedia) dan dibagikan ke semua komponen.
 * Setter mendukung bentuk fungsi `set(prev => next)` dan selalu memakai nilai terbaru,
 * sehingga beberapa pembaruan berturut-turut tidak saling menimpa.
 */
export const useLocalStorage = <T>(key: string, initialValue: T) => {
  const initialRef = useRef(initialValue);
  const value = useSyncExternalStore(
    useCallback((cb) => subscribe(key, cb), [key]),
    () => getValue<T>(key, initialRef.current),
  );
  const set = useCallback(
    (next: T | ((val: T) => T)) => setValue<T>(key, next, initialRef.current),
    [key],
  );
  return [value, set] as const;
};
