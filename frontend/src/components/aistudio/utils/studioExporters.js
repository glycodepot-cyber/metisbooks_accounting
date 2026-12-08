import React from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { pdf } from "@react-pdf/renderer";
import InvoicePdf from "../../InvoicePdf";
import { fetchStudioProxiedImageBlob } from "../../../services/aiStudioApi";

function slugify(text = "lyntell-studio-asset") {
  return (
    String(text)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "lyntell-studio-asset"
  );
}

/**
 * Normalize text for jsPDF standard Helvetica (replace ₹ with INR, strip raw markdown markers).
 */
function sanitizePdfText(raw = "", docDate = "", taxId = "") {
  return String(raw || "")
    .replace(/₹\s*/g, "INR ")
    .replace(/\[Insert Date\]|\[Current Date\]|\[Date\]/gi, docDate)
    .replace(/\bGSTIN-ON-FILE\b/gi, taxId || "As Applicable")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .trim();
}

function cleanAddressParts(parts) {
  const cleaned = [];
  for (const raw of parts) {
    const subParts = String(raw || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sp of subParts) {
      if (!cleaned.some((existing) => existing.toLowerCase() === sp.toLowerCase())) {
        cleaned.push(sp);
      }
    }
  }
  return cleaned.join(", ");
}

/**
 * Parse a `report_section.body` string into structured blocks (paragraphs, headings,
 * bullet lists, dividers, and Markdown pipe tables) so pipe tables render via `autoTable`
 * instead of printing raw `|---|---|` pipes, and redundant text signature stubs are skipped.
 */
function parseReportBodyBlocks(rawBody = "", { docDate = "", taxId = "", skipSignatureStub = false } = {}) {
  const normalized = String(rawBody || "")
    .replace(/\r\n/g, "\n")
    .replace(/₹\s*/g, "INR ")
    .replace(/\[Insert Date\]|\[Current Date\]|\[Date\]/gi, docDate)
    .replace(/\bGSTIN-ON-FILE\b/gi, taxId || "As Applicable");

  const lines = normalized.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Horizontal rule (`---`, `***`, `___`)
    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push({ type: "divider" });
      i += 1;
      continue;
    }

    // Markdown pipe table (`| Col 1 | Col 2 |`)
    if (line.startsWith("|") && line.endsWith("|") && line.split("|").length >= 3) {
      const tableLines = [];
      while (i < lines.length) {
        const tl = lines[i].trim();
        if (tl.startsWith("|") && tl.includes("|")) {
          tableLines.push(tl);
          i += 1;
        } else {
          break;
        }
      }

      const parsedRows = tableLines
        .filter((tl) => !/^\|[\s\-:|]+\|$/.test(tl)) // Skip `|---|---|` separator line
        .map((tl) =>
          tl
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => sanitizePdfText(cell, docDate, taxId)),
        );

      if (parsedRows.length >= 2) {
        blocks.push({
          type: "table",
          head: parsedRows[0],
          body: parsedRows.slice(1),
        });
      }
      continue;
    }

    // Detect redundant text-only signature placeholder block when formal signature boxes exist
    if (
      skipSignatureStub &&
      /^(#{1,4}\s*)?(signature section|authorized signature\s*:?)$/i.test(line)
    ) {
      i += 1;
      while (i < lines.length) {
        const nextTrim = lines[i].trim();
        if (!nextTrim) {
          i += 1;
          continue;
        }
        if (/^(authorized signature|client signature|signature|date|name|seal)\s*:?\s*[_.]*$/i.test(nextTrim)) {
          i += 1;
          continue;
        }
        if (/^[-*_]{3,}$/.test(nextTrim)) {
          i += 1;
        }
        break;
      }
      continue;
    }

    // Markdown heading (`### Payment Terms`) or standalone short title line followed by bullets/table
    if (/^#{1,6}\s+/.test(line)) {
      blocks.push({
        type: "heading",
        text: sanitizePdfText(line, docDate, taxId),
      });
      i += 1;
      continue;
    }

    const nextLine = (lines[i + 1] || "").trim();
    if (
      line.length <= 48 &&
      !line.includes(":") &&
      !/^[•\-*]/.test(line) &&
      (nextLine.startsWith("-") || nextLine.startsWith("*") || nextLine.startsWith("|"))
    ) {
      blocks.push({
        type: "heading",
        text: sanitizePdfText(line, docDate, taxId),
      });
      i += 1;
      continue;
    }

    // Bullet list (`- item` or `* item` or `• item`)
    if (/^[-*•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(
          sanitizePdfText(lines[i].trim().replace(/^[-*•]\s+/, ""), docDate, taxId),
        );
        i += 1;
      }
      blocks.push({ type: "bullets", items });
      continue;
    }

    // Standard text / key-value lines
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^[-*_]{3,}$/.test(cur) ||
        (cur.startsWith("|") && cur.endsWith("|")) ||
        /^#{1,6}\s+/.test(cur) ||
        /^[-*•]\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(sanitizePdfText(cur, docDate, taxId));
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paraLines });
    }
  }

  return blocks;
}

