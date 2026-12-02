import { jsPDF } from 'jspdf';
import type { Invoice, RateCard } from '../types';
import { formatMoney } from './finance';

export function downloadInvoicePdf(invoice: Invoice, brandTitle = 'Kordia') {
  const doc = new jsPDF();
  doc.setFillColor(6, 56, 45);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('INVOICE', 16, 16);
  doc.setFontSize(10);
  doc.text(`${invoice.invoiceNumber}  |  Status: ${invoice.status}`, 16, 24);
  doc.text(`Issued via ${brandTitle}`, 155, 16);

  doc.setTextColor(18, 36, 30);
  doc.setFontSize(11);
  doc.text('From (Creator):', 16, 48);
  doc.setFontSize(10);
  doc.text(invoice.creatorBusinessName || 'Creator Studio', 16, 55);
  doc.text(invoice.creatorEmail || '', 16, 61);

  doc.setFontSize(11);
  doc.text('Bill To (Brand):', 115, 48);
  doc.setFontSize(10);
  doc.text(invoice.brandName || 'Brand Partner', 115, 55);
  doc.text(invoice.brandEmail || '', 115, 61);

  doc.text(`Due Date: ${invoice.dueDate || 'Upon receipt'}`, 16, 75);
  doc.text(`Terms: ${invoice.paymentTerms || 'Net 15'}`, 115, 75);

  let y = 90;
  doc.setFillColor(244, 246, 243);
  doc.rect(16, y - 6, 178, 9, 'F');
  doc.setFontSize(9);
  doc.text('Description', 18, y);
  doc.text('Qty', 122, y);
  doc.text('Unit Price', 140, y);
  doc.text('Total', 172, y);

  y += 10;
  for (const item of invoice.items) {
    doc.text(String(item.description).slice(0, 52), 18, y);
    doc.text(String(item.quantity), 122, y);
    doc.text(formatMoney(item.unitPrice, invoice.currency), 140, y);
    doc.text(formatMoney(item.lineTotal, invoice.currency), 172, y);
    y += 8;
  }

  y += 6;
  doc.line(115, y, 194, y);
  y += 8;
  doc.text('Subtotal:', 130, y);
  doc.text(formatMoney(invoice.subtotal, invoice.currency), 172, y);
  y += 7;
  doc.text(`${invoice.taxLabel} (${invoice.taxRate}%):`, 130, y);
  doc.text(formatMoney(invoice.taxAmount, invoice.currency), 172, y);
  y += 8;
  doc.setFontSize(12);
  doc.text('Total Due:', 130, y);
  doc.text(formatMoney(invoice.totalAmount, invoice.currency), 172, y);

  if (invoice.notes) {
    y += 16;
    doc.setFontSize(9);
    doc.text(`Notes: ${invoice.notes}`, 16, y, { maxWidth: 178 });
  }

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function downloadRateCardPdf(creatorName: string, cards: RateCard[]) {
  const doc = new jsPDF();
  doc.setFillColor(6, 56, 45);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(165, 229, 45);
  doc.setFontSize(11);
  doc.text('CREATOR PARTNERSHIP RATE CARD', 16, 13);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(creatorName || 'Creator Studio', 16, 23);

  doc.setTextColor(18, 36, 30);
  let y = 46;
  for (const card of cards) {
    if (y > 265) {
      doc.addPage();
      y = 24;
    }
    doc.setFontSize(12);
    doc.text(card.title, 16, y);
    doc.setFontSize(11);
    doc.text(formatMoney(card.baseRate, card.currency), 160, y);
    y += 6;
    doc.setFontSize(9);
    doc.setTextColor(105, 117, 111);
    doc.text(`${card.platform} · ${card.deliverableType} · Turnaround: ${card.turnaroundDays} days`, 16, y);
    if (card.notes) {
      y += 5;
      doc.text(card.notes, 16, y, { maxWidth: 175 });
    }
    doc.setTextColor(18, 36, 30);
    y += 10;
    doc.setDrawColor(228, 234, 229);
    doc.line(16, y - 4, 194, y - 4);
  }
  doc.save('creator-rate-card.pdf');
}

export function downloadBusinessReportPdf(
  title: string,
  summaryRows: { label: string; value: string }[],
  tableRows: { col1: string; col2: string; col3: string; col4: string }[]
) {
  const doc = new jsPDF();
  doc.setFillColor(6, 56, 45);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(title, 16, 17);

  doc.setTextColor(18, 36, 30);
  let y = 40;
  doc.setFontSize(11);
  for (const row of summaryRows) {
    doc.text(`${row.label}: ${row.value}`, 16, y);
    y += 7;
  }

  y += 8;
  doc.setFontSize(9);
  for (const r of tableRows.slice(0, 32)) {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
    doc.text(r.col1.slice(0, 32), 16, y);
    doc.text(r.col2.slice(0, 24), 85, y);
    doc.text(r.col3.slice(0, 18), 135, y);
    doc.text(r.col4.slice(0, 18), 170, y);
    y += 7;
  }
  doc.save('kordia-business-report.pdf');
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
