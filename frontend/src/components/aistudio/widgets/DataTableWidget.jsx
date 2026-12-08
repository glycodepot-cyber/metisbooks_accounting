import React, { useState, useMemo } from "react";
import { Search, ArrowUpDown, Copy, Check } from "lucide-react";

const BADGE_STYLES = {
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  confirmed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  inprogress: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  todo: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  overdue: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  rejected: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  critical: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  high: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};

const DataTableWidget = ({ widget, currency = "INR" }) => {
  const [query, setQuery] = useState("");
  const [sortCol, setSortCol] = useState(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState(false);
  const pageSize = 10;

  const columns = useMemo(
    () => (Array.isArray(widget?.columns) ? widget.columns : []),
    [widget?.columns],
  );
  const rows = useMemo(
    () => (Array.isArray(widget?.rows) ? widget.rows : []),
    [widget?.rows],
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = q
      ? rows.filter((r) =>
          columns.some((c) =>
            String(r?.[c.key] ?? "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : [...rows];

    if (sortCol) {
      list.sort((a, b) => {
        const av = a?.[sortCol];
        const bv = b?.[sortCol];
        const an = Number(String(av).replace(/[^0-9.-]/g, ""));
        const bn = Number(String(bv).replace(/[^0-9.-]/g, ""));
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== "" && bv !== "") {
          return sortAsc ? an - bn : bn - an;
        }
        return sortAsc
          ? String(av ?? "").localeCompare(String(bv ?? ""))
          : String(bv ?? "").localeCompare(String(av ?? ""));
      });
    }
    return list;
  }, [rows, columns, query, sortCol, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  const handleSort = (key) => {
    if (sortCol === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(key);
      setSortAsc(true);
    }
  };

  const handleCopyCsv = () => {
    const header = columns.map((c) => `"${c.label || c.key}"`).join(",");
    const lines = filteredRows.map((r) =>
      columns
        .map((c) => `"${String(r?.[c.key] ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    navigator.clipboard?.writeText([header, ...lines].join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatCell = (col, rawVal) => {
    if (rawVal === null || rawVal === undefined || rawVal === "") return "—";
    if (col.type === "badge") {
      const key = String(rawVal).toLowerCase().replace(/\s+/g, "");
      const cls =
        BADGE_STYLES[key] ||
        "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300";
      return (
        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>
          {String(rawVal)}
        </span>
      );
    }
    if (col.type === "currency") {
      const num = Number(rawVal);
      if (Number.isFinite(num)) {
        return `${currency} ${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
      }
    }
    if (col.type === "percent") {
      const num = Number(String(rawVal).replace("%", ""));
      if (Number.isFinite(num)) {
        return (
          <div className="flex items-center gap-2">
            <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, num))}%` }}
              />
            </div>
            <span className="text-xs font-medium">{num}%</span>
          </div>
        );
      }
    }
    if (col.type === "number" && Number.isFinite(Number(rawVal))) {
      return Number(rawVal).toLocaleString();
    }
    return String(rawVal);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          {widget.title && (
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              {widget.title}
            </h4>
          )}
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {widget.subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter rows..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <button
            type="button"
            onClick={handleCopyCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
            {copied ? "Copied" : "CSV"}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => handleSort(col.key)}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider cursor-pointer select-none hover:text-indigo-600"
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label || col.key}
                    <ArrowUpDown size={11} className="opacity-50" />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
            {pagedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, columns.length)}
                  className="px-4 py-8 text-center text-slate-400 text-xs"
                >
                  No matching rows found.
                </td>
              </tr>
            ) : (
              pagedRows.map((row, rIdx) => (
                <tr
                  key={row._rowId || rIdx}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className="px-4 py-2.5 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      {formatCell(col, row?.[col.key])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filteredRows.length > pageSize && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <span>
            Showing {(page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataTableWidget;

