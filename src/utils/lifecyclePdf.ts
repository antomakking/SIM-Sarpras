import autoTable from 'jspdf-autotable';
import { createSchoolPdfDocument, addSignaturesToPdf, getSignatorySettings } from './pdfExport';
import { formatRupiah } from '../lib/assetUtils';
import {
  Procurement,
  Disposal,
  PROCUREMENT_STATUS_LABEL,
  DISPOSAL_REASON_LABEL,
  DISPOSAL_METHOD_LABEL,
  DISPOSAL_STATUS_LABEL,
} from '../store/lifecycleData';

/** Masa manfaat (tahun) berdasarkan kelompok penyusutan. */
export function usefulLifeYears(group?: string): number {
  const g = group || '';
  if (g.includes('Kelompok 2') || g.includes('8 Tahun')) return 8;
  if (g.includes('Kelompok 3') || g.includes('16 Tahun')) return 16;
  if (g.includes('Kelompok 4') || g.includes('20 Tahun') || g.includes('Bangunan Permanen')) return 20;
  if (g.includes('Bangunan Tidak Permanen')) return 10;
  return 4;
}

/** Nilai buku per unit dengan metode garis lurus. */
export function unitBookValue(asset: any, at = new Date()): number {
  const price = Number(asset.price) || 0;
  const start = asset.purchaseDate ? new Date(asset.purchaseDate) : null;
  if (!start || isNaN(start.getTime())) return price;
  const years = Math.max(0, (at.getTime() - start.getTime()) / (365.25 * 86400000));
  return Math.max(0, Math.round(price * (1 - years / usefulLifeYears(asset.depreciationGroup))));
}

const tableStyle = {
  theme: 'grid' as const,
  styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] as [number, number, number], lineColor: [203, 213, 225] as [number, number, number], lineWidth: 0.15 },
  headStyles: { fillColor: [70, 94, 120] as [number, number, number], textColor: [255, 255, 255] as [number, number, number], fontStyle: 'bold' as const },
};

function infoBlock(doc: any, startY: number, rows: [string, string][]) {
  autoTable(doc, {
    body: rows,
    startY,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.2 },
    columnStyles: { 0: { cellWidth: 45, fontStyle: 'bold' } },
  });
  return (doc as any).lastAutoTable.finalY + 4;
}

