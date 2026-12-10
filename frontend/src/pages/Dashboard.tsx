import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getIntegrationStatus, getHealth, getEventMetrics, getContacts } from "../lib/api";
import { LOCATION_ID } from "../lib/config";
// LOCATION_ID is used for query cache key only — the API reads locationId from auth
import { StatusBadge } from "../components/StatusBadge";
import {
  getStoredInvoices,
  getStoredQuotations,
  getStoredPurchaseOrders,
  computeFinancialKPIs,
} from "../services/financialService";

function StatCard({
  title,
  value,
  description,
  icon,
  accent = "indigo",
  loading = false,
}: {
  title: string;
  value: string | number;
  description?: string;
  icon: React.ReactNode;
  accent?: "indigo" | "violet" | "emerald" | "rose";
  loading?: boolean;
}) {
  const accentMap: Record<string, { bg: string; text: string; ring: string }> = {
    indigo: { bg: "bg-indigo-50", text: "text-indigo-600", ring: "ring-indigo-100" },
    violet: { bg: "bg-violet-50", text: "text-violet-600", ring: "ring-violet-100" },
    emerald: { bg: "bg-emerald-50", text: "text-emerald-600", ring: "ring-emerald-100" },
    rose: { bg: "bg-rose-50", text: "text-rose-600", ring: "ring-rose-100" },
  };
  const a = accentMap[accent];

  return (
    <div className="group relative bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {loading ? (
              <span className="inline-block h-8 w-16 bg-slate-100 rounded animate-pulse" />
            ) : (
              value
            )}
          </p>
          {description && <p className="text-xs text-slate-500 mt-1.5">{description}</p>}
        </div>
        <div
          className={`flex-shrink-0 w-10 h-10 rounded-xl ${a.bg} ${a.text} ring-1 ${a.ring} flex items-center justify-center`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export function Dashboard() {
  const {
    data: integration,
    isLoading: integrationLoading,
    error: integrationError,
  } = useQuery({
    queryKey: ["integrationStatus", LOCATION_ID],
    queryFn: () => getIntegrationStatus(),
    retry: 1,
  });

  const {
    data: health,
    isLoading: healthLoading,
    error: healthError,
  } = useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });

  const { data: eventMetrics } = useQuery({
    queryKey: ["eventMetrics"],
    queryFn: getEventMetrics,
    refetchInterval: 30_000,
    retry: 1,
  });

  const { data: contactsData, isLoading: contactsLoading } = useQuery({
    queryKey: ["contacts"],
    queryFn: getContacts,
    refetchInterval: 30_000,
    retry: 1,
  });

  const getContactCount = () => {
    if (Array.isArray(contactsData)) {
      return contactsData.length;
    }
    try {
      const cached = localStorage.getItem("df_votel_contacts");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed.length;
      }
    } catch {
      // ignore
    }
    return 0;
  };

  const healthStatus = healthError
    ? "Offline"
    : healthLoading
      ? "Checking"
      : health?.status === "ok"
        ? "Online"
        : "Offline";

  const deadLetter = eventMetrics?.counts["dead_letter"] ?? 0;

  const invList = getStoredInvoices();
  const quoteList = getStoredQuotations();
  const poList = getStoredPurchaseOrders();
  const finKpis = computeFinancialKPIs(invList, quoteList, poList);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
       
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Dashboard
            </h1>
            
          </div>

          <div className="flex items-center gap-3">
           
            <button className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Sync Now
            </button>
          </div>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <StatCard
            title="Contacts Synced"
            value={getContactCount()}
            loading={contactsLoading}
            description="Total contacts synced to Votel CRM"
            accent="indigo"
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            }
          />
          <StatCard
            title="Events Processed"
            value={eventMetrics?.counts["processed"] ?? 0}
            description={
              deadLetter > 0
                ? `${deadLetter} event${deadLetter === 1 ? "" : "s"} in dead-letter queue`
                : "Webhook events processed successfully"
            }
            accent={deadLetter > 0 ? "rose" : "violet"}
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
            }
          />
          <StatCard
            title="Integration Health"
            value={healthStatus}
            description={healthError ? "Backend unreachable" : "API and database status"}
            accent={
              healthError ? "rose" : healthStatus === "Online" ? "emerald" : "violet"
            }
            loading={healthLoading}
            icon={
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
            }
          />
        </div>

        {/* Financial & ERP Performance Section */}
        <div className="mb-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden border border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-2.5 py-0.5 rounded-full">
                  Financial Command
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-xs text-slate-400">Invoices • Quotations • Purchase Orders</span>
              </div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                Financial Health & Cash Position
              </h2>
            </div>
            <Link
              to="/finance"
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors shrink-0 self-start md:self-auto"
            >
              <span>Open Financial Dashboard</span>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5">
            <div>
              <p className="text-xs text-slate-400">Invoiced Revenue</p>
              <p className="text-xl font-bold text-white mt-1">
                ${finKpis.totalInvoiced.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-emerald-400 mt-1">
                ${finKpis.totalCollected.toLocaleString()} Collected ({finKpis.collectionRate.toFixed(0)}%)
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-400">Quotation Pipeline</p>
              <p className="text-xl font-bold text-white mt-1">
                ${finKpis.totalQuoted.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-amber-300 mt-1">
                ${finKpis.acceptedQuoteValue.toLocaleString()} Won ({finKpis.quoteWinRate.toFixed(0)}% Win)
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-400">Procurement (POs)</p>
              <p className="text-xl font-bold text-white mt-1">
                ${finKpis.totalPOExpenses.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-teal-300 mt-1">
                {finKpis.poCount} Orders ({finKpis.poFulfillmentRate.toFixed(0)}% Fulfilled)
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-400">Net Operating Margin</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">
                ${finKpis.projectedGrossMargin.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-slate-300 mt-1">
                Cash Flow: ${finKpis.netCashFlow.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Integration Status Card */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="lg:col-span-2">
            <SectionCard
              title="CRM Integration"
              subtitle="Connection status and details"
              action={
                <>
                  {integrationLoading && (
                    <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                      <span className="w-3 h-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      Loading
                    </span>
                  )}
                  {!integrationLoading && !integrationError && integration && (
                    <StatusBadge status={integration.status} />
                  )}
                  {integrationError && <StatusBadge status="error" />}
                </>
              }
            >
              {integrationError && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-rose-100 flex items-center justify-center">
                      <svg className="w-4 h-4 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-rose-800">
                        Unable to fetch integration status
                      </p>
                      <p className="text-xs text-rose-600 mt-0.5">
                        {integrationError instanceof Error
                          ? integrationError.message
                          : "An unknown error occurred"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {integrationLoading && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="h-3 w-20 bg-slate-100 rounded animate-pulse" />
                      <div className="h-8 bg-slate-100 rounded animate-pulse" />
                    </div>
                  ))}
                </div>
              )}

              {!integrationLoading && !integrationError && integration && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                  <div>
                    <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                      Business Tenant ID
                    </dt>
                    <dd className="mt-1.5 inline-flex text-sm text-slate-900 font-mono bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-md">
                      {integration.tenantId}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                      Integration Provider
                    </dt>
                    <dd className="mt-1.5 inline-flex text-sm text-slate-900 font-medium bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-md">
                      CRM (API Key Mode)
                    </dd>
                  </div>

                  {integration.installedAt && (
                    <div>
                      <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                        Connected At
                      </dt>
                      <dd className="mt-1.5 text-sm text-slate-900">
                        {new Date(integration.installedAt).toLocaleString()}
                      </dd>
                    </div>
                  )}

                  {integration.updatedAt && (
                    <div>
                      <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                        Last Updated
                      </dt>
                      <dd className="mt-1.5 text-sm text-slate-900">
                        {new Date(integration.updatedAt).toLocaleString()}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </SectionCard>
          </div>

          {/* Quick Actions Card */}
          {/* <div className="lg:col-span-1">
            <SectionCard title="Quick Actions" subtitle="Common tasks">
              <div className="space-y-2">
                {[
                  { label: "Manage Integration", desc: "Configure provider settings" },
                  { label: "View Event Logs", desc: "Inspect recent activity" },
                  { label: "Sync Contacts", desc: "Trigger a manual sync" },
                ].map((item) => (
                  <button
                    key={item.label}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-left group"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{item.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <svg
                      className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                ))}
              </div>
            </SectionCard>
          </div> */}
        </div>

        {/* Recent Events */}
        {/* <SectionCard
          title="Recent Events"
          subtitle="Webhook activity from your CRM"
          action={
            <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700 transition-colors">
              View all
            </button>
          }
        >
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="relative mb-5">
              <div className="absolute inset-0 bg-indigo-100 rounded-full blur-lg opacity-50" />
              <div className="relative w-14 h-14 bg-white border border-slate-200 rounded-2xl flex items-center justify-center shadow-sm">
                <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
              </div>
            </div>
            <p className="text-sm font-semibold text-slate-900">No recent events</p>
            <p className="text-sm text-slate-500 mt-1 max-w-sm">
              Activity from {providerLabel} will appear here once your integration is active.
            </p>
            <button className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Configure Integration
            </button>
          </div>
        </SectionCard> */}
      </div>
    </div>
  );
}