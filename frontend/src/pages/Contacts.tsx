import { useState, useMemo, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { createContact, getContacts, getContactSyncStatus, getCrmDeals, syncContacts, type CrmDealDto } from "../lib/api";
import { FALLBACK_CRM_DEALS, STAGE_BADGE_STYLES, DEFAULT_CRM_STAGES } from "./CrmDeals";
import { Toast } from "../components/Toast";
import type { Contact } from "../types";

type ContactFormData = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  source: Contact["source"];
  notes: string;
};

const SOURCE_OPTIONS: Contact["source"][] = [
  "Website",
  "Referral",
  "Walk-in",
  "Phone Call",
  "Social Media",
];

const INITIAL_FORM: ContactFormData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  source: "Website",
  notes: "",
};

interface ToastState {
  message: string;
  type: "success" | "error";
}

// Sample data for demonstration
export const SAMPLE_CONTACTS: (Contact & { id: string; createdAt: string })[] = [

];

const sourceStyles: Record<string, string> = {
  Website: "bg-blue-50 text-blue-700 border-blue-100",
  Referral: "bg-violet-50 text-violet-700 border-violet-100",
  "Walk-in": "bg-emerald-50 text-emerald-700 border-emerald-100",
  "Phone Call": "bg-amber-50 text-amber-700 border-amber-100",
  "Social Media": "bg-sky-50 text-sky-700 border-sky-100",
};

