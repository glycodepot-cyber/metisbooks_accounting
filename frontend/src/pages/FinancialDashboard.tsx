import { useState, useMemo, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { getInvoices, getQuotations, getPurchaseOrders } from "../lib/api";
import {
  TrendingUp,
  Receipt,
  FileCheck,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Download,
  RefreshCw,
  Search,
  Eye,
  AlertCircle,
  CheckCircle2,
  Layers,
  Building2,
  X,
  CreditCard,
  PieChart as PieChartIcon,
} from "lucide-react";
import {
  getStoredInvoices,
  getStoredQuotations,
  getStoredPurchaseOrders,
  computeFinancialKPIs,
  computeMonthlyTrends,
  getUnifiedLedger,
  getTopParties,
  exportFinancialSpreadsheet,
  type UnifiedFinancialRecord,
} from "../services/financialService";
import type { Invoice } from "./Invoice";
import type { Quotation } from "./Quotation";
import type { PurchaseOrder } from "./PurchaseOrder";

type TimeHorizon = "all" | "year" | "quarter" | "month" | "30d";
type CurrencyCode = "USD" | "INR" | "EUR" | "GBP";

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  INR: "₹",
  EUR: "€",
  GBP: "£",
};

export function FinancialDashboard() {
  const [invoices, setInvoices] = useState<Invoice[]>(getStoredInvoices);
  const [quotations, setQuotations] = useState<Quotation[]>(getStoredQuotations);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(getStoredPurchaseOrders);

  // Filters & Controls
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizon>("all");
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>("USD");
  const [activeLedgerTab, setActiveLedgerTab] = useState<"all" | "invoice" | "quotation" | "purchase_order" | "action_needed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<UnifiedFinancialRecord | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Reload data from backend DB + localStorage fallback
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [remoteInv, remoteQuot, remotePO] = await Promise.all([
        getInvoices<Invoice>().catch(() => null),
        getQuotations<Quotation>().catch(() => null),
        getPurchaseOrders<PurchaseOrder>().catch(() => null),
      ]);

      if (Array.isArray(remoteInv)) {
        setInvoices(remoteInv);
        localStorage.setItem("ms_invoices", JSON.stringify(remoteInv));
      } else {
        setInvoices(getStoredInvoices());
      }

      if (Array.isArray(remoteQuot)) {
        setQuotations(remoteQuot);
        localStorage.setItem("ms_quotations", JSON.stringify(remoteQuot));
      } else {
        setQuotations(getStoredQuotations());
      }

      if (Array.isArray(remotePO)) {
        setPurchaseOrders(remotePO);
        localStorage.setItem("ms_purchase_orders", JSON.stringify(remotePO));
      } else {
        setPurchaseOrders(getStoredPurchaseOrders());
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    handleRefresh();
  }, [handleRefresh]);

  // Filter items by time horizon
  const filterByDate = <T extends { issueDate?: string; createdAt?: string }>(items: T[]): T[] => {
    if (timeHorizon === "all") return items;
    const now = new Date("2026-11-25T12:00:00Z"); // current system mock anchor date

    return items.filter((item) => {
      const d = new Date(item.issueDate || item.createdAt || "");
      if (isNaN(d.getTime())) return true;

      const diffDays = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);

      if (timeHorizon === "30d") return diffDays <= 30 && diffDays >= 0;
      if (timeHorizon === "month") {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      if (timeHorizon === "quarter") {
        const itemQuarter = Math.floor(d.getMonth() / 3);
        const currentQuarter = Math.floor(now.getMonth() / 3);
        return d.getFullYear() === now.getFullYear() && itemQuarter === currentQuarter;
      }
      if (timeHorizon === "year") {
        return d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  };

  const filteredInvoices = useMemo(() => filterByDate(invoices), [invoices, timeHorizon]);
  const filteredQuotations = useMemo(() => filterByDate(quotations), [quotations, timeHorizon]);
  const filteredPOs = useMemo(() => filterByDate(purchaseOrders), [purchaseOrders, timeHorizon]);

  // Calculations
  const kpis = useMemo(
    () => computeFinancialKPIs(filteredInvoices, filteredQuotations, filteredPOs),
    [filteredInvoices, filteredQuotations, filteredPOs]
  );

  const monthlyTrends = useMemo(
    () => computeMonthlyTrends(invoices, quotations, purchaseOrders),
    [invoices, quotations, purchaseOrders]
  );

  const unifiedLedger = useMemo(
    () => getUnifiedLedger(filteredInvoices, filteredQuotations, filteredPOs),
    [filteredInvoices, filteredQuotations, filteredPOs]
  );

  const { topClients, topVendors } = useMemo(
    () => getTopParties(filteredInvoices, filteredQuotations, filteredPOs),
    [filteredInvoices, filteredQuotations, filteredPOs]
  );

  // Currency Formatter
  const formatMoney = (amount: number) => {
    const symbol = CURRENCY_SYMBOLS[selectedCurrency] || "$";
    return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Filtered Ledger list
  const displayLedger = useMemo(() => {
    return unifiedLedger.filter((record) => {
      // Tab filter
      if (activeLedgerTab === "action_needed") {
        const isOverdueInv = record.type === "invoice" && (record.status === "overdue" || record.balanceDue > 0);
        const isOpenPO = record.type === "purchase_order" && record.status === "ordered";
        const isSentQuote = record.type === "quotation" && record.status === "sent";
        if (!isOverdueInv && !isOpenPO && !isSentQuote) return false;
      } else if (activeLedgerTab !== "all" && record.type !== activeLedgerTab) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const numMatch = record.number.toLowerCase().includes(q);
        const partyMatch = record.partyName.toLowerCase().includes(q);
        const statusMatch = record.status.toLowerCase().includes(q);
        return numMatch || partyMatch || statusMatch;
      }
      return true;
    });
  }, [unifiedLedger, activeLedgerTab, searchQuery]);

  // Max value for bar chart normalization
  const maxMonthlyVal = useMemo(() => {
    let max = 1000;
    monthlyTrends.forEach((m) => {
      if (m.invoiced > max) max = m.invoiced;
      if (m.collected > max) max = m.collected;
      if (m.poSpend > max) max = m.poSpend;
    });
    return max * 1.15;
  }, [monthlyTrends]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Top Banner / Breadcrumb & Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse" />
                  ERP Financial Command
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-medium text-slate-500">Invoices • Quotes • POs</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Financial Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Consolidated cash flow, quotation pipeline, and procurement analytics
              </p>
            </div>

            {/* Header Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Currency Selector */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium text-slate-600 shadow-2xs">
                {(["USD", "INR", "EUR", "GBP"] as CurrencyCode[]).map((cur) => (
                  <button
                    key={cur}
                    onClick={() => setSelectedCurrency(cur)}
                    className={`px-2.5 py-1.5 rounded-md transition-colors ${
                      selectedCurrency === cur
                        ? "bg-indigo-600 text-white font-semibold shadow-2xs"
                        : "hover:bg-slate-100 text-slate-600"
                    }`}
                  >
                    {cur} ({CURRENCY_SYMBOLS[cur]})
                  </button>
                ))}
              </div>

              {/* Time Horizon Filter */}
              <div className="relative inline-flex items-center">
                <select
                  value={timeHorizon}
                  onChange={(e) => setTimeHorizon(e.target.value as TimeHorizon)}
                  className="appearance-none bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg px-3 py-2 pr-8 shadow-2xs hover:border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">All Time Records</option>
                  <option value="year">Year to Date (2026)</option>
                  <option value="quarter">Current Quarter</option>
                  <option value="month">Current Month</option>
                  <option value="30d">Last 30 Days</option>
                </select>
                <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
              </div>

              {/* Refresh Button */}
              <button
                onClick={handleRefresh}
                title="Refresh financial records"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg shadow-2xs transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isRefreshing ? "animate-spin text-indigo-600" : ""}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              {/* Export Button */}
              <button
                onClick={() => exportFinancialSpreadsheet(kpis, filteredInvoices, filteredQuotations, filteredPOs)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-slate-300" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Quick Action Buttons Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
            <span>Document Hub Direct Links:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/invoices"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 transition-colors"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Invoices Hub ({invoices.length})</span>
            </Link>
            <Link
              to="/quotations"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition-colors"
            >
              <FileCheck className="w-3.5 h-3.5" />
              <span>Quotations Hub ({quotations.length})</span>
            </Link>
            <Link
              to="/purchase-orders"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold rounded-lg border border-teal-200 transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Purchase Orders ({purchaseOrders.length})</span>
            </Link>
          </div>
        </div>

        {/* Strategic Financial Health Alert Banner (if overdue or pipeline action) */}
        {kpis.overdueInvoiceCount > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-rose-900 uppercase tracking-wide">
                  Attention Required: Outstanding Receivables
                </h4>
                <p className="text-xs text-rose-700 mt-0.5">
                  You have <span className="font-semibold">{kpis.overdueInvoiceCount} overdue invoice(s)</span> totaling{" "}
                  <span className="font-bold underline">{formatMoney(kpis.overdueReceivable)}</span> past due grace period.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveLedgerTab("action_needed")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors shrink-0"
            >
              <span>View Overdue Items</span>
              <ArrowDownRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 5 High-Impact KPI Scorecards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Invoiced Revenue */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">Invoiced Revenue</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900">
              {formatMoney(kpis.totalInvoiced)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                {kpis.invoiceCount} Total Invoices
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                <ArrowUpRight className="w-3 h-3" />
                {kpis.collectionRate.toFixed(0)}% Coll.
              </span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-indigo-600 h-1.5 rounded-full"
                style={{ width: `${Math.min(100, kpis.collectionRate)}%` }}
              />
            </div>
          </div>

          {/* Card 2: Cash Inflow (Collected) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">Cash Inflow (Collected)</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-emerald-600">
              {formatMoney(kpis.totalCollected)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Receivable: <span className="font-semibold text-slate-700">{formatMoney(kpis.totalReceivable)}</span>
              </span>
              <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                {kpis.paidInvoiceCount} Paid
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-400 truncate">
              {kpis.overdueReceivable > 0 ? (
                <span className="text-rose-600 font-medium">{formatMoney(kpis.overdueReceivable)} overdue</span>
              ) : (
                "Zero overdue invoices"
              )}
            </div>
          </div>

          {/* Card 3: Quotation Pipeline */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">Quotation Pipeline</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900">
              {formatMoney(kpis.totalQuoted)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Won: <span className="font-semibold text-emerald-600">{formatMoney(kpis.acceptedQuoteValue)}</span>
              </span>
              <span className="inline-flex items-center font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                {kpis.quoteWinRate.toFixed(0)}% Win
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              Pipeline: <span className="font-semibold text-slate-700">{formatMoney(kpis.pendingPipelineValue)}</span> pending
            </div>
          </div>

          {/* Card 4: Procurement / PO Spend */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">Procurement & POs</span>
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900">
              {formatMoney(kpis.totalPOExpenses)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Disbursed: <span className="font-semibold text-slate-700">{formatMoney(kpis.totalPOPaid)}</span>
              </span>
              <span className="inline-flex items-center font-medium text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                {kpis.poFulfillmentRate.toFixed(0)}% Recv
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              AP Balance: <span className="font-semibold text-slate-700">{formatMoney(kpis.totalPOPayable)}</span>
            </div>
          </div>

          {/* Card 5: Net Operating Position */}
          <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-indigo-200">Net Operating Margin</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-800/60 text-indigo-300 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-white">
              {formatMoney(kpis.projectedGrossMargin)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-indigo-200">
                Cash Flow: <span className="font-semibold text-emerald-400">{formatMoney(kpis.netCashFlow)}</span>
              </span>
              <span className="inline-flex items-center font-semibold text-indigo-300 bg-indigo-800/80 px-1.5 py-0.5 rounded text-[11px]">
                {kpis.marginPercentage.toFixed(0)}% Margin
              </span>
            </div>
            <div className="mt-2 text-[11px] text-indigo-300/80 truncate">
              Invoiced - PO Commitments
            </div>
          </div>
        </div>

        {/* Visual Charts & Funnels Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Visual Trend Chart (2 cols) */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                    Monthly Financial Activity & Cash Flow Trend
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compare Monthly Invoiced Revenue, Collections, and Procurement Outflows
                  </p>
                </div>
                {/* Legend */}
                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-indigo-500" />
                    <span className="text-slate-600 font-medium">Invoiced</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                    <span className="text-slate-600 font-medium">Collected</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-amber-500" />
                    <span className="text-slate-600 font-medium">PO Spend</span>
                  </div>
                </div>
              </div>

              {/* Bar Comparison Chart */}
              <div className="mt-6">
                <div className="h-64 flex items-end gap-3 sm:gap-6 pt-6 pb-2 border-b border-slate-200">
                  {monthlyTrends.map((month) => {
                    const invHeight = maxMonthlyVal > 0 ? (month.invoiced / maxMonthlyVal) * 100 : 0;
                    const collHeight = maxMonthlyVal > 0 ? (month.collected / maxMonthlyVal) * 100 : 0;
                    const poHeight = maxMonthlyVal > 0 ? (month.poSpend / maxMonthlyVal) * 100 : 0;

                    return (
                      <div key={month.monthKey} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                        {/* Tooltip */}
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-14 bg-slate-900 text-white text-[11px] rounded-lg px-2.5 py-1.5 pointer-events-none z-30 shadow-lg whitespace-nowrap">
                          <p className="font-bold border-b border-slate-700 pb-0.5 mb-1">{month.monthLabel}</p>
                          <p>Invoiced: {formatMoney(month.invoiced)}</p>
                          <p>Collected: {formatMoney(month.collected)}</p>
                          <p>PO Spend: {formatMoney(month.poSpend)}</p>
                        </div>

                        {/* Bar Cluster */}
                        <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-full">
                          {/* Invoiced Bar */}
                          <div
                            className="w-1/3 max-w-[18px] bg-indigo-500 rounded-t-sm transition-all duration-300 hover:brightness-110"
                            style={{ height: `${Math.max(6, invHeight)}%` }}
                          />
                          {/* Collected Bar */}
                          <div
                            className="w-1/3 max-w-[18px] bg-emerald-500 rounded-t-sm transition-all duration-300 hover:brightness-110"
                            style={{ height: `${Math.max(6, collHeight)}%` }}
                          />
                          {/* PO Spend Bar */}
                          <div
                            className="w-1/3 max-w-[18px] bg-amber-500 rounded-t-sm transition-all duration-300 hover:brightness-110"
                            style={{ height: `${Math.max(6, poHeight)}%` }}
                          />
                        </div>

                        {/* Month Label */}
                        <span className="mt-2 text-[11px] font-medium text-slate-500 group-hover:text-indigo-600 transition-colors">
                          {month.monthLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quick summary footer */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Working Capital Health Ratio: <strong className="text-slate-800">{kpis.workingCapitalRatio.toFixed(1)}x coverage</strong>
              </span>
              <span>
                Net Cash Balance: <strong className="text-emerald-600">{formatMoney(kpis.netCashFlow)}</strong>
              </span>
            </div>
          </div>

          {/* Quotation-to-Cash Funnel & Breakdown (1 col) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" />
                  Quote-to-Cash Funnel
                </h3>
                <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  ERP Cycle
                </span>
              </div>

              {/* Funnel Stages */}
              <div className="mt-5 space-y-3.5">
                {/* Stage 1: Quoted */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">1. Proposals & Quotations</span>
                    <span className="font-bold text-slate-900">{formatMoney(kpis.totalQuoted)}</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div className="bg-amber-400 h-2 rounded-full w-full" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {kpis.quoteCount} total quotes issued
                  </p>
                </div>

                {/* Stage 2: Accepted */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">2. Accepted / Won Deals</span>
                    <span className="font-bold text-emerald-600">{formatMoney(kpis.acceptedQuoteValue)}</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div
                      className="bg-emerald-500 h-2 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(10, kpis.quoteWinRate))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {kpis.acceptedQuoteCount} accepted ({kpis.quoteWinRate.toFixed(0)}% conversion rate)
                  </p>
                </div>

                {/* Stage 3: Invoiced */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">3. Billed Invoices</span>
                    <span className="font-bold text-indigo-600">{formatMoney(kpis.totalInvoiced)}</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div className="bg-indigo-500 h-2 rounded-full w-4/5" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {kpis.invoiceCount} invoices generated
                  </p>
                </div>

                {/* Stage 4: Collected */}
                <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/60">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-emerald-900">4. Cash Collected</span>
                    <span className="font-bold text-emerald-700">{formatMoney(kpis.totalCollected)}</span>
                  </div>
                  <div className="w-full bg-emerald-200/60 rounded-full h-2">
                    <div
                      className="bg-emerald-600 h-2 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(10, kpis.collectionRate))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-emerald-800 font-medium mt-1">
                    {kpis.collectionRate.toFixed(0)}% realization from invoiced revenue
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Sales Pipeline Acceleration:</span>
              <span className="font-bold text-indigo-600">Active</span>
            </div>
          </div>
        </div>

        {/* Status Distribution & Top Parties Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Document Status Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
              <PieChartIcon className="w-4 h-4 text-indigo-600" />
              Document Status Mix
            </h3>
            <div className="space-y-3">
              {/* Invoices status */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Invoices ({kpis.invoiceCount})</span>
                  <span className="text-[11px] text-slate-400">
                    {kpis.paidInvoiceCount} Paid • {kpis.sentInvoiceCount} Sent • {kpis.overdueInvoiceCount} Overdue
                  </span>
                </div>
                <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100">
                  <div
                    style={{ width: `${(kpis.paidInvoiceCount / (kpis.invoiceCount || 1)) * 100}%` }}
                    className="bg-emerald-500"
                    title="Paid"
                  />
                  <div
                    style={{ width: `${(kpis.sentInvoiceCount / (kpis.invoiceCount || 1)) * 100}%` }}
                    className="bg-indigo-500"
                    title="Sent"
                  />
                  <div
                    style={{ width: `${(kpis.overdueInvoiceCount / (kpis.invoiceCount || 1)) * 100}%` }}
                    className="bg-rose-500"
                    title="Overdue"
                  />
                  <div
                    style={{ width: `${(kpis.draftInvoiceCount / (kpis.invoiceCount || 1)) * 100}%` }}
                    className="bg-slate-300"
                    title="Draft"
                  />
                </div>
              </div>

              {/* Quotations status */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Quotations ({kpis.quoteCount})</span>
                  <span className="text-[11px] text-slate-400">
                    {kpis.acceptedQuoteCount} Won • {kpis.sentQuoteCount} Sent • {kpis.draftQuoteCount} Draft
                  </span>
                </div>
                <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100">
                  <div
                    style={{ width: `${(kpis.acceptedQuoteCount / (kpis.quoteCount || 1)) * 100}%` }}
                    className="bg-emerald-500"
                    title="Accepted"
                  />
                  <div
                    style={{ width: `${(kpis.sentQuoteCount / (kpis.quoteCount || 1)) * 100}%` }}
                    className="bg-amber-400"
                    title="Sent"
                  />
                  <div
                    style={{ width: `${(kpis.draftQuoteCount / (kpis.quoteCount || 1)) * 100}%` }}
                    className="bg-slate-300"
                    title="Draft"
                  />
                </div>
              </div>

              {/* Purchase Orders status */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Purchase Orders ({kpis.poCount})</span>
                  <span className="text-[11px] text-slate-400">
                    {kpis.receivedPOCount} Received • {kpis.orderedPOCount} Ordered • {kpis.draftPOCount} Draft
                  </span>
                </div>
                <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100">
                  <div
                    style={{ width: `${(kpis.receivedPOCount / (kpis.poCount || 1)) * 100}%` }}
                    className="bg-teal-500"
                    title="Received"
                  />
                  <div
                    style={{ width: `${(kpis.orderedPOCount / (kpis.poCount || 1)) * 100}%` }}
                    className="bg-indigo-400"
                    title="Ordered"
                  />
                  <div
                    style={{ width: `${(kpis.draftPOCount / (kpis.poCount || 1)) * 100}%` }}
                    className="bg-slate-300"
                    title="Draft"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Top Revenue Clients */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center justify-between mb-3">
              <span className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600" />
                Top Client Accounts
              </span>
              <span className="text-[11px] font-normal text-slate-400">Volume</span>
            </h3>
            <div className="space-y-2.5">
              {topClients.map((client, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-bold flex items-center justify-center text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-slate-800 truncate" title={client.name}>
                      {client.name}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900 shrink-0">
                    {formatMoney(client.totalVolume)}
                  </span>
                </div>
              ))}
              {topClients.length === 0 && (
                <p className="text-xs text-slate-400 italic">No client records found.</p>
              )}
            </div>
          </div>

          {/* Top Procurement Vendors */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center justify-between mb-3">
              <span className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-teal-600" />
                Key Suppliers & Vendors
              </span>
              <span className="text-[11px] font-normal text-slate-400">PO Spend</span>
            </h3>
            <div className="space-y-2.5">
              {topVendors.map((vendor, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-slate-800 truncate" title={vendor.name}>
                      {vendor.name}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900 shrink-0">
                    {formatMoney(vendor.totalVolume)}
                  </span>
                </div>
              ))}
              {topVendors.length === 0 && (
                <p className="text-xs text-slate-400 italic">No vendor records found.</p>
              )}
            </div>
          </div>
        </div>

        {/* Cross-Document Ledger / Financial Stream */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Header & Search */}
          <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Unified Financial Activity Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time synchronized transactions across Invoices, Quotations, and Purchase Orders
              </p>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doc #, client, vendor..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-4 sm:px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: `All Records (${unifiedLedger.length})` },
              { id: "invoice", label: `Invoices (${filteredInvoices.length})` },
              { id: "quotation", label: `Quotations (${filteredQuotations.length})` },
              { id: "purchase_order", label: `Purchase Orders (${filteredPOs.length})` },
              { id: "action_needed", label: "Attention Needed", badge: kpis.overdueInvoiceCount > 0 },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveLedgerTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeLedgerTab === tab.id
                    ? "bg-white text-indigo-700 shadow-2xs border border-slate-200 font-semibold"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
                {tab.badge && (
                  <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
                    !
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Document #</th>
                  <th className="py-3 px-4">Client / Vendor</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Due / Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayLedger.map((record) => {
                  const isInvoice = record.type === "invoice";
                  const isQuote = record.type === "quotation";
                  const isPO = record.type === "purchase_order";

                  return (
                    <tr
                      key={`${record.type}-${record.id}`}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      onClick={() => setSelectedRecord(record)}
                    >
                      {/* Type Badge */}
                      <td className="py-3 px-4">
                        {isInvoice && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                            <Receipt className="w-3 h-3 text-indigo-500" />
                            Invoice
                          </span>
                        )}
                        {isQuote && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            <FileCheck className="w-3 h-3 text-amber-600" />
                            Quotation
                          </span>
                        )}
                        {isPO && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                            <ShoppingBag className="w-3 h-3 text-teal-600" />
                            PO
                          </span>
                        )}
                      </td>

                      {/* Number */}
                      <td className="py-3 px-4 font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                        {record.number}
                      </td>

                      {/* Party */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 max-w-[200px] truncate" title={record.partyName}>
                          {record.partyName}
                        </div>
                        {record.partyEmail && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[200px]">
                            {record.partyEmail}
                          </div>
                        )}
                      </td>

                      {/* Date */}
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {record.date}
                      </td>

                      {/* Due */}
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {record.dueDateOrValidUntil || "—"}
                      </td>

                      {/* Status Pill */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                            record.status === "paid" || record.status === "accepted" || record.status === "received"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : record.status === "overdue"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : record.status === "sent" || record.status === "ordered"
                              ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {record.status}
                        </span>
                      </td>

                      {/* Total */}
                      <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatMoney(record.total)}
                      </td>

                      {/* Balance Due */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {record.balanceDue > 0 ? (
                          <span className={`font-semibold ${record.status === "overdue" ? "text-rose-600" : "text-amber-700"}`}>
                            {formatMoney(record.balanceDue)}
                          </span>
                        ) : (
                          <span className="text-emerald-600 font-medium">Settled</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRecord(record);
                          }}
                          className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded transition-colors"
                          title="View document details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {displayLedger.length === 0 && (
              <div className="py-12 text-center">
                <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-600">No transactions match your search filter</p>
                <p className="text-xs text-slate-400 mt-1">Try clearing your search query or selecting "All Records"</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Document Details Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">{selectedRecord.number}</span>
                <span className="text-xs px-2 py-0.5 rounded-md font-semibold capitalize bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {selectedRecord.type.replace("_", " ")}
                </span>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1 hover:bg-slate-200 text-slate-500 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <div>
                  <span className="text-slate-400 block mb-0.5">Status</span>
                  <span className="font-semibold text-slate-900 capitalize">{selectedRecord.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Date Issued</span>
                  <span className="font-semibold text-slate-900">{selectedRecord.date}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Due / Expiry</span>
                  <span className="font-semibold text-slate-900">{selectedRecord.dueDateOrValidUntil || "N/A"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Items</span>
                  <span className="font-semibold text-slate-900">{selectedRecord.itemsCount} line items</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">Party (Client / Vendor)</span>
                <p className="font-semibold text-slate-900 text-sm">{selectedRecord.partyName}</p>
                {selectedRecord.partyEmail && (
                  <p className="text-slate-500">{selectedRecord.partyEmail}</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block">Total Amount</span>
                  <span className="text-lg font-bold text-slate-900">{formatMoney(selectedRecord.total)}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block">Balance Due</span>
                  <span className="text-lg font-bold text-rose-600">{formatMoney(selectedRecord.balanceDue)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center gap-2">
                <Link
                  to={
                    selectedRecord.type === "invoice"
                      ? "/invoices"
                      : selectedRecord.type === "quotation"
                      ? "/quotations"
                      : "/purchase-orders"
                  }
                  className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-center rounded-lg transition-colors"
                >
                  Open in {selectedRecord.type === "invoice" ? "Invoices" : selectedRecord.type === "quotation" ? "Quotations" : "Purchase Orders"}
                </Link>
                <button
                  onClick={() => setSelectedRecord(null)}
                  className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
