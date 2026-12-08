import React, { useState, useEffect, useMemo } from "react";
import {
  Sparkles,
  Bot,
  Sliders,
  ShieldCheck,
  RotateCcw,
  Check,
  Search,
  ExternalLink,
  ChevronLeft,
  Activity,
  Zap,
  Cpu,
  Layers,
  Radio,
  Clock,
  User,
  KeyRound,
  Database,
  ArrowRight,
  X,
  Image as ImageIcon,
  Network,
} from "lucide-react";
import MCPConnections from "./MCPConnections";
const useCurrentUser = () => ({ data: { id: 1, name: "Admin" } });
import { fetchStudioUsage } from "../../services/aiStudioApi";

/* ------------------------------------------------------------------ */
/*  Model Catalog & Modes for Lyra AI Studio                           */
/* ------------------------------------------------------------------ */

export const LYRA_MODES = [
  {
    id: "chat",
    label: "Conversational & Analytics",
    description: "Multi-turn ERP conversational queries, reasoning, and context analysis",
    recommended: "gpt-4o-mini",
  },
  {
    id: "code",
    label: "Generative Apps & Formulas",
    description: "Custom React Apps, BOQ formulas, and automated JavaScript calculators",
    recommended: "gpt-4o",
  },
  {
    id: "image",
    label: "Image Generation",
    description: "Architectural visuals, executive collaboration art, and leaderboard podiums",
    recommended: "dall-e-3",
  },
  {
    id: "vision",
    label: "Document OCR & Vision",
    description: "Site photo inspection, invoice extraction, and blueprint OCR understanding",
    recommended: "gpt-4o",
  },
];