function initials(first: string, last: string) {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function Contacts() {
  const [contacts, setContacts] = useState<(Contact & { id: string; createdAt: string })[]>(() => {
    try {
      const cached = localStorage.getItem("df_votel_contacts");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return SAMPLE_CONTACTS;
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState<ContactFormData>(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 50;
  const [deals, setDeals] = useState<CrmDealDto[]>(() => {
    try {
      const cached = localStorage.getItem("df_crm_deals_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return FALLBACK_CRM_DEALS;
  });

  useEffect(() => {
    getCrmDeals()
      .then((data) => {
        if (Array.isArray(data)) {
          setDeals(data);
        }
      })
      .catch(() => {
        // retain fallback
      });
  }, []);

  const loadContacts = useCallback(async () => {
    try {
      const data = await getContacts();
      if (Array.isArray(data)) {
        const mapped = data.map((c: any, idx) => ({
          id: String(c.id || `c-${idx}`),
          firstName: c.firstName || c.first_name || "Contact",
          lastName: c.lastName || c.last_name || "",
          email: c.email || "",
          phone: c.phone || "",
          source: (c.source as Contact["source"]) || "Phone Call",
          notes: c.notes || "",
          createdAt: c.createdAt || c.created_at || new Date().toISOString(),
          tags: Array.isArray(c.tags) ? c.tags : [],
        }));
        setContacts(mapped);
        try {
          localStorage.setItem("df_votel_contacts", JSON.stringify(mapped.slice(0, 100)));
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.error("Failed to load contacts:", err);
    }
  }, []);

  const handleSyncCrm = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await syncContacts(false);
      // Poll until background incremental sync completes
      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise((r) => setTimeout(r, 1500));
        const status = await getContactSyncStatus();
        if (!status.inProgress) {
          await loadContacts();
          if (status.lastError) {
            setToast({ message: `Sync finished with warning: ${status.lastError}`, type: "error" });
          } else {
            setToast({
              message:
                status.lastSyncedCount > 0
                  ? `Synced ${status.lastSyncedCount} updated contacts from CRM!`
                  : "Contacts are already up to date!",
              type: "success",
            });
          }
          return;
        }
      }
      await loadContacts();
      setToast({ message: "Sync is still running in the background.", type: "success" });
    } catch (err) {
      console.error("Failed to sync contacts:", err);
      setToast({ message: "Failed to sync contacts from CRM. Please check connection.", type: "error" });
    } finally {
      setIsRefreshing(false);
    }
  }, [loadContacts]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const filteredContacts = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));
  const paginatedContacts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredContacts.slice(start, start + PAGE_SIZE);
  }, [filteredContacts, currentPage]);

  const dealsByContactKey = useMemo(() => {
    const byId = new Map<string, CrmDealDto[]>();
    const byEmail = new Map<string, CrmDealDto[]>();
    const byName = new Map<string, CrmDealDto[]>();
    for (const d of deals) {
      if (d.contactId) {
        const k = String(d.contactId);
        byId.set(k, [...(byId.get(k) || []), d]);
      }
      if (d.contactEmail) {
        const k = d.contactEmail.toLowerCase();
        byEmail.set(k, [...(byEmail.get(k) || []), d]);
      }
      if (d.contactName) {
        const k = d.contactName.toLowerCase();
        byName.set(k, [...(byName.get(k) || []), d]);
      }
    }
    return { byId, byEmail, byName };
  }, [deals]);

  function openModal() {
    setForm(INITIAL_FORM);
    setFieldError(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setFieldError(null);
  }

  function handleChange(
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldError) setFieldError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldError(null);

    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.phone.trim()) {
      setFieldError("Please fill in all required fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createContact({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        source: form.source,
        notes: form.notes.trim() || undefined,
      });

      // Optimistically add to local table (fallback if API doesn't return a full object)
      const newContact = {
        id: (created as any)?.id || `votel-${Date.now()}`,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        source: form.source,
        notes: form.notes.trim() || undefined,
        createdAt: new Date().toISOString(),
        ...((typeof created === "object" && created !== null) ? created : {}),
      };

      setContacts((prev) => {
        const updated = [newContact as (typeof SAMPLE_CONTACTS)[number], ...prev];
        try {
          localStorage.setItem("df_votel_contacts", JSON.stringify(updated.slice(0, 100)));
        } catch {
          // ignore
        }
        return updated;
      });

      setToast({ message: "Contact created and synced to CRM successfully!", type: "success" });
      setForm(INITIAL_FORM);
      setIsModalOpen(false);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to create contact. Please try again.";
      setToast({ message, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                CRM Active
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Contacts &amp; Clients
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage clients, leads and contacts synced in real-time with CRM
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSyncCrm()}
              disabled={isRefreshing}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              title="Sync contacts from CRM"
            >
              <svg
                className={`w-4 h-4 text-slate-600 ${isRefreshing ? "animate-spin" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>{isRefreshing ? "Syncing..." : "Sync CRM"}</span>
            </button>
            <button
              onClick={openModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-900 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New Contact
            </button>
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Table Toolbar */}
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">All Contacts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {filteredContacts.length} of {contacts.length} contact{contacts.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                </svg>
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts..."
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    Name
                  </th>
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    Email
                  </th>
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    Phone
                  </th>
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    Source
                  </th>
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    CRM Deals &amp; Stage
                  </th>
                  <th className="text-left font-medium text-slate-500 text-xs uppercase tracking-wider px-6 py-3">
                    Added
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center">
                        <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-3">
                          <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                          </svg>
                        </div>
                        <p className="text-sm font-medium text-slate-900">No contacts found</p>
                        <p className="text-xs text-slate-500 mt-1">Try adjusting your search query.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedContacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-900 to-blue-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {initials(c.firstName, c.lastName)}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">
                              {c.firstName} {c.lastName}
                            </p>
                            {c.notes && (
                              <p className="text-xs text-slate-400 truncate max-w-[200px]">{c.notes}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-600">{c.email}</td>
                      <td className="px-6 py-4 text-slate-600 font-mono text-xs">{c.phone}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full border ${sourceStyles[c.source] ?? "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                        >
                          {c.source}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {(() => {
                          const fullName = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
                          const matchedMap = new Map<string, CrmDealDto>();
                          for (const d of dealsByContactKey.byId.get(String(c.id)) || []) matchedMap.set(d.id, d);
                          if (c.email) {
                            for (const d of dealsByContactKey.byEmail.get(c.email.toLowerCase()) || []) matchedMap.set(d.id, d);
                          }
                          if (fullName) {
                            for (const d of dealsByContactKey.byName.get(fullName) || []) matchedMap.set(d.id, d);
                          }
                          const linkedDeals = Array.from(matchedMap.values());
                          const totalVal = linkedDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);
                          const primaryDeal = linkedDeals[0];
                          const stageLabel = primaryDeal
                            ? DEFAULT_CRM_STAGES.find((s) => s.id === primaryDeal.stage)?.label || primaryDeal.stage
                            : null;

                          return linkedDeals.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                <Link
                                  to={`/crm?contactId=${encodeURIComponent(c.id)}`}
                                  className="text-xs font-semibold text-indigo-700 hover:underline"
                                >
                                  {linkedDeals.length} deal{linkedDeals.length > 1 ? "s" : ""} (${totalVal.toLocaleString()})
                                </Link>
                                {primaryDeal && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      STAGE_BADGE_STYLES[primaryDeal.stage]
                                    }`}
                                  >
                                    {stageLabel}
                                  </span>
                                )}
                              </div>
                              {primaryDeal?.votelStage && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  CRM: {primaryDeal.votelStage}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Link
                              to={`/crm?tab=relationships&contactId=${encodeURIComponent(c.id)}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                            >
                              + Link / Add Deal
                            </Link>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-slate-500 text-xs whitespace-nowrap">
                        {new Date(c.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredContacts.length)} of{" "}
                {filteredContacts.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                  Previous
                </button>
                <span className="font-medium text-slate-700">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-contact-title"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={closeModal}
          />

          {/* Dialog */}
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col animate-in">
            {/* Header */}
            <div className="flex items-start justify-between px-6 py-5 border-b border-slate-100">
              <div>
                <h2 id="new-contact-title" className="text-lg font-semibold text-slate-900">
                  New Contact
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Add a new contact and sync them to CRM
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSubmitting}
                className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg p-1.5 transition-colors disabled:opacity-50"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 overflow-y-auto">
              {fieldError && (
                <div className="mb-4 bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-2">
                  <svg className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm text-rose-700">{fieldError}</p>
                </div>
              )}

              <form id="contact-form" onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="firstName" className="block text-sm font-medium text-slate-700 mb-1.5">
                      First Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="firstName"
                      name="firstName"
                      type="text"
                      required
                      value={form.firstName}
                      onChange={handleChange}
                      placeholder="Jane"
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors"
                    />
                  </div>

                  <div>
                    <label htmlFor="lastName" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Last Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="lastName"
                      name="lastName"
                      type="text"
                      required
                      value={form.lastName}
                      onChange={handleChange}
                      placeholder="Smith"
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={handleChange}
                    placeholder="jane.smith@example.com"
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="source" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Source <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="source"
                    name="source"
                    required
                    value={form.source}
                    onChange={handleChange}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors bg-white"
                  >
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="notes" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Notes <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    value={form.notes}
                    onChange={handleChange}
                    placeholder="Any additional information about this contact..."
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-transparent transition-colors resize-none"
                  />
                </div>
              </form>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-500">
                Contact will be synced via your active integration
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="contact-form"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-900 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-900 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting && (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {isSubmitting ? "Creating..." : "Create Contact"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}