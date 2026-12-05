/**
 * Model data siklus hidup aset: Pengadaan (perencanaan → penerimaan) dan
 * Penghapusan (usulan → verifikasi tim → persetujuan → berita acara).
 */

export type ProcurementStatus =
  | 'DIAJUKAN'
  | 'DIVERIFIKASI_ANGGARAN'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'PROSES_PEMBELIAN'
  | 'DITERIMA'
  | 'DIBATALKAN';

export type ProcurementType = 'ASET' | 'BHP';

export interface ProcurementItem {
  id: string;
  name: string;
  category: string;
  specification?: string;
  quantity: number;
  unit: string;
  estimatedPrice: number; // harga satuan perkiraan
  realizedPrice?: number; // harga satuan realisasi
  receivedQty?: number;
  /** Untuk BHP: id barang BHP yang sudah ada (jika menambah stok). */
  consumableId?: string;
  /** Diisi otomatis setelah barang diterima & dicatat. */
  createdAssetId?: string;
}

export interface LifecycleHistory {
  at: string;
  by: string;
  status: string;
  notes?: string;
}

export interface Procurement {
  id: string;
  code: string;
  title: string;
  type: ProcurementType;
  requestDate: string;
  requestedBy: string;
  workUnit: string; // unit kerja / prodi pengusul
  fiscalYear: string;
  fundingSource: string;
  priority: 'TINGGI' | 'SEDANG' | 'RENDAH';
  justification: string;
  items: ProcurementItem[];
  status: ProcurementStatus;
  /** Verifikasi ketersediaan anggaran oleh Bendahara (pos RKAS/BOSP). */
  budgetCheck?: { by: string; at: string; budgetLine?: string; notes?: string };
  approval?: { by: string; at: string; notes?: string };
  purchase?: { vendor: string; purchaseDate: string; invoiceNo?: string; notes?: string };
  receipt?: { receivedAt: string; receivedBy: string; location: string; bastNo?: string; notes?: string };
  history: LifecycleHistory[];
}

export type DisposalStatus = 'DIAJUKAN' | 'DIVERIFIKASI' | 'DISETUJUI' | 'DITOLAK' | 'SELESAI';

export type DisposalReason =
  | 'RUSAK_BERAT'
  | 'HILANG'
  | 'USANG'
  | 'TIDAK_EKONOMIS'
  | 'BENCANA'
  | 'LAINNYA';

export type DisposalMethod = 'PEMUSNAHAN' | 'PENJUALAN' | 'HIBAH' | 'TUKAR_MENUKAR';

export interface DisposalItem {
  assetId: string;
  assetCode: string;
  assetName: string;
  category: string;
  location: string;
  unitCodes: string[];
  unitPrice: number;
  bookValue: number; // nilai buku saat diusulkan (total unit)
  purchaseDate?: string;
  fundingSource?: string;
  condition: string;
}

export interface Disposal {
  id: string;
  code: string;
  proposalDate: string;
  proposedBy: string;
  reason: DisposalReason;
  method: DisposalMethod;
  description: string;
  items: DisposalItem[];
  status: DisposalStatus;
  verification?: { by: string; at: string; team: string; notes?: string };
  approval?: { by: string; at: string; skNumber?: string; notes?: string };
  execution?: { date: string; baNumber: string; proceeds?: number; recipient?: string; notes?: string; proceedsReceipt?: string; proceedsBy?: string; proceedsAt?: string };
  history: LifecycleHistory[];
}

export const PROCUREMENT_STATUS_LABEL: Record<ProcurementStatus, string> = {
  DIAJUKAN: 'Menunggu Verifikasi Anggaran',
  DIVERIFIKASI_ANGGARAN: 'Menunggu Persetujuan Kepsek',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  PROSES_PEMBELIAN: 'Proses Pembelian',
  DITERIMA: 'Diterima & Dicatat',
  DIBATALKAN: 'Dibatalkan',
};