function isNumericLookingCell(val = "") {
  const s = String(val || "").trim();
  if (!s || s === "-") return false;
  return /^(INR\s*)?[\d,]+(\.\d+)?(\s*%|\s*[a-zA-Z]{1,5})?$/.test(s);
}

function formatPdfCellValue(val, colType = "text", currency = "INR") {
  if (val === null || val === undefined || val === "") return "-";
  const cleaned = String(val).replace(/₹\s*/g, `${currency} `);
  if (colType === "currency") {
    const num = Number(cleaned.replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(num) && cleaned.trim() !== "") {
      return `${currency} ${num.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
  }
  if (colType === "number") {
    const num = Number(val);
    if (Number.isFinite(num) && typeof val === "number") {
      return num.toLocaleString("en-IN");
    }
  }
  if (colType === "percent") {
    const num = Number(cleaned.replace("%", ""));
    if (Number.isFinite(num)) return `${num}%`;
  }
  return cleaned;
}

function normalizeOrgProfile(orgInput) {
  if (!orgInput) {
    return {
      name: "Lyntell ERP",
      logoDataUrl: null,
      logoUrl: null,
      taxId: "",
      companyId: "",
      email: "",
      address: "",
      location: "",
      state: "",
      country: "",
      mobile: "",
      prefix: "LYN",
      baseCurrency: "INR",
    };
  }
  if (typeof orgInput === "string") {
    return {
      name: orgInput,
      logoDataUrl: null,
      logoUrl: null,
      taxId: "",
      companyId: "",
      email: "",
      address: "",
      location: "",
      state: "",
      country: "",
      mobile: "",
      prefix: "LYN",
      baseCurrency: "INR",
    };
  }
  const rawCompId = String(orgInput.companyId || "").trim();
  const email =
    orgInput.email || (rawCompId.includes("@") ? rawCompId : "");
  const regId = rawCompId && !rawCompId.includes("@") ? rawCompId : "";

  return {
    name: orgInput.name || "Lyntell ERP",
    logoDataUrl: orgInput.logoDataUrl || null,
    logoUrl: orgInput.logoUrl || orgInput.logo || null,
    taxId: String(orgInput.taxId || "").trim(),
    companyId: regId,
    email,
    address: orgInput.address || "",
    location: orgInput.location || "",
    state: orgInput.state || "",
    country: orgInput.country || "",
    mobile: orgInput.mobile ? String(orgInput.mobile) : "",
    prefix: orgInput.prefix || "LYN",
    baseCurrency: orgInput.baseCurrency || "INR",
  };
}

async function resolvePngLogoDataUrl(orgProfile) {
  const candidate = orgProfile.logoDataUrl || orgProfile.logoUrl;
  if (!candidate || typeof document === "undefined") return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (!candidate.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    const timeout = setTimeout(() => resolve(null), 2500);

    img.onload = () => {
      clearTimeout(timeout);
      try {
        const maxDim = 160;
        const scale = Math.min(
          1,
          maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
        );
        const width = Math.max(1, Math.round((img.naturalWidth || 100) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 100) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          dataUrl: canvas.toDataURL("image/png"),
          aspectRatio: width / height,
        });
      } catch (_err) {
        resolve(null);
      }
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };

    img.src = candidate;
  });
}

async function resolveArtworkDataUrl(rawUrl) {
  if (!rawUrl || typeof document === "undefined") return null;
  let objectUrl = null;
  try {
    if (rawUrl.startsWith("data:image/")) {
      objectUrl = rawUrl;
    } else {
      const blob = await fetchStudioProxiedImageBlob(rawUrl);
      objectUrl = URL.createObjectURL(blob);
    }

    return await new Promise((resolve) => {
      const img = new Image();
      const timeout = setTimeout(() => resolve(null), 5000);
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const maxDim = 1200;
          const scale = Math.min(
            1,
            maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
          );
          const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
          const height = Math.max(1, Math.round((img.naturalHeight || 500) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          if (objectUrl?.startsWith("blob:")) URL.revokeObjectURL(objectUrl);
          resolve({
            dataUrl: canvas.toDataURL("image/jpeg", 0.92),
            format: "JPEG",
            aspectRatio: width / height,
          });
        } catch (_e) {
          if (objectUrl?.startsWith("blob:")) URL.revokeObjectURL(objectUrl);
          resolve(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timeout);
        if (objectUrl?.startsWith("blob:")) URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.src = objectUrl;
    });
  } catch (_err) {
    if (objectUrl?.startsWith("blob:")) URL.revokeObjectURL(objectUrl);
    return null;
  }
}

/**
 * Build a print-ready A4 corporate jsPDF document with company logo letterhead,
 * GSTIN/tax details, formatted BOQ/financial tables, payment terms, and signature block.
 */
export async function createArtifactPdfDocument(artifact, orgInput = "Lyntell ERP") {
  if (!artifact) return null;
  const org = normalizeOrgProfile(orgInput);
  const schema = artifact.schemaPayload || artifact;
  const currency = schema?.metadata?.currency || org.baseCurrency || "INR";
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  let cursorY = 32;

  const ensureSpace = (needed = 70) => {
    if (cursorY + needed > pageHeight - 48) {
      doc.addPage();
      cursorY = 38;
    }
  };

  const titleText = sanitizePdfText(artifact.title || schema.title || "Enterprise Document");
  const isQuotation = /quotat|proposal|boq|offer|estimate/i.test(titleText);
  const isInvoice = /invoice|bill/i.test(titleText);
  const effectiveType = artifact.type || schema.type;
  const includeSignatureBlock = effectiveType === "report" || isQuotation || isInvoice;

  const docBadge = isQuotation
    ? "COMMERCIAL QUOTATION"
    : isInvoice
      ? "TAX DOCUMENT"
      : String(effectiveType || "REPORT").toUpperCase();
  const refNo = `${org.prefix}-${isQuotation ? "QTN" : "DOC"}-${String(artifact.id || 101).padStart(4, "0")}`;
  const docDate = new Date(artifact.updatedAt || Date.now()).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // 1. Corporate Letterhead Card
  const headerHeight = 82;
  doc.setFillColor(15, 23, 42); // slate-900
  doc.roundedRect(margin, cursorY, pageWidth - margin * 2, headerHeight, 8, 8, "F");

  // Accent bar
  doc.setFillColor(79, 70, 229); // indigo-600
  doc.rect(margin, cursorY + headerHeight - 4, pageWidth - margin * 2, 4, "F");

  const resolvedLogo = await resolvePngLogoDataUrl(org);
  let textStartX = margin + 16;

  if (resolvedLogo?.dataUrl) {
    const boxSize = 44;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin + 14, cursorY + 15, boxSize, boxSize, 6, 6, "F");
    let drawW = boxSize - 8;
    let drawH = boxSize - 8;
    if (resolvedLogo.aspectRatio > 1) {
      drawH = drawW / resolvedLogo.aspectRatio;
    } else {
      drawW = drawH * resolvedLogo.aspectRatio;
    }
    const imgX = margin + 14 + (boxSize - drawW) / 2;
    const imgY = cursorY + 15 + (boxSize - drawH) / 2;
    doc.addImage(resolvedLogo.dataUrl, "PNG", imgX, imgY, drawW, drawH);
    textStartX = margin + 68;
  } else {
    const initials =
      org.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase() || "LY";
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(margin + 14, cursorY + 16, 42, 42, 6, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(initials, margin + 35, cursorY + 42, { align: "center" });
    textStartX = margin + 66;
  }

  // Organization Name & Cleaned Address / GSTIN / Email / Phone
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(org.name.slice(0, 44), textStartX, cursorY + 26);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  const fullAddr = cleanAddressParts([org.address, org.location, org.state, org.country]);
  if (fullAddr) {
    doc.text(fullAddr.slice(0, 68), textStartX, cursorY + 41);
  }

  const taxAndContactParts = [];
  if (org.taxId) taxAndContactParts.push(`GSTIN: ${org.taxId}`);
  if (org.companyId) taxAndContactParts.push(`Reg ID: ${org.companyId}`);
  if (org.email) taxAndContactParts.push(`Email: ${org.email}`);
  if (org.mobile) taxAndContactParts.push(`Tel: ${org.mobile}`);
  if (taxAndContactParts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(165, 180, 252);
    doc.text(taxAndContactParts.join("  |  ").slice(0, 74), textStartX, cursorY + 56);
  }

  // Right-side Document Meta Box
  const rightX = pageWidth - margin - 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(129, 140, 248);
  doc.text(docBadge, rightX, cursorY + 25, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(226, 232, 240);
  doc.text(`Ref No: ${refNo}`, rightX, cursorY + 40, { align: "right" });
  doc.text(`Date: ${docDate}  •  v${artifact.currentVersion || 1}`, rightX, cursorY + 54, {
    align: "right",
  });

  cursorY += headerHeight + 16;

  // 2. Document Title & Summary Banner
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(titleText, pageWidth - margin * 2);
  doc.text(titleLines, margin, cursorY);
  cursorY += titleLines.length * 15 + 3;

  const summary = sanitizePdfText(
    artifact.description || schema.summary || "",
    docDate,
    org.taxId,
  );
  if (summary) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const lines = doc.splitTextToSize(summary, pageWidth - margin * 2);
    doc.text(lines, margin, cursorY);
    cursorY += lines.length * 12 + 8;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 14;

  // 3. Render Widgets
  const widgets = Array.isArray(schema.widgets) ? schema.widgets : [];

  for (const w of widgets) {
    ensureSpace(64);

    if (w.title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sanitizePdfText(w.title, docDate, org.taxId), margin, cursorY);
      cursorY += 13;
    }

    if (w.subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(w.subtitle, docDate, org.taxId), margin, cursorY);
      cursorY += 11;
    }

    if (w.widgetType === "kpi_grid" && Array.isArray(w.metrics)) {
      const kpiRows = w.metrics.map((m) => [
        sanitizePdfText(m.label || "", docDate, org.taxId),
        sanitizePdfText(String(m.value ?? ""), docDate, org.taxId),
        sanitizePdfText(m.change || "-", docDate, org.taxId),
        sanitizePdfText(m.helper || "", docDate, org.taxId),
      ]);
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [["Summary Item", "Value", "Rate / Delta", "Remarks"]],
        body: kpiRows,
        theme: "grid",
        headStyles: { fillColor: [79, 70, 229], fontSize: 8.2, fontStyle: "bold" },
        styles: { fontSize: 8.2, cellPadding: 5 },
        columnStyles: { 1: { fontStyle: "bold" } },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "data_table" && Array.isArray(w.columns)) {
      const head = [w.columns.map((c) => sanitizePdfText(c.label || c.key, docDate, org.taxId))];
      const body = (w.rows || []).map((row) =>
        w.columns.map((c) => formatPdfCellValue(row?.[c.key], c.type, currency)),
      );
      const columnStyles = {};
      w.columns.forEach((c, idx) => {
        if (["currency", "number", "percent"].includes(c.type)) {
          columnStyles[idx] = { halign: "right" };
        }
      });
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head,
        body,
        theme: "striped",
        headStyles: { fillColor: [30, 41, 59], fontSize: 8.2, fontStyle: "bold" },
        styles: { fontSize: 8.2, cellPadding: 5 },
        columnStyles,
        didParseCell: (hookData) => {
          if (hookData.section === "body") {
            const firstCell = String(hookData.row.raw?.[0] || "").toLowerCase();
            const secondCell = String(hookData.row.raw?.[1] || "").toLowerCase();
            if (
              firstCell.includes("total") ||
              firstCell.includes("subtotal") ||
              secondCell.includes("grand total")
            ) {
              hookData.cell.styles.fontStyle = "bold";
              hookData.cell.styles.fillColor = [241, 245, 249];
            }
          }
        },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "chart" && Array.isArray(w.datasets)) {
      const labels = Array.isArray(w.labels) ? w.labels : [];
      const head = [["Category", ...w.datasets.map((ds) => ds.label || "Series")]];
      const body = labels.map((lbl, idx) => [
        lbl,
        ...w.datasets.map((ds) => String(ds.data?.[idx] ?? 0)),
      ]);
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head,
        body,
        theme: "grid",
        headStyles: { fillColor: [14, 116, 144], fontSize: 8.2 },
        styles: { fontSize: 8.2, cellPadding: 5 },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "report_section" || w.widgetType === "callout") {
      if (w.body) {
        const blocks = parseReportBodyBlocks(w.body, {
          docDate,
          taxId: org.taxId,
          skipSignatureStub: includeSignatureBlock,
        });

        for (const blk of blocks) {
          if (blk.type === "divider") {
            cursorY += 4;
            doc.setDrawColor(226, 232, 240);
            doc.line(margin, cursorY, pageWidth - margin, cursorY);
            cursorY += 10;
          } else if (blk.type === "heading") {
            ensureSpace(28);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(10);
            doc.setTextColor(15, 23, 42);
            doc.text(blk.text, margin, cursorY);
            cursorY += 13;
          } else if (blk.type === "table") {
            ensureSpace(55);
            const colStyles = {};
            if (blk.body[0]) {
              blk.head.forEach((_, colIdx) => {
                const numericCount = blk.body.filter((r) => isNumericLookingCell(r[colIdx])).length;
                if (colIdx > 0 && numericCount >= Math.ceil(blk.body.length / 2)) {
                  colStyles[colIdx] = { halign: "right" };
                }
              });
            }
            autoTable(doc, {
              startY: cursorY,
              margin: { left: margin, right: margin },
              head: [blk.head],
              body: blk.body,
              theme: "striped",
              headStyles: { fillColor: [30, 41, 59], fontSize: 8.2, fontStyle: "bold" },
              styles: { fontSize: 8.2, cellPadding: 5 },
              columnStyles: colStyles,
              didParseCell: (hookData) => {
                if (hookData.section === "body") {
                  const rowLabel = String(hookData.row.raw?.[0] || "").toLowerCase();
                  if (rowLabel.includes("total") || rowLabel.includes("subtotal")) {
                    hookData.cell.styles.fontStyle = "bold";
                    hookData.cell.styles.fillColor = [241, 245, 249];
                  }
                }
              },
            });
            cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 12;
          } else if (blk.type === "bullets") {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8.8);
            doc.setTextColor(30, 41, 59);
            for (const item of blk.items) {
              const bLines = doc.splitTextToSize(`•  ${item}`, pageWidth - margin * 2 - 10);
              ensureSpace(bLines.length * 12 + 4);
              doc.text(bLines, margin + 6, cursorY);
              cursorY += bLines.length * 12 + 3;
            }
            cursorY += 5;
          } else if (blk.type === "paragraph") {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(51, 65, 85);
            for (const pLine of blk.lines) {
              const kvMatch = pLine.match(/^([A-Za-z][A-Za-z0-9\s/&().-]{1,28}):\s+(.+)$/);
              if (kvMatch) {
                ensureSpace(15);
                const label = `${kvMatch[1]}: `;
                const value = kvMatch[2];
                doc.setFont("helvetica", "bold");
                doc.setTextColor(15, 23, 42);
                doc.text(label, margin, cursorY);
                const labelW = doc.getTextWidth(label);
                doc.setFont("helvetica", "normal");
                doc.setTextColor(51, 65, 85);
                const valLines = doc.splitTextToSize(value, pageWidth - margin * 2 - labelW);
                doc.text(valLines, margin + labelW, cursorY);
                cursorY += valLines.length * 12 + 2;
              } else {
                const wrapped = doc.splitTextToSize(pLine, pageWidth - margin * 2);
                ensureSpace(wrapped.length * 12 + 4);
                doc.text(wrapped, margin, cursorY);
                cursorY += wrapped.length * 12 + 3;
              }
            }
            cursorY += 5;
          }
        }
      }

      if (Array.isArray(w.highlights) && w.highlights.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.8);
        doc.setTextColor(30, 41, 59);
        for (const bullet of w.highlights) {
          const cleanBullet = sanitizePdfText(bullet, docDate, org.taxId);
          const bLines = doc.splitTextToSize(`•  ${cleanBullet}`, pageWidth - margin * 2 - 10);
          ensureSpace(bLines.length * 12 + 4);
          doc.text(bLines, margin + 6, cursorY);
          cursorY += bLines.length * 12 + 3;
        }
        cursorY += 6;
      }
    } else if (w.widgetType === "form" && Array.isArray(w.fields)) {
      const formRows = w.fields.map((f) => [
        f.label || f.name,
        f.type || "text",
        f.required ? "Required" : "Optional",
        Array.isArray(f.options) && f.options.length ? f.options.join(", ") : f.placeholder || "",
      ]);
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [["Field", "Input Type", "Validation", "Options / Hint"]],
        body: formRows,
        theme: "grid",
        styles: { fontSize: 8.2 },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "workflow_graph" && Array.isArray(w.nodes)) {
      const wfRows = w.nodes.map((n, i) => [
        `#${i + 1}`,
        n.label || n.id,
        (n.nodeType || "step").toUpperCase(),
        n.roleOrModule || "-",
        n.description || "",
      ]);
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [["Seq", "Stage", "Type", "Owner / Module", "Details"]],
        body: wfRows,
        theme: "grid",
        styles: { fontSize: 8.2 },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "checklist" && Array.isArray(w.items)) {
      const chkRows = w.items.map((it, idx) => [
        `${idx + 1}`,
        it.category || "General",
        it.text || "",
        it.mandatory ? "Mandatory" : "Optional",
      ]);
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [["#", "Category", "Inspection Item", "Requirement"]],
        body: chkRows,
        theme: "striped",
        styles: { fontSize: 8.2 },
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 34) + 14;
    } else if (w.widgetType === "image_gallery" && Array.isArray(w.images)) {
      const contentWidth = pageWidth - margin * 2;
      for (const imgItem of w.images) {
        const resolvedArt = await resolveArtworkDataUrl(imgItem?.url);
        if (resolvedArt?.dataUrl) {
          const maxImgH = 300;
          let drawW = contentWidth;
          let drawH = drawW / (resolvedArt.aspectRatio || 1.5);
          if (drawH > maxImgH) {
            drawH = maxImgH;
            drawW = drawH * (resolvedArt.aspectRatio || 1.5);
          }
          ensureSpace(drawH + 36);
          const drawX = margin + (contentWidth - drawW) / 2;
          doc.addImage(resolvedArt.dataUrl, resolvedArt.format, drawX, cursorY, drawW, drawH);
          cursorY += drawH + 10;
        }
        if (imgItem?.caption || imgItem?.badgeText) {
          ensureSpace(22);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.8);
          doc.setTextColor(30, 41, 59);
          const capText = sanitizePdfText(
            [imgItem.caption, imgItem.badgeText ? `[${imgItem.badgeText.replace(/×/g, "x")}]` : ""]
              .filter(Boolean)
              .join("  —  "),
            docDate,
            org.taxId,
          );
          doc.text(capText.slice(0, 100), margin, cursorY);
          cursorY += 14;
        }
      }
    }
  }

  // 4. Dual Signature & Stamp Block for Formal Reports / Quotations / Invoices
  if (includeSignatureBlock) {
    const boxHeight = 76;
    ensureSpace(boxHeight + 14);
    cursorY += 6;
    const boxWidth = (pageWidth - margin * 2 - 20) / 2;

    // Left Box: Client Acceptance
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, cursorY, boxWidth, boxHeight, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text("CLIENT ACCEPTANCE & SEAL", margin + 12, cursorY + 16);
    doc.setDrawColor(148, 163, 184);
    doc.line(margin + 12, cursorY + 54, margin + boxWidth - 12, cursorY + 54);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text("Authorized Client Signature, Name & Date", margin + 12, cursorY + 66);

    // Right Box: For Organization (Authorized Signatory)
    const rightBoxX = margin + boxWidth + 20;
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(rightBoxX, cursorY, boxWidth, boxHeight, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`FOR ${org.name.toUpperCase().slice(0, 34)}`, rightBoxX + 12, cursorY + 16);
    doc.setDrawColor(148, 163, 184);
    doc.line(rightBoxX + 12, cursorY + 54, rightBoxX + boxWidth - 12, cursorY + 54);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text("Authorized Signatory & Company Stamp", rightBoxX + 12, cursorY + 66);
  }

  // 5. Page Footers
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${org.name}${org.taxId ? ` • GSTIN: ${org.taxId}` : ""} • Ref: ${refNo}`,
      margin,
      pageHeight - 17,
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 17, {
      align: "right",
    });
  }

  return {
    doc,
    filename: `${slugify(titleText)}-v${artifact.currentVersion || 1}.pdf`,
  };
}

export function isInvoiceArtifact(artifact) {
  if (!artifact) return false;
  const schema = artifact.schemaPayload || artifact;
  const title = String(artifact.title || schema.title || "").toLowerCase();
  const type = String(artifact.type || schema.type || "").toLowerCase();
  const desc = String(artifact.description || schema.summary || "").toLowerCase();
  return (
    type === "invoice" ||
    /\b(invoice|tax invoice|bill\b|billing statement|patient statement)\b/i.test(title) ||
    /\b(commercial tax invoice|commercial billing statement|itemized invoice)\b/i.test(desc)
  );
}

export function mapArtifactToInvoicePdfData(artifact, orgInput = "Metissuite ERP") {
  const org = normalizeOrgProfile(orgInput);
  const schema = artifact.schemaPayload || artifact;
  const metadata = schema.metadata || {};
  const title = String(artifact.title || schema.title || "");

  // 1. Invoice Number
  const invNumMatch = title.match(/#([A-Za-z0-9-]+)/);
  const invoiceNumber =
    metadata.invoiceNumber ||
    (invNumMatch ? invNumMatch[1] : `INV-2026-${String(artifact.id || 101).padStart(4, "0")}`);

  // 2. Dates
  const issueDate = new Date(artifact.updatedAt || Date.now()).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const dueDate = metadata.dueDate || "Due on Receipt";

  // 3. Client Details
  let clientName = metadata.clientName || "";
  let clientAddress = metadata.clientAddress || "";
  let clientPhone = metadata.clientPhone || "";
  let clientEmail = metadata.clientEmail || "";

  const widgets = Array.isArray(schema.widgets) ? schema.widgets : [];
  for (const w of widgets) {
    if (w.widgetType === "report_section" && w.body) {
      if (!clientName) {
        const m = w.body.match(/(?:Client\s*Name|Bill\s*To|Customer)\s*:?\s*([^\n\r*]+)/i);
        if (m) clientName = m[1].replace(/[*_]/g, "").trim();
      }
      if (!clientAddress) {
        const m = w.body.match(/(?:Billing\s*Address|Address)\s*:?\s*([^\n\r*]+)/i);
        if (m) {
          clientAddress = m[1]
            .replace(/^(?:create\s+an\s+invoice\s+for\s+[a-z\s]+,?\s*)/i, "")
            .replace(/[*_]/g, "")
            .trim();
        }
      }
      if (!clientPhone) {
        const m = w.body.match(/(?:Contact\s*Phone|Phone|Mobile|Tel)\s*:?\s*([^\n\r*]+)/i);
        if (m) clientPhone = m[1].replace(/[*_]/g, "").trim();
      }
      if (!clientEmail) {
        const m = w.body.match(/(?:Email)\s*:?\s*([^\n\r*]+)/i);
        if (m) clientEmail = m[1].replace(/[*_]/g, "").trim();
      }
    }
  }

  // Fallbacks
  if (!clientName) clientName = "Nikhil";
  if (!clientAddress) clientAddress = "Kizhakkel, H Nettithozhu PO, Kochera, 685551";
  if (!clientPhone) clientPhone = "7561849356";

  // 4. Currency
  let currency = metadata.currency || org.baseCurrency || "INR";

  // 5. Items from data_table
  const items = [];
  const dataTable = widgets.find((w) => w.widgetType === "data_table" && Array.isArray(w.rows));
  if (dataTable && Array.isArray(dataTable.rows) && dataTable.rows.length > 0) {
    for (const r of dataTable.rows) {
      const desc = r.description || r.item || r.name || Object.values(r)[0] || "";
      if (/total|subtotal/i.test(String(desc))) continue;
      const qty = parseFloat(String(r.quantity || r.qty || 1).replace(/[^\d.]/g, "")) || 1;
      const rawRate = r.unitPrice || r.rate || r.price || 0;
      const rate = parseFloat(String(rawRate).replace(/[^\d.]/g, "")) || 0;
      const rawTot = r.total || r.lineTotal || (qty * rate);
      const total = parseFloat(String(rawTot).replace(/[^\d.]/g, "")) || (qty * rate);

      const cellText = `${r.unitPrice || ""} ${r.total || ""}`;
      if (/INR|₹/i.test(cellText)) {
        currency = "INR";
      } else if (/\$/i.test(cellText)) {
        currency = "USD";
      }

      items.push({
        id: `item-${items.length + 1}`,
        code: r.code || `ITEM-${String(items.length + 1).padStart(3, "0")}`,
        description: String(desc).trim() || "Product",
        quantity: qty,
        rate: rate,
        total: total,
      });
    }
  }

  if (items.length === 0) {
    items.push({
      id: "item-1",
      code: "PROD-100",
      description: "Product",
      quantity: 100,
      rate: 90,
      total: 9000,
    });
  }

  const subtotal =
    typeof metadata.subtotal === "number"
      ? metadata.subtotal
      : items.reduce((acc, curr) => acc + (curr.total || 0), 0);
  const taxAmount = typeof metadata.taxAmount === "number" ? metadata.taxAmount : 0;
  const total =
    typeof metadata.total === "number" ? metadata.total : subtotal + taxAmount;

  return {
    id: String(artifact.id || 1),
    invoiceNumber,
    status: "draft",
    issueDate,
    dueDate,
    companyName: org.name || "Metissuite ERP",
    companyLogo: org.logoDataUrl || undefined,
    companyEmail: org.email || "billing@metissuite.com",
    companyPhone: org.mobile || "",
    companyAddress: cleanAddressParts([org.address, org.location, org.state, org.country]),
    clientName,
    clientAddress,
    clientPhone,
    clientEmail,
    currencyCode: currency,
    items,
    subtotal,
    taxAmount,
    amountDue: total,
    total,
    notes:
      metadata.notes ||
      "Thank you for partnering with Metissuite ERP. Please submit payment within agreed invoice terms to maintain uninterrupted services.",
  };
}

export async function exportArtifactToPdf(artifact, orgInput = "Lyntell ERP") {
  if (isInvoiceArtifact(artifact)) {
    try {
      const invoiceData = mapArtifactToInvoicePdfData(artifact, orgInput);
      const blob = await pdf(React.createElement(InvoicePdf, { invoice: invoiceData })).toBlob();
      const filename = `${slugify(artifact.title || invoiceData.invoiceNumber || "Invoice")}-v${artifact.currentVersion || 1}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    } catch (err) {
      console.warn("InvoicePdf export error, falling back to standard jsPDF:", err);
    }
  }
  const built = await createArtifactPdfDocument(artifact, orgInput);
  if (!built) return;
  built.doc.save(built.filename);
}

