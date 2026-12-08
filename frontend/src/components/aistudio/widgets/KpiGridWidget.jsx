import React from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

const TONE_MAP = {
  emerald: {
    border: "border-emerald-200 dark:border-emerald-800/60",
    badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  amber: {
    border: "border-amber-200 dark:border-amber-800/60",
    badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  rose: {
    border: "border-rose-200 dark:border-rose-800/60",
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    bar: "bg-rose-500",
  },
  blue: {
    border: "border-sky-200 dark:border-sky-800/60",
    badge: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  indigo: {
    border: "border-indigo-200 dark:border-indigo-800/60",
    badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
    bar: "bg-indigo-500",
  },
  slate: {
    border: "border-slate-200 dark:border-slate-700",
    badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    bar: "bg-slate-500",
  },
};

const KpiGridWidget = ({ widget }) => {
  const metrics = Array.isArray(widget?.metrics) ? widget.metrics : [];
  if (!metrics.length) return null;

  return (
    <div className="space-y-3">
      {(widget.title || widget.subtitle) && (
        <div>
          {widget.title && (
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {widget.title}
            </h4>
          )}
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{widget.subtitle}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {metrics.map((m, idx) => {
          const style = TONE_MAP[m.tone] || TONE_MAP.indigo;
          const TrendIcon =
            m.trend === "up"
              ? TrendingUp
              : m.trend === "down"
                ? TrendingDown
                : Minus;

          return (
            <div
              key={m.id || idx}
              className={`relative overflow-hidden rounded-xl border ${style.border} bg-white dark:bg-slate-900 p-4 shadow-xs transition hover:shadow-sm`}
            >
              <div className={`absolute top-0 left-0 right-0 h-1 ${style.bar}`} />
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {m.label}
                </span>
                {m.change && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${style.badge}`}
                  >
                    <TrendIcon size={11} />
                    {m.change}
                  </span>
                )}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {m.value}
              </div>
              {m.helper && (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {m.helper}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default KpiGridWidget;