export const LYRA_MODEL_OPTIONS = {
  chat: [
    { value: "gpt-4o-mini", label: "GPT-4o Mini", provider: "OpenAI", speed: "Ultra Fast", tier: "Optimal ERP" },
    { value: "gpt-4o", label: "GPT-4o (Omni)", provider: "OpenAI", speed: "High Quality", tier: "Advanced" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo", provider: "OpenAI", speed: "Standard", tier: "Legacy" },
    { value: "o3-mini", label: "o3-mini (Reasoning)", provider: "OpenAI", speed: "Deep Thinking", tier: "Beta" },
  ],
  code: [
    { value: "gpt-4o", label: "GPT-4o (Omni)", provider: "OpenAI", speed: "High Quality", tier: "Recommended" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini", provider: "OpenAI", speed: "Fast", tier: "Efficient" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo", provider: "OpenAI", speed: "Standard", tier: "Legacy" },
  ],
  image: [
    { value: "dall-e-3", label: "DALL·E 3 (HD)", provider: "OpenAI", speed: "HD 1024×1024", tier: "Standard" },
    { value: "dall-e-2", label: "DALL·E 2", provider: "OpenAI", speed: "Fast 512×512", tier: "Economy" },
  ],
  vision: [
    { value: "gpt-4o", label: "GPT-4o Vision", provider: "OpenAI", speed: "Multimodal", tier: "High Precision" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini Vision", provider: "OpenAI", speed: "Rapid OCR", tier: "Efficient" },
  ],
};

export const DEFAULT_LYRA_SETTINGS = {
  chat: "gpt-4o-mini",
  code: "gpt-4o",
  image: "dall-e-3",
  vision: "gpt-4o",
};

export const DEFAULT_GENERAL_SETTINGS = {
  autoSave: true,
  telemetry: false,
  streaming: true,
  strictJson: true,
  enableSandbox: true,
  betaFeatures: false,
};

const STORAGE_KEY_SETTINGS = "lyntell_lyra_settings";
const STORAGE_KEY_GENERAL = "lyntell_lyra_general";
const STORAGE_KEY_AUDIT = "lyntell_lyra_audit_local";

/* ------------------------------------------------------------------ */
/*  Reusable micro-components                                          */
/* ------------------------------------------------------------------ */

const Badge = ({ children, tone = "gray" }) => {
  const tones = {
    gray: "bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600",
    teal: "bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border-teal-200/60 dark:border-teal-800/60",
    green: "bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60",
    blue: "bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-200/60 dark:border-blue-800/60",
    amber: "bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/60",
    red: "bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-200/60 dark:border-red-800/60",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold border ${tones[tone] || tones.gray
        }`}
    >
      {children}
    </span>
  );
};

const Toggle = ({ checked, onChange, label, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${checked ? "bg-teal-600" : "bg-gray-300 dark:bg-gray-600"
      } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${checked ? "translate-x-4" : "translate-x-0.5"
        }`}
    />
  </button>
);

const Section = ({ title, description, badge, children }) => (
  <section className="rounded-2xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-5 shadow-2xs space-y-4">
    <header className="flex items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight">{title}</h2>
          {badge}
        </div>
        {description && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{description}</p>
        )}
      </div>
    </header>
    {children}
  </section>
);

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export default function LyraSettingsPanel({ onClose, onNavigateToWorkspace, embedded = false }) {
  const { data: currentUser } = useCurrentUser();
  const userName = currentUser?.name || currentUser?.email || "User";

  const [activeTab, setActiveTab] = useState("models"); // models | general | audit | quota
  const [dirty, setDirty] = useState(false);
  const [usageData, setUsageData] = useState(null);
  const [auditFilter, setAuditFilter] = useState("");

  // Model preferences state
  const [modelSettings, setModelSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      return saved ? { ...DEFAULT_LYRA_SETTINGS, ...JSON.parse(saved) } : DEFAULT_LYRA_SETTINGS;
    } catch (_e) {
      return DEFAULT_LYRA_SETTINGS;
    }
  });

  // General studio preferences state
  const [generalSettings, setGeneralSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_GENERAL);
      return saved ? { ...DEFAULT_GENERAL_SETTINGS, ...JSON.parse(saved) } : DEFAULT_GENERAL_SETTINGS;
    } catch (_e) {
      return DEFAULT_GENERAL_SETTINGS;
    }
  });

  // Audit event entries (stored locally + merged with server audit logs)
  const [localAuditEvents, setLocalAuditEvents] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUDIT);
      return saved ? JSON.parse(saved) : [];
    } catch (_e) {
      return [];
    }
  });

  // Fetch live server usage & audit logs
  useEffect(() => {
    let isMounted = true;
    fetchStudioUsage()
      .then((res) => {
        if (isMounted && res) {
          setUsageData(res);
        }
      })
      .catch(() => null);

    return () => {
      isMounted = false;
    };
  }, []);

  const appendAudit = (action, target, detail) => {
    const newEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString().slice(0, 19).replace("T", " "),
      actor: userName,
      action,
      target,
      detail,
    };
    setLocalAuditEvents((prev) => {
      const updated = [newEntry, ...prev].slice(0, 50);
      try {
        localStorage.setItem(STORAGE_KEY_AUDIT, JSON.stringify(updated));
      } catch (_e) {
        // ignore
      }
      return updated;
    });
  };

  const handleModelChange = (modeId, newModel) => {
    const prev = modelSettings[modeId];
    const updated = { ...modelSettings, [modeId]: newModel };
    setModelSettings(updated);
    setDirty(true);
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(updated));
    } catch (_e) {
      // ignore
    }
    appendAudit("MODEL_CHANGED", `mode:${modeId}`, `${prev} → ${newModel}`);
  };

  const handleGeneralChange = (key, value) => {
    const updated = { ...generalSettings, [key]: value };
    setGeneralSettings(updated);
    setDirty(true);
    try {
      localStorage.setItem(STORAGE_KEY_GENERAL, JSON.stringify(updated));
    } catch (_e) {
      // ignore
    }
    appendAudit("SETTINGS_CHANGED", `general:${key}`, `${key} → ${value ? "enabled" : "disabled"}`);
  };

  const handleResetDefaults = () => {
    setModelSettings(DEFAULT_LYRA_SETTINGS);
    setGeneralSettings(DEFAULT_GENERAL_SETTINGS);
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(DEFAULT_LYRA_SETTINGS));
      localStorage.setItem(STORAGE_KEY_GENERAL, JSON.stringify(DEFAULT_GENERAL_SETTINGS));
    } catch (_e) {
      // ignore
    }
    appendAudit("SETTINGS_RESET", "panel:all", "All models and preferences restored to default");
    setDirty(false);
  };

  // Merge local configuration audit with live ERP server audit logs
  const combinedAuditLogs = useMemo(() => {
    const serverLogs = (usageData?.auditLogs || []).map((log) => ({
      id: `server-${log.id}`,
      timestamp: log.createdAt ? new Date(log.createdAt).toISOString().slice(0, 19).replace("T", " ") : "",
      actor: log.user?.name || log.user?.email || "ERP Agent",
      action: log.actionType || "STUDIO_TURN",
      target: log.module ? `module:${log.module}` : `conv:${log.conversationId || "live"}`,
      detail: log.totalTokens
        ? `${log.totalTokens} tokens consumed (${log.status})`
        : log.details?.summary || log.status || "Action executed",
      source: "server",
    }));

    const localLogs = localAuditEvents.map((l) => ({ ...l, source: "config" }));
    const combined = [...localLogs, ...serverLogs];
    combined.sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1));

    if (!auditFilter) return combined;
    const q = auditFilter.toLowerCase();
    return combined.filter(
      (e) =>
        e.action?.toLowerCase().includes(q) ||
        e.target?.toLowerCase().includes(q) ||
        e.actor?.toLowerCase().includes(q) ||
        e.detail?.toLowerCase().includes(q),
    );
  }, [localAuditEvents, usageData, auditFilter]);

  const navItems = [
    { id: "models", label: "Model Selection", icon: Cpu, badge: "4 Modes" },
    { id: "mcp", label: "MCP Connections", icon: Network, badge: "Tools" },
    { id: "general", label: "Generation & Sandbox", icon: Sliders, badge: null },
    { id: "quota", label: "Quota & Entitlement", icon: Activity, badge: usageData?.quota?.balance ? "Active" : null },
    { id: "audit", label: "Audit & Compliance", icon: ShieldCheck, badge: `${combinedAuditLogs.length}` },
  ];

  const quota = usageData?.quota || {
    balance: 5000000,
    allowance: 5000000,
    used: 0,
  };
  const tokenPct = quota.allowance
    ? Math.min(100, Math.max(0, Math.round(((quota.balance || 0) / quota.allowance) * 100)))
    : 100;

  return (
    <div className={`flex flex-col ${embedded ? "h-full" : "min-h-screen"} bg-gray-50/70 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors`}>
      {/* ─── PANEL HEADER ─────────────────────────────────────────────────── */}
      <header className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/90 px-6 py-4 sticky top-0 z-10 backdrop-blur-sm">
        <div className="mx-auto flex  items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                title="Back to Studio Workspace"
              >
                <ChevronLeft size={18} />
              </button>
            ) : null}

            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Bot size={18} />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-gray-900 dark:text-white leading-none">
                  Lyra AI Studio Settings
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60">
                  Workspace Core
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-none">
                Configure OpenAI generation models, execution modes, and tenant guardrails
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {dirty && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check size={13} />
                Changes saved
              </span>
            )}

            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 dark:border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset defaults
            </button>

            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onNavigateToWorkspace) onNavigateToWorkspace();
                  else if (window.history.length > 1) window.history.back();
                  else window.location.href = "/aistudio";
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                <span>Back to Workspace</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ─── BODY: SIDEBAR + CONTENT ───────────────────────────────────────── */}
      <div className="mx-auto flex flex-1 w-full gap-6 px-6 py-6 overflow-hidden">
        {/* Navigation Sidebar */}
        <nav className="w-56 shrink-0 space-y-4">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon; 
              
              const isActive = activeTab === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${isActive
                        ? "bg-teal-600 text-white shadow-xs"
                        : "text-gray-600 dark:text-gray-400 hover:bg-gray-200/60 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon size={15} className={isActive ? "text-white" : "text-gray-500 dark:text-gray-400"} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isActive
                            ? "bg-teal-700/80 text-white"
                            : "bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Quick Token Gauge Card */}
          <div className="rounded-2xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-4 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <span>Token Balance</span>
              <Sparkles size={13} className="text-teal-600 dark:text-teal-400" />
            </div>
            <div className="text-lg font-bold text-gray-900 dark:text-white tabular-nums leading-none">
              {(quota.balance || 0).toLocaleString()}
            </div>
            <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${tokenPct}%` }}
              />
            </div>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-tight">
              Shared across Lyra AI Studio generation turns and live query syntheses.
            </p>
          </div>
        </nav>

        {/* Content Pane */}
        <main className="min-w-0 flex-1 space-y-5 overflow-y-auto pr-1">
          {/* TAB 1: MODEL SELECTION */}
          {activeTab === "models" && (
            <>
              <Section
                title="Model Selection per Mode"
                description="Select the default OpenAI models utilized by Lyra AI Studio when processing each conversational and generative mode. Changes take effect on subsequent turns."
                badge={<Badge tone="teal">Live Active</Badge>}
              >
                <div className="divide-y divide-gray-100 dark:divide-gray-700/60 rounded-xl border border-gray-200/80 dark:border-gray-700/80 overflow-hidden">
                  {LYRA_MODES.map((mode) => {
                    const selected = modelSettings[mode.id];
                    const options = LYRA_MODEL_OPTIONS[mode.id] || [];
                    const activeMeta = options.find((o) => o.value === selected);

                    return (
                      <div
                        key={mode.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/60 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-900 dark:text-white">{mode.label}</span>
                            <Badge tone="teal">{mode.id}</Badge>
                            {activeMeta?.speed && (
                              <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">
                                · {activeMeta.speed}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{mode.description}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={selected}
                            onChange={(e) => handleModelChange(mode.id, e.target.value)}
                            className="w-52 rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 px-3 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 transition-colors cursor-pointer"
                          >
                            {options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label} ({opt.tier})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>

              <Section
                title="Reasoning Engine & Strict Schemas"
                description="Structured JSON Outputs ensure generated dashboards, forms, and PDF reports strictly conform to validated Lyntell schemas."
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-gray-200/70 dark:border-gray-700/70 p-3.5 space-y-1 bg-gray-50/50 dark:bg-gray-900/30">
                    <div className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                      <Zap size={14} className="text-amber-500" />
                      Dynamic Schema Validation
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                      AI Studio turns employ strict JSON Schema envelopes (<code className="text-teal-600 dark:text-teal-400">lyntell_studio_envelope</code>) guaranteeing type safety.
                    </p>
                  </div>

                  <div className="rounded-xl border border-gray-200/70 dark:border-gray-700/70 p-3.5 space-y-1 bg-gray-50/50 dark:bg-gray-900/30">
                    <div className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                      <Database size={14} className="text-teal-500" />
                      Tenant Schema Isolation
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                      Every prompt and autonomous DB query resolves directly inside your organization&apos;s isolated PostgreSQL schema.
                    </p>
                  </div>

                  <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/80 p-3.5 space-y-1 bg-teal-50/40 dark:bg-teal-950/20">
                    <div className="font-bold text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                      <ImageIcon size={14} className="text-teal-600 dark:text-teal-400" />
                      Image Quota Policy
                    </div>
                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                      Strictly restricted to <strong>1 image generation per day</strong> per user to conserve GPU credits and prevent quota exhaustion.
                    </p>
                  </div>
                </div>
              </Section>
            </>
          )}

          {/* TAB: MCP CONNECTIONS */}
          {activeTab === "mcp" && (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-xs">
              <MCPConnections />
            </div>
          )}

          {/* TAB 2: GENERAL GENERATION PREFERENCES */}
          {activeTab === "general" && (
            <Section
              title="Generation & Sandbox Preferences"
              description="Customize execution behaviors, interactive artifact sandboxing, and telemetry for your workspace."
            >
              <div className="divide-y divide-gray-100 dark:divide-gray-700/60 rounded-xl border border-gray-200/80 dark:border-gray-700/80 overflow-hidden">
                {[
                  {
                    key: "autoSave",
                    label: "Auto-save Conversations",
                    hint: "Persist prompt turns, active artifacts, and version snapshots automatically to PostgreSQL",
                  },
                  {
                    key: "streaming",
                    label: "Real-time SSE Streaming",
                    hint: "Stream natural language reasoning and tool execution stages smoothly via Server-Sent Events",
                  },
                  {
                    key: "strictJson",
                    label: "Strict Structured Output Envelopes",
                    hint: "Require models to output typed artifacts adhering to the Lyntell Widget specification",
                  },
                  {
                    key: "enableSandbox",
                    label: "React Custom App Sandbox",
                    hint: "Allow execution of interactive custom React calculators in an isolated frontend container",
                  },
                  {
                    key: "telemetry",
                    label: "Usage Analytics & Performance Metrics",
                    hint: "Record turn latencies, token consumption, and tool outcomes in audit tables",
                  },
                  {
                    key: "betaFeatures",
                    label: "Experimental Preview Models",
                    hint: "Unlock preview reasoning models (e.g. o3-mini) when available in the catalog",
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 p-4 bg-white dark:bg-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/60 transition-colors"
                  >
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">{item.label}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{item.hint}</p>
                    </div>
                    <Toggle
                      label={item.label}
                      checked={Boolean(generalSettings[item.key])}
                      onChange={(v) => handleGeneralChange(item.key, v)}
                    />
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* TAB 3: QUOTA & ENTITLEMENT */}
          {activeTab === "quota" && (
            <div className="space-y-4">
              <Section
                title="Organization Entitlement & Token Metering"
                description="Live usage overview for your organization. AI tokens meter conversational reasoning, document OCR, and generative UI rendering."
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-900/40 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total Allowance</span>
                    <div className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
                      {(quota.allowance || 0).toLocaleString()}
                    </div>
                    <span className="text-[10px] text-gray-400">Allocated tokens</span>
                  </div>

                  <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-900/40 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Tokens Remaining</span>
                    <div className="text-xl font-bold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
                      {(quota.balance || 0).toLocaleString()}
                    </div>
                    <span className="text-[10px] text-teal-600/80 dark:text-teal-400/80 font-semibold">{tokenPct}% remaining</span>
                  </div>

                  <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-gray-50/60 dark:bg-gray-900/40 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Generated Assets</span>
                    <div className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
                      {usageData?.stats?.artifactCount ?? 0}
                    </div>
                    <span className="text-[10px] text-gray-400">
                      {usageData?.stats?.publishedCount ?? 0} published to ERP
                    </span>
                  </div>
                </div>
              </Section>

              <Section
                title="Branding & Corporate Identity"
                description="Visual assets embedded automatically into generated PDF quotations, executive invoices, and reports."
              >
                <div className="flex items-center gap-4 rounded-xl border border-gray-200/80 dark:border-gray-700/80 p-4 bg-white dark:bg-gray-800">
                  {usageData?.orgBranding?.logoUrl ? (
                    <img
                      src={usageData.orgBranding.logoUrl}
                      alt="Logo"
                      className="h-12 w-12 rounded-xl object-contain border border-gray-200 dark:border-gray-700 p-1 bg-white"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-300 font-bold flex items-center justify-center border border-teal-200 dark:border-teal-800">
                      ERP
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                      {usageData?.orgBranding?.name || "Lyntell ERP Organization"}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Currency: {usageData?.orgBranding?.baseCurrency || "INR"} · Tax ID: {usageData?.orgBranding?.taxId || "GST/Tax Registered"}
                    </p>
                  </div>
                </div>
              </Section>
            </div>
          )}

          {/* TAB 4: AUDIT LOG */}
          {activeTab === "audit" && (
            <Section
              title="Audit & Compliance Log"
              description="Chronological record of model changes, settings modifications, and autonomous ERP tool queries."
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="Filter by action, target, actor, or detail…"
                      className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 pl-9 pr-3 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 transition-colors"
                    />
                  </div>
                  {localAuditEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocalAuditEvents([]);
                        try {
                          localStorage.removeItem(STORAGE_KEY_AUDIT);
                        } catch (_e) {
                          // ignore
                        }
                      }}
                      className="rounded-xl border border-gray-300 dark:border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                    >
                      Clear local
                    </button>
                  )}
                </div>

                {combinedAuditLogs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 dark:border-gray-700 py-10 text-center text-xs text-gray-400">
                    No matching audit events found.
                  </div>
                ) : (
                  <ol className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200/80 dark:border-gray-700/80 overflow-hidden bg-white dark:bg-gray-800">
                    {combinedAuditLogs.slice(0, 30).map((e) => (
                      <li key={e.id} className="flex items-start gap-3 p-3 hover:bg-gray-50/50 dark:hover:bg-gray-800/60 transition-colors">
                        <div className="w-28 shrink-0 font-mono text-[10px] leading-5 text-gray-400">
                          {e.timestamp}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              tone={
                                e.action?.includes("MODEL")
                                  ? "amber"
                                  : e.action?.includes("RESET")
                                    ? "red"
                                    : e.action?.includes("CONFIRM")
                                      ? "green"
                                      : "teal"
                              }
                            >
                              {e.action}
                            </Badge>
                            <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">{e.target}</span>
                            <span className="text-[10px] text-gray-400">@{e.actor}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 truncate">{e.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </Section>
          )}
        </main>
      </div>
    </div>
  );
}