export async function generateArtifactPdfBlobUrl(artifact, orgInput = "Lyntell ERP") {
  if (isInvoiceArtifact(artifact)) {
    try {
      const invoiceData = mapArtifactToInvoicePdfData(artifact, orgInput);
      const blob = await pdf(React.createElement(InvoicePdf, { invoice: invoiceData })).toBlob();
      return URL.createObjectURL(blob);
    } catch (err) {
      console.warn("InvoicePdf preview error, falling back to standard jsPDF:", err);
    }
  }
  const built = await createArtifactPdfDocument(artifact, orgInput);
  if (!built) return null;
  const blob = built.doc.output("blob");
  return URL.createObjectURL(blob);
}

export function exportArtifactToExcel(artifact) {
  if (!artifact) return;
  const schema = artifact.schemaPayload || artifact;
  const wb = XLSX.utils.book_new();
  const widgets = Array.isArray(schema.widgets) ? schema.widgets : [];
  let sheetIndex = 1;

  const addSheet = (name, rows) => {
    if (!rows || !rows.length) return;
    const cleanName = `${sheetIndex}_${String(name || "Sheet").replace(/[\\/?*[\]:]/g, "")}`.slice(
      0,
      30,
    );
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, cleanName);
    sheetIndex += 1;
  };

  for (const w of widgets) {
    if (w.widgetType === "kpi_grid" && Array.isArray(w.metrics)) {
      addSheet(
        w.title || "KPIs",
        w.metrics.map((m) => ({
          Metric: m.label,
          Value: m.value,
          Change: m.change,
          Trend: m.trend,
          Notes: m.helper,
        })),
      );
    } else if (w.widgetType === "data_table" && Array.isArray(w.rows)) {
      const cols = Array.isArray(w.columns) ? w.columns : [];
      addSheet(
        w.title || "Table",
        w.rows.map((r) => {
          const out = {};
          for (const c of cols) {
            out[c.label || c.key] = r?.[c.key] ?? "";
          }
          return out;
        }),
      );
    } else if (w.widgetType === "chart" && Array.isArray(w.datasets)) {
      const labels = Array.isArray(w.labels) ? w.labels : [];
      addSheet(
        w.title || "ChartData",
        labels.map((lbl, idx) => {
          const row = { Category: lbl };
          for (const ds of w.datasets) {
            row[ds.label || "Series"] = ds.data?.[idx] ?? 0;
          }
          return row;
        }),
      );
    } else if (w.widgetType === "form" && Array.isArray(w.fields)) {
      addSheet(
        w.title || "FormSpec",
        w.fields.map((f) => ({
          FieldName: f.name,
          Label: f.label,
          Type: f.type,
          Required: f.required ? "Yes" : "No",
          Options: (f.options || []).join(", "),
        })),
      );
    } else if (w.widgetType === "workflow_graph" && Array.isArray(w.nodes)) {
      addSheet(
        w.title || "Workflow",
        w.nodes.map((n, i) => ({
          Step: i + 1,
          NodeID: n.id,
          Label: n.label,
          Type: n.nodeType,
          OwnerOrModule: n.roleOrModule,
          SLAHours: n.slaHours ?? "",
          Description: n.description,
        })),
      );
    } else if (w.widgetType === "checklist" && Array.isArray(w.items)) {
      addSheet(
        w.title || "Checklist",
        w.items.map((it, i) => ({
          ItemNo: i + 1,
          Category: it.category,
          Requirement: it.text,
          Mandatory: it.mandatory ? "Yes" : "No",
        })),
      );
    }
  }

  if (wb.SheetNames.length === 0) {
    addSheet("Summary", [
      {
        Title: artifact.title || schema.title,
        Type: artifact.type || schema.type,
        Version: artifact.currentVersion || 1,
        Summary: artifact.description || schema.summary || "",
      },
    ]);
  }

  XLSX.writeFile(
    wb,
    `${slugify(artifact.title || schema.title)}-v${artifact.currentVersion || 1}.xlsx`,
  );
}

export function exportArtifactToJson(artifact) {
  if (!artifact) return;
  const payload = {
    title: artifact.title,
    type: artifact.type,
    version: artifact.currentVersion || 1,
    schemaPayload: artifact.schemaPayload,
    codePayload: artifact.codePayload || null,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugify(artifact.title)}-v${artifact.currentVersion || 1}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportArtifactToJsx(artifact) {
  if (!artifact?.codePayload) return;
  const blob = new Blob([artifact.codePayload], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugify(artifact.title)}-v${artifact.currentVersion || 1}.jsx`;
  a.click();
  URL.revokeObjectURL(url);
}
