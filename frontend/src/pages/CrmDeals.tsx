import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  RefreshCw,
  Plus,
  Search,
  Link2,
  Unlink,
  ArrowRight,
  GitMerge,
  Users,
  Briefcase,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  Pencil,
  Trash2,
  X,
  LayoutGrid,
  List,
  RotateCcw,
  Save,
  Sparkles,
  FileText,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";
import {
  getCrmDeals,
  createCrmDeal,
  updateCrmDeal,
  deleteCrmDeal,
  linkContactToCrmDeal,
  syncCrmDealsFromVotel,
  getCrmStageMappings,
  updateCrmStageMappings,
  getContacts,
  getFinancialSyncStatus,
  getDealFinancialRollups,
  getFinancialSyncLogs,
  triggerFinancialDocumentDryRunSync,
  type CrmDealDto,
  type CrmStageId,
  type CrmStageDefinition,
  type StageMappingRule,
  type DealFinancialRollupDto,
  type FinancialSyncSafetyStatusDto,
  type FinancialSyncAuditLogDto,
  type FinancialDocType,
} from "../lib/api";
import { SAMPLE_CONTACTS } from "./Contacts";
import { Toast } from "../components/Toast";
import type { Contact } from "../types";

export const DEFAULT_CRM_STAGES: CrmStageDefinition[] = [
  { id: "new_lead", label: "New Lead", defaultProbability: 15, color: "slate", order: 1 },
  { id: "qualified", label: "AI Qualified", defaultProbability: 35, color: "blue", order: 2 },
  { id: "consultation_scheduled", label: "Consultation Booked", defaultProbability: 55, color: "indigo", order: 3 },
  { id: "proposal_sent", label: "Proposal / Quote Sent", defaultProbability: 75, color: "violet", order: 4 },
  { id: "negotiation", label: "Follow-Up & Negotiation", defaultProbability: 85, color: "amber", order: 5 },
  { id: "closed_won", label: "Closed Won", defaultProbability: 100, color: "emerald", order: 6 },
  { id: "closed_lost", label: "Closed Lost", defaultProbability: 0, color: "rose", order: 7 },
];

export const DEFAULT_STAGE_MAPPINGS: StageMappingRule[] = [
  { id: "map-1", votelStage: "lead_captured", votelLabel: "Lead Captured / Inbound Inquiry", crmStage: "new_lead", probability: 15, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-2", votelStage: "inbound_call", votelLabel: "Inbound Voice Call Answered", crmStage: "new_lead", probability: 20, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-3", votelStage: "ai_qualified", votelLabel: "AI Agent Qualified Lead", crmStage: "qualified", probability: 40, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-4", votelStage: "appointment_booked", votelLabel: "Calendar Booking Confirmed", crmStage: "consultation_scheduled", probability: 60, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-5", votelStage: "quote_sent", votelLabel: "Treatment / Commercial Quote Dispatched", crmStage: "proposal_sent", probability: 75, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-6", votelStage: "followup_active", votelLabel: "Outbound Follow-up / SMS Active", crmStage: "negotiation", probability: 85, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-7", votelStage: "won", votelLabel: "Converted / Deal Won", crmStage: "closed_won", probability: 100, autoCreateDeal: true, syncBidirectional: true },
  { id: "map-8", votelStage: "lost", votelLabel: "Unresponsive / Closed Lost", crmStage: "closed_lost", probability: 0, autoCreateDeal: false, syncBidirectional: true },
];

