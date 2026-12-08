interface StatusBadgeProps {
  status: string;
  className?: string;
}

const statusStyles: Record<string, string> = {
  active: "bg-green-100 text-green-800 border border-green-200",
  connected: "bg-green-100 text-green-800 border border-green-200",
  online: "bg-green-100 text-green-800 border border-green-200",
  ok: "bg-green-100 text-green-800 border border-green-200",
  inactive: "bg-gray-100 text-gray-700 border border-gray-200",
  pending: "bg-yellow-100 text-yellow-800 border border-yellow-200",
  error: "bg-red-100 text-red-800 border border-red-200",
  disconnected: "bg-red-100 text-red-800 border border-red-200",
  offline: "bg-red-100 text-red-800 border border-red-200",
};

const dotStyles: Record<string, string> = {
  active: "bg-green-500",
  connected: "bg-green-500",
  online: "bg-green-500",
  ok: "bg-green-500",
  inactive: "bg-gray-400",
  pending: "bg-yellow-500",
  error: "bg-red-500",
  disconnected: "bg-red-500",
  offline: "bg-red-500",
};

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const normalized = status.toLowerCase();
  const badgeStyle = statusStyles[normalized] ?? "bg-gray-100 text-gray-700 border border-gray-200";
  const dotStyle = dotStyles[normalized] ?? "bg-gray-400";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeStyle} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotStyle}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
