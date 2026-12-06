/**
 * Sinkronisasi data guru & staf dengan SIM Pegawai (aplikasi gaji-smk).
 *
 * Kedua aplikasi memakai database Supabase yang sama:
 * - akun login bersama di tabel `sarpras_users`;
 * - data induk pegawai di tabel `sdm_pegawai` (milik SIM Pegawai), ditautkan lewat kolom `user_id`.
 *
 * SIM Pegawai adalah sumber kebenaran untuk identitas pegawai (nama, NIY, jabatan, status aktif).
 * SIM Sarpras membaca data itu: nama & jabatan akun yang tertaut selalu mengikuti SIM Pegawai,
 * dan pegawai yang dinonaktifkan di SIM Pegawai tidak dapat masuk ke SIM Sarpras.
 */
import type { PegawaiLite, StoredUser } from './storage';
import { ROLE } from '../src/store/permissions';

/** Usulan peran SIM Sarpras berdasarkan jabatan & tugas tambahan di SIM Pegawai. Admin tetap bisa mengubahnya. */
export function suggestRole(p: Pick<PegawaiLite, 'jabatan' | 'tugasTambahan'>): string {
  const text = `${p.jabatan} ${p.tugasTambahan}`.toLowerCase();
  if (/sarpras|sarana/.test(text)) return ROLE.WAKA;
  if (/kepala sekolah/.test(text.replace(/wakil kepala sekolah/g, ''))) return ROLE.HEADMASTER;
  if (/bendahara/.test(text)) return ROLE.BENDAHARA;
  if (/kepala lab|laboratorium|kaprog|kepala program/.test(text)) return ROLE.LAB;
  return ROLE.STAFF;
}

export interface SdmLink {
  pegawaiId: string;
  jabatan: string;
  tugasTambahan: string;
  jenis: string;
  aktif: boolean;
}

/** Ringkasan pegawai untuk ditampilkan pada akun yang tertaut. */
export function linkInfo(p: PegawaiLite): SdmLink {
  return { pegawaiId: p.id, jabatan: p.jabatan, tugasTambahan: p.tugasTambahan, jenis: p.jenis, aktif: p.aktif };
}

/** Terapkan data SIM Pegawai ke akun (nama, NIY, jabatan). Mengembalikan akun baru dan apakah ada perubahan. */
export function applyPegawai(u: StoredUser, p: PegawaiLite): { user: StoredUser; changed: boolean } {
  const next: StoredUser = {
    ...u,
    name: p.nama || u.name,
    niy: p.niy || u.niy || '',
    position: p.jabatan || u.position || '',
    status: p.aktif ? u.status : 'Nonaktif',
  };
  const changed = next.name !== u.name || next.niy !== u.niy || next.position !== u.position || next.status !== u.status;
  return { user: next, changed };
}

/** Field tambahan milik SIM Pegawai di akun bersama yang harus dipertahankan saat SIM Sarpras menyimpan akun. */
export const SDM_OWNED_FIELDS = ['sdmRole', 'createdBy'] as const;