export const FALLBACK_CRM_DEALS: CrmDealDto[] = [
  {
    id: "deal-101",
    externalVotelId: "votel_deal_1001",
    title: "Jane Smith — Enterprise Suite & Onboarding Retainer",
    value: 4800,
    currency: "USD",
    stage: "proposal_sent",
    votelStage: "quote_sent",
    probability: 75,
    contactId: "1",
    contactName: "Jane Smith",
    contactEmail: "jane.smith@example.com",
    contactPhone: "+1 (555) 010-2345",
    contactRole: "Primary Decision Maker",
    source: "AI Call",
    expectedCloseDate: "2026-12-10",
    notes: "Interested in premium annual plan. Quote sent after AI discovery call.",
    tags: ["Enterprise", "CRM Synced"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-10T09:00:00.000Z",
    updatedAt: "2026-11-26T10:15:00.000Z",
  },
  {
    id: "deal-102",
    externalVotelId: "votel_deal_1002",
    title: "Michael Chen — Multi-Location Workflow Automation",
    value: 8500,
    currency: "USD",
    stage: "negotiation",
    votelStage: "followup_active",
    probability: 85,
    contactId: "2",
    contactName: "Michael Chen",
    contactEmail: "michael.chen@example.com",
    contactPhone: "+1 (555) 010-6789",
    contactRole: "VP Operations",
    source: "Referral",
    expectedCloseDate: "2026-12-05",
    notes: "Referred by Acme Corp. Reviewing custom webhook SLA terms.",
    tags: ["Referral", "Automation", "CRM Synced"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-12T14:30:00.000Z",
    updatedAt: "2026-11-26T10:15:00.000Z",
  },
  {
    id: "deal-103",
    externalVotelId: "votel_deal_1003",
    title: "Priya Patel — Omnichannel Lead Gen Package",
    value: 2400,
    currency: "USD",
    stage: "consultation_scheduled",
    votelStage: "appointment_booked",
    probability: 60,
    contactId: "3",
    contactName: "Priya Patel",
    contactEmail: "priya.patel@example.com",
    contactPhone: "+91 98765 43210",
    contactRole: "Primary Contact",
    source: "SMS",
    expectedCloseDate: "2026-12-18",
    notes: "Consultation booked via AI booking assistant for next Tuesday.",
    tags: ["Consultation", "Booking"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-18T11:20:00.000Z",
    updatedAt: "2026-11-26T10:15:00.000Z",
  },
  {
    id: "deal-104",
    externalVotelId: "votel_deal_1004",
    title: "David Okafor — AI Voice Receptionist Setup",
    value: 3200,
    currency: "USD",
    stage: "qualified",
    votelStage: "ai_qualified",
    probability: 40,
    contactId: "4",
    contactName: "David Okafor",
    contactEmail: "david.okafor@example.com",
    contactPhone: "+1 (555) 010-1122",
    contactRole: "Technical Lead",
    source: "AI Call",
    expectedCloseDate: "2026-12-22",
    notes: "Requested a live demo during inbound phone call. AI agent qualified budget & timeline.",
    tags: ["Voice AI", "Demo Requested"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-20T16:05:00.000Z",
    updatedAt: "2026-11-26T10:15:00.000Z",
  },
  {
    id: "deal-105",
    externalVotelId: "votel_deal_1005",
    title: "Sofia Rossi — Annual Practice Management License",
    value: 6200,
    currency: "USD",
    stage: "closed_won",
    votelStage: "won",
    probability: 100,
    contactId: "5",
    contactName: "Sofia Rossi",
    contactEmail: "sofia.rossi@example.com",
    contactPhone: "+39 320 123 4567",
    contactRole: "Founder",
    source: "Walk-in",
    expectedCloseDate: "2026-11-22",
    notes: "Met at trade show. Signed annual agreement and completed onboarding.",
    tags: ["Closed Won", "Annual Contract"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-26T10:15:00.000Z",
  },
];

export const STAGE_BADGE_STYLES: Record<CrmStageId, string> = {
  new_lead: "bg-slate-100 text-slate-700 border-slate-200",
  qualified: "bg-blue-50 text-blue-700 border-blue-200",
  consultation_scheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  proposal_sent: "bg-violet-50 text-violet-700 border-violet-200",
  negotiation: "bg-amber-50 text-amber-800 border-amber-200",
  closed_won: "bg-emerald-50 text-emerald-700 border-emerald-200",
  closed_lost: "bg-rose-50 text-rose-700 border-rose-200",
};

const CONTACT_ROLES = [
  "Primary Contact",
  "Primary Decision Maker",
  "VP Operations",
  "Technical Lead",
  "Billing Contact",
  "Client / Contact",
  "Founder",
];

const DEAL_CACHE_KEY = "df_crm_deals_cache";
const MAPPING_CACHE_KEY = "df_crm_stage_mappings_cache";

const formatCurrency = (val: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(val || 0);

interface DealFormState {
  title: string;
  value: string;
  stage: CrmStageId;
  votelStage: string;
  probability: string;
  contactId: string;
  contactRole: string;
  source: string;
  expectedCloseDate: string;
  notes: string;
  tags: string;
}

const INITIAL_DEAL_FORM: DealFormState = {
  title: "",
  value: "2500",
  stage: "new_lead",
  votelStage: "lead_captured",
  probability: "15",
  contactId: "",
  contactRole: "Primary Contact",
  source: "AI Call",
  expectedCloseDate: "",
  notes: "",
  tags: "CRM Synced",
};

export function CrmDeals() {
  const [searchParams] = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const initialContactFilter = searchParams.get("contactId") || "";

  const [activeTab, setActiveTab] = useState<"pipeline" | "relationships" | "mappings" | "financial_sync">(
    initialTabParam === "relationships" ||
      initialTabParam === "mappings" ||
      initialTabParam === "financial_sync"
      ? initialTabParam
      : "pipeline"
  );
  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedContactFilter, setSelectedContactFilter] = useState<string>(initialContactFilter);
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>("all");

  // Deals state
  const [deals, setDeals] = useState<CrmDealDto[]>(() => {
    try {
      const cached = localStorage.getItem(DEAL_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return FALLBACK_CRM_DEALS;
  });

  // Contacts state
  const [contacts, setContacts] = useState<(Contact & { id: string; createdAt: string })[]>(() => {
    try {
      const cached = localStorage.getItem("df_votel_contacts");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return SAMPLE_CONTACTS;
  });

  // Stage definitions & Votel mappings state
  const [stages, setStages] = useState<CrmStageDefinition[]>(DEFAULT_CRM_STAGES);
  const [mappings, setMappings] = useState<StageMappingRule[]>(() => {
    try {
      const cached = localStorage.getItem(MAPPING_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_STAGE_MAPPINGS;
  });

  // Loading & UI state
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSavingMappings, setIsSavingMappings] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Deal Create / Edit Modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<CrmDealDto | null>(null);
  const [dealForm, setDealForm] = useState<DealFormState>(INITIAL_DEAL_FORM);

  // New Mapping Rule form
  const [newVotelStage, setNewVotelStage] = useState("");
  const [newVotelLabel, setNewVotelLabel] = useState("");
  const [newCrmStage, setNewCrmStage] = useState<CrmStageId>("qualified");
  const [newProbability, setNewProbability] = useState("45");

  // Phase 5: Financial Document Sync State (MetisSuite -> Votel, Dry-Run Safe)
  const [finSafetyStatus, setFinSafetyStatus] = useState<FinancialSyncSafetyStatusDto | null>(null);
  const [finRollups, setFinRollups] = useState<DealFinancialRollupDto[]>([]);
  const [finLogs, setFinLogs] = useState<FinancialSyncAuditLogDto[]>([]);
  const [selectedPayloadPreview, setSelectedPayloadPreview] = useState<Record<string, any> | null>(null);
  const [finFormType, setFinFormType] = useState<FinancialDocType>("quotation");
  const [finFormDealId, setFinFormDealId] = useState<string>("deal-101");
  const [finFormDocNumber, setFinFormDocNumber] = useState<string>("QT-2026-009");
  const [finFormTotal, setFinFormTotal] = useState<string>("3600");
  const [finFormPaid, setFinFormPaid] = useState<string>("1800");
  const [finFormStatus, setFinFormStatus] = useState<string>("sent");
  const [finFormRevision, setFinFormRevision] = useState<string>("1");
  const [finFormSupplier, setFinFormSupplier] = useState<string>("MedSupply Direct Ltd");
  const [finFormApproval, setFinFormApproval] = useState<string>("approved");
  const [finFormDelivery, setFinFormDelivery] = useState<string>("ordered");
  const [finFormInvoiceRef, setFinFormInvoiceRef] = useState<string>("INV-2026-001");
  const [finFormUrl, setFinFormUrl] = useState<string>(
    "https://drive.google.com/drive/my-drive?preview=metissuite-doc"
  );
  const [isDryRunningFinSync, setIsDryRunningFinSync] = useState(false);

  const persistDeals = useCallback((nextDeals: CrmDealDto[]) => {
    setDeals(nextDeals);
    try {
      localStorage.setItem(DEAL_CACHE_KEY, JSON.stringify(nextDeals));
    } catch {
      // ignore
    }
  }, []);

  const persistMappings = useCallback((nextMappings: StageMappingRule[]) => {
    setMappings(nextMappings);
    try {
      localStorage.setItem(MAPPING_CACHE_KEY, JSON.stringify(nextMappings));
    } catch {
      // ignore
    }
  }, []);

  // Load initial CRM deals, stage mappings, and contacts
  const loadCrmWorkspace = useCallback(async () => {
    try {
      const [remoteDeals, remoteMappings, remoteContacts] = await Promise.all([
        getCrmDeals().catch(() => null),
        getCrmStageMappings().catch(() => null),
        getContacts().catch(() => null),
      ]);

      if (remoteDeals && remoteDeals.length > 0) {
        persistDeals(remoteDeals);
      }
      if (remoteMappings) {
        if (Array.isArray(remoteMappings.stages) && remoteMappings.stages.length > 0) {
          setStages(remoteMappings.stages);
        }
        if (Array.isArray(remoteMappings.mappings) && remoteMappings.mappings.length > 0) {
          persistMappings(remoteMappings.mappings);
        }
      }
      if (Array.isArray(remoteContacts)) {
        const mappedContacts = remoteContacts.map((c: any, idx) => ({
          id: String(c.id || `c-${idx + 1}`),
          firstName: c.firstName || c.first_name || "Client",
          lastName: c.lastName || c.last_name || "",
          email: c.email || "",
          phone: c.phone || "",
          source: (c.source as Contact["source"]) || "Phone Call",
          notes: c.notes || "",
          createdAt: c.createdAt || c.created_at || new Date().toISOString(),
        }));
        setContacts(mappedContacts);
      }

      const [statusRes, rollupsRes, logsRes] = await Promise.all([
        getFinancialSyncStatus().catch(() => null),
        getDealFinancialRollups().catch(() => null),
        getFinancialSyncLogs(25).catch(() => null),
      ]);
      if (statusRes) setFinSafetyStatus(statusRes);
      if (rollupsRes) setFinRollups(rollupsRes);
      if (logsRes) setFinLogs(logsRes);
    } catch (err) {
      console.error("Error loading CRM workspace:", err);
    }
  }, [persistDeals, persistMappings]);

  const handleDryRunFinancialSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDryRunningFinSync(true);
    try {
      const targetDeal = deals.find((d) => d.id === finFormDealId) || deals[0];
      const totalVal = Number(finFormTotal) || 0;
      const paidVal = Number(finFormPaid) || 0;
      const balanceVal = Math.max(0, totalVal - paidVal);

      let payload: Record<string, any>;
      if (finFormType === "quotation") {
        payload = {
          documentType: "quotation",
          documentId: `quot-${finFormDocNumber.toLowerCase()}`,
          documentNumber: finFormDocNumber,
          dealId: targetDeal.id,
          contactId: targetDeal.contactId || null,
          status: ["draft", "sent", "accepted", "declined", "expired"].includes(finFormStatus)
            ? finFormStatus
            : "sent",
          subtotal: totalVal,
          total: totalVal,
          currency: "USD",
          revision: Number(finFormRevision) || 1,
          validUntil: "2026-12-31",
          documentUrl: finFormUrl || null,
        };
      } else if (finFormType === "invoice") {
        payload = {
          documentType: "invoice",
          documentId: `inv-${finFormDocNumber.toLowerCase()}`,
          documentNumber: finFormDocNumber,
          dealId: targetDeal.id,
          contactId: targetDeal.contactId || null,
          status: ["draft", "sent", "paid", "partially_paid", "overdue"].includes(finFormStatus)
            ? finFormStatus
            : balanceVal === 0
              ? "paid"
              : paidVal > 0
                ? "partially_paid"
                : "sent",
          subtotal: totalVal,
          total: totalVal,
          amountPaid: paidVal,
          balanceDue: balanceVal,
          currency: "USD",
          dueDate: "2026-12-15",
          documentUrl: finFormUrl || null,
        };
      } else if (finFormType === "payment") {
        payload = {
          documentType: "payment",
          documentId: `pay-${finFormDocNumber.toLowerCase()}`,
          documentNumber: finFormDocNumber,
          dealId: targetDeal.id,
          contactId: targetDeal.contactId || null,
          invoiceId: `inv-${finFormInvoiceRef.toLowerCase()}`,
          invoiceNumber: finFormInvoiceRef,
          paymentStatus: balanceVal === 0 ? "paid" : "partially_paid",
          amount: paidVal,
          paidAmountTotal: paidVal,
          outstandingBalance: balanceVal,
          currency: "USD",
          paymentMethod: "ACH / Wire",
        };
      } else {
        payload = {
          documentType: "purchase_order",
          documentId: `po-${finFormDocNumber.toLowerCase()}`,
          documentNumber: finFormDocNumber,
          dealId: targetDeal.id,
          contactId: targetDeal.contactId || null,
          supplierName: finFormSupplier || "MedSupply Direct Ltd",
          subtotal: totalVal,
          total: totalVal,
          amountPaid: paidVal,
          balanceDue: balanceVal,
          currency: "USD",
          approvalStatus: ["pending_approval", "approved", "rejected"].includes(finFormApproval)
            ? finFormApproval
            : "approved",
          deliveryStatus: ["draft", "ordered", "partially_received", "received", "cancelled"].includes(finFormDelivery)
            ? finFormDelivery
            : "ordered",
          documentUrl: finFormUrl || null,
        };
      }

      const res = await triggerFinancialDocumentDryRunSync(payload);
      setSelectedPayloadPreview(res.record.outboundVotelPayload);
      const [updatedRollups, updatedLogs] = await Promise.all([
        getDealFinancialRollups(),
        getFinancialSyncLogs(25),
      ]);
      setFinRollups(updatedRollups);
      setFinLogs(updatedLogs);
      setToast({
        message: res.idempotentSkipped
          ? `Idempotent skip: ${finFormDocNumber} already synced with identical SHA-256 hash`
          : `Dry-Run synced ${finFormType.toUpperCase()} ${finFormDocNumber} -> Deal ${targetDeal.title} (0 live Votel writes)`,
        type: "success",
      });
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.error || "Failed to execute dry-run financial sync",
        type: "error",
      });
    } finally {
      setIsDryRunningFinSync(false);
    }
  };

  useEffect(() => {
    loadCrmWorkspace();
  }, [loadCrmWorkspace]);

  // ── Votel Deal Sync Handler ──
  const handleSyncFromVotel = async () => {
    setIsSyncing(true);
    try {
      const res = await syncCrmDealsFromVotel(contacts);
      persistDeals(res.deals);
      setToast({
        message: `Synced ${res.deals.length} Votel deals (${res.createdCount} new, ${res.updatedCount} updated, ${res.linkedContactsCount} linked to contacts)`,
        type: "success",
      });
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.error || "Failed to sync deals from CRM",
        type: "error",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // ── Filtered Deals ──
  const filteredDeals = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return deals.filter((d) => {
      if (selectedContactFilter && String(d.contactId) !== String(selectedContactFilter)) {
        return false;
      }
      if (selectedStageFilter !== "all" && d.stage !== selectedStageFilter) {
        return false;
      }
      if (
        q &&
        !`${d.title} ${d.contactName || ""} ${d.contactEmail || ""} ${d.votelStage || ""} ${d.source || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [deals, searchQuery, selectedContactFilter, selectedStageFilter]);

  // ── Metrics ──
  const metrics = useMemo(() => {
    const totalPipeline = deals.reduce((sum, d) => (d.stage !== "closed_lost" ? sum + Number(d.value || 0) : sum), 0);
    const weightedForecast = deals.reduce(
      (sum, d) => sum + (Number(d.value || 0) * Number(d.probability || 0)) / 100,
      0
    );
    const closedWonValue = deals
      .filter((d) => d.stage === "closed_won")
      .reduce((sum, d) => sum + Number(d.value || 0), 0);
    const linkedCount = deals.filter((d) => Boolean(d.contactId || d.contactName)).length;
    return {
      totalPipeline,
      weightedForecast,
      closedWonValue,
      linkedCount,
      totalDeals: deals.length,
    };
  }, [deals]);

  // ── Contact -> Deals relationship map ──
  const contactDealMap = useMemo(() => {
    const map = new Map<string, CrmDealDto[]>();
    for (const c of contacts) {
      const fullName = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
      const matched = deals.filter(
        (d) =>
          (d.contactId && String(d.contactId) === String(c.id)) ||
          (d.contactEmail && c.email && d.contactEmail.toLowerCase() === c.email.toLowerCase()) ||
          (d.contactName && d.contactName.toLowerCase() === fullName)
      );
      map.set(c.id, matched);
    }
    return map;
  }, [contacts, deals]);

  const unlinkedDeals = useMemo(() => {
    const linkedIds = new Set<string>();
    for (const list of contactDealMap.values()) {
      list.forEach((d) => linkedIds.add(d.id));
    }
    return deals.filter((d) => !linkedIds.has(d.id));
  }, [deals, contactDealMap]);

  // ── Open Create / Edit Deal Modal ──
  const openNewDealModal = (preselectedContactId?: string, preselectedStage?: CrmStageId) => {
    setEditingDeal(null);
    const targetStage = preselectedStage || "new_lead";
    const rule = mappings.find((m) => m.crmStage === targetStage);
    const contact = contacts.find((c) => String(c.id) === String(preselectedContactId));
    const defaultTitle = contact
      ? `${contact.firstName} ${contact.lastName} — Service Opportunity`
      : "";

    setDealForm({
      ...INITIAL_DEAL_FORM,
      title: defaultTitle,
      stage: targetStage,
      votelStage: rule?.votelStage || targetStage,
      probability: String(rule?.probability ?? 20),
      contactId: preselectedContactId || "",
    });
    setDealModalOpen(true);
  };

  const openEditDealModal = (deal: CrmDealDto) => {
    setEditingDeal(deal);
    setDealForm({
      title: deal.title,
      value: String(deal.value),
      stage: deal.stage,
      votelStage: deal.votelStage || "lead_captured",
      probability: String(deal.probability),
      contactId: deal.contactId || "",
      contactRole: deal.contactRole || "Primary Contact",
      source: deal.source || "AI Call",
      expectedCloseDate: deal.expectedCloseDate || "",
      notes: deal.notes || "",
      tags: (deal.tags || []).join(", "),
    });
    setDealModalOpen(true);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedContact = contacts.find((c) => String(c.id) === String(dealForm.contactId));
    const contactName = selectedContact
      ? `${selectedContact.firstName} ${selectedContact.lastName}`.trim()
      : editingDeal?.contactName || null;

    const payload = {
      title: dealForm.title.trim(),
      value: Number(dealForm.value) || 0,
      stage: dealForm.stage,
      votelStage: dealForm.votelStage,
      probability: Number(dealForm.probability) || 0,
      contactId: selectedContact ? String(selectedContact.id) : dealForm.contactId || null,
      contactName,
      contactEmail: selectedContact?.email || editingDeal?.contactEmail || null,
      contactPhone: selectedContact?.phone || editingDeal?.contactPhone || null,
      contactRole: dealForm.contactRole,
      source: dealForm.source,
      expectedCloseDate: dealForm.expectedCloseDate || null,
      notes: dealForm.notes.trim() || null,
      tags: dealForm.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };

    try {
      if (editingDeal) {
        const updated = await updateCrmDeal(editingDeal.id, payload);
        persistDeals(deals.map((d) => (d.id === editingDeal.id ? updated : d)));
        setToast({ message: `Updated deal "${updated.title}"`, type: "success" });
      } else {
        const created = await createCrmDeal(payload);
        persistDeals([created, ...deals]);
        setToast({ message: `Created deal "${created.title}"`, type: "success" });
      }
      setDealModalOpen(false);
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.error || "Failed to save deal",
        type: "error",
      });
    }
  };

  const handleQuickStageChange = async (deal: CrmDealDto, newStage: CrmStageId) => {
    const mappedRule = mappings.find((m) => m.crmStage === newStage);
    const stageDef = stages.find((s) => s.id === newStage);
    const nextProb = mappedRule?.probability ?? stageDef?.defaultProbability ?? deal.probability;
    const nextVotelStage = mappedRule?.votelStage ?? newStage;

    try {
      const updated = await updateCrmDeal(deal.id, {
        stage: newStage,
        votelStage: nextVotelStage,
        probability: nextProb,
      });
      persistDeals(deals.map((d) => (d.id === deal.id ? updated : d)));
      setToast({
        message: `Moved "${deal.title}" to ${stageDef?.label || newStage} (CRM: ${nextVotelStage})`,
        type: "success",
      });
    } catch {
      // Optimistic local update fallback
      const next = deals.map((d) =>
        d.id === deal.id ? { ...d, stage: newStage, votelStage: nextVotelStage, probability: nextProb } : d
      );
      persistDeals(next);
    }
  };

  const handleLinkContact = async (dealId: string, contactId: string | null, contactRole?: string) => {
    const contact = contactId ? contacts.find((c) => String(c.id) === String(contactId)) : null;
    const payload = {
      contactId: contact ? String(contact.id) : null,
      contactName: contact ? `${contact.firstName} ${contact.lastName}`.trim() : null,
      contactEmail: contact?.email || null,
      contactPhone: contact?.phone || null,
      contactRole: contactRole || "Primary Contact",
    };

    try {
      const updated = await linkContactToCrmDeal(dealId, payload);
      persistDeals(deals.map((d) => (d.id === dealId ? updated : d)));
      setToast({
        message: contact
          ? `Linked deal to ${payload.contactName}`
          : "Unlinked contact from deal",
        type: "success",
      });
    } catch {
      persistDeals(
        deals.map((d) => (d.id === dealId ? { ...d, ...payload } : d))
      );
    }
  };

  const handleDeleteDeal = async (deal: CrmDealDto) => {
    try {
      await deleteCrmDeal(deal.id);
      persistDeals(deals.filter((d) => d.id !== deal.id));
      setToast({ message: `Deleted deal "${deal.title}"`, type: "success" });
    } catch {
      persistDeals(deals.filter((d) => d.id !== deal.id));
    }
  };

  // ── Stage Mapping Handlers ──
  const handleUpdateMappingRow = (id: string, patch: Partial<StageMappingRule>) => {
    setMappings((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, ...patch };
        if (patch.crmStage && patch.probability === undefined) {
          const st = stages.find((s) => s.id === patch.crmStage);
          if (st) updated.probability = st.defaultProbability;
        }
        return updated;
      })
    );
  };

  const handleAddMappingRule = (e: React.FormEvent) => {
    e.preventDefault();
    const key = newVotelStage.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!key) return;
    const newRule: StageMappingRule = {
      id: `map-${Date.now()}`,
      votelStage: key,
      votelLabel: newVotelLabel.trim() || `Votel Stage: ${key}`,
      crmStage: newCrmStage,
      probability: Math.min(100, Math.max(0, Number(newProbability) || 20)),
      autoCreateDeal: true,
      syncBidirectional: true,
    };
    setMappings((prev) => [...prev, newRule]);
    setNewVotelStage("");
    setNewVotelLabel("");
  };

  const handleRemoveMappingRule = (id: string) => {
    if (mappings.length <= 1) return;
    setMappings((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveAndApplyMappings = async () => {
    setIsSavingMappings(true);
    try {
      const res = await updateCrmStageMappings(mappings, true);
      persistMappings(res.mappings);
      const refreshedDeals = await getCrmDeals();
      persistDeals(refreshedDeals);
      setToast({
        message: `Saved stage mappings and re-mapped ${res.recalculatedCount} Votel deal(s)!`,
        type: "success",
      });
    } catch (err: any) {
      persistMappings(mappings);
      setToast({
        message: err?.response?.data?.error || "Saved stage mappings locally",
        type: "success",
      });
    } finally {
      setIsSavingMappings(false);
    }
  };

  const getStageLabel = (stageId: CrmStageId) =>
    stages.find((s) => s.id === stageId)?.label || stageId;

  return (
    <div className="min-h-screen bg-slate-50 p-6 sm:p-8">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">CRM Pipeline &amp; Votel Deal Sync</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                CRM Connected
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Synchronize deals from AI, manage contact-deal relationships, and configure Votel-to-CRM stage mappings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSyncFromVotel}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={15} className={isSyncing ? "animate-spin text-indigo-600" : "text-indigo-600"} />
              <span>{isSyncing ? "Syncing Votel Deals..." : "Sync Deals from CRM"}</span>
            </button>

            <button
              type="button"
              onClick={() => openNewDealModal(selectedContactFilter || undefined)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-[#141738] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus size={15} className="text-secondary" />
              <span>New Deal</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Open Pipeline Value</span>
              <DollarSign size={16} className="text-indigo-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatCurrency(metrics.totalPipeline)}</p>
            <p className="text-xs text-slate-400 mt-0.5">{metrics.totalDeals} synced Votel deals</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Weighted Forecast</span>
              <TrendingUp size={16} className="text-blue-600" />
            </div>
            <p className="text-2xl font-extrabold text-blue-700 mt-1">{formatCurrency(metrics.weightedForecast)}</p>
            <p className="text-xs text-slate-400 mt-0.5">Based on stage probability mapping</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Contact Relationships</span>
              <Users size={16} className="text-violet-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {metrics.linkedCount} / {metrics.totalDeals}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Deals linked to CRM contacts</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Closed Won Revenue</span>
              <CheckCircle2 size={16} className="text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{formatCurrency(metrics.closedWonValue)}</p>
            <p className="text-xs text-slate-400 mt-0.5">Converted from CRM pipeline</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("pipeline")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === "pipeline"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <Briefcase size={14} />
              <span>Deal Pipeline ({deals.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("relationships")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === "relationships"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <Link2 size={14} />
              <span>Contact / Deal Relationships ({contacts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("mappings")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === "mappings"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <GitMerge size={14} />
              <span>Votel Stage Mapping ({mappings.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("financial_sync")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === "financial_sync"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <FileText size={14} />
              <span>Financial Documents Sync (Phase 5)</span>
            </button>
          </div>

          {activeTab === "pipeline" && (
            <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === "board" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <LayoutGrid size={13} /> Board
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === "table" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <List size={13} /> Table
              </button>
            </div>
          )}
        </div>

        {/* ─── TAB 1: DEAL PIPELINE (BOARD & TABLE) ─── */}
        {activeTab === "pipeline" && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="relative w-full sm:w-80">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search deal title, contact, Votel stage..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  value={selectedContactFilter}
                  onChange={(e) => setSelectedContactFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700"
                >
                  <option value="">All Contacts ({contacts.length})</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedStageFilter}
                  onChange={(e) => setSelectedStageFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700"
                >
                  <option value="all">All Pipeline Stages</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>

                {(selectedContactFilter || selectedStageFilter !== "all" || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContactFilter("");
                      setSelectedStageFilter("all");
                      setSearchQuery("");
                    }}
                    className="px-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {viewMode === "board" ? (
              <div className="flex gap-4 overflow-x-auto pb-4">
                {stages.map((stage) => {
                  const stageDeals = filteredDeals.filter((d) => d.stage === stage.id);
                  const stageTotal = stageDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);

                  return (
                    <div
                      key={stage.id}
                      className="w-80 shrink-0 bg-slate-100/80 rounded-2xl border border-slate-200/90 p-3.5 flex flex-col max-h-[75vh]"
                    >
                      {/* Stage Header */}
                      <div className="flex items-center justify-between mb-3 px-1">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                STAGE_BADGE_STYLES[stage.id]
                              }`}
                            >
                              {stage.label}
                            </span>
                            <span className="text-xs font-bold text-slate-500">{stageDeals.length}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-600 mt-1">
                            {formatCurrency(stageTotal)}{" "}
                            <span className="text-[11px] font-normal text-slate-400">
                              • {stage.defaultProbability}% prob
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openNewDealModal(selectedContactFilter || undefined, stage.id)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 transition cursor-pointer"
                          title={`Add deal to ${stage.label}`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      {/* Stage Cards */}
                      <div className="space-y-2.5 overflow-y-auto flex-1 pr-0.5">
                        {stageDeals.length === 0 ? (
                          <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-400">
                            No deals in {stage.label}
                          </div>
                        ) : (
                          stageDeals.map((deal) => (
                            <div
                              key={deal.id}
                              className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-xs font-bold text-slate-900 leading-snug">{deal.title}</h3>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditDealModal(deal)}
                                    className="p-1 text-slate-400 hover:text-indigo-600 rounded"
                                    title="Edit deal"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDeal(deal)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                    title="Delete deal"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between">
                                <span className="text-sm font-extrabold text-slate-900">
                                  {formatCurrency(deal.value)}
                                </span>
                                <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                                  {deal.probability}% win prob
                                </span>
                              </div>

                              {/* Votel Stage Mapping pill */}
                              <div className="flex items-center gap-1.5 text-[11px] bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80 text-slate-600">
                                <span className="font-mono text-[10px] text-slate-500">
                                  CRM: {deal.votelStage || "lead_captured"}
                                </span>
                                <ArrowRight size={11} className="text-slate-400 shrink-0" />
                                <span className="font-semibold text-slate-800 truncate">{stage.label}</span>
                              </div>

                              {/* Contact Relationship Card */}
                              <div className="pt-2 border-t border-slate-100">
                                {deal.contactName ? (
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-slate-800 truncate flex items-center gap-1">
                                        <Users size={12} className="text-indigo-600 shrink-0" />
                                        <span>{deal.contactName}</span>
                                      </p>
                                      <p className="text-[10px] text-slate-400 truncate">
                                        {deal.contactRole} {deal.contactEmail ? `• ${deal.contactEmail}` : ""}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleLinkContact(deal.id, null)}
                                      className="text-[10px] text-slate-400 hover:text-rose-600 shrink-0"
                                      title="Unlink contact"
                                    >
                                      <Unlink size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) handleLinkContact(deal.id, e.target.value);
                                    }}
                                    className="w-full px-2 py-1 bg-amber-50/70 border border-amber-200 rounded text-[11px] font-medium text-amber-800 cursor-pointer"
                                  >
                                    <option value="">+ Link Contact to Deal...</option>
                                    {contacts.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.firstName} {c.lastName} ({c.email})
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>

                              {/* Quick Stage Switcher */}
                              <div className="pt-1">
                                <select
                                  value={deal.stage}
                                  onChange={(e) => handleQuickStageChange(deal, e.target.value as CrmStageId)}
                                  className="w-full px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer"
                                >
                                  {stages.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      Stage: {s.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Table View */
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                        <th className="py-3 px-4">Deal Title</th>
                        <th className="py-3 px-4">Linked Contact &amp; Role</th>
                        <th className="py-3 px-4">Votel Stage → CRM Stage</th>
                        <th className="py-3 px-4 text-right">Value</th>
                        <th className="py-3 px-4 text-right">Probability</th>
                        <th className="py-3 px-4">Source</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDeals.map((deal) => (
                        <tr key={deal.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{deal.title}</p>
                            {deal.externalVotelId && (
                              <p className="font-mono text-[10px] text-slate-400">Votel ID: {deal.externalVotelId}</p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={deal.contactId || ""}
                              onChange={(e) => handleLinkContact(deal.id, e.target.value || null)}
                              className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800"
                            >
                              <option value="">-- Unlinked --</option>
                              {contacts.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.firstName} {c.lastName}
                                </option>
                              ))}
                            </select>
                            {deal.contactRole && (
                              <span className="block text-[10px] text-slate-400 mt-0.5">{deal.contactRole}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                                {deal.votelStage || "lead_captured"}
                              </span>
                              <ArrowRight size={12} className="text-slate-400" />
                              <select
                                value={deal.stage}
                                onChange={(e) => handleQuickStageChange(deal, e.target.value as CrmStageId)}
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                                  STAGE_BADGE_STYLES[deal.stage]
                                }`}
                              >
                                {stages.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            {formatCurrency(deal.value)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-indigo-700">{deal.probability}%</td>
                          <td className="py-3 px-4 text-slate-600">{deal.source}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDealModal(deal)}
                                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDeal(deal)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── TAB 2: CONTACT / DEAL RELATIONSHIPS ─── */}
        {activeTab === "relationships" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Contact &amp; Deal Relationship Graph</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    View every Votel contact, their associated deals, relationship roles, and total pipeline value.
                  </p>
                </div>
                <Link
                  to="/contacts"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Manage All Contacts →
                </Link>
              </div>

              <div className="divide-y divide-slate-100 mt-2">
                {contacts.map((contact) => {
                  const contactDeals = contactDealMap.get(contact.id) || [];
                  const totalValue = contactDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);

                  return (
                    <div key={contact.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Contact Summary */}
                      <div className="flex items-start gap-3 min-w-[260px]">
                        <div className="w-10 h-10 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {`${contact.firstName.charAt(0)}${contact.lastName.charAt(0)}`.toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {contact.firstName} {contact.lastName}
                            </h3>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              {contact.source}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {contact.email} {contact.phone ? `• ${contact.phone}` : ""}
                          </p>
                          <p className="text-xs font-semibold text-indigo-700 mt-1">
                            {contactDeals.length} Linked Deal(s) • Total Value: {formatCurrency(totalValue)}
                          </p>
                        </div>
                      </div>

                      {/* Linked Deals List */}
                      <div className="flex-1 flex flex-wrap items-center gap-2">
                        {contactDeals.length === 0 ? (
                          <span className="text-xs text-slate-400 italic">No deals linked to this contact yet</span>
                        ) : (
                          contactDeals.map((deal) => (
                            <div
                              key={deal.id}
                              className="flex items-center gap-2.5 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-900">{deal.title}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="font-semibold text-slate-700">{formatCurrency(deal.value)}</span>
                                  <span
                                    className={`px-2 py-0.2 rounded-full text-[10px] font-semibold border ${
                                      STAGE_BADGE_STYLES[deal.stage]
                                    }`}
                                  >
                                    {getStageLabel(deal.stage)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">({deal.contactRole})</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openEditDealModal(deal)}
                                className="p-1 text-slate-400 hover:text-indigo-600"
                                title="Edit deal or relationship role"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLinkContact(deal.id, null)}
                                className="p-1 text-slate-400 hover:text-rose-600"
                                title="Unlink from contact"
                              >
                                <Unlink size={13} />
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {unlinkedDeals.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) handleLinkContact(e.target.value, contact.id);
                            }}
                            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 cursor-pointer"
                          >
                            <option value="">+ Link Existing Deal...</option>
                            {unlinkedDeals.map((ud) => (
                              <option key={ud.id} value={ud.id}>
                                {ud.title} ({formatCurrency(ud.value)})
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => openNewDealModal(contact.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                          <Plus size={13} /> Add Deal
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 3: VOTEL STAGE MAPPING STUDIO ─── */}
        {activeTab === "mappings" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles size={18} className="text-indigo-600" />
                    <h2 className="text-base font-bold text-slate-900">
                      Votel-to-MetisSuite CRM Stage Mapping
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Define how incoming AI lead statuses, call outcomes, and booking events map to internal CRM pipeline stages and win probabilities.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMappings(DEFAULT_STAGE_MAPPINGS)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    <RotateCcw size={14} /> Reset Defaults
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndApplyMappings}
                    disabled={isSavingMappings}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    <Save size={14} />
                    <span>{isSavingMappings ? "Applying..." : "Save & Apply to Deals"}</span>
                  </button>
                </div>
              </div>

              {/* Mapping Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Votel Stage Key</th>
                      <th className="py-3 px-4">Votel Event / Status Description</th>
                      <th className="py-3 px-4 text-center"></th>
                      <th className="py-3 px-4">Mapped MetisSuite CRM Stage</th>
                      <th className="py-3 px-4 w-28">Win Prob %</th>
                      <th className="py-3 px-4 text-center">Auto-Create Deal</th>
                      <th className="py-3 px-4 text-center">2-Way Sync</th>
                      <th className="py-3 px-4 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mappings.map((rule) => (
                      <tr key={rule.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={rule.votelStage}
                            onChange={(e) => handleUpdateMappingRow(rule.id, { votelStage: e.target.value })}
                            className="w-40 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={rule.votelLabel}
                            onChange={(e) => handleUpdateMappingRow(rule.id, { votelLabel: e.target.value })}
                            className="w-full min-w-[220px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                          />
                        </td>
                        <td className="py-3 px-2 text-center">
                          <ArrowRight size={15} className="text-indigo-500 mx-auto" />
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={rule.crmStage}
                            onChange={(e) =>
                              handleUpdateMappingRow(rule.id, { crmStage: e.target.value as CrmStageId })
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                              STAGE_BADGE_STYLES[rule.crmStage]
                            }`}
                          >
                            {stages.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={rule.probability}
                              onChange={(e) =>
                                handleUpdateMappingRow(rule.id, { probability: Number(e.target.value) || 0 })
                              }
                              className="w-16 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-right font-semibold text-slate-900"
                            />
                            <span className="text-slate-500">%</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={rule.autoCreateDeal}
                            onChange={(e) =>
                              handleUpdateMappingRow(rule.id, { autoCreateDeal: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={rule.syncBidirectional}
                            onChange={(e) =>
                              handleUpdateMappingRow(rule.id, { syncBidirectional: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveMappingRule(rule.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                            title="Delete mapping rule"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add New Mapping Rule Form */}
              <form
                onSubmit={handleAddMappingRule}
                className="pt-4 border-t border-slate-200 flex flex-wrap items-end gap-3"
              >
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    New Votel Stage Key *
                  </label>
                  <input
                    type="text"
                    required
                    value={newVotelStage}
                    onChange={(e) => setNewVotelStage(e.target.value)}
                    placeholder="e.g. callback_requested"
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-xs text-slate-900"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Description / Label
                  </label>
                  <input
                    type="text"
                    value={newVotelLabel}
                    onChange={(e) => setNewVotelLabel(e.target.value)}
                    placeholder="e.g. Votel Voice Callback Requested"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Maps to CRM Stage
                  </label>
                  <select
                    value={newCrmStage}
                    onChange={(e) => {
                      const st = e.target.value as CrmStageId;
                      setNewCrmStage(st);
                      const def = stages.find((s) => s.id === st);
                      if (def) setNewProbability(String(def.defaultProbability));
                    }}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                  >
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Win Prob %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newProbability}
                    onChange={(e) => setNewProbability(e.target.value)}
                    className="w-20 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  <Plus size={14} /> Add Mapping Rule
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ─── TAB 4: PHASE 5 FINANCIAL DOCUMENTS SYNC (METISSUITE -> VOTEL) ─── */}
        {activeTab === "financial_sync" && (
          <div className="space-y-6">
            {/* Production Safety Gate Banner */}
            <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck size={22} className="text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-emerald-950">
                      Production Safety Gate Active — Live CRM Protected
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      FEATURE FLAG: {finSafetyStatus?.featureFlagEnabled ? "ENABLED" : "DISABLED (DEFAULT)"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      MODE: {finSafetyStatus?.dryRunMode !== false ? "DRY-RUN ENFORCED" : "LIVE"}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800 mt-1">
                    <strong>Source of Truth:</strong> MetisSuite ERP • <strong>Sync Direction:</strong>{" "}
                    <code>MetisSuite → Votel (Read-Only Visibility)</code> • Zero write requests are sent to live production Votel during dry-run/disabled flag mode.
                  </p>
                </div>
              </div>
            </div>

            {/* Simulator + Outbound Payload Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleDryRunFinancialSync}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3.5 text-xs"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Link &amp; Dry-Run Sync Financial Document
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Validate MetisSuite → Votel Deal/Contact linking, SHA-256 idempotency, and outbound payload generation safely.
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Document Type</label>
                  <select
                    value={finFormType}
                    onChange={(e) => {
                      const t = e.target.value as FinancialDocType;
                      setFinFormType(t);
                      if (t === "quotation") {
                        setFinFormDocNumber("QT-2026-009");
                        setFinFormStatus("accepted");
                      } else if (t === "invoice") {
                        setFinFormDocNumber("INV-2026-009");
                        setFinFormStatus("partially_paid");
                      } else if (t === "payment") {
                        setFinFormDocNumber("PAY-2026-009");
                        setFinFormStatus("paid");
                      } else {
                        setFinFormDocNumber("PO-2026-009");
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-semibold text-slate-900"
                  >
                    <option value="quotation">Quotation (Estimate / Proposal)</option>
                    <option value="invoice">Invoice (Billing &amp; Balance)</option>
                    <option value="payment">Payment Summary / Status Change</option>
                    <option value="purchase_order">Purchase Order (Supplier Procurement)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Deal &amp; Linked Contact</label>
                  <select
                    value={finFormDealId}
                    onChange={(e) => setFinFormDealId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    {deals.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.contactName || "Unlinked"})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Document / Ref #</label>
                    <input
                      type="text"
                      required
                      value={finFormDocNumber}
                      onChange={(e) => setFinFormDocNumber(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Total Amount ($)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={finFormTotal}
                      onChange={(e) => setFinFormTotal(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                {(finFormType === "invoice" || finFormType === "payment") && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Paid Amount ($)</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={finFormPaid}
                        onChange={(e) => setFinFormPaid(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    {finFormType === "payment" ? (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">For Invoice #</label>
                        <input
                          type="text"
                          value={finFormInvoiceRef}
                          onChange={(e) => setFinFormInvoiceRef(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-slate-900"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Invoice Status</label>
                        <select
                          value={finFormStatus}
                          onChange={(e) => setFinFormStatus(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                        >
                          <option value="draft">Draft</option>
                          <option value="sent">Sent</option>
                          <option value="partially_paid">Partially Paid</option>
                          <option value="paid">Paid</option>
                          <option value="overdue">Overdue</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {finFormType === "quotation" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Quote Status</label>
                      <select
                        value={finFormStatus}
                        onChange={(e) => setFinFormStatus(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        <option value="draft">Draft</option>
                        <option value="sent">Sent</option>
                        <option value="accepted">Accepted</option>
                        <option value="declined">Declined</option>
                        <option value="expired">Expired</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Revision #</label>
                      <input
                        type="number"
                        min={1}
                        value={finFormRevision}
                        onChange={(e) => setFinFormRevision(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>
                )}

                {finFormType === "purchase_order" && (
                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Supplier Name</label>
                      <input
                        type="text"
                        value={finFormSupplier}
                        onChange={(e) => setFinFormSupplier(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Approval Status</label>
                        <select
                          value={finFormApproval}
                          onChange={(e) => setFinFormApproval(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                        >
                          <option value="pending_approval">Pending Approval</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Delivery Status</label>
                        <select
                          value={finFormDelivery}
                          onChange={(e) => setFinFormDelivery(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                        >
                          <option value="draft">Draft</option>
                          <option value="ordered">Ordered</option>
                          <option value="partially_received">Partially Received</option>
                          <option value="received">Received</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {finFormType !== "payment" && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Document URL (Vault / PDF)</label>
                    <input
                      type="text"
                      value={finFormUrl}
                      onChange={(e) => setFinFormUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-700"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isDryRunningFinSync}
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isDryRunningFinSync ? "Running Dry-Run Sync..." : "Execute Safe Dry-Run Sync (MetisSuite → Votel)"}
                </button>
              </form>

              {/* Per-Deal Multi-Document Financial Rollups */}
              <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Financial Documents Linked per Deal &amp; Contact
                    </h3>
                    <p className="text-xs text-slate-500">
                      Supports multiple Quotations, Invoices, Payments, and Purchase Orders per Votel Deal.
                    </p>
                  </div>
                </div>

                <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                  {finRollups.map((rollup) => {
                    const totalDocs =
                      rollup.quotations.length +
                      rollup.invoices.length +
                      rollup.payments.length +
                      rollup.purchaseOrders.length;

                    return (
                      <div
                        key={rollup.dealId}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold text-slate-900">{rollup.dealTitle}</h4>
                            <p className="text-[11px] text-slate-500">
                              Contact: <strong>{rollup.contactName || "Unlinked"}</strong> • Votel Deal:{" "}
                              <code className="text-[10px] bg-slate-200/70 px-1.5 py-0.5 rounded">
                                {rollup.externalVotelDealId || rollup.dealId}
                              </code>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 font-semibold">
                              Quoted: {formatCurrency(rollup.totals.quotedTotal)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                              Invoiced: {formatCurrency(rollup.totals.invoicedTotal)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              Paid: {formatCurrency(rollup.totals.paidTotal)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                              Balance: {formatCurrency(rollup.totals.outstandingBalance)}
                            </span>
                          </div>
                        </div>

                        {totalDocs === 0 ? (
                          <p className="text-xs text-slate-400 italic">
                            No financial documents linked to this deal yet.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                            {[
                              ...rollup.quotations,
                              ...rollup.invoices,
                              ...rollup.payments,
                              ...rollup.purchaseOrders,
                            ].map((doc) => (
                              <div
                                key={doc.id}
                                className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="uppercase text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                                      {doc.documentType.replace("_", " ")}
                                    </span>
                                    <span className="font-mono font-bold text-slate-900">
                                      {doc.documentNumber}
                                    </span>
                                    {doc.documentType === "quotation" && (
                                      <span className="text-[10px] text-slate-400">Rev {doc.revision}</span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-600 mt-0.5">
                                    Total: <strong>{formatCurrency(doc.totalAmount)}</strong> • Status:{" "}
                                    <span className="font-semibold">{doc.status}</span>
                                    {doc.balanceDue > 0 ? ` • Due: ${formatCurrency(doc.balanceDue)}` : ""}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {doc.documentUrl && (
                                    <a
                                      href={doc.documentUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="p-1 text-slate-400 hover:text-indigo-600"
                                      title="Open document URL"
                                    >
                                      <ExternalLink size={13} />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPayloadPreview(doc.outboundVotelPayload)}
                                    className="px-2 py-1 text-[10px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded border border-indigo-200 cursor-pointer"
                                  >
                                    Inspect Payload
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Outbound Payload Inspector & Sync Audit Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Dry-Run Outbound Votel Payload Preview
                </h3>
                <p className="text-xs text-slate-500">
                  Shows the exact read-only Votel Deal &amp; Contact visibility payload prepared by MetisSuite without modifying live Votel records.
                </p>
                <pre className="bg-slate-900 text-emerald-300 p-4 rounded-xl text-[11px] font-mono overflow-x-auto max-h-72">
                  {JSON.stringify(
                    selectedPayloadPreview ||
                      finRollups[0]?.invoices[0]?.outboundVotelPayload || {
                        info: "Click 'Inspect Payload' or run a Dry-Run Sync to view the CRM API payload",
                      },
                    null,
                    2
                  )}
                </pre>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Phase 5 Sync &amp; Idempotency Audit Logs ({finLogs.length})
                </h3>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {finLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-800">
                          {log.documentType.toUpperCase()} • {log.documentNumber}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          {log.action} ({log.syncMode})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{log.message}</p>
                      <p className="text-[10px] font-mono text-slate-400">
                        Hash: {log.payloadHash.slice(0, 20)}... • {new Date(log.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Deal Modal */}
      {dealModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {editingDeal ? "Edit CRM Deal & Relationship" : "Create New CRM Deal"}
              </h2>
              <button
                type="button"
                onClick={() => setDealModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveDeal} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Deal Title *</label>
                <input
                  type="text"
                  required
                  value={dealForm.title}
                  onChange={(e) => setDealForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Acme Corp — Enterprise Implementation"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Linked Contact</label>
                  <select
                    value={dealForm.contactId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const c = contacts.find((x) => String(x.id) === String(cid));
                      setDealForm((prev) => ({
                        ...prev,
                        contactId: cid,
                        title:
                          !prev.title && c
                            ? `${c.firstName} ${c.lastName} — Service Opportunity`
                            : prev.title,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 bg-white"
                  >
                    <option value="">-- Select Contact --</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.firstName} {c.lastName} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Relationship Role</label>
                  <select
                    value={dealForm.contactRole}
                    onChange={(e) => setDealForm((prev) => ({ ...prev, contactRole: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 bg-white"
                  >
                    {CONTACT_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Deal Value (USD) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={dealForm.value}
                    onChange={(e) => setDealForm((prev) => ({ ...prev, value: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Close Date</label>
                  <input
                    type="date"
                    value={dealForm.expectedCloseDate}
                    onChange={(e) => setDealForm((prev) => ({ ...prev, expectedCloseDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Votel Stage (Upstream)</label>
                  <select
                    value={dealForm.votelStage}
                    onChange={(e) => {
                      const vStage = e.target.value;
                      const rule = mappings.find((m) => m.votelStage === vStage);
                      setDealForm((prev) => ({
                        ...prev,
                        votelStage: vStage,
                        stage: rule ? rule.crmStage : prev.stage,
                        probability: rule ? String(rule.probability) : prev.probability,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 bg-white font-mono"
                  >
                    {mappings.map((m) => (
                      <option key={m.id} value={m.votelStage}>
                        {m.votelStage} → {getStageLabel(m.crmStage)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mapped CRM Stage</label>
                  <select
                    value={dealForm.stage}
                    onChange={(e) => {
                      const cStage = e.target.value as CrmStageId;
                      const rule = mappings.find((m) => m.crmStage === cStage);
                      const def = stages.find((s) => s.id === cStage);
                      setDealForm((prev) => ({
                        ...prev,
                        stage: cStage,
                        votelStage: rule ? rule.votelStage : prev.votelStage,
                        probability: String(rule?.probability ?? def?.defaultProbability ?? prev.probability),
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 bg-white font-semibold"
                  >
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.defaultProbability}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={dealForm.notes}
                  onChange={(e) => setDealForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Votel call notes, next steps, or deal context..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDealModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary hover:bg-[#141738] text-white rounded-lg font-semibold"
                >
                  {editingDeal ? "Save Changes" : "Create Deal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CrmDeals;
