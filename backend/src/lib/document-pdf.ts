import type {
  FinancialDocumentType,
  InvoiceEntity,
  PurchaseOrderEntity,
  QuotationEntity,
} from "../services/financial-documents.service.js";

function escapePdfText(text: string): string {
  return String(text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const words = rawLine.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += " " + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Zero-dependency, standards-compliant PDF 1.4 generator for Invoices, Quotations, and Purchase Orders.
 */
export function generateFinancialDocumentPdf(
  docType: FinancialDocumentType,
  doc: InvoiceEntity | QuotationEntity | PurchaseOrderEntity,
  publicUrl?: string
): { filename: string; buffer: Buffer } {
  const title =
    docType === "invoice"
      ? "INVOICE"
      : docType === "quotation"
        ? "QUOTATION"
        : "PURCHASE ORDER";

  const docNumber =
    (doc as InvoiceEntity).invoiceNumber ||
    (doc as QuotationEntity).quotationNumber ||
    (doc as PurchaseOrderEntity).poNumber ||
    doc.id;

  const currency = (doc as InvoiceEntity).currencyCode || "USD";
  const fmtMoney = (n: number) => `${currency} ${Number(n || 0).toFixed(2)}`;

  const partyLabel = docType === "purchase-order" ? "VENDOR / SUPPLIER" : "BILL TO";
  const partyName =
    docType === "purchase-order"
      ? (doc as PurchaseOrderEntity).vendorName
      : (doc as InvoiceEntity | QuotationEntity).clientName;
  const partyEmail =
    docType === "purchase-order"
      ? (doc as PurchaseOrderEntity).vendorEmail
      : (doc as InvoiceEntity | QuotationEntity).clientEmail;
  const partyPhone =
    docType === "purchase-order"
      ? (doc as PurchaseOrderEntity).vendorPhone
      : (doc as InvoiceEntity | QuotationEntity).clientPhone;
  const partyAddress =
    docType === "purchase-order"
      ? (doc as PurchaseOrderEntity).vendorAddress
      : (doc as InvoiceEntity | QuotationEntity).clientAddress;

  const secondaryDateLabel =
    docType === "invoice"
      ? "Due Date"
      : docType === "quotation"
        ? "Valid Until"
        : "Delivery Date";
  const secondaryDateValue =
    docType === "invoice"
      ? (doc as InvoiceEntity).dueDate
      : docType === "quotation"
        ? (doc as QuotationEntity).validUntil
        : (doc as PurchaseOrderEntity).deliveryDate;

  const ops: string[] = [];
  const drawText = (x: number, y: number, text: string, size = 10, bold = false) => {
    const font = bold ? "/F2" : "/F1";
    ops.push(`BT ${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET`);
  };
  const drawLine = (x1: number, y1: number, x2: number, y2: number, width = 0.75) => {
    ops.push(`${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };
  const drawRectFill = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`q ${r} ${g} ${b} rg ${x} ${y} ${w} ${h} re f Q`);
  };

  // Header banner
  drawRectFill(40, 725, 532, 65, 0.06, 0.09, 0.16);
  ops.push("1 1 1 rg");
  drawText(56, 764, doc.companyName || "MetisSuite Solutions", 15, true);
  drawText(56, 746, `${doc.companyEmail || ""}   ${doc.companyPhone || ""}`.trim(), 9, false);
  drawText(410, 764, title, 16, true);
  drawText(410, 746, docNumber, 11, false);
  ops.push("0 0 0 rg");

  // Company address & dates
  let y = 702;
  const companyAddrLines = wrapText(doc.companyAddress || "", 45).slice(0, 3);
  for (const line of companyAddrLines) {
    drawText(40, y, line, 9, false);
    y -= 13;
  }

  drawText(390, 702, `Issue Date: ${doc.issueDate || "-"}`, 9.5, false);
  drawText(390, 688, `${secondaryDateLabel}: ${secondaryDateValue || "-"}`, 9.5, false);
  drawText(390, 674, `Status: ${String(doc.status || "").toUpperCase()}`, 9.5, true);

  // Party box
  let partyY = 648;
  drawText(40, partyY, partyLabel, 8.5, true);
  partyY -= 14;
  drawText(40, partyY, partyName || "-", 11, true);
  partyY -= 14;
  if (partyEmail) {
    drawText(40, partyY, partyEmail, 9, false);
    partyY -= 13;
  }
  if (partyPhone) {
    drawText(40, partyY, partyPhone, 9, false);
    partyY -= 13;
  }
  for (const line of wrapText(partyAddress || "", 55).slice(0, 3)) {
    drawText(40, partyY, line, 9, false);
    partyY -= 13;
  }

  // Table header
  let tableY = Math.min(partyY - 16, 560);
  drawRectFill(40, tableY - 6, 532, 22, 0.94, 0.96, 0.98);
  drawText(48, tableY, "DESCRIPTION", 8.5, true);
  drawText(340, tableY, "QTY", 8.5, true);
  drawText(400, tableY, "RATE", 8.5, true);
  drawText(485, tableY, "TOTAL", 8.5, true);
  tableY -= 22;

  const items = Array.isArray(doc.items) ? doc.items : [];
  for (const item of items.slice(0, 18)) {
    if (tableY < 170) break;
    const descLines = wrapText(item.description || item.code || "Item", 48);
    drawText(48, tableY, descLines[0] || "Item", 9.5, false);
    drawText(340, tableY, String(item.quantity ?? 1), 9.5, false);
    drawText(400, tableY, fmtMoney(item.rate), 9.5, false);
    drawText(485, tableY, fmtMoney(item.total), 9.5, true);
    tableY -= 16;
    drawLine(40, tableY + 6, 572, tableY + 6, 0.35);
    tableY -= 4;
  }

  // Totals
  let totalsY = Math.max(tableY - 12, 130);
  drawText(390, totalsY, "Subtotal:", 9.5, false);
  drawText(485, totalsY, fmtMoney(doc.subtotal), 9.5, false);
  totalsY -= 15;

  if (Number(doc.discountAmount || 0) > 0) {
    drawText(390, totalsY, `Discount (${doc.discountPercentage || 0}%):`, 9.5, false);
    drawText(485, totalsY, `-${fmtMoney(doc.discountAmount)}`, 9.5, false);
    totalsY -= 15;
  }

  if (Number(doc.taxAmount || 0) > 0) {
    drawText(390, totalsY, `Tax (${doc.taxPercentage || 0}%):`, 9.5, false);
    drawText(485, totalsY, fmtMoney(doc.taxAmount), 9.5, false);
    totalsY -= 15;
  }

  drawLine(390, totalsY + 6, 572, totalsY + 6, 1);
  totalsY -= 8;
  drawText(390, totalsY, "TOTAL:", 11, true);
  drawText(485, totalsY, fmtMoney(doc.total), 11, true);

  // Notes / Public link footer
  let footerY = 82;
  if (doc.notes) {
    drawText(40, footerY, "Notes:", 8.5, true);
    footerY -= 12;
    for (const line of wrapText(doc.notes, 90).slice(0, 2)) {
      drawText(40, footerY, line, 8.5, false);
      footerY -= 11;
    }
  }
  if (publicUrl) {
    drawText(40, 36, `View & Accept/Reject online: ${publicUrl}`, 8, false);
  }

  const streamContent = ops.join("\n");
  const streamBytes = Buffer.byteLength(streamContent, "utf8");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const safeNum = String(docNumber).replace(/[^a-zA-Z0-9_-]/g, "_");
  return {
    filename: `${docType}-${safeNum}.pdf`,
    buffer: Buffer.from(pdf, "utf8"),
  };
}
