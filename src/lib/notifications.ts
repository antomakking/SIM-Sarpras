import { needsRoutineService, getServiceSchedule, isAirConditioner, isPriceMissing } from './assetUtils';
import { can, type Permission } from '../store/permissions';

/** Pemberitahuan yang dihitung dari data nyata (bukan teks statis). */
export interface AppNotification {
  id: string;
  title: string;
  desc: string;
  type: 'warning' | 'danger' | 'info';
  link: string;
}

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};


export function buildNotifications(data: {
  assets: any[];
  consumables: any[];
  loans: any[];
  bookLoans: any[];
  maintenances: any[];
  bookings: any[];
  procurements: any[];
  disposals: any[];
  role?: string;
  reviews?: any[];
  feedback?: any[];
}): AppNotification[] {
  const allowed = (perm: Permission) => can(data.role, perm);
  const today = todayStr();
  const out: AppNotification[] = [];

  // Nilai satuan barang yang belum diisi Bendahara: tetap muncul sampai semuanya terisi
  if (allowed('assets.price')) {
    const noPrice = data.assets.filter(isPriceMissing);
    if (noPrice.length) {
      out.push({
        id: 'price-missing',
        title: 'Data keuangan barang belum dilengkapi',
        desc: `${noPrice.length} barang menunggu nilai, sumber anggaran & tanggal pengadaan dari Bendahara: ${noPrice.slice(0, 3).map((a) => a.name).join(', ')}${noPrice.length > 3 ? ', …' : ''}`,
        type: 'danger',
        link: '/inventory?nilai=kosong',
      });
    }
  }

  const lowStock = data.consumables.filter((c) => Number(c.stock) <= Number(c.reorderPoint ?? 5));
  if (lowStock.length) {
    out.push({
      id: 'low-stock',
      title: 'Stok BHP menipis',
      desc: `${lowStock.length} barang di bawah batas minimum: ${lowStock.slice(0, 3).map((c) => c.name).join(', ')}${lowStock.length > 3 ? ', …' : ''}`,
      type: 'warning',
      link: '/consumables',
    });
  }

  // Jadwal pemeliharaan jatuh tempo (berdasarkan servis terakhir + interval)
  const dueAssets = data.assets.filter((a) => needsRoutineService(a) && getServiceSchedule(a, new Date(), data.maintenances)?.status === 'TERLAMBAT');
  if (dueAssets.length) {
    out.push({
      id: 'maint-due',
      title: 'Jadwal pemeliharaan jatuh tempo',
      desc: `${dueAssets.length} aset perlu servis berkala: ${dueAssets.slice(0, 3).map((a) => a.name).join(', ')}${dueAssets.length > 3 ? ', …' : ''}`,
      type: 'warning',
      link: '/maintenance',
    });
  }

  // AC: ingatkan servis rutin (tiap 4 bulan) mulai 14 hari sebelum jatuh tempo,
  // kecuali AC yang sedang punya laporan kendala terbuka.
  const acSoon = data.assets.filter((a) => {
    if (!isAirConditioner(a)) return false;
    const sch = getServiceSchedule(a, new Date(), data.maintenances);
    return sch?.status === 'SEGERA' && sch.diffDays <= 14;
  });
  if (acSoon.length) {
    out.push({
      id: 'ac-service-soon',
      title: 'Servis rutin AC segera jatuh tempo',
      desc: `${acSoon.length} AC perlu diservis dalam 14 hari: ${acSoon.slice(0, 3).map((a) => a.name).join(', ')}${acSoon.length > 3 ? ', …' : ''}`,
      type: 'info',
      link: '/maintenance',
    });
  }

  const brokenHeavy = data.assets.reduce(
    (n, a) => n + (Array.isArray(a.units) ? a.units.filter((u: any) => u.condition === 'RUSAK_BERAT').length : a.condition === 'RUSAK_BERAT' ? 1 : 0),
    0,
  );
  if (brokenHeavy) {
    out.push({
      id: 'rusak-berat',
      title: 'Unit aset rusak berat',
      desc: `${brokenHeavy} unit berstatus rusak berat. Tindak lanjuti dengan perbaikan atau usulan penghapusan.`,
      type: 'danger',
      link: '/disposals',
    });
  }

  const overdueLoans = data.loans.filter(
    (l) => ['DIPINJAM', 'TERLAMBAT'].includes(l.status) && l.endDate && l.endDate < today,
  );
  const overdueBooks = data.bookLoans.filter(
    (l) => ['DIPINJAM', 'TERLAMBAT'].includes(l.status) && l.dueDate && l.dueDate < today,
  );
  if (overdueLoans.length + overdueBooks.length) {
    out.push({
      id: 'overdue',
      title: 'Peminjaman melewati batas waktu',
      desc: `${overdueLoans.length} peminjaman sarpras dan ${overdueBooks.length} peminjaman buku belum dikembalikan.`,
      type: 'danger',
      link: overdueLoans.length ? '/loans' : '/books',
    });
  }

  const pendingLoans = data.loans.filter((l) => l.status === 'MENUNGGU').length;
  const pendingBookings = data.bookings.filter((b) => b.status === 'PENDING').length;
  if (pendingLoans + pendingBookings) {
    out.push({
      id: 'pending-loans',
      title: 'Permintaan menunggu persetujuan',
      desc: `${pendingLoans} peminjaman dan ${pendingBookings} pemesanan ruangan menunggu persetujuan.`,
      type: 'info',
      link: pendingLoans ? '/loans' : '/facilities',
    });
  }

  const openMaint = data.maintenances.filter((m) => m.status === 'SEDANG_DIKERJAKAN' || m.status === 'TERJADWAL').length;
  if (openMaint) {
    out.push({
      id: 'open-maint',
      title: 'Tiket pemeliharaan berjalan',
      desc: `${openMaint} tiket berstatus terjadwal / sedang dikerjakan.`,
      type: 'info',
      link: '/maintenance',
    });
  }

  const count = (list: any[], status: string) => list.filter((x) => x.status === status).length;
  const tasks: [Permission, number, AppNotification][] = [
    ['procurement.verifyBudget', count(data.procurements, 'DIAJUKAN'), { id: 'proc-budget', title: 'Usulan pengadaan perlu verifikasi anggaran', desc: '', type: 'info', link: '/procurement' }],
    ['procurement.approve', count(data.procurements, 'DIVERIFIKASI_ANGGARAN'), { id: 'proc-approve', title: 'Usulan pengadaan menunggu persetujuan', desc: '', type: 'info', link: '/procurement' }],
    ['procurement.purchase', count(data.procurements, 'DISETUJUI'), { id: 'proc-purchase', title: 'Pengadaan disetujui, siap dibelanjakan', desc: '', type: 'info', link: '/procurement' }],
    ['procurement.receive', count(data.procurements, 'PROSES_PEMBELIAN'), { id: 'proc-receive', title: 'Barang pengadaan menunggu diterima', desc: '', type: 'info', link: '/procurement' }],
    ['disposal.verify', count(data.disposals, 'DIAJUKAN'), { id: 'disp-verify', title: 'Usulan penghapusan perlu pemeriksaan tim', desc: '', type: 'info', link: '/disposals' }],
    ['disposal.approve', count(data.disposals, 'DIVERIFIKASI'), { id: 'disp-approve', title: 'Usulan penghapusan menunggu persetujuan', desc: '', type: 'info', link: '/disposals' }],
    ['maintenance.manage', count(data.maintenances || [], 'DILAPORKAN'), { id: 'damage-report', title: 'Laporan kerusakan baru dari guru/staf', desc: '', type: 'warning', link: '/maintenance' }],
    ['books.manage', count(data.bookLoans || [], 'MENUNGGU'), { id: 'book-request', title: 'Pengajuan pinjam buku menunggu', desc: '', type: 'info', link: '/books' }],
    ['feedback.manage', count(data.feedback || [], 'DIKIRIM'), { id: 'feedback-new', title: 'Masukan/usulan fitur baru dari pengguna', desc: '', type: 'info', link: '/feedback' }],
  ];
  for (const [perm, n, note] of tasks) {
    if (n && allowed(perm)) out.push({ ...note, desc: `${n} dokumen/perubahan menunggu tindakan Anda.` });
  }

  // Input Petugas Pencatat Aset yang belum divalidasi Waka Sarpras: tetap muncul sampai semua diperiksa
  if (allowed('review.input')) {
    const pending = (data.reviews || []).filter((r) => r.status === 'PERLU_DIPERIKSA');
    if (pending.length) {
      const items = new Set(pending.map((r) => r.itemId || r.id)).size;
      const names = Array.from(new Set(pending.map((r) => r.target).filter(Boolean))).slice(0, 3);
      out.unshift({
        id: 'input-review',
        title: 'Input petugas pencatat aset belum divalidasi',
        desc: `${pending.length} input (${items} data) menunggu validasi${names.length ? `: ${names.join(', ')}${items > 3 ? ', …' : ''}` : ''}.`,
        type: 'danger',
        link: '/reviews',
      });
    }
  }

  return out;
}
