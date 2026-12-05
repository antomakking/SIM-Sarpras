import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Tanggal lokal (zona waktu perangkat, mis. WITA) dalam format YYYY-MM-DD.
 * Jangan memakai `toISOString()` untuk tanggal hari ini: hasilnya UTC, sehingga
 * sebelum pukul 08.00 WITA tanggal yang tercatat menjadi tanggal kemarin.
 */
export function localIsoDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
