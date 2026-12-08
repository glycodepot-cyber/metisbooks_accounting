import React from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

export const MetricCard = ({
  label,
  value,
  subvalue,
  trend,
  trendLabel,
  icon: Icon,
  variant = "default",
  className = "",
}) => {
  const variantStyles = {
    default: "bg-white dark:bg-gray-800/80 border-gray-200/80 dark:border-gray-700/80 text-gray-900 dark:text-gray-100",
    emerald: "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/50 text-emerald-950 dark:text-emerald-100",
    amber: "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/50 text-amber-950 dark:text-amber-100",
    rose: "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/50 text-rose-950 dark:text-rose-100",
    blue: "bg-blue-50/50 dark:bg-blue-950/20 border-blue-200/80 dark:border-blue-800/50 text-blue-950 dark:text-blue-100",
    purple: "bg-purple-50/50 dark:bg-purple-950/20 border-purple-200/80 dark:border-purple-800/50 text-purple-950 dark:text-purple-100",
  };

  const selectedVariant = variantStyles[variant] || variantStyles.default;

  return (
    <div
      className={`relative p-3.5 rounded-xl border shadow-xs transition-all hover:shadow-sm ${selectedVariant} ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide uppercase text-gray-500 dark:text-gray-400">
          {label}
        </span>
        {Icon && (
          <div className="p-1.5 rounded-lg bg-gray-100/80 dark:bg-gray-700/60 text-gray-600 dark:text-gray-300">
            <Icon size={14} />
          </div>
        )}
      </div>

      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">
          {value}
        </span>
        {subvalue && (
          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            {subvalue}
          </span>
        )}
      </div>

      {(trend !== undefined || trendLabel) && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium">
          {trend > 0 ? (
            <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400">
              <TrendingUp size={12} className="mr-0.5" />
              +{trend}%
            </span>
          ) : trend < 0 ? (
            <span className="inline-flex items-center text-rose-600 dark:text-rose-400">
              <TrendingDown size={12} className="mr-0.5" />
              {trend}%
            </span>
          ) : trend === 0 ? (
            <span className="inline-flex items-center text-gray-500">
              <Minus size={12} className="mr-0.5" /> 0%
            </span>
          ) : null}
          {trendLabel && (
            <span className="text-gray-400 dark:text-gray-500 truncate">
              {trendLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default MetricCard;