export const DISPOSAL_STATUS_LABEL: Record<DisposalStatus, string> = {
  DIAJUKAN: 'Diajukan',
  DIVERIFIKASI: 'Diverifikasi Tim',
  DISETUJUI: 'Disetujui Kepala Sekolah',
  DITOLAK: 'Ditolak',
  SELESAI: 'Selesai (Dihapus dari Inventaris)',
};

export const DISPOSAL_REASON_LABEL: Record<DisposalReason, string> = {
  RUSAK_BERAT: 'Rusak berat & tidak dapat diperbaiki',
  HILANG: 'Hilang',
  USANG: 'Usang / tidak sesuai kebutuhan',
  TIDAK_EKONOMIS: 'Biaya perbaikan tidak ekonomis',
  BENCANA: 'Bencana / force majeure',
  LAINNYA: 'Lainnya',
};

export const DISPOSAL_METHOD_LABEL: Record<DisposalMethod, string> = {
  PEMUSNAHAN: 'Pemusnahan',
  PENJUALAN: 'Penjualan / Lelang',
  HIBAH: 'Hibah',
  TUKAR_MENUKAR: 'Tukar-menukar',
};

export const initialProcurements: Procurement[] = [
  {
    id: 'pgd-001',
    code: 'PGD-2026-001',
    title: 'Penggantian Lampu Proyektor Aula & Proyektor Kelas',
    type: 'ASET',
    requestDate: '2026-08-18',
    requestedBy: 'Bapak Muh. Taufik, S.T',
    workUnit: 'Sarana & Prasarana',
    fiscalYear: '2026/2027',
    fundingSource: 'BOSP Reguler',
    priority: 'TINGGI',
    justification: 'Proyektor Aula rusak berat (lampu mati). Dibutuhkan untuk kegiatan upacara, rapat, dan ujian.',
    items: [
      { id: 'pi-1', name: 'Proyektor Epson EB-X51', category: 'Elektronik', specification: '3800 lumen, XGA, HDMI', quantity: 2, unit: 'unit', estimatedPrice: 6500000 },
    ],
    status: 'DIAJUKAN',
    history: [{ at: '2026-08-18 09:00', by: 'Bapak Muh. Taufik, S.T', status: 'DIAJUKAN', notes: 'Usulan dibuat' }],
  },
  {
    id: 'pgd-002',
    code: 'PGD-2026-002',
    title: 'Restock ATK & Kertas Semester Ganjil',
    type: 'BHP',
    requestDate: '2026-08-10',
    requestedBy: 'Ust. Ahmad Fauzan, S.Pd.',
    workUnit: 'Tata Usaha',
    fiscalYear: '2026/2027',
    fundingSource: 'BOSP Reguler',
    priority: 'SEDANG',
    justification: 'Stok kertas dan tinta menipis menjelang ujian tengah semester.',
    items: [
      { id: 'pi-2', name: 'Kertas HVS A4 80gr PaperOne', category: 'BHP-ADM', quantity: 20, unit: 'rim', estimatedPrice: 55000, consumableId: 'c-adm-01' },
      { id: 'pi-3', name: 'Tinta Printer Epson 003 Black Original', category: 'BHP-ADM', quantity: 6, unit: 'botol', estimatedPrice: 85000, consumableId: 'c-adm-03' },
    ],
    status: 'DISETUJUI',
    approval: { by: 'Anto, S.E.I., M.E., Gr., MCF.', at: '2026-08-12 10:00', notes: 'Disetujui sesuai RKAS.' },
    history: [
      { at: '2026-08-10 08:30', by: 'Ust. Ahmad Fauzan, S.Pd.', status: 'DIAJUKAN', notes: 'Usulan dibuat' },
      { at: '2026-08-12 10:00', by: 'Anto, S.E.I., M.E., Gr., MCF.', status: 'DISETUJUI', notes: 'Disetujui sesuai RKAS.' },
    ],
  },
];

export const initialDisposals: Disposal[] = [];
