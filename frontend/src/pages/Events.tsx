import { useQuery } from "@tanstack/react-query";
import { getEvents, getEventMetrics } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";
import type { WebhookEvent } from "../types";

function MetricPill({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: number;
  variant?: "default" | "danger" | "warn";
}) {
  const colorMap = {
    default: "bg-blue-50 text-blue-700 border border-blue-100",
    danger: "bg-red-50 text-red-700 border border-red-200",
    warn: "bg-yellow-50 text-yellow-700 border border-yellow-200",
  };
  return (
    <div className={`rounded-lg px-4 py-3 ${colorMap[variant]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs mt-0.5 font-medium opacity-75">{label}</p>
    </div>
  );
}

function EventRow({ event }: { event: WebhookEvent }) {
  const received = new Date(event.receivedAt).toLocaleString();
  return (
    <tr className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
      <td className="px-6 py-3 text-sm font-mono text-gray-700">{event.eventType}</td>
      <td className="px-6 py-3">
        <StatusBadge status={event.status} />
      </td>
      <td className="px-6 py-3 text-sm font-mono text-gray-500 max-w-[160px] truncate">
        {event.syncRunId || event.installationId || "—"}
      </td>
      <td className="px-6 py-3 text-sm text-gray-500">{received}</td>
      <td className="px-6 py-3 text-sm text-gray-500 text-center">{event.attempts}</td>
    </tr>
  );
}

export function Events() {
  const {
    data: eventsData,
    isLoading: eventsLoading,
    error: eventsError,
  } = useQuery({
    queryKey: ["events"],
    queryFn: () => getEvents({ limit: 25 }),
    refetchInterval: 10_000,
    retry: 1,
  });

  const { data: metricsData } = useQuery({
    queryKey: ["eventMetrics"],
    queryFn: getEventMetrics,
    refetchInterval: 10_000,
    retry: 1,
  });

  const counts = metricsData?.counts ?? {};
  const syncedCount = (counts["synced"] ?? 0) + (counts["processed"] ?? 0);
  const pendingCount = counts["pending"] ?? 0;
  const failedCount = (counts["failed"] ?? 0) + (counts["dead_letter"] ?? 0);

  const events = eventsData?.events ?? [];
  const total = eventsData?.total ?? 0;
  const hasEvents = events.length > 0;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Sync History</h1>
        <p className="text-gray-500 mt-1">
          Synchronized records and background polling events with CRM
        </p>
      </div>

      {/* Metrics bar */}
      <div className="flex flex-wrap gap-3 mb-6">
        <MetricPill label="Synced" value={syncedCount} />
        <MetricPill label="Pending" value={pendingCount} variant={pendingCount > 0 ? "warn" : "default"} />
        <MetricPill
          label="Failed"
          value={failedCount}
          variant={failedCount > 0 ? "danger" : "default"}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Sync Events Log</h2>
          <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full">
            {eventsLoading ? "…" : `${total} event${total !== 1 ? "s" : ""}`}
          </span>
        </div>

        {eventsLoading && (
          <div className="flex items-center gap-3 px-6 py-10">
            <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-gray-500">Loading events…</p>
          </div>
        )}

        {eventsError && !eventsLoading && (
          <div className="px-6 py-6">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-700 font-medium">Failed to load events</p>
              <p className="text-xs text-red-500 mt-1">
                {eventsError instanceof Error ? eventsError.message : "Unknown error"}
              </p>
            </div>
          </div>
        )}

        {!eventsLoading && !eventsError && hasEvents && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Location ID</th>
                  <th className="px-6 py-3">Received</th>
                  <th className="px-6 py-3 text-center">Attempts</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!eventsLoading && !eventsError && !hasEvents && (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-5">
              <svg
                className="w-8 h-8 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-2">
              No webhook events yet
            </h3>
            <p className="text-sm text-gray-500 max-w-md">
              No webhook events yet. Events will appear here once your integration
              receives activity from GoHighLevel.
            </p>
            <div className="mt-6 flex items-center gap-2 text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                Make sure your Votelwebhook URL is configured to point to this integration.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