export function downloadProcurementPdf(p: Procurement) {
  const isReceipt = p.status === 'DITERIMA';
  const { doc, startY } = createSchoolPdfDocument({
    title: isReceipt ? 'Berita Acara Serah Terima Barang (BAST)' : 'Formulir Usulan Pengadaan Barang',
    subtitle: `${p.code} • Tahun Anggaran ${p.fiscalYear}`,
  });
  let y = infoBlock(doc, startY + 2, [
    ['Judul Usulan', p.title],
    ['Jenis', p.type === 'ASET' ? 'Barang Inventaris (Aset Tetap)' : 'Bahan Habis Pakai (BHP)'],
    ['Unit Pengusul', `${p.workUnit} — ${p.requestedBy}`],
    ['Tanggal Usulan', p.requestDate],
    ['Sumber Dana', p.fundingSource],
    ['Prioritas', p.priority],
    ['Status', PROCUREMENT_STATUS_LABEL[p.status]],
    ['Justifikasi Kebutuhan', p.justification || '-'],
    ...(p.budgetCheck ? ([['Verifikasi Anggaran', `${p.budgetCheck.by} (${p.budgetCheck.at})${p.budgetCheck.budgetLine ? ' • Pos ' + p.budgetCheck.budgetLine : ''}`]] as [string, string][]) : []),
    ...(p.approval ? ([['Persetujuan Kepala Sekolah', `${p.approval.by} (${p.approval.at})`]] as [string, string][]) : []),
    ...(p.purchase ? ([['Penyedia / Toko', `${p.purchase.vendor} (${p.purchase.purchaseDate}) ${p.purchase.invoiceNo ? '• Faktur ' + p.purchase.invoiceNo : ''}`]] as [string, string][]) : []),
    ...(p.receipt ? ([['Diterima', `${p.receipt.receivedAt} oleh ${p.receipt.receivedBy} di ${p.receipt.location}${p.receipt.bastNo ? ' • No. BAST ' + p.receipt.bastNo : ''}`]] as [string, string][]) : []),
  ]);
  const body = p.items.map((it, i) => {
    const price = isReceipt ? it.realizedPrice ?? it.estimatedPrice : it.estimatedPrice;
    const qty = isReceipt ? it.receivedQty ?? it.quantity : it.quantity;
    return [i + 1, it.name, it.specification || '-', `${qty} ${it.unit}`, formatRupiah(price), formatRupiah(price * qty)];
  });
  const total = p.items.reduce((s, it) => {
    const price = isReceipt ? it.realizedPrice ?? it.estimatedPrice : it.estimatedPrice;
    const qty = isReceipt ? it.receivedQty ?? it.quantity : it.quantity;
    return s + price * qty;
  }, 0);
  autoTable(doc, {
    head: [['No', 'Nama Barang', 'Spesifikasi', 'Jumlah', isReceipt ? 'Harga Realisasi' : 'Harga Satuan (Est.)', 'Total']],
    body,
    foot: [['', '', '', '', 'TOTAL', formatRupiah(total)]],
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    startY: y,
    ...tableStyle,
    columnStyles: { 0: { cellWidth: 9 }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });
  y = (doc as any).lastAutoTable.finalY;
  const s = getSignatorySettings();
  addSignaturesToPdf(doc, y, isReceipt
    ? { signerLeftRole: `Mengetahui,\n${s.headmaster.title}`, signerRightRole: `Yang Menerima,\n${s.sarprasOfficer.title}` }
    : { signerLeftRole: `Menyetujui,\n${s.headmaster.title}`, signerRightRole: 'Pengusul,', signerRightName: p.requestedBy, signerRightNiy: '' });
  doc.save(`${isReceipt ? 'BAST' : 'Usulan_Pengadaan'}_${p.code}.pdf`);
}

export function downloadDisposalPdf(d: Disposal) {
  const isBA = d.status === 'SELESAI';
  const { doc, startY } = createSchoolPdfDocument({
    title: isBA ? 'Berita Acara Penghapusan Barang Inventaris' : 'Usulan Penghapusan Barang Inventaris',
    subtitle: isBA && d.execution ? `Nomor: ${d.execution.baNumber}` : d.code,
    orientation: 'landscape',
  });
  let y = infoBlock(doc, startY + 2, [
    ['Kode Usulan', d.code],
    ['Tanggal Usulan', `${d.proposalDate} oleh ${d.proposedBy}`],
    ['Alasan Penghapusan', DISPOSAL_REASON_LABEL[d.reason]],
    ['Cara Penghapusan', DISPOSAL_METHOD_LABEL[d.method]],
    ['Keterangan', d.description || '-'],
    ['Status', DISPOSAL_STATUS_LABEL[d.status]],
    ...(d.verification ? ([['Tim Pemeriksa', `${d.verification.team} (${d.verification.at})${d.verification.notes ? ' — ' + d.verification.notes : ''}`]] as [string, string][]) : []),
    ...(d.approval ? ([['Persetujuan', `${d.approval.by} (${d.approval.at})${d.approval.skNumber ? ' • SK ' + d.approval.skNumber : ''}`]] as [string, string][]) : []),
    ...(d.execution ? ([['Pelaksanaan', `${d.execution.date}${d.execution.recipient ? ' • Penerima: ' + d.execution.recipient : ''}${d.execution.proceeds ? ' • Hasil: ' + formatRupiah(d.execution.proceeds) : ''}`]] as [string, string][]) : []),
  ]);
  const body = d.items.map((it, i) => [
    i + 1,
    it.assetCode,
    it.assetName,
    it.unitCodes.join(', '),
    it.location,
    it.purchaseDate || '-',
    it.fundingSource || '-',
    formatRupiah(it.unitPrice * it.unitCodes.length),
    formatRupiah(it.bookValue),
  ]);
  const totalPrice = d.items.reduce((s, it) => s + it.unitPrice * it.unitCodes.length, 0);
  const totalBook = d.items.reduce((s, it) => s + it.bookValue, 0);
  autoTable(doc, {
    head: [['No', 'Kode Aset', 'Nama Barang', 'Kode Unit', 'Lokasi', 'Tgl Perolehan', 'Sumber Dana', 'Nilai Perolehan', 'Nilai Buku']],
    body,
    foot: [['', '', '', '', '', '', 'TOTAL', formatRupiah(totalPrice), formatRupiah(totalBook)]],
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    startY: y,
    ...tableStyle,
    columnStyles: { 0: { cellWidth: 9 }, 3: { cellWidth: 55 }, 7: { halign: 'right' }, 8: { halign: 'right' } },
  });
  y = (doc as any).lastAutoTable.finalY;
  if (isBA) {
    doc.setFontSize(8.5);
    doc.text(
      doc.splitTextToSize(
        'Dengan ditandatanganinya berita acara ini, barang-barang tersebut di atas dinyatakan telah dihapus dari Buku Inventaris dan Kartu Inventaris Ruangan sekolah.',
        doc.internal.pageSize.getWidth() - 28,
      ),
      14,
      y + 7,
    );
    y += 10;
  }
  const s = getSignatorySettings();
  addSignaturesToPdf(doc, y, { signerLeftRole: `Menyetujui,\n${s.headmaster.title}`, signerRightRole: isBA ? `Pelaksana,\n${s.sarprasOfficer.title}` : `Pengusul,\n${s.sarprasOfficer.title}` });
  doc.save(`${isBA ? 'BA_Penghapusan' : 'Usulan_Penghapusan'}_${d.code}.pdf`);
}
