import React, { useState } from "react";
const ReactMarkdown = ({ children }) => <div className="prose max-w-none text-slate-800 whitespace-pre-wrap">{children}</div>;
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

/**
 * Split mixed Markdown + GFM pipe-table strings so pipe tables render as crisp HTML tables
 * even without external remark plugins, and strip placeholder tokens.
 */
function splitBodyWithPipeTables(raw = "") {
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const cleaned = String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/\[Insert Date\]|\[Current Date\]|\[Date\]/gi, todayStr)
    .replace(/\bGSTIN-ON-FILE\b/gi, "As Applicable");

  const lines = cleaned.split("\n");
  const segments = [];
  let textBuf = [];
  let i = 0;

  const flushText = () => {
    const joined = textBuf.join("\n").trim();
    if (joined) segments.push({ type: "markdown", content: joined });
    textBuf = [];
  };

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.split("|").length >= 3) {
      flushText();
      const tblLines = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tblLines.push(lines[i].trim());
        i += 1;
      }
      const rows = tblLines
        .filter((tl) => !/^\|[\s\-:|]+\|$/.test(tl))
        .map((tl) =>
          tl
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim()),
        );
      if (rows.length >= 2) {
        segments.push({ type: "table", head: rows[0], body: rows.slice(1) });
      }
      continue;
    }
    textBuf.push(lines[i]);
    i += 1;
  }
  flushText();
  return segments;
}

export const ReportSectionWidget = ({ widget }) => {
  const highlights = Array.isArray(widget?.highlights) ? widget.highlights : [];
  const bodySegments = widget?.body ? splitBodyWithPipeTables(widget.body) : [];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
      {widget.title && (
        <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            {widget.title}
          </h4>
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {widget.subtitle}
            </p>
          )}
        </div>
      )}

      {bodySegments.length > 0 && (
        <div className="space-y-3">
          {bodySegments.map((seg, idx) =>
            seg.type === "table" ? (
              <div
                key={idx}
                className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-xs sm:text-sm">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      {seg.head.map((h, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-3.5 py-2.5 text-left font-semibold whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {seg.body.map((row, rIdx) => {
                      const isTotalRow = String(row[0] || "")
                        .toLowerCase()
                        .includes("total");
                      return (
                        <tr
                          key={rIdx}
                          className={
                            isTotalRow
                              ? "bg-slate-50 dark:bg-slate-800/80 font-bold text-slate-900 dark:text-white"
                              : "text-slate-700 dark:text-slate-300"
                          }
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3.5 py-2">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div
                key={idx}
                className="prose prose-sm dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 leading-relaxed"
              >
                <ReactMarkdown>{seg.content}</ReactMarkdown>
              </div>
            ),
          )}
        </div>
      )}

      {highlights.length > 0 && (
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
            <Sparkles size={13} />
            Key Takeaways
          </div>
          <ul className="space-y-1.5">
            {highlights.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
              >
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const CALLOUT_TONES = {
  info: {
    wrap: "border-indigo-200 bg-indigo-50/70 text-indigo-900 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-200",
    Icon: Info,
  },
  success: {
    wrap: "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200",
    Icon: CheckCircle2,
  },
  warning: {
    wrap: "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200",
    Icon: AlertTriangle,
  },
  danger: {
    wrap: "border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200",
    Icon: ShieldAlert,
  },
};

export const CalloutWidget = ({ widget }) => {
  const conf = CALLOUT_TONES[widget?.tone] || CALLOUT_TONES.info;
  const Icon = conf.Icon;

  return (
    <div className={`rounded-xl border p-4 flex items-start gap-3 ${conf.wrap}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="space-y-1 text-xs sm:text-sm">
        {widget.title && <div className="font-semibold">{widget.title}</div>}
        {widget.body && <div className="leading-relaxed opacity-90">{widget.body}</div>}
      </div>
    </div>
  );
};

export const ChecklistWidget = ({ widget }) => {
  const initialItems = Array.isArray(widget?.items) ? widget.items : [];
  const [checkedMap, setCheckedMap] = useState(() => {
    const map = {};
    initialItems.forEach((it, idx) => {
      map[it.id || idx] = Boolean(it.checked);
    });
    return map;
  });

  const completedCount = Object.values(checkedMap).filter(Boolean).length;
  const pct = initialItems.length
    ? Math.round((completedCount / initialItems.length) * 100)
    : 0;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            {widget.title || "Inspection & Verification Checklist"}
          </h4>
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {widget.subtitle}
            </p>
          )}
        </div>
        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          {completedCount}/{initialItems.length} ({pct}%)
        </span>
      </div>

      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {initialItems.map((it, idx) => {
          const key = it.id || idx;
          const isChecked = Boolean(checkedMap[key]);
          return (
            <label
              key={key}
              className="flex items-start gap-3 py-2.5 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 rounded-lg"
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() =>
                  setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="flex-1 text-xs sm:text-sm">
                <span
                  className={
                    isChecked
                      ? "line-through text-slate-400"
                      : "text-slate-800 dark:text-slate-200"
                  }
                >
                  {it.text}
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  {it.category && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {it.category}
                    </span>
                  )}
                  {it.mandatory && (
                    <span className="text-[10px] text-rose-500 font-medium">
                      Mandatory
                    </span>
                  )}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
};
