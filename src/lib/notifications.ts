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

function addDays(date: string, days: number) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildNotifications(data: {
  assets: any[];
  consumables: any[];
  loans: any[];
  bookLoans: any[];
  maintenances: any[];
  bookings: any[];
  procurements: any[];
  disposals: any[];
  canApprove: boolean;
}): AppNotification[] {
  const today = todayStr();
  const out: AppNotification[] = [];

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
  const dueAssets = data.assets.filter((a) => {
    if (!a.lastServiceDate || !a.maintenanceIntervalDays) return false;
    const due = addDays(a.lastServiceDate, Number(a.maintenanceIntervalDays));
    return due && due <= today;
  });
  if (dueAssets.length) {
    out.push({
      id: 'maint-due',
      title: 'Jadwal pemeliharaan jatuh tempo',
      desc: `${dueAssets.length} aset perlu servis berkala: ${dueAssets.slice(0, 3).map((a) => a.name).join(', ')}${dueAssets.length > 3 ? ', …' : ''}`,
      type: 'warning',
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

  if (data.canApprove) {
    const p = data.procurements.filter((x) => x.status === 'DIAJUKAN').length;
    const d = data.disposals.filter((x) => x.status === 'DIVERIFIKASI').length;
    if (p) out.push({ id: 'proc-approve', title: 'Usulan pengadaan menunggu persetujuan', desc: `${p} usulan perlu ditinjau.`, type: 'info', link: '/procurement' });
    if (d) out.push({ id: 'disp-approve', title: 'Usulan penghapusan menunggu persetujuan', desc: `${d} usulan sudah diverifikasi tim dan menunggu keputusan.`, type: 'info', link: '/disposals' });
  }

  return out;
}
