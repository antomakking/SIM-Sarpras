import { useEffect, useState } from 'react';
import { api, getMode } from '../store/sync';

/** Pegawai aktif dari SIM Pegawai (tanpa data pribadi) untuk isian nama. */
export interface SdmPegawai {
  id: string;
  nama: string;
  jabatan: string;
  jenis: string;
  niy: string;
}

let cache: { at: number; list: SdmPegawai[] } | null = null;
let inflight: Promise<SdmPegawai[]> | null = null;

async function load(): Promise<SdmPegawai[]> {
  if (getMode() !== 'server') return [];
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.list;
  inflight ??= api<{ available: boolean; pegawai: SdmPegawai[] }>('/api/sdm/direktori')
    .then((r) => (r.available ? r.pegawai : []))
    .catch(() => [])
    .then((list) => {
      cache = { at: Date.now(), list };
      inflight = null;
      return list;
    });
  return inflight;
}

/** Daftar pegawai SIM Pegawai; kosong bila SIM Pegawai tidak tersedia atau mode demo. */
export function useSdmDirectory() {
  const [list, setList] = useState<SdmPegawai[]>(cache?.list ?? []);
  useEffect(() => {
    let alive = true;
    load().then((l) => alive && setList(l));
    return () => { alive = false; };
  }, []);
  return list;
}

export function invalidateSdmDirectory() {
  cache = null;
}
