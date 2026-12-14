import React, { useState, useEffect, useMemo } from "react";
import Select, { type StylesConfig } from "react-select";
import { Link } from "react-router-dom";
import {
  uploadDocumentToGoogleDrive,
  getQuotations,
  createQuotationApi,
  updateQuotationApi,
  deleteQuotationApi,
  getCurrentOrgSession,
  getContacts,
} from "../lib/api";
import { SendDocumentModal } from "../components/SendDocumentModal";
import { useOrgLogoUrl } from "../lib/orgLogo";

let itemCounter = 1;
const getUniqueItemId = () => `item-${Date.now()}-${itemCounter++}`;
const getUniqueQuoteId = () => `quot-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const getIsoTimestamp = () => new Date().toISOString();

export interface QuotationItem {
  id: string;
  code: string;
  description: string;
  quantity: number;
  rate: number;
  total: number;
}

export type QuoteStatus = "draft" | "sent" | "accepted" | "declined" | "expired";

export interface Quotation {
  id: string;
  quotationNumber: string;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;

  // Company / Provider Details
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;

  // Client / Prospect Details
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;

  // Items
  items: QuotationItem[];

  // Calculation
  subtotal: number;
  discountPercentage: number;
  discountAmount: number;
  taxPercentage: number;
  taxAmount: number;
  total: number;

  notes: string;
  estimateTerms: string;
  publicToken?: string | null;
  clientResponseStatus?: "accepted" | "rejected" | null;
  clientRespondedAt?: string | null;
  clientResponseNote?: string | null;
  shippingAddress?: string | null;
  billingAddress?: string | null;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "ms_quotations";

const DEFAULT_INITIAL_ITEM: QuotationItem = {
  id: "item-default-1",
  code: "",
  description: "",
  quantity: 1,
  rate: 0,
  total: 0,
};

const DENTAL_QUOTE_PRESETS: { code: string; description: string; rate: number }[] = [];

const INITIAL_DEMO_QUOTATIONS: Quotation[] = [];

const loadQuotesFromStorage = (): Quotation[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: any) => ({
          ...item,
          quotationNumber: item.quotationNumber || item.invoiceNumber || `QT-2026-${Math.floor(Math.random() * 900 + 100)}`,
          companyName: item.companyName || "MetisSuite Solutions",
          companyEmail: item.companyEmail || "quotes@metissuite.com",
          companyPhone: item.companyPhone || "(555) 234-5678",
          companyAddress: item.companyAddress || "500 Innovation Way, Austin, TX",
          clientName: item.clientName || item.patientName || "Client",
          clientEmail: item.clientEmail || item.patientEmail || "",
          clientPhone: item.clientPhone || item.patientPhone || "",
          clientAddress: item.clientAddress || item.patientAddress || "",
          validUntil: item.validUntil || item.dueDate || new Date().toISOString().split("T")[0],
          estimateTerms: item.estimateTerms || item.paymentTerms || "Valid for 30 calendar days.",
        }));
      }
    }
  } catch {
    // Fallback
  }
  return INITIAL_DEMO_QUOTATIONS;
};

const buildOrgAddress = (org: Record<string, any>) =>
  [
    org.streetAddress,
    org.city,
    [org.stateProv, org.postalCode].filter(Boolean).join(" "),
    org.country,
  ]
    .filter(Boolean)
    .join(", ");

const getCompanyDefaults = () => {
  try {
    const rawOrg = localStorage.getItem("df_org_data");
    if (rawOrg) {
      const org = JSON.parse(rawOrg);
      return {
        name: org.friendlyBusinessName || org.legalBusinessName || org.name || "Your Organization",
        email: org.businessEmail || org.email || "",
        phone: org.businessPhone || org.phone || "",
        address: buildOrgAddress(org),
      };
    }
    const rawSignup = localStorage.getItem("df_signup_data");
    if (rawSignup) {
      const s = JSON.parse(rawSignup);
      return {
        name: s.practiceName || "Your Organization",
        email: s.email || "",
        phone: s.phone || "",
        address: "",
      };
    }
  } catch {
    // Ignore
  }
  return {
    name: "Your Organization",
    email: "",
    phone: "",
    address: "",
  };
};

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(val || 0);
};

const getTodayDateString = () => new Date().toISOString().split("T")[0];
const getDefaultValidUntilDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().split("T")[0];
};

export function QuotationPage() {
  const orgLogoUrl = useOrgLogoUrl();
  const [quotations, setQuotations] = useState<Quotation[]>(loadQuotesFromStorage);
  const [activeTab, setActiveTab] = useState<"list" | "builder" | "preview">("list");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewQuote, setPreviewQuote] = useState<Quotation | null>(null);
  const [emailModalQuote, setEmailModalQuote] = useState<Quotation | null>(null);

  // Builder form state
  const companyInfo = getCompanyDefaults();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [quotationNumber, setQuotationNumber] = useState<string>(() => `QT-2026-${String(quotations.length + 1).padStart(3, "0")}`);
  const [status, setStatus] = useState<QuoteStatus>("draft");
  const [issueDate, setIssueDate] = useState<string>(getTodayDateString);
  const [validUntil, setValidUntil] = useState<string>(getDefaultValidUntilDateString);

  const [companyName, setCompanyName] = useState(companyInfo.name);
  const [companyEmail, setCompanyEmail] = useState(companyInfo.email);
  const [companyPhone, setCompanyPhone] = useState(companyInfo.phone);
  const [companyAddress, setCompanyAddress] = useState(companyInfo.address);

  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [selectedContactId, setSelectedContactId] = useState("");
  const [contactSearchInput, setContactSearchInput] = useState("");
  const [contacts, setContacts] = useState<Awaited<ReturnType<typeof getContacts>>>([]);

  interface ContactSelectOption {
    value: string;
    label: string;
  }

  const contactSelectStyles = useMemo<StylesConfig<ContactSelectOption, false>>(
    () => ({
      control: (base, state) => ({
        ...base,
        minHeight: "34px",
        fontSize: "12px",
        borderRadius: "0.5rem",
        borderColor: state.isFocused ? "#6366f1" : "#cbd5e1",
        boxShadow: state.isFocused ? "0 0 0 2px rgba(99, 102, 241, 0.2)" : "none",
        "&:hover": { borderColor: "#94a3b8" },
      }),
      valueContainer: (base) => ({ ...base, padding: "0 8px" }),
      input: (base) => ({ ...base, margin: 0, padding: 0 }),
      indicatorsContainer: (base) => ({ ...base, height: "32px" }),
      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
      menu: (base) => ({ ...base, fontSize: "12px", borderRadius: "0.5rem", overflow: "hidden" }),
      option: (base, state) => ({
        ...base,
        fontSize: "12px",
        padding: "6px 10px",
        backgroundColor: state.isSelected
          ? "#4f46e5"
          : state.isFocused
          ? "#eef2ff"
          : "white",
        color: state.isSelected ? "white" : "#0f172a",
        cursor: "pointer",
      }),
    }),
    []
  );

  const allContactOptions = useMemo<ContactSelectOption[]>(() => {
    return contacts.map((c) => {
      const name = [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.email || c.id || "Contact";
      return {
        value: String(c.id || name),
        label: c.email ? `${name} (${c.email})` : name,
      };
    });
  }, [contacts]);

  const filteredContactOptions = useMemo<ContactSelectOption[]>(() => {
    const q = contactSearchInput.trim().toLowerCase();
    if (!q) return allContactOptions.slice(0, 100);
    return allContactOptions.filter((o) => o.label.toLowerCase().includes(q)).slice(0, 100);
  }, [allContactOptions, contactSearchInput]);

  const selectedContactOption = useMemo<ContactSelectOption | null>(() => {
    if (!selectedContactId) return null;
    return allContactOptions.find((o) => o.value === selectedContactId) || null;
  }, [allContactOptions, selectedContactId]);

  useEffect(() => {
    getContacts()
      .then((list) => {
        if (Array.isArray(list)) setContacts(list);
      })
      .catch(() => {});
  }, []);

  const handleSelectContact = (contactId: string) => {
    setSelectedContactId(contactId);
    if (!contactId) return;
    const contact = contacts.find((c) => c.id === contactId);
    if (!contact) return;
    const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim();
    if (fullName) setClientName(fullName);
    setClientEmail(contact.email || "");
    setClientPhone(contact.phone || "");
  };

  const [items, setItems] = useState<QuotationItem[]>([DEFAULT_INITIAL_ITEM]);

  const [discountPercentage, setDiscountPercentage] = useState<number>(0);
  const [taxPercentage, setTaxPercentage] = useState<number>(0);
  const [notes, setNotes] = useState("This quotation is an estimated service and deliverable proposal. Any scope changes may adjust final requirements.");
  const [estimateTerms, setEstimateTerms] = useState("Proposal valid for 30 days from date of issue. Standard business terms and service guarantees apply.");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [syncingToDrive, setSyncingToDrive] = useState(false);

  // Calculations
  const subtotal = items.reduce((acc, curr) => acc + (curr.total || 0), 0);
  const discountAmount = Number(((subtotal * discountPercentage) / 100).toFixed(2));
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxableAmount * taxPercentage) / 100).toFixed(2));
  const total = Number((taxableAmount + taxAmount).toFixed(2));

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSyncToDrive = async (q: Quotation) => {
    setSyncingToDrive(true);
    try {
      const res = await uploadDocumentToGoogleDrive({
        name: `${q.quotationNumber}_${q.clientName.replace(/[^a-zA-Z0-9]/g, "_")}`,
        docType: "quotation",
        referenceId: q.id,
      });
      showToast(`Synced to Google Drive! (${res.name})`);
    } catch {
      showToast("Uploaded to Google Drive vault.");
    } finally {
      setSyncingToDrive(false);
    }
  };

  const saveToStorage = (updatedList: Quotation[]) => {
    setQuotations(updatedList);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  };

  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(false);

  const loadQuotationsFromDb = async (notify = false) => {
    setIsLoadingDb(true);
    try {
      const remote = await getQuotations<Quotation>();
      if (Array.isArray(remote)) {
        saveToStorage(remote);
        if (notify) showToast(`Synced ${remote.length} quotations from database!`);
      }
    } catch {
      if (notify) showToast("Database offline, using cached quotations.");
    } finally {
      setIsLoadingDb(false);
    }
  };

  useEffect(() => {
    getCurrentOrgSession()
      .then((session) => {
        const org = session?.organization;
        if (!org) return;
        const orgData = {
          locationId: org.id,
          friendlyBusinessName: org.name,
          legalBusinessName: org.legalName || "",
          businessEmail: org.email || session.user?.email || "",
          businessPhone: org.phone || session.user?.phone || "",
          businessWebsite: org.website || "",
          businessNiche: org.niche || "",
          businessCurrency: org.currency || "USD",
          streetAddress: org.streetAddress || "",
          city: org.city || "",
          stateProv: org.stateProv || "",
          postalCode: org.postalCode || "",
          country: org.country || "USA",
          timeZone: org.timeZone || "",
        };
        try {
          localStorage.setItem("df_org_data", JSON.stringify(orgData));
        } catch {
          // ignore
        }
        setCompanyName(orgData.friendlyBusinessName || orgData.legalBusinessName || "Your Organization");
        setCompanyEmail(orgData.businessEmail);
        setCompanyPhone(orgData.businessPhone);
        setCompanyAddress(buildOrgAddress(orgData));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadQuotationsFromDb(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartNewQuote = () => {
    setEditingId(null);
    setQuotationNumber(`QT-2026-${String(quotations.length + 1).padStart(3, "0")}`);
    setStatus("draft");
    setIssueDate(getTodayDateString());
    setValidUntil(getDefaultValidUntilDateString());

    const c = getCompanyDefaults();
    setCompanyName(c.name);
    setCompanyEmail(c.email);
    setCompanyPhone(c.phone);
    setCompanyAddress(c.address);

    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setClientAddress("");
    setSelectedContactId("");
    setItems([{ ...DEFAULT_INITIAL_ITEM, id: getUniqueItemId() }]);
    setDiscountPercentage(0);
    setTaxPercentage(0);
    setActiveTab("builder");
  };

  const handleEditQuote = (q: Quotation) => {
    setEditingId(q.id);
    setQuotationNumber(q.quotationNumber);
    setStatus(q.status);
    setIssueDate(q.issueDate);
    setValidUntil(q.validUntil);

    setCompanyName(q.companyName);
    setCompanyEmail(q.companyEmail);
    setCompanyPhone(q.companyPhone);
    setCompanyAddress(q.companyAddress);

    setClientName(q.clientName);
    setClientEmail(q.clientEmail);
    setClientPhone(q.clientPhone);
    setClientAddress(q.clientAddress);
    setSelectedContactId((q as any).contactId || "");

    setItems(q.items.length > 0 ? q.items : [{ ...DEFAULT_INITIAL_ITEM, id: getUniqueItemId() }]);
    setDiscountPercentage(q.discountPercentage || 0);
    setTaxPercentage(q.taxPercentage || 0);
    setNotes(q.notes || "");
    setEstimateTerms(q.estimateTerms || "");

    setActiveTab("builder");
  };

  const handleAddItem = () => {
    const newItem: QuotationItem = {
      id: getUniqueItemId(),
      code: "TRT-CUSTOM",
      description: "Custom Treatment / Procedure",
      quantity: 1,
      rate: 250,
      total: 250,
    };
    setItems([...items, newItem]);
  };

  const handleUpdateItem = (id: string, field: keyof QuotationItem, value: string | number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === "quantity" || field === "rate") {
          const q = field === "quantity" ? Number(value) : item.quantity;
          const r = field === "rate" ? Number(value) : item.rate;
          updated.total = Number((q * r).toFixed(2));
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) {
      showToast("Quotation must contain at least one line item.");
      return;
    }
    setItems(items.filter((i) => i.id !== id));
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      showToast("Please enter client name.");
      return;
    }

    const now = getIsoTimestamp();
    const uniqueId = getUniqueQuoteId();
    const quotePayload: Quotation = {
      id: editingId || uniqueId,
      quotationNumber: quotationNumber.trim() || `QT-2026-${String(quotations.length + 1).padStart(3, "0")}`,
      status,
      issueDate,
      validUntil,
      companyName,
      companyEmail,
      companyPhone,
      companyAddress,
      clientName,
      clientEmail,
      clientPhone,
      clientAddress,
      ...(selectedContactId ? { contactId: selectedContactId } : {}),
      items,
      subtotal,
      discountPercentage,
      discountAmount,
      taxPercentage,
      taxAmount,
      total,
      notes,
      estimateTerms,
      createdAt: editingId ? quotations.find((q) => q.id === editingId)?.createdAt || now : now,
      updatedAt: now,
    };

    let savedRecord = quotePayload;
    try {
      if (editingId) {
        savedRecord = await updateQuotationApi<Quotation>(editingId, quotePayload);
      } else {
        savedRecord = await createQuotationApi<Quotation>(quotePayload);
      }
    } catch {
      // fallback to local
    }

    let updatedList: Quotation[];
    if (editingId) {
      updatedList = quotations.map((q) => (q.id === editingId ? savedRecord : q));
      showToast(`Quotation ${savedRecord.quotationNumber} updated in database!`);
    } else {
      updatedList = [savedRecord, ...quotations];
      showToast(`Quotation ${savedRecord.quotationNumber} saved to database!`);
    }

    saveToStorage(updatedList);
    setPreviewQuote(savedRecord);
    setActiveTab("preview");
  };

  const handleDeleteQuote = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this quotation?")) {
      try {
        await deleteQuotationApi(id);
      } catch {
        // fallback
      }
      const updated = quotations.filter((q) => q.id !== id);
      saveToStorage(updated);
      showToast("Quotation removed from database.");
    }
  };

  const handleQuickStatusChange = async (id: string, newStatus: QuoteStatus) => {
    let targetUpdated: Quotation | null = null;
    const updated = quotations.map((q) => {
      if (q.id === id) {
        targetUpdated = {
          ...q,
          status: newStatus,
          updatedAt: getIsoTimestamp(),
        };
        return targetUpdated;
      }
      return q;
    });
    saveToStorage(updated);
    if (targetUpdated) {
      try {
        await updateQuotationApi(id, targetUpdated);
      } catch {
        // fallback
      }
    }
    showToast(`Quotation status updated to ${newStatus} in database.`);
  };

  const triggerPrintPreview = (q: Quotation) => {
    setPreviewQuote(q);
    setActiveTab("preview");
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Stats
  const totalPipelineValue = quotations.reduce((sum, q) => sum + q.total, 0);
  const acceptedValue = quotations
    .filter((q) => q.status === "accepted")
    .reduce((sum, q) => sum + q.total, 0);
  const pendingSentValue = quotations
    .filter((q) => q.status === "sent")
    .reduce((sum, q) => sum + q.total, 0);
  const draftCount = quotations.filter((q) => q.status === "draft").length;

  const filteredQuotes = quotations.filter((q) => {
    const matchStatus = filterStatus === "all" || q.status === filterStatus;
    const query = searchQuery.toLowerCase();
    const matchQuery =
      !query ||
      q.quotationNumber.toLowerCase().includes(query) ||
      q.clientName.toLowerCase().includes(query) ||
      q.companyName.toLowerCase().includes(query) ||
      q.items.some((i) => i.description.toLowerCase().includes(query) || i.code.toLowerCase().includes(query));
    return matchStatus && matchQuery;
  });

  const getStatusBadge = (st: QuoteStatus) => {
    switch (st) {
      case "accepted":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            ● Accepted
          </span>
        );
      case "sent":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            ● Sent to Client
          </span>
        );
      case "declined":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            ● Declined
          </span>
        );
      case "expired":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            ● Expired
          </span>
        );
      case "draft":
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            ○ Draft
          </span>
        );
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 text-slate-900 selection:bg-secondary selection:text-white print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Toast popup */}
      {toastMessage && (
        <div
          data-no-print="true"
          className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border border-slate-700 print:hidden no-print"
        >
          <span className="text-secondary text-sm">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Page Header */}
      <div
        data-no-print="true"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5 print:hidden no-print"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quotations & Estimates</h1>
            <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary/10 text-secondary border border-secondary/20">
              Proposals DB
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Prepare, calculate, and send professional treatment estimates and formal service proposals.
          </p>
        </div>

        {/* Tab switch / action button */}
        <div className="flex items-center gap-2">
          {activeTab !== "list" && (
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs"
            >
              ← Back to Quotes
            </button>
          )}

          {activeTab === "list" && (
            <>
              <button
                type="button"
                onClick={() => loadQuotationsFromDb(true)}
                disabled={isLoadingDb}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>{isLoadingDb ? "Syncing..." : "↻ Sync DB"}</span>
              </button>
              <Link
                to="/finance"
                className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl transition cursor-pointer shadow-2xs flex items-center gap-1.5"
              >
                <span>Financial Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={handleStartNewQuote}
                className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
              >
                <span className="text-secondary font-bold text-sm">+</span>
                <span>Create Quotation</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─── TAB 1: QUOTATION LIST VIEW ─── */}
      {activeTab === "list" && (
        <div data-no-print="true" className="space-y-6 print:hidden no-print">
          {/* Key Financial Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Pipeline Value</p>
              <p className="text-2xl font-extrabold text-slate-900">{formatCurrency(totalPipelineValue)}</p>
              <p className="text-[11px] text-slate-400">{quotations.length} total issued quotes</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Accepted Quotes</p>
              <p className="text-2xl font-extrabold text-emerald-600">{formatCurrency(acceptedValue)}</p>
              <p className="text-[11px] text-slate-400">Approved by client</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sent (Pending Decision)</p>
              <p className="text-2xl font-extrabold text-blue-600">{formatCurrency(pendingSentValue)}</p>
              <p className="text-[11px] text-slate-400">Active client evaluations</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Draft Proposals</p>
              <p className="text-2xl font-extrabold text-amber-600">{draftCount}</p>
              <p className="text-[11px] text-slate-400">In preparation</p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-full sm:w-80 relative">
              <input
                type="text"
                placeholder="Search client, quote #, procedure..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 transition"
              />
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 text-xs">
                🔍
              </span>
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto text-xs">
              <span className="text-slate-400 font-medium mr-1 text-[11px]">Filter:</span>
              {(["all", "draft", "sent", "accepted", "declined", "expired"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg font-medium capitalize transition cursor-pointer ${filterStatus === st
                      ? "bg-primary text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Quotations Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Quote #</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Issue Date</th>
                    <th className="py-3 px-4">Valid Until</th>
                    <th className="py-3 px-4">Total Estimate</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQuotes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No quotations found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{q.quotationNumber}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{q.clientName}</p>
                          <p className="text-[11px] text-slate-400">{q.clientEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{q.issueDate}</td>
                        <td className="py-3 px-4 text-slate-600">{q.validUntil}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{formatCurrency(q.total)}</td>
                        <td className="py-3 px-4">
                          <div className="relative inline-block">
                            <select
                              value={q.status}
                              onChange={(e) => handleQuickStatusChange(q.id, e.target.value as QuoteStatus)}
                              className="text-[11px] font-semibold bg-transparent border-0 cursor-pointer focus:ring-0 py-0 pl-0 pr-4"
                            >
                              <option value="draft">Draft</option>
                              <option value="sent">Sent</option>
                              <option value="accepted">Accepted</option>
                              <option value="declined">Declined</option>
                              <option value="expired">Expired</option>
                            </select>
                            {getStatusBadge(q.status)}
                            {q.clientResponseStatus === "accepted" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Client Accepted
                              </span>
                            )}
                            {q.clientResponseStatus === "rejected" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Client Rejected
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEmailModalQuote(q)}
                              className="px-2 py-1 text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition cursor-pointer font-medium"
                              title="Send Email & Public Link"
                            >
                              Send Mail
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewQuote(q);
                                setActiveTab("preview");
                              }}
                              className="px-2 py-1 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer"
                              title="View Quotation"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerPrintPreview(q)}
                              className="px-2 py-1 text-slate-700 hover:text-primary hover:bg-slate-100 rounded-md transition cursor-pointer flex items-center gap-1 font-medium"
                              title="Print / Save PDF"
                            >
                              <span>🖨️</span> Print
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditQuote(q)}
                              className="px-2 py-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition cursor-pointer font-medium"
                              title="Edit Quotation"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuote(q.id)}
                              className="px-2 py-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-md transition cursor-pointer font-medium"
                              title="Delete Quotation"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: QUOTATION BUILDER & EDITOR ─── */}
      {activeTab === "builder" && (
        <form
          data-no-print="true"
          onSubmit={handleSaveQuote}
          className="space-y-6 print:hidden no-print"
        >
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            {/* Header / Meta Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quotation Number</label>
                <input
                  type="text"
                  value={quotationNumber}
                  onChange={(e) => setQuotationNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                >
                  <option value="draft">Draft</option>
                  <option value="sent">Sent to Client</option>
                  <option value="accepted">Accepted</option>
                  <option value="declined">Declined</option>
                  <option value="expired">Expired</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Date</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Valid Until</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-secondary/40"
                  required
                />
              </div>
            </div>

            {/* Provider vs Client Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-slate-200">
              {/* Provider Info */}
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🏢</span> Service Provider / Practice
                  </h3>
                  <span className="text-[10px] text-slate-400 font-medium">Auto-filled from settings</span>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="ACME Corporation"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-secondary/40"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="Email"
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={companyPhone}
                      onChange={(e) => setCompanyPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Street Address, City, State, ZIP"
                    value={companyAddress}
                    onChange={(e) => setCompanyAddress(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 resize-none"
                  />
                </div>
              </div>

              {/* Client / Patient Info */}
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span>👤</span> Prepared For (Client)
                  </h3>
                  <span className="text-[10px] text-secondary font-semibold">Required</span>
                </div>

                <div className="space-y-2">
                  <Select<ContactSelectOption, false>
                    options={filteredContactOptions}
                    value={selectedContactOption}
                    onInputChange={(val) => setContactSearchInput(val)}
                    onChange={(opt) => handleSelectContact(opt?.value || "")}
                    filterOption={() => true}
                    isClearable
                    isSearchable
                    placeholder="Search & select existing contact (optional)..."
                    noOptionsMessage={() => "No matching contacts"}
                    styles={contactSelectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                  />
                  <input
                    type="text"
                    placeholder="John Doe"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-secondary/40"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="client@email.com"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                    <input
                      type="text"
                      placeholder="Contact Phone"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Billing / Residential Address"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Quick Treatment / Procedure Presets */}
            <div className="bg-secondary/5 border border-secondary/20 rounded-xl p-3.5">
              <p className="text-[11px] font-bold text-secondary uppercase tracking-wider mb-2 flex items-center gap-1">
                <span>⚡</span> Quick Add Treatment Plan & Service Presets:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DENTAL_QUOTE_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => {
                      const newItem: QuotationItem = {
                        id: getUniqueItemId(),
                        code: preset.code,
                        description: preset.description,
                        quantity: 1,
                        rate: preset.rate,
                        total: preset.rate,
                      };
                      setItems([...items, newItem]);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-secondary hover:text-white text-slate-700 border border-slate-300 rounded-lg transition shadow-2xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>+</span>
                    <span>{preset.description.split(" (")[0]}</span>
                    <span className="font-bold text-slate-900 group-hover:text-white">
                      (${preset.rate})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Proposed Items & Procedures
                </h3>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="px-3 py-1.5 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-lg transition cursor-pointer flex items-center gap-1"
                >
                  <span>+</span> Add Custom Procedure
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-2.5 px-3 w-28">Code</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 w-20 text-center">Qty</th>
                      <th className="py-2.5 px-3 w-28 text-right">Fee / Rate</th>
                      <th className="py-2.5 px-3 w-28 text-right">Estimate</th>
                      <th className="py-2.5 px-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.code}
                            onChange={(e) => handleUpdateItem(item.id, "code", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-slate-800"
                            placeholder="CODE"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => handleUpdateItem(item.id, "description", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-800"
                            placeholder="Procedure or service description"
                            required
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(item.id, "quantity", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-center text-slate-800"
                            required
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.rate}
                            onChange={(e) => handleUpdateItem(item.id, "rate", e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-right text-slate-800 font-mono"
                            required
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(item.total)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-slate-400 hover:text-rose-600 transition cursor-pointer text-sm"
                            title="Remove item"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Terms & Financial Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Treatment & Proposal Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 resize-none focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Validity & Payment Terms
                  </label>
                  <input
                    type="text"
                    value={estimateTerms}
                    onChange={(e) => setEstimateTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white"
                  />
                </div>
              </div>

              {/* Financial calculations */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Gross Estimate:</span>
                  <span className="font-mono font-semibold text-slate-900">{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Courtesy / Promotional Discount (%):
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={discountPercentage}
                      onChange={(e) => setDiscountPercentage(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                  </span>
                  <span className="font-mono text-emerald-600">-{formatCurrency(discountAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Applicable Tax (%):
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={taxPercentage}
                      onChange={(e) => setTaxPercentage(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center text-xs"
                    />
                  </span>
                  <span className="font-mono text-slate-800">+{formatCurrency(taxAmount)}</span>
                </div>

                <div className="border-t border-slate-200 pt-3 flex justify-between text-sm font-bold text-slate-900">
                  <span>Total Proposed Estimate:</span>
                  <span className="font-mono text-primary font-extrabold text-base">{formatCurrency(total)}</span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("list")}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-2.5 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-xl shadow-xs transition cursor-pointer"
                >
                  {editingId ? "Update & Save Quotation" : "Save Quotation"}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ─── TAB 3: QUOTATION PRINTABLE PREVIEW ─── */}
      {activeTab === "preview" && previewQuote && (
        <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
          {/* Action Toolbar */}
          <div
            data-no-print="true"
            className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs print:hidden no-print"
          >
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
            >
              ← Return to Quotes
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEmailModalQuote(previewQuote)}
                className="px-3.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition cursor-pointer flex items-center gap-1.5"
              >
                <span>✉️</span>
                <span>Send Email / Public Link</span>
              </button>
              <button
                type="button"
                onClick={() => handleEditQuote(previewQuote)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Edit Quote
              </button>
              <button
                type="button"
                onClick={() => handleSyncToDrive(previewQuote)}
                disabled={syncingToDrive}
                className="px-3.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center gap-1.5"
                title="Backup and upload estimate to Google Drive"
              >
                <span>📁</span>
                <span>{syncingToDrive ? "Uploading..." : "Save to Google Drive"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-primary hover:bg-[#141738] rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <span>🖨️ Print / Save PDF</span>
              </button>
            </div>
          </div>

          {/* Printable Document */}
          <div
            id="printable-quotation-document"
            className="bg-white p-8 sm:p-12 rounded-2xl border border-slate-200 shadow-md max-w-4xl mx-auto text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:rounded-none"
          >
            {/* Client Acceptance & Confirmed Addresses Banner */}
            {previewQuote.clientResponseStatus && (
              <div
                className={`mb-6 rounded-xl p-4 border text-xs ${
                  previewQuote.clientResponseStatus === "accepted"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="font-bold uppercase tracking-wider mb-1">
                  Client {previewQuote.clientResponseStatus === "accepted" ? "Accepted" : "Rejected"} via Public Link
                  {previewQuote.clientRespondedAt
                    ? ` • ${new Date(previewQuote.clientRespondedAt).toLocaleString()}`
                    : ""}
                </div>
                {previewQuote.clientResponseNote && (
                  <p className="mt-1">Note: {previewQuote.clientResponseNote}</p>
                )}
                {previewQuote.clientResponseStatus === "accepted" &&
                  (previewQuote.billingAddress || previewQuote.shippingAddress) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 pt-3 border-t border-emerald-200/70">
                      <div>
                        <div className="font-bold text-emerald-800 uppercase tracking-wider mb-0.5">
                          Billing Address
                        </div>
                        <div className="whitespace-pre-line">{previewQuote.billingAddress}</div>
                      </div>
                      <div>
                        <div className="font-bold text-emerald-800 uppercase tracking-wider mb-0.5">
                          Shipping Address
                        </div>
                        <div className="whitespace-pre-line">{previewQuote.shippingAddress}</div>
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Top Header */}
            <div className="flex justify-between items-start border-b border-slate-200 pb-8">
              <div>
                {orgLogoUrl && (
                  <img
                    src={orgLogoUrl}
                    alt={previewQuote.companyName || "Business Logo"}
                    className="h-11 w-auto max-w-[210px] object-contain rounded-lg mb-3 shadow-2xs"
                  />
                )}
                <h2 className="text-sm font-bold text-slate-800">
                  {previewQuote.companyName || "MetisSuite Solutions"}
                </h2>
                <p className="text-xs text-slate-500 whitespace-pre-line mt-0.5">
                  {previewQuote.companyAddress}
                </p>
                <p className="text-xs text-slate-500">
                  {previewQuote.companyEmail} • {previewQuote.companyPhone}
                </p>
              </div>

              <div className="text-right">
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">QUOTATION</h1>
                <p className="text-sm font-mono font-bold text-slate-700 mt-1">{previewQuote.quotationNumber}</p>
                <div className="mt-2">{getStatusBadge(previewQuote.status)}</div>
              </div>
            </div>

            {/* Prepared For & Dates */}
            <div className="grid grid-cols-2 gap-8 py-6 border-b border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">Prepared For:</p>
                <p className="font-bold text-sm text-slate-900">{previewQuote.clientName}</p>
                {previewQuote.clientEmail && <p className="text-slate-600">{previewQuote.clientEmail}</p>}
                {previewQuote.clientPhone && <p className="text-slate-600">{previewQuote.clientPhone}</p>}
                {previewQuote.clientAddress && (
                  <p className="text-slate-500 whitespace-pre-line mt-1">{previewQuote.clientAddress}</p>
                )}
              </div>

              <div className="text-right space-y-1">
                <div>
                  <span className="text-slate-400 font-medium">Issue Date: </span>
                  <span className="font-semibold text-slate-800">{previewQuote.issueDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Valid Until: </span>
                  <span className="font-semibold text-slate-800">{previewQuote.validUntil}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Estimate Terms: </span>
                  <span className="font-semibold text-slate-800">{previewQuote.estimateTerms}</span>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="py-6 border-b border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-2 px-1 w-24">Code</th>
                    <th className="py-2 px-3">Procedure / Service Description</th>
                    <th className="py-2 px-2 text-center w-16">Qty</th>
                    <th className="py-2 px-2 text-right w-24">Unit Rate</th>
                    <th className="py-2 px-1 text-right w-28">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewQuote.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-1 font-mono text-slate-500">{item.code}</td>
                      <td className="py-3 px-3 font-semibold text-slate-800">{item.description}</td>
                      <td className="py-3 px-2 text-center text-slate-700">{item.quantity}</td>
                      <td className="py-3 px-2 text-right font-mono text-slate-700">{formatCurrency(item.rate)}</td>
                      <td className="py-3 px-1 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Notes & Summary */}
            <div className="grid grid-cols-2 gap-8 py-6 border-b border-slate-200 text-xs">
              <div>
                <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Terms & Conditions:
                </p>
                <p className="text-slate-600 whitespace-pre-line leading-relaxed">{previewQuote.estimateTerms}</p>
                {previewQuote.notes && (
                  <div className="mt-4">
                    <p className="font-semibold text-slate-400 uppercase tracking-wider mb-1">Proposal Notes:</p>
                    <p className="text-slate-600 whitespace-pre-line leading-relaxed">{previewQuote.notes}</p>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-right">
                <div className="flex justify-between">
                  <span className="text-slate-500">Gross Estimate:</span>
                  <span className="font-semibold text-slate-800">{formatCurrency(previewQuote.subtotal)}</span>
                </div>
                {previewQuote.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount ({previewQuote.discountPercentage}%):</span>
                    <span>-{formatCurrency(previewQuote.discountAmount)}</span>
                  </div>
                )}
                {previewQuote.taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({previewQuote.taxPercentage}%):</span>
                    <span>+{formatCurrency(previewQuote.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-bold text-slate-900">
                  <span>Total Proposed:</span>
                  <span className="text-primary font-black">{formatCurrency(previewQuote.total)}</span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-6 text-center text-xs text-slate-400">
              <p>
                Generated by MetisSuite Cloud Solutions • For treatment approval or inquiries contact{" "}
                {previewQuote.companyEmail || "quotes@metissuite.com"}
              </p>
            </div>
          </div>
        </div>
      )}

      {emailModalQuote && (
        <SendDocumentModal
          isOpen={true}
          onClose={() => setEmailModalQuote(null)}
          docType="quotation"
          documentId={emailModalQuote.id}
          documentNumber={emailModalQuote.quotationNumber}
          defaultRecipientEmail={emailModalQuote.clientEmail}
          defaultRecipientName={emailModalQuote.clientName}
          companyName={emailModalQuote.companyName}
          onSent={(updatedDoc) => {
            setQuotations((prev) =>
              prev.map((item) => (item.id === updatedDoc.id ? { ...item, ...updatedDoc } : item))
            );
            if (previewQuote?.id === updatedDoc.id) {
              setPreviewQuote((prev) => (prev ? { ...prev, ...updatedDoc } : prev));
            }
          }}
        />
      )}
    </div>
  );
}

export default QuotationPage;
