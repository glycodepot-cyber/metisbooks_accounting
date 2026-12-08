import * as XLSX from "xlsx";
import type { Invoice } from "../pages/Invoice";
import type { Quotation } from "../pages/Quotation";
import type { PurchaseOrder } from "../pages/PurchaseOrder";

export const INVOICES_KEY = "ms_invoices";
export const QUOTATIONS_KEY = "ms_quotations";
export const PURCHASE_ORDERS_KEY = "ms_purchase_orders";


export function getStoredInvoices(): Invoice[] {
  try {
    const raw = localStorage.getItem(INVOICES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function getStoredQuotations(): Quotation[] {
  try {
    const raw = localStorage.getItem(QUOTATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function getStoredPurchaseOrders(): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(PURCHASE_ORDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export type CrossDocumentType = "invoice" | "quotation" | "purchase_order";

export interface UnifiedFinancialRecord {
  id: string;
  type: CrossDocumentType;
  number: string;
  partyName: string;
  partyEmail?: string;
  date: string;
  dueDateOrValidUntil?: string;
  status: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
  itemsCount: number;
  currencyCode?: string;
}

export interface FinancialKPIs {
  // Invoicing & Revenue
  totalInvoiced: number;
  totalCollected: number;
  totalReceivable: number;
  overdueReceivable: number;
  invoiceCount: number;
  paidInvoiceCount: number;
  sentInvoiceCount: number;
  overdueInvoiceCount: number;
  draftInvoiceCount: number;
  collectionRate: number; // percentage

  // Quotations & Pipeline
  totalQuoted: number;
  acceptedQuoteValue: number;
  pendingPipelineValue: number;
  quoteCount: number;
  acceptedQuoteCount: number;
  sentQuoteCount: number;
  draftQuoteCount: number;
  declinedQuoteCount: number;
  quoteWinRate: number; // percentage

  // Purchase Orders & Expenses
  totalPOExpenses: number;
  totalPOPaid: number;
  totalPOPayable: number;
  poCount: number;
  receivedPOCount: number;
  orderedPOCount: number;
  draftPOCount: number;
  poFulfillmentRate: number; // percentage

  // Bottom Line & Net Position
  netCashFlow: number; // Collected - Paid POs
  projectedGrossMargin: number; // Invoiced - Total POs
  marginPercentage: number;
  workingCapitalRatio: number; // Receivables vs Payables health ratio
}

export interface MonthlyTrendData {
  monthKey: string;
  monthLabel: string;
  invoiced: number;
  collected: number;
  pipeline: number;
  poSpend: number;
  netCash: number;
}

export interface PartyBreakdown {
  name: string;
  totalVolume: number;
  count: number;
  type: "client" | "vendor";
}

export function computeFinancialKPIs(
  invoices: Invoice[],
  quotations: Quotation[],
  purchaseOrders: PurchaseOrder[]
): FinancialKPIs {
  // Invoices
  const totalInvoiced = invoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const totalCollected = invoices.reduce((sum, inv) => sum + (Number(inv.amountPaid) || 0), 0);
  const totalReceivable = invoices.reduce((sum, inv) => sum + (Number(inv.balanceDue) || 0), 0);
  const overdueReceivable = invoices
    .filter((inv) => inv.status === "overdue")
    .reduce((sum, inv) => sum + (Number(inv.balanceDue) || 0), 0);

  const invoiceCount = invoices.length;
  const paidInvoiceCount = invoices.filter((i) => i.status === "paid").length;
  const sentInvoiceCount = invoices.filter((i) => i.status === "sent").length;
  const overdueInvoiceCount = invoices.filter((i) => i.status === "overdue").length;
  const draftInvoiceCount = invoices.filter((i) => i.status === "draft").length;
  const collectionRate = totalInvoiced > 0 ? (totalCollected / totalInvoiced) * 100 : 0;

  // Quotations
  const totalQuoted = quotations.reduce((sum, q) => sum + (Number(q.total) || 0), 0);
  const acceptedQuoteValue = quotations
    .filter((q) => q.status === "accepted")
    .reduce((sum, q) => sum + (Number(q.total) || 0), 0);
  const pendingPipelineValue = quotations
    .filter((q) => q.status === "sent")
    .reduce((sum, q) => sum + (Number(q.total) || 0), 0);

  const quoteCount = quotations.length;
  const acceptedQuoteCount = quotations.filter((q) => q.status === "accepted").length;
  const sentQuoteCount = quotations.filter((q) => q.status === "sent").length;
  const draftQuoteCount = quotations.filter((q) => q.status === "draft").length;
  const declinedQuoteCount = quotations.filter((q) => q.status === "declined" || q.status === "expired").length;
  const quoteWinRate = quoteCount > 0 ? (acceptedQuoteCount / quoteCount) * 100 : 0;

  // Purchase Orders
  const totalPOExpenses = purchaseOrders.reduce((sum, po) => sum + (Number(po.total) || 0), 0);
  const totalPOPaid = purchaseOrders.reduce((sum, po) => sum + (Number(po.amountPaid) || 0), 0);
  const totalPOPayable = purchaseOrders.reduce((sum, po) => sum + (Number(po.balanceDue) || 0), 0);

  const poCount = purchaseOrders.length;
  const receivedPOCount = purchaseOrders.filter((po) => po.status === "received").length;
  const orderedPOCount = purchaseOrders.filter((po) => po.status === "ordered").length;
  const draftPOCount = purchaseOrders.filter((po) => po.status === "draft").length;
  const poFulfillmentRate = poCount > 0 ? (receivedPOCount / poCount) * 100 : 0;

  // Net calculations
  const netCashFlow = totalCollected - totalPOPaid;
  const projectedGrossMargin = totalInvoiced - totalPOExpenses;
  const marginPercentage = totalInvoiced > 0 ? (projectedGrossMargin / totalInvoiced) * 100 : 0;
  const workingCapitalRatio = totalPOPayable > 0 ? (totalReceivable / totalPOPayable) : (totalReceivable > 0 ? 9.9 : 1.0);

  return {
    totalInvoiced,
    totalCollected,
    totalReceivable,
    overdueReceivable,
    invoiceCount,
    paidInvoiceCount,
    sentInvoiceCount,
    overdueInvoiceCount,
    draftInvoiceCount,
    collectionRate,

    totalQuoted,
    acceptedQuoteValue,
    pendingPipelineValue,
    quoteCount,
    acceptedQuoteCount,
    sentQuoteCount,
    draftQuoteCount,
    declinedQuoteCount,
    quoteWinRate,

    totalPOExpenses,
    totalPOPaid,
    totalPOPayable,
    poCount,
    receivedPOCount,
    orderedPOCount,
    draftPOCount,
    poFulfillmentRate,

    netCashFlow,
    projectedGrossMargin,
    marginPercentage,
    workingCapitalRatio,
  };
}

export function computeMonthlyTrends(
  invoices: Invoice[],
  quotations: Quotation[],
  purchaseOrders: PurchaseOrder[]
): MonthlyTrendData[] {
  const map: Record<string, { invoiced: number; collected: number; pipeline: number; poSpend: number }> = {};

  const getMonthKey = (dateStr?: string) => {
    if (!dateStr) return "2026-11";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return "2026-11";
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      return `${y}-${m}`;
    } catch {
      return "2026-11";
    }
  };

  // Seed default 6 recent months ending Nov 2026
  const sampleMonths = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  sampleMonths.forEach((m) => {
    map[m] = { invoiced: 0, collected: 0, pipeline: 0, poSpend: 0 };
  });

  invoices.forEach((inv) => {
    const k = getMonthKey(inv.issueDate);
    if (!map[k]) map[k] = { invoiced: 0, collected: 0, pipeline: 0, poSpend: 0 };
    map[k].invoiced += Number(inv.total) || 0;
    map[k].collected += Number(inv.amountPaid) || 0;
  });

  quotations.forEach((q) => {
    const k = getMonthKey(q.issueDate);
    if (!map[k]) map[k] = { invoiced: 0, collected: 0, pipeline: 0, poSpend: 0 };
    map[k].pipeline += Number(q.total) || 0;
  });

  purchaseOrders.forEach((po) => {
    const k = getMonthKey(po.issueDate);
    if (!map[k]) map[k] = { invoiced: 0, collected: 0, pipeline: 0, poSpend: 0 };
    map[k].poSpend += Number(po.total) || 0;
  });

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return Object.keys(map)
    .sort()
    .slice(-6)
    .map((k) => {
      const [year, month] = k.split("-");
      const label = `${monthNames[parseInt(month, 10) - 1]} '${year.slice(2)}`;
      const item = map[k];
      return {
        monthKey: k,
        monthLabel: label,
        invoiced: item.invoiced,
        collected: item.collected,
        pipeline: item.pipeline,
        poSpend: item.poSpend,
        netCash: item.collected - item.poSpend,
      };
    });
}

export function getUnifiedLedger(
  invoices: Invoice[],
  quotations: Quotation[],
  purchaseOrders: PurchaseOrder[]
): UnifiedFinancialRecord[] {
  const records: UnifiedFinancialRecord[] = [];

  invoices.forEach((inv) => {
    records.push({
      id: inv.id,
      type: "invoice",
      number: inv.invoiceNumber,
      partyName: inv.clientName,
      partyEmail: inv.clientEmail,
      date: inv.issueDate,
      dueDateOrValidUntil: inv.dueDate,
      status: inv.status,
      total: Number(inv.total) || 0,
      amountPaid: Number(inv.amountPaid) || 0,
      balanceDue: Number(inv.balanceDue) || 0,
      itemsCount: inv.items?.length || 0,
      currencyCode: inv.currencyCode,
    });
  });

  quotations.forEach((q) => {
    records.push({
      id: q.id,
      type: "quotation",
      number: q.quotationNumber,
      partyName: q.clientName,
      partyEmail: q.clientEmail,
      date: q.issueDate,
      dueDateOrValidUntil: q.validUntil,
      status: q.status,
      total: Number(q.total) || 0,
      amountPaid: q.status === "accepted" ? Number(q.total) : 0,
      balanceDue: q.status === "accepted" ? 0 : Number(q.total),
      itemsCount: q.items?.length || 0,
    });
  });

  purchaseOrders.forEach((po) => {
    records.push({
      id: po.id,
      type: "purchase_order",
      number: po.poNumber,
      partyName: po.vendorName,
      partyEmail: po.vendorEmail,
      date: po.issueDate,
      dueDateOrValidUntil: po.deliveryDate,
      status: po.status,
      total: Number(po.total) || 0,
      amountPaid: Number(po.amountPaid) || 0,
      balanceDue: Number(po.balanceDue) || 0,
      itemsCount: po.items?.length || 0,
    });
  });

  // Sort descending by date
  return records.sort((a, b) => new Date(b.date || "").getTime() - new Date(a.date || "").getTime());
}

export function getTopParties(
  invoices: Invoice[],
  quotations: Quotation[],
  purchaseOrders: PurchaseOrder[]
): { topClients: PartyBreakdown[]; topVendors: PartyBreakdown[] } {
  const clientMap: Record<string, { total: number; count: number }> = {};
  const vendorMap: Record<string, { total: number; count: number }> = {};

  invoices.forEach((inv) => {
    const name = inv.clientName || "Unnamed Client";
    if (!clientMap[name]) clientMap[name] = { total: 0, count: 0 };
    clientMap[name].total += Number(inv.total) || 0;
    clientMap[name].count += 1;
  });

  quotations.forEach((q) => {
    const name = q.clientName || "Unnamed Prospect";
    if (!clientMap[name]) clientMap[name] = { total: 0, count: 0 };
    // Add quotation pipeline
    clientMap[name].total += Number(q.total) || 0;
    clientMap[name].count += 1;
  });

  purchaseOrders.forEach((po) => {
    const name = po.vendorName || "Unnamed Vendor";
    if (!vendorMap[name]) vendorMap[name] = { total: 0, count: 0 };
    vendorMap[name].total += Number(po.total) || 0;
    vendorMap[name].count += 1;
  });

  const topClients: PartyBreakdown[] = Object.entries(clientMap)
    .map(([name, data]) => ({ name, totalVolume: data.total, count: data.count, type: "client" as const }))
    .sort((a, b) => b.totalVolume - a.totalVolume)
    .slice(0, 5);

  const topVendors: PartyBreakdown[] = Object.entries(vendorMap)
    .map(([name, data]) => ({ name, totalVolume: data.total, count: data.count, type: "vendor" as const }))
    .sort((a, b) => b.totalVolume - a.totalVolume)
    .slice(0, 5);

  return { topClients, topVendors };
}

export function exportFinancialSpreadsheet(
  kpis: FinancialKPIs,
  invoices: Invoice[],
  quotations: Quotation[],
  purchaseOrders: PurchaseOrder[]
) {
  const wb = XLSX.utils.book_new();

  // Summary Sheet
  const summaryData = [
    ["MetisSuite ERP - Consolidated Financial Dashboard Report"],
    ["Generated At", new Date().toLocaleString()],
    [],
    ["METRIC", "VALUE", "NOTES"],
    ["Total Invoiced Revenue", kpis.totalInvoiced, "Across all invoices"],
    ["Cash Collected (Revenue Paid)", kpis.totalCollected, "Actual received funds"],
    ["Accounts Receivable (Unpaid)", kpis.totalReceivable, "Pending customer balances"],
    ["Overdue Invoices Amount", kpis.overdueReceivable, "Past due collections"],
    ["Invoice Collection Rate", `${kpis.collectionRate.toFixed(1)}%`, "Paid vs Invoiced ratio"],
    [],
    ["Total Quotations Value", kpis.totalQuoted, "Total estimates submitted"],
    ["Accepted Quotes Pipeline", kpis.acceptedQuoteValue, "Won business proposals"],
    ["Pending Quotation Pipeline", kpis.pendingPipelineValue, "Quotes awaiting customer approval"],
    ["Quote Conversion Win Rate", `${kpis.quoteWinRate.toFixed(1)}%`, "Accepted vs Total quotes"],
    [],
    ["Total PO Procurement Spend", kpis.totalPOExpenses, "Total committed purchase orders"],
    ["PO Amount Paid", kpis.totalPOPaid, "Disbursements to vendors"],
    ["PO Balance Due (Payables)", kpis.totalPOPayable, "Outstanding liabilities"],
    ["PO Fulfillment Rate", `${kpis.poFulfillmentRate.toFixed(1)}%`, "Received vs Total POs"],
    [],
    ["Net Operational Cash Flow", kpis.netCashFlow, "Collections minus PO payments"],
    ["Projected Gross Margin", kpis.projectedGrossMargin, "Invoiced minus Total PO cost"],
    ["Gross Margin Percentage", `${kpis.marginPercentage.toFixed(1)}%`, "Margin on invoiced"],
    ["Working Capital Liquidity Ratio", kpis.workingCapitalRatio.toFixed(2), "Receivables vs Payables"],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Financial KPI Summary");

  // Invoices Sheet
  const invoiceHeaders = ["Invoice #", "Issue Date", "Due Date", "Client Name", "Status", "Subtotal", "Tax", "Total", "Paid", "Balance Due"];
  const invoiceRows = invoices.map((inv) => [
    inv.invoiceNumber,
    inv.issueDate,
    inv.dueDate,
    inv.clientName,
    inv.status.toUpperCase(),
    inv.subtotal,
    inv.taxAmount,
    inv.total,
    inv.amountPaid,
    inv.balanceDue,
  ]);
  const wsInvoices = XLSX.utils.aoa_to_sheet([invoiceHeaders, ...invoiceRows]);
  XLSX.utils.book_append_sheet(wb, wsInvoices, "Invoices (AR)");

  // Quotations Sheet
  const quoteHeaders = ["Quotation #", "Issue Date", "Valid Until", "Client / Prospect", "Status", "Subtotal", "Discount", "Total"];
  const quoteRows = quotations.map((q) => [
    q.quotationNumber,
    q.issueDate,
    q.validUntil,
    q.clientName,
    q.status.toUpperCase(),
    q.subtotal,
    q.discountAmount,
    q.total,
  ]);
  const wsQuotes = XLSX.utils.aoa_to_sheet([quoteHeaders, ...quoteRows]);
  XLSX.utils.book_append_sheet(wb, wsQuotes, "Quotations (Pipeline)");

  // Purchase Orders Sheet
  const poHeaders = ["PO #", "Issue Date", "Delivery Date", "Vendor / Supplier", "Status", "Subtotal", "Tax", "Total", "Paid", "Balance Due"];
  const poRows = purchaseOrders.map((po) => [
    po.poNumber,
    po.issueDate,
    po.deliveryDate,
    po.vendorName,
    po.status.toUpperCase(),
    po.subtotal,
    po.taxAmount,
    po.total,
    po.amountPaid,
    po.balanceDue,
  ]);
  const wsPOs = XLSX.utils.aoa_to_sheet([poHeaders, ...poRows]);
  XLSX.utils.book_append_sheet(wb, wsPOs, "Purchase Orders (AP)");

  // Trigger download
  XLSX.writeFile(wb, `MetisSuite-Financial-Dashboard-${new Date().toISOString().split("T")[0]}.xlsx`);
}
