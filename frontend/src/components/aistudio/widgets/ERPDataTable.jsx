import React, { useState, useMemo } from "react";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Receipt,
  FileSpreadsheet,
} from "lucide-react";
import StatusBadge from "./StatusBadge";

export const formatCurrency = (amount, currency = "INR") => {
  const num = Number(amount);
  if (isNaN(num)) return amount || "—";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString()}`;
  }
};

export const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
};

export const ERPDataTable = ({
  title,
  subtitle,
  columns = [],
  rows = [],
  currency = "INR",
  pageSize = 8,
  compact = false,
  showSearch = true,
  showExport = true,
}) => {
  const [query, setQuery] = useState("");
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState(false);

  // Auto-detect columns if rows are provided without explicit columns
  const resolvedColumns = useMemo(() => {
    if (columns && columns.length > 0) return columns;
    if (!rows || rows.length === 0) return [];

    const first = rows[0];
    const sampleKeys = Object.keys(first);

    return sampleKeys.map((key) => {
      const lower = key.toLowerCase();
      let type = "text";
      let align = "left";

      if (
        lower.includes("amount") ||
        lower.includes("total") ||
        lower.includes("balance") ||
        lower.includes("price") ||
        lower.includes("rate")
      ) {
        type = "currency";
        align = "right";
      } else if (lower.includes("date")) {
        type = "date";
      } else if (lower.includes("status")) {
        type = "badge";
        align = "center";
      } else if (typeof first[key] === "number") {
        type = "number";
        align = "right";
      }

      const label = key
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());

      return { key, label, type, align };
    });
  }, [columns, rows]);

  // Filter & Sort
  const filteredRows = useMemo(() => {
    let result = [...rows];
    const q = query.trim().toLowerCase();

    if (q) {
      result = result.filter((r) =>
        resolvedColumns.some((col) => {
          const val = r[col.key];
          return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
        })
      );
    }

    if (sortCol) {
      result.sort((a, b) => {
        const valA = a[sortCol];
        const valB = b[sortCol];

        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;

        const numA = Number(String(valA).replace(/[^0-9.-]/g, ""));
        const numB = Number(String(valB).replace(/[^0-9.-]/g, ""));

        if (!isNaN(numA) && !isNaN(numB) && valA !== "" && valB !== "") {
          return sortDir === "asc" ? numA - numB : numB - numA;
        }

        return sortDir === "asc"
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
    }

    return result;
  }, [rows, resolvedColumns, query, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (key) => {
    if (sortCol === key) {
      if (sortDir === "asc") setSortDir("desc");
      else {
        setSortCol(null);
        setSortDir("asc");
      }
    } else {
      setSortCol(key);
      setSortDir("asc");
    }
  };

  const handleCopyCsv = () => {
    const header = resolvedColumns.map((c) => `"${c.label || c.key}"`).join(",");
    const lines = filteredRows.map((r) =>
      resolvedColumns
        .map((c) => `"${String(r[c.key] ?? "").replace(/"/g, '""')}"`)
        .join(",")
    );
    navigator.clipboard?.writeText([header, ...lines].join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderCellContent = (col, val, row) => {
    if (val === null || val === undefined || val === "") return "—";

    const type = col.type || "text";

    if (type === "badge" || col.key?.toLowerCase().includes("status")) {
      return <StatusBadge status={val} />;
    }

    if (
      type === "currency" ||
      col.key?.toLowerCase().includes("amount") ||
      col.key?.toLowerCase().includes("total") ||
      col.key?.toLowerCase().includes("balance")
    ) {
      const rowCurrency = row?.currency_code || row?.currency || currency;
      const isBalance = col.key?.toLowerCase().includes("balance");
      const num = Number(val);
      const isOverdue = isBalance && num > 0 && row?.is_overdue;

      return (
        <span
          className={`font-semibold font-mono text-xs ${
            isOverdue
              ? "text-rose-600 dark:text-rose-400"
              : isBalance && num === 0
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-gray-900 dark:text-gray-100"
          }`}
        >
          {formatCurrency(val, rowCurrency)}
        </span>
      );
    }

    if (type === "date" || col.key?.toLowerCase().includes("date")) {
      return <span className="text-gray-600 dark:text-gray-300 text-xs font-mono">{formatDate(val)}</span>;
    }

    if (col.key === "invoice_number" || col.key === "number" || col.key === "invoice_id") {
      return (
        <span className="font-semibold text-teal-700 dark:text-teal-400 font-mono text-xs hover:underline cursor-pointer">
          {String(val)}
        </span>
      );
    }

    if (typeof val === "boolean") {
      return val ? (
        <span className="text-emerald-600 font-bold">Yes</span>
      ) : (
        <span className="text-gray-400">No</span>
      );
    }

    return String(val);
  };

  return (
    <div className="w-full my-3 rounded-xl border border-gray-200/90 dark:border-gray-700/80 bg-white dark:bg-gray-800/90 shadow-xs overflow-hidden">
      {/* Header bar */}
      {(title || showSearch || showExport) && (
        <div className="px-4 py-3 bg-gray-50/75 dark:bg-gray-800/50 border-b border-gray-200/80 dark:border-gray-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && (
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200 flex items-center gap-2">
                <Receipt size={14} className="text-teal-600 dark:text-teal-400" />
                {title}
              </h4>
            )}
            {subtitle && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {showSearch && (
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter records..."
                  className="pl-8 pr-3 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 placeholder:text-gray-400 focus:outline-hidden focus:ring-1 focus:ring-teal-500 w-36 sm:w-48"
                />
              </div>
            )}

            {showExport && (
              <button
                type="button"
                onClick={handleCopyCsv}
                title="Copy CSV to clipboard"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                <span className="hidden sm:inline">{copied ? "Copied" : "CSV"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Table Body with Sticky Header and Horizontal Scroll */}
      <div className="overflow-x-auto max-w-full">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-gray-100/75 dark:bg-gray-900/40 border-b border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 font-semibold sticky top-0 z-10">
              {resolvedColumns.map((col) => {
                const alignClass =
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                    ? "text-center"
                    : "text-left";

                const isCurrentSort = sortCol === col.key;

                return (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    className={`px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider select-none cursor-pointer hover:bg-gray-200/50 dark:hover:bg-gray-800/60 transition-colors whitespace-nowrap ${alignClass}`}
                  >
                    <div className={`inline-flex items-center gap-1 ${alignClass === "text-right" ? "justify-end" : ""}`}>
                      <span>{col.label || col.key}</span>
                      {isCurrentSort ? (
                        sortDir === "asc" ? (
                          <ArrowUp size={11} className="text-teal-600 dark:text-teal-400" />
                        ) : (
                          <ArrowDown size={11} className="text-teal-600 dark:text-teal-400" />
                        )
                      ) : (
                        <ArrowUpDown size={10} className="text-gray-300 opacity-60" />
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-200">
            {pagedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={resolvedColumns.length}
                  className="px-4 py-8 text-center text-xs text-gray-400 dark:text-gray-500"
                >
                  No matching records found.
                </td>
              </tr>
            ) : (
              pagedRows.map((row, rIdx) => (
                <tr
                  key={row.id || row.invoice_id || rIdx}
                  className="hover:bg-teal-50/30 dark:hover:bg-teal-950/10 transition-colors"
                >
                  {resolvedColumns.map((col) => {
                    const alignClass =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left";

                    return (
                      <td
                        key={col.key}
                        className={`px-3.5 py-2.5 whitespace-nowrap ${alignClass}`}
                      >
                        {renderCellContent(col, row[col.key], row)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="px-4 py-2 bg-gray-50/60 dark:bg-gray-900/30 border-t border-gray-200/80 dark:border-gray-700/80 flex items-center justify-between text-xs text-gray-500">
          <div>
            Showing {(currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filteredRows.length)} of {filteredRows.length} entries
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ERPDataTable;
