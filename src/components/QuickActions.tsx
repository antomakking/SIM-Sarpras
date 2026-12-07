import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Clock, CheckCircle2, Building2, ChevronRight, Wrench, BookOpen, ShoppingCart, ClipboardCheck, Trash2, ShieldCheck,
  MessageSquarePlus, Users, QrCode, AlertTriangle, Wallet, FileBarChart,
} from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useCurrentRole } from '../hooks/useCurrentRole';
import { ROLE, normalizeRole, type RoleName } from '../store/permissions';
import { initialLoans, initialMaintenanceRecords, initialBookLoans, initialBookings, initialStockOpnames } from '../store/data';
import { initialProcurements, initialDisposals } from '../store/lifecycleData';

/** Versi aplikasi yang ditampilkan kepada pengguna. */
export const APP_VERSION = '1.0';

type Action = { key: string; label: string; to: string; icon: React.ComponentType<{ className?: string }>; count?: number };

/**
 * Menu Cepat di Beranda, disusun sesuai hak akses peran yang sedang masuk.
 * Angka di belakang label = pekerjaan yang menunggu tindakan peran tersebut.
 */
export default function QuickActions() {
  const navigate = useNavigate();
  const role = normalizeRole(useCurrentRole());
  const [loans] = useLocalStorage<any[]>('iq-loans', initialLoans);
  const [maint] = useLocalStorage<any[]>('iq-maintenances', initialMaintenanceRecords);
  const [bookLoans] = useLocalStorage<any[]>('iq-book-loans', initialBookLoans);
  const [bookings] = useLocalStorage<any[]>('iq-bookings', initialBookings);
  const [opnames] = useLocalStorage<any[]>('iq-stock-opnames', initialStockOpnames);
  const [procs] = useLocalStorage<any[]>('iq-procurements', initialProcurements);
  const [disposals] = useLocalStorage<any[]>('iq-disposals', initialDisposals);
  const [reviews] = useLocalStorage<any[]>('iq-reviews', []);
  const [feedback] = useLocalStorage<any[]>('iq-feedback', []);

  const n = (list: any[] | undefined, ...st: string[]) => (Array.isArray(list) ? list.filter((x) => st.includes(x.status)).length : 0);
  const pendingLoans = n(loans, 'MENUNGGU', 'PENDING') + n(bookings, 'PENDING');
  const openOpname = Array.isArray(opnames) ? opnames.filter((s) => s.status !== 'COMPLETED' && s.status !== 'ADJUSTED').length : 0;

  const A: Record<string, Action> = {
    asetKelola: { key: 'asetKelola', label: 'Kelola Master Aset & Unit', to: '/inventory', icon: Box },
    asetLapor: { key: 'asetLapor', label: 'Lihat Aset & Lapor Kerusakan', to: '/inventory', icon: AlertTriangle },
    asetCatat: { key: 'asetCatat', label: 'Catat Inventaris Baru', to: '/inventory', icon: Box },
    pinjamSetuju: { key: 'pinjamSetuju', label: 'Persetujuan Peminjaman', to: '/loans', icon: Clock, count: pendingLoans },
    pinjamAju: { key: 'pinjamAju', label: 'Ajukan Peminjaman Barang', to: '/loans', icon: Clock },
    bhp: { key: 'bhp', label: 'Restok Barang Habis Pakai', to: '/consumables', icon: CheckCircle2 },
    ruang: { key: 'ruang', label: 'Reservasi Lab & Ruangan', to: '/facilities', icon: Building2 },
    rusak: { key: 'rusak', label: 'Laporan Kerusakan Masuk', to: '/maintenance', icon: Wrench, count: n(maint, 'DILAPORKAN') },
    servisBiaya: { key: 'servisBiaya', label: 'Biaya Servis & Perbaikan', to: '/maintenance', icon: Wrench },
    buku: { key: 'buku', label: 'Pengajuan Pinjam Buku', to: '/books', icon: BookOpen, count: n(bookLoans, 'MENUNGGU') },
    bukuPinjam: { key: 'bukuPinjam', label: 'Pinjam Buku Perpustakaan', to: '/books', icon: BookOpen },
    bukuTambah: { key: 'bukuTambah', label: 'Tambah Buku Perpustakaan', to: '/books', icon: BookOpen },
    usul: { key: 'usul', label: 'Usulkan Pengadaan Barang', to: '/procurement', icon: ShoppingCart },
    terima: { key: 'terima', label: 'Penerimaan Barang Pengadaan', to: '/procurement', icon: ShoppingCart, count: n(procs, 'PROSES_PEMBELIAN') },
    anggaran: { key: 'anggaran', label: 'Verifikasi Anggaran Pengadaan', to: '/procurement', icon: Wallet, count: n(procs, 'DIAJUKAN') },
    beli: { key: 'beli', label: 'Pembelian Barang Disetujui', to: '/procurement', icon: ShoppingCart, count: n(procs, 'DISETUJUI') },
    setujuPengadaan: { key: 'setujuPengadaan', label: 'Persetujuan Pengadaan', to: '/procurement', icon: ShoppingCart, count: n(procs, 'DIVERIFIKASI_ANGGARAN') },
    setujuHapus: { key: 'setujuHapus', label: 'Persetujuan Penghapusan Aset', to: '/disposals', icon: Trash2, count: n(disposals, 'DIVERIFIKASI') },
    periksaHapus: { key: 'periksaHapus', label: 'Pemeriksaan Usulan Penghapusan', to: '/disposals', icon: Trash2, count: n(disposals, 'DIAJUKAN') },
    opnameSah: { key: 'opnameSah', label: 'Pengesahan Stok Opname', to: '/stock-opname', icon: ClipboardCheck, count: openOpname },
    opname: { key: 'opname', label: 'Stok Opname', to: '/stock-opname', icon: ClipboardCheck, count: openOpname },
    verifikasi: { key: 'verifikasi', label: 'Verifikasi Input Petugas', to: '/reviews', icon: ShieldCheck, count: n(reviews, 'PERLU_DIPERIKSA') },
    masukanTinjau: { key: 'masukanTinjau', label: 'Masukan & Usulan Pengguna', to: '/feedback', icon: MessageSquarePlus, count: n(feedback, 'DIKIRIM') },
    masukanKirim: { key: 'masukanKirim', label: 'Kirim Masukan Fitur', to: '/feedback', icon: MessageSquarePlus },
    pengguna: { key: 'pengguna', label: 'Kelola Pengguna & Akun', to: '/users', icon: Users },
    laporan: { key: 'laporan', label: 'Laporan & Rekapitulasi', to: '/reports', icon: FileBarChart },
    pindai: { key: 'pindai', label: 'Pindai QR Barang', to: '/scanner', icon: QrCode },
  };

  // Urutan pintasan per peran: tugas yang paling sering dikerjakan peran itu di atas
  const BY_ROLE: Record<RoleName, string[]> = {
    [ROLE.ADMIN]: ['pengguna', 'masukanTinjau', 'verifikasi', 'pinjamSetuju', 'laporan'],
    [ROLE.HEADMASTER]: ['setujuPengadaan', 'setujuHapus', 'opnameSah', 'masukanTinjau', 'laporan'],
    [ROLE.WAKA]: ['asetKelola', 'rusak', 'pinjamSetuju', 'terima', 'verifikasi'],
    [ROLE.BENDAHARA]: ['anggaran', 'beli', 'servisBiaya', 'periksaHapus', 'laporan'],
    [ROLE.LAB]: ['asetKelola', 'rusak', 'pinjamSetuju', 'bhp', 'buku'],
    [ROLE.STAFF]: ['asetLapor', 'pinjamAju', 'ruang', 'bukuPinjam', 'usul'],
    [ROLE.RECORDER]: ['asetCatat', 'bhp', 'bukuTambah', 'opname', 'pindai'],
  };
  const actions = (BY_ROLE[role] || BY_ROLE[ROLE.STAFF]).map((k) => A[k]);

  return (
    <div className="bg-gradient-to-br from-[#3B5672] via-[#46627F] to-[#58789A] rounded-2xl shadow-lg p-6 text-white flex flex-col justify-between border border-[#46607A]/50">
      <div>
        <h4 className="font-bold mb-1 text-[#EAF0F6] flex items-center gap-2">
          <span>⚡</span> Menu Cepat Sarpras
        </h4>
        <p className="text-xs text-emerald-100/70 mb-5">Pintasan sesuai peran Anda: {role}</p>

        <div className="space-y-2.5">
          {actions.map((a, idx) => (
            <button
              key={a.key}
              onClick={() => navigate(a.to)}
              className={
                idx === 0
                  ? 'w-full bg-gradient-to-r from-[#EAF0F6] to-[#D3DEEA] hover:from-[#F5F7FA] hover:to-[#C7D5E4] py-3 px-4 rounded-xl font-bold text-sm text-slate-950 flex items-center justify-between gap-2 transition-all shadow-md shadow-amber-950/20 cursor-pointer'
                  : 'w-full bg-[#3D546B]/60 hover:bg-[#3D546B] py-3 px-4 rounded-xl font-medium text-sm flex items-center justify-between gap-2 transition-colors border border-[#4F6A85]/50 cursor-pointer'
              }
            >
              <span className={`flex items-center gap-2.5 text-left ${idx === 0 ? 'text-slate-950' : 'text-emerald-100'}`}>
                <a.icon className={`w-4 h-4 shrink-0 ${idx === 0 ? 'text-slate-950' : 'text-[#EAF0F6]'}`} /> {a.label}
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {a.count !== undefined && a.count > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center justify-center" title={`${a.count} menunggu tindakan`}>
                    {a.count}
                  </span>
                )}
                <ChevronRight className={`w-4 h-4 ${idx === 0 ? 'text-slate-950' : 'text-emerald-300'}`} />
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 bg-[#141B24]/90 rounded-xl p-3.5 border border-[#3D546B] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#EAF0F6] animate-pulse"></div>
          <span className="text-xs text-emerald-100/90 font-medium">Sistem Sarpras Online</span>
        </div>
        <span className="text-[10px] font-mono font-bold text-[#EAF0F6] bg-[#33475C] px-2.5 py-0.5 rounded border border-[#46607A]">
          v{APP_VERSION}
        </span>
      </div>
    </div>
  );
}
