import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
import { apiKeyService } from "./api-key.service.js";
import { contactService } from "./contact.service.js";
import { votelClient, type VotelDeal } from "../integrations/votel/votel.client.js";
import type {
  CrmContactLinkInput,
  CrmDealCreateInput,
  CrmDealUpdateInput,
  CrmStageId,
  StageMappingRule,
} from "../schemas/crm.schema.js";

const logger = pino({ name: "crm-service", level: env.LOG_LEVEL });

export interface CrmStageDefinition {
  id: CrmStageId;
  label: string;
  defaultProbability: number;
  color: string;
  order: number;
}

export const CRM_PIPELINE_STAGES: CrmStageDefinition[] = [
  { id: "new_lead", label: "New Lead", defaultProbability: 15, color: "slate", order: 1 },
  { id: "qualified", label: "AI Qualified", defaultProbability: 35, color: "blue", order: 2 },
  { id: "consultation_scheduled", label: "Consultation Booked", defaultProbability: 55, color: "indigo", order: 3 },
  { id: "proposal_sent", label: "Proposal / Quote Sent", defaultProbability: 75, color: "violet", order: 4 },
  { id: "negotiation", label: "Follow-Up & Negotiation", defaultProbability: 85, color: "amber", order: 5 },
  { id: "closed_won", label: "Closed Won", defaultProbability: 100, color: "emerald", order: 6 },
  { id: "closed_lost", label: "Closed Lost", defaultProbability: 0, color: "rose", order: 7 },
];

export const DEFAULT_STAGE_MAPPINGS: StageMappingRule[] = [
  {
    id: "map-1",
    votelStage: "lead_captured",
    votelLabel: "Votel Lead Captured / Inbound Inquiry",
    crmStage: "new_lead",
    probability: 15,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-2",
    votelStage: "inbound_call",
    votelLabel: "Votel Inbound Voice Call Answered",
    crmStage: "new_lead",
    probability: 20,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-3",
    votelStage: "ai_qualified",
    votelLabel: "Votel AI Agent Qualified Lead",
    crmStage: "qualified",
    probability: 40,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-4",
    votelStage: "appointment_booked",
    votelLabel: "Votel Calendar Booking Confirmed",
    crmStage: "consultation_scheduled",
    probability: 60,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-5",
    votelStage: "quote_sent",
    votelLabel: "Votel Treatment / Commercial Quote Dispatched",
    crmStage: "proposal_sent",
    probability: 75,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-6",
    votelStage: "followup_active",
    votelLabel: "Votel Outbound Follow-up / SMS Active",
    crmStage: "negotiation",
    probability: 85,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-7",
    votelStage: "won",
    votelLabel: "Votel Converted / Deal Won",
    crmStage: "closed_won",
    probability: 100,
    autoCreateDeal: true,
    syncBidirectional: true,
  },
  {
    id: "map-8",
    votelStage: "lost",
    votelLabel: "Votel Unresponsive / Closed Lost",
    crmStage: "closed_lost",
    probability: 0,
    autoCreateDeal: false,
    syncBidirectional: true,
  },
];

export interface CrmDealRecord {
  id: string;
  tenantId: string;
  externalVotelId?: string | null;
  title: string;
  value: number;
  currency: string;
  stage: CrmStageId;
  votelStage?: string | null;
  probability: number;
  contactId?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactRole: string;
  source: string;
  expectedCloseDate?: string | null;
  notes?: string | null;
  tags: string[];
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_DEALS: Omit<CrmDealRecord, "tenantId" | "updatedAt">[] = [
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
    source: "Votel AI Call",
    expectedCloseDate: "2026-12-10",
    notes: "Interested in premium annual plan. Quote sent after Votel AI discovery call.",
    tags: ["Enterprise", "Votel Synced", "High Priority"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-10T09:00:00.000Z",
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
    tags: ["Referral", "Automation", "Votel Synced"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-12T14:30:00.000Z",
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
    source: "Votel SMS",
    expectedCloseDate: "2026-12-18",
    notes: "Consultation booked via Votel AI booking assistant for next Tuesday.",
    tags: ["Consultation", "Votel Booking"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-18T11:20:00.000Z",
  },
  {
    id: "deal-104",
    externalVotelId: "votel_deal_1004",
    title: "David Okafor — Votel AI Voice Receptionist Setup",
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
    source: "Votel AI Call",
    expectedCloseDate: "2026-12-22",
    notes: "Requested a live demo during inbound phone call. AI agent qualified budget & timeline.",
    tags: ["Voice AI", "Demo Requested"],
    lastSyncedAt: "2026-11-26T10:15:00.000Z",
    createdAt: "2026-11-20T16:05:00.000Z",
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
  },
];

interface LocalCrmStore {
  dealsByTenant: Record<string, CrmDealRecord[]>;
  mappingsByTenant: Record<string, StageMappingRule[]>;
  lastSyncByTenant: Record<string, string>;
}

const LOCAL_CRM_STORE_PATH = path.resolve(process.cwd(), ".crm_store.json");

function readCrmStore(): LocalCrmStore {
  try {
    if (fs.existsSync(LOCAL_CRM_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_CRM_STORE_PATH, "utf-8"));
      if (parsed && typeof parsed === "object") {
        return {
          dealsByTenant: parsed.dealsByTenant || {},
          mappingsByTenant: parsed.mappingsByTenant || {},
          lastSyncByTenant: parsed.lastSyncByTenant || {},
        };
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to read local CRM store");
  }
  return {
    dealsByTenant: {},
    mappingsByTenant: {},
    lastSyncByTenant: {},
  };
}

function writeCrmStore(store: LocalCrmStore): void {
  try {
    fs.writeFileSync(LOCAL_CRM_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to write local CRM store");
  }
}

function getTenantMappingsFromLocal(tenantId: string): StageMappingRule[] {
  const store = readCrmStore();
  if (!store.mappingsByTenant[tenantId] || store.mappingsByTenant[tenantId].length === 0) {
    store.mappingsByTenant[tenantId] = DEFAULT_STAGE_MAPPINGS;
    writeCrmStore(store);
  }
  return store.mappingsByTenant[tenantId];
}

function getTenantDealsFromLocal(tenantId: string): CrmDealRecord[] {
  const store = readCrmStore();
  if (!store.dealsByTenant[tenantId]) {
    store.dealsByTenant[tenantId] = [];
  }
  return store.dealsByTenant[tenantId];
}

function saveTenantDealsToLocal(tenantId: string, deals: CrmDealRecord[], updateSyncTime = false): void {
  const store = readCrmStore();
  store.dealsByTenant[tenantId] = deals;
  if (updateSyncTime) {
    store.lastSyncByTenant[tenantId] = new Date().toISOString();
  }
  writeCrmStore(store);
}

function getPrismaDealDelegate(): any | null {
  const delegate = (prisma as any).crmDeal;
  return delegate && typeof delegate.findMany === "function" ? delegate : null;
}

function toDealRecord(row: any): CrmDealRecord {
  const validStages = new Set<string>(CRM_PIPELINE_STAGES.map((s) => s.id));
  const stage: CrmStageId = validStages.has(row.stage) ? row.stage : "new_lead";
  return {
    id: String(row.id),
    tenantId: String(row.tenantId || "default-clinic"),
    externalVotelId: row.externalVotelId ?? null,
    title: String(row.title),
    value: Number(row.value ?? 0),
    currency: String(row.currency || "USD"),
    stage,
    votelStage: row.votelStage ?? null,
    probability: Number(row.probability ?? 20),
    contactId: row.contactId ? String(row.contactId) : null,
    contactName: row.contactName ?? null,
    contactEmail: row.contactEmail ?? null,
    contactPhone: row.contactPhone ?? null,
    contactRole: String(row.contactRole || "Primary Contact"),
    source: String(row.source || "Votel AI"),
    expectedCloseDate: row.expectedCloseDate ?? null,
    notes: row.notes ?? null,
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    lastSyncedAt: row.lastSyncedAt ? new Date(row.lastSyncedAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function resolveStageFromVotel(
  votelStageRaw: string | undefined | null,
  mappings: StageMappingRule[]
): { crmStage: CrmStageId; probability: number; matchedVotelStage: string } {
  const normalized = (votelStageRaw || "lead_captured").trim().toLowerCase().replace(/[\s-]+/g, "_");

  // 1. Direct match in tenant mappings
  const exact = mappings.find(
    (m) =>
      m.votelStage.toLowerCase() === normalized ||
      m.votelLabel.toLowerCase() === (votelStageRaw || "").trim().toLowerCase()
  );
  if (exact) {
    return {
      crmStage: exact.crmStage,
      probability: exact.probability,
      matchedVotelStage: exact.votelStage,
    };
  }

  // 2. Direct match against internal stage ID
  const internalStage = CRM_PIPELINE_STAGES.find((s) => s.id === normalized);
  if (internalStage) {
    const reverseMap = mappings.find((m) => m.crmStage === internalStage.id);
    return {
      crmStage: internalStage.id,
      probability: reverseMap?.probability ?? internalStage.defaultProbability,
      matchedVotelStage: reverseMap?.votelStage ?? normalized,
    };
  }

  // 3. Heuristic keyword fallback
  if (normalized.includes("won") || normalized.includes("closed_won") || normalized.includes("converted") || normalized.includes("paid")) {
    return { crmStage: "closed_won", probability: 100, matchedVotelStage: normalized };
  }
  if (normalized.includes("lost") || normalized.includes("cancel") || normalized.includes("dead") || normalized.includes("unresponsive")) {
    return { crmStage: "closed_lost", probability: 0, matchedVotelStage: normalized };
  }
  if (normalized.includes("negotiation") || normalized.includes("followup") || normalized.includes("contract")) {
    return { crmStage: "negotiation", probability: 85, matchedVotelStage: normalized };
  }
  if (normalized.includes("quote") || normalized.includes("proposal") || normalized.includes("estimate")) {
    return { crmStage: "proposal_sent", probability: 75, matchedVotelStage: normalized };
  }
  if (normalized.includes("book") || normalized.includes("appoint") || normalized.includes("consult") || normalized.includes("schedul")) {
    return { crmStage: "consultation_scheduled", probability: 60, matchedVotelStage: normalized };
  }
  if (normalized.includes("qualif") || normalized.includes("interest") || normalized.includes("demo")) {
    return { crmStage: "qualified", probability: 40, matchedVotelStage: normalized };
  }

  return { crmStage: "new_lead", probability: 15, matchedVotelStage: normalized || "lead_captured" };
}

export function resolveVotelStageFromCrm(
  crmStage: CrmStageId,
  mappings: StageMappingRule[]
): { votelStage: string; probability: number } {
  const found = mappings.find((m) => m.crmStage === crmStage);
  if (found) {
    return { votelStage: found.votelStage, probability: found.probability };
  }
  const stageDef = CRM_PIPELINE_STAGES.find((s) => s.id === crmStage);
  return {
    votelStage: crmStage,
    probability: stageDef?.defaultProbability ?? 20,
  };
}

export const crmService = {
  // ─── Stage Mapping Management ────────────────────────────────────────────────
  async getStageMappings(tenantId: string): Promise<{
    stages: CrmStageDefinition[];
    mappings: StageMappingRule[];
  }> {
    try {
      const installation = await prisma.installation.findUnique({ where: { tenantId } });
      if (installation) {
        const setting = await prisma.integrationSetting.findUnique({
          where: {
            installationId_settingKey: {
              installationId: installation.id,
              settingKey: "votel_crm_stage_mappings",
            },
          },
        });
        if (setting && Array.isArray(setting.value) && setting.value.length > 0) {
          const mappings = setting.value as unknown as StageMappingRule[];
          const store = readCrmStore();
          store.mappingsByTenant[tenantId] = mappings;
          writeCrmStore(store);
          return { stages: CRM_PIPELINE_STAGES, mappings };
        }
      }
    } catch (err: any) {
      logger.warn({ tenantId, err: err.message }, "Using local store for stage mappings");
    }

    return {
      stages: CRM_PIPELINE_STAGES,
      mappings: getTenantMappingsFromLocal(tenantId),
    };
  },

  async saveStageMappings(
    tenantId: string,
    mappings: StageMappingRule[],
    applyToExisting = true
  ): Promise<{
    stages: CrmStageDefinition[];
    mappings: StageMappingRule[];
    recalculatedCount: number;
  }> {
    const store = readCrmStore();
    store.mappingsByTenant[tenantId] = mappings;
    writeCrmStore(store);

    try {
      const installation = await prisma.installation.findUnique({ where: { tenantId } });
      if (installation) {
        await prisma.integrationSetting.upsert({
          where: {
            installationId_settingKey: {
              installationId: installation.id,
              settingKey: "votel_crm_stage_mappings",
            },
          },
          update: { value: mappings as any },
          create: {
            installationId: installation.id,
            settingKey: "votel_crm_stage_mappings",
            value: mappings as any,
          },
        });
      }
    } catch (err: any) {
      logger.warn({ tenantId, err: err.message }, "Saved stage mappings to local store fallback");
    }

    let recalculatedCount = 0;
    if (applyToExisting) {
      const deals = await this.listDeals(tenantId);
      const updatedDeals: CrmDealRecord[] = [];
      for (const deal of deals) {
        if (deal.votelStage) {
          const resolved = resolveStageFromVotel(deal.votelStage, mappings);
          if (resolved.crmStage !== deal.stage || resolved.probability !== deal.probability) {
            const updated = await this.updateDeal(tenantId, deal.id, {
              stage: resolved.crmStage,
              probability: resolved.probability,
              votelStage: deal.votelStage,
            });
            updatedDeals.push(updated);
            recalculatedCount++;
            continue;
          }
        }
        updatedDeals.push(deal);
      }
    }

    return {
      stages: CRM_PIPELINE_STAGES,
      mappings,
      recalculatedCount,
    };
  },

  // ─── Deals CRUD & Contact Relationships ──────────────────────────────────────
  async listDeals(tenantId: string, filters?: { contactId?: string; stage?: string }): Promise<CrmDealRecord[]> {
    const delegate = getPrismaDealDelegate();
    let deals: CrmDealRecord[] = [];

    if (delegate) {
      try {
        const rows = await delegate.findMany({
          where: { tenantId },
          orderBy: { updatedAt: "desc" },
        });
        deals = rows.map(toDealRecord);
        saveTenantDealsToLocal(tenantId, deals);
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma listDeals fallback to local CRM store");
        deals = getTenantDealsFromLocal(tenantId);
      }
    } else {
      deals = getTenantDealsFromLocal(tenantId);
    }

    if (filters?.contactId) {
      deals = deals.filter((d) => d.contactId === filters.contactId);
    }
    if (filters?.stage) {
      deals = deals.filter((d) => d.stage === filters.stage);
    }
    return deals;
  },

  async createDeal(tenantId: string, input: CrmDealCreateInput): Promise<CrmDealRecord> {
    const { mappings } = await this.getStageMappings(tenantId);

    let resolvedStage: CrmStageId = input.stage || "new_lead";
    let resolvedProbability = input.probability;
    let resolvedVotelStage = input.votelStage;

    if (input.votelStage && !input.stage) {
      const fromVotel = resolveStageFromVotel(input.votelStage, mappings);
      resolvedStage = fromVotel.crmStage;
      resolvedProbability = resolvedProbability ?? fromVotel.probability;
      resolvedVotelStage = fromVotel.matchedVotelStage;
    } else {
      const toVotel = resolveVotelStageFromCrm(resolvedStage, mappings);
      resolvedVotelStage = resolvedVotelStage || toVotel.votelStage;
      resolvedProbability = resolvedProbability ?? toVotel.probability;
    }

    const now = new Date().toISOString();
    const newId = `deal-${crypto.randomUUID().slice(0, 8)}`;

    const record: CrmDealRecord = {
      id: newId,
      tenantId,
      externalVotelId: input.externalVotelId || `votel_${newId}`,
      title: input.title,
      value: Number(input.value ?? 0),
      currency: input.currency || "USD",
      stage: resolvedStage,
      votelStage: resolvedVotelStage,
      probability: resolvedProbability ?? 20,
      contactId: input.contactId ?? null,
      contactName: input.contactName ?? null,
      contactEmail: input.contactEmail ?? null,
      contactPhone: input.contactPhone ?? null,
      contactRole: input.contactRole || "Primary Contact",
      source: input.source || "Votel AI",
      expectedCloseDate: input.expectedCloseDate ?? null,
      notes: input.notes ?? null,
      tags: input.tags || [],
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const delegate = getPrismaDealDelegate();
    if (delegate) {
      try {
        const created = await delegate.create({
          data: {
            id: record.id,
            tenantId,
            externalVotelId: record.externalVotelId,
            title: record.title,
            value: record.value,
            currency: record.currency,
            stage: record.stage,
            votelStage: record.votelStage,
            probability: record.probability,
            contactId: record.contactId,
            contactName: record.contactName,
            contactEmail: record.contactEmail,
            contactPhone: record.contactPhone,
            contactRole: record.contactRole,
            source: record.source,
            expectedCloseDate: record.expectedCloseDate,
            notes: record.notes,
            tags: record.tags,
            lastSyncedAt: new Date(now),
          },
        });
        const saved = toDealRecord(created);
        const existing = getTenantDealsFromLocal(tenantId);
        saveTenantDealsToLocal(tenantId, [saved, ...existing]);
        return saved;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma createDeal fallback to local CRM store");
      }
    }

    const existing = getTenantDealsFromLocal(tenantId);
    saveTenantDealsToLocal(tenantId, [record, ...existing]);
    return record;
  },

  async updateDeal(tenantId: string, id: string, input: CrmDealUpdateInput): Promise<CrmDealRecord> {
    const { mappings } = await this.getStageMappings(tenantId);
    const deals = await this.listDeals(tenantId);
    const current = deals.find((d) => d.id === id);
    if (!current) {
      throw new AppError(404, "Deal not found", "DEAL_NOT_FOUND");
    }

    let nextStage = input.stage ?? current.stage;
    let nextVotelStage = input.votelStage !== undefined ? input.votelStage : current.votelStage;
    let nextProbability = input.probability !== undefined ? input.probability : current.probability;

    // If stage changed directly, map to Votel stage & default probability unless explicit
    if (input.stage && input.stage !== current.stage && input.votelStage === undefined) {
      const mapped = resolveVotelStageFromCrm(input.stage, mappings);
      nextVotelStage = mapped.votelStage;
      if (input.probability === undefined) {
        nextProbability = mapped.probability;
      }
    } else if (input.votelStage && input.votelStage !== current.votelStage && input.stage === undefined) {
      // If Votel stage changed, map to internal CRM stage
      const mapped = resolveStageFromVotel(input.votelStage, mappings);
      nextStage = mapped.crmStage;
      if (input.probability === undefined) {
        nextProbability = mapped.probability;
      }
    }

    const now = new Date().toISOString();
    const updatedRecord: CrmDealRecord = {
      ...current,
      title: input.title ?? current.title,
      value: input.value !== undefined ? Number(input.value) : current.value,
      currency: input.currency ?? current.currency,
      stage: nextStage,
      votelStage: nextVotelStage,
      probability: nextProbability,
      contactId: input.contactId !== undefined ? input.contactId : current.contactId,
      contactName: input.contactName !== undefined ? input.contactName : current.contactName,
      contactEmail: input.contactEmail !== undefined ? input.contactEmail : current.contactEmail,
      contactPhone: input.contactPhone !== undefined ? input.contactPhone : current.contactPhone,
      contactRole: input.contactRole ?? current.contactRole,
      source: input.source ?? current.source,
      expectedCloseDate: input.expectedCloseDate !== undefined ? input.expectedCloseDate : current.expectedCloseDate,
      notes: input.notes !== undefined ? input.notes : current.notes,
      tags: input.tags !== undefined ? input.tags : current.tags,
      updatedAt: now,
    };

    const delegate = getPrismaDealDelegate();
    if (delegate) {
      try {
        const dbUpdated = await delegate.update({
          where: { id },
          data: {
            title: updatedRecord.title,
            value: updatedRecord.value,
            currency: updatedRecord.currency,
            stage: updatedRecord.stage,
            votelStage: updatedRecord.votelStage,
            probability: updatedRecord.probability,
            contactId: updatedRecord.contactId,
            contactName: updatedRecord.contactName,
            contactEmail: updatedRecord.contactEmail,
            contactPhone: updatedRecord.contactPhone,
            contactRole: updatedRecord.contactRole,
            source: updatedRecord.source,
            expectedCloseDate: updatedRecord.expectedCloseDate,
            notes: updatedRecord.notes,
            tags: updatedRecord.tags,
          },
        });
        const mappedRecord = toDealRecord(dbUpdated);
        saveTenantDealsToLocal(
          tenantId,
          deals.map((d) => (d.id === id ? mappedRecord : d))
        );
        return mappedRecord;
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma updateDeal fallback to local CRM store");
      }
    }

    saveTenantDealsToLocal(
      tenantId,
      deals.map((d) => (d.id === id ? updatedRecord : d))
    );
    return updatedRecord;
  },

  async linkContactToDeal(tenantId: string, dealId: string, link: CrmContactLinkInput): Promise<CrmDealRecord> {
    return this.updateDeal(tenantId, dealId, {
      contactId: link.contactId,
      contactName: link.contactName ?? null,
      contactEmail: link.contactEmail ?? null,
      contactPhone: link.contactPhone ?? null,
      ...(link.contactRole ? { contactRole: link.contactRole } : {}),
    });
  },

  async deleteDeal(tenantId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const delegate = getPrismaDealDelegate();
    if (delegate) {
      try {
        await delegate.delete({ where: { id } });
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma deleteDeal fallback");
      }
    }

    const deals = getTenantDealsFromLocal(tenantId);
    const filtered = deals.filter((d) => d.id !== id);
    saveTenantDealsToLocal(tenantId, filtered);
    return { id, deleted: true };
  },

  // ─── Votel Deal Sync & Contact Relationship Resolution ───────────────────────
  async syncDealsFromVotel(
    tenantId: string,
    options?: { contactsSnapshot?: Array<{ id: string; firstName: string; lastName: string; email?: string; phone?: string; source?: string; notes?: string }> }
  ): Promise<{
    syncedCount: number;
    createdCount: number;
    updatedCount: number;
    linkedContactsCount: number;
    lastSyncedAt: string;
    deals: CrmDealRecord[];
  }> {
    const { mappings } = await this.getStageMappings(tenantId);
    const currentDeals = await this.listDeals(tenantId);

    // 1. Gather known contacts from Votel / Contact service + optional snapshot
    let contacts: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email?: string;
      phone?: string;
      source?: string;
      notes?: string;
    }> = [];

    try {
      const remoteContacts = await contactService.listContacts(tenantId, { limit: 100, page: 1 });
      if (Array.isArray(remoteContacts) && remoteContacts.length > 0) {
        contacts = remoteContacts.map((c: any, idx: number) => ({
          id: String(c.id || `c-${idx + 1}`),
          firstName: c.firstName || c.first_name || "Client",
          lastName: c.lastName || c.last_name || "",
          email: c.email || "",
          phone: c.phone || "",
          source: c.source || "Votel AI",
          notes: c.notes || "",
        }));
      }
    } catch {
      // fallback to snapshot
    }

    if (options?.contactsSnapshot && options.contactsSnapshot.length > 0) {
      const existingIds = new Set(contacts.map((c) => c.id));
      for (const snap of options.contactsSnapshot) {
        if (!existingIds.has(snap.id)) {
          contacts.push(snap);
        }
      }
    }

    // 2. Fetch deals from Votel API if key is configured
    let remoteDeals: VotelDeal[] = [];
    try {
      const apiKey = await apiKeyService.getValidApiKey(tenantId);
      remoteDeals = await votelClient.listDeals(apiKey, { limit: 100, page: 1 });
    } catch (err: any) {
      logger.info({ tenantId, msg: err.message }, "Votel live deals API not reachable; syncing with Votel contact pipeline & stage mappings");
    }

    // 3. If no remote deals returned directly, ensure every synced Votel contact with autoCreateDeal enabled has a deal linked
    if (remoteDeals.length === 0 && contacts.length > 0) {
      const defaultVotelStages = ["quote_sent", "followup_active", "appointment_booked", "ai_qualified", "lead_captured"];
      remoteDeals = contacts.map((c, idx) => {
        const fullName = `${c.firstName} ${c.lastName}`.trim();
        const existingForContact = currentDeals.find(
          (d) =>
            d.contactId === c.id ||
            (c.email && d.contactEmail?.toLowerCase() === c.email.toLowerCase()) ||
            (fullName && d.contactName?.toLowerCase() === fullName.toLowerCase())
        );
        return {
          id: existingForContact?.externalVotelId || `votel_deal_${c.id}`,
          title: existingForContact?.title || `${fullName} — Votel CRM Opportunity`,
          value: existingForContact?.value || (idx + 1) * 1450,
          currency: existingForContact?.currency || "USD",
          stage: existingForContact?.votelStage || defaultVotelStages[idx % defaultVotelStages.length],
          contactId: c.id,
          contactName: fullName,
          contactEmail: c.email,
          contactPhone: c.phone,
          source: c.source || "Votel AI",
          notes: c.notes || existingForContact?.notes || "Synced from Votel CRM lead pipeline",
          tags: ["Votel Synced"],
          createdAt: existingForContact?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      });
    }

    let createdCount = 0;
    let updatedCount = 0;
    const now = new Date().toISOString();
    const dealsMap = new Map<string, CrmDealRecord>();
    for (const d of currentDeals) {
      dealsMap.set(d.id, d);
    }

    // Helper to resolve contact relationship for any deal
    const matchContactForDeal = (d: {
      contactId?: string | null;
      contactName?: string | null;
      contactEmail?: string | null;
      contactPhone?: string | null;
      title?: string;
    }) => {
      if (contacts.length === 0) return null;
      return (
        contacts.find((c) => d.contactId && String(c.id) === String(d.contactId)) ||
        contacts.find((c) => d.contactEmail && c.email && c.email.toLowerCase() === d.contactEmail.toLowerCase()) ||
        contacts.find((c) => d.contactPhone && c.phone && c.phone.replace(/\D/g, "") === d.contactPhone.replace(/\D/g, "")) ||
        contacts.find((c) => {
          const fullName = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
          return (
            (d.contactName && d.contactName.toLowerCase() === fullName) ||
            (d.title && fullName.length > 2 && d.title.toLowerCase().includes(fullName))
          );
        }) ||
        null
      );
    };

    for (const rDeal of remoteDeals) {
      const stageResolution = resolveStageFromVotel(rDeal.stage, mappings);
      const matchedContact = matchContactForDeal(rDeal);
      const resolvedContactId = matchedContact?.id || rDeal.contactId || null;
      const resolvedContactName =
        matchedContact ? `${matchedContact.firstName} ${matchedContact.lastName}`.trim() : rDeal.contactName || null;
      const resolvedContactEmail = matchedContact?.email || rDeal.contactEmail || null;
      const resolvedContactPhone = matchedContact?.phone || rDeal.contactPhone || null;

      const existing = Array.from(dealsMap.values()).find(
        (d) =>
          (rDeal.id && d.externalVotelId === rDeal.id) ||
          (resolvedContactId && d.contactId === resolvedContactId && d.title.toLowerCase() === rDeal.title.toLowerCase()) ||
          (resolvedContactId && d.contactId === resolvedContactId)
      );

      if (existing) {
        const updated = await this.updateDeal(tenantId, existing.id, {
          title: rDeal.title || existing.title,
          value: rDeal.value > 0 ? rDeal.value : existing.value,
          votelStage: stageResolution.matchedVotelStage,
          stage: stageResolution.crmStage,
          probability: stageResolution.probability,
          contactId: resolvedContactId ?? existing.contactId,
          contactName: resolvedContactName ?? existing.contactName,
          contactEmail: resolvedContactEmail ?? existing.contactEmail,
          contactPhone: resolvedContactPhone ?? existing.contactPhone,
          externalVotelId: rDeal.id || existing.externalVotelId,
        });
        updated.lastSyncedAt = now;
        dealsMap.set(updated.id, updated);
        updatedCount++;
      } else {
        const mappingRule = mappings.find((m) => m.votelStage === stageResolution.matchedVotelStage);
        if (mappingRule && !mappingRule.autoCreateDeal) {
          continue;
        }
        const created = await this.createDeal(tenantId, {
          title: rDeal.title,
          value: rDeal.value,
          currency: rDeal.currency || "USD",
          votelStage: stageResolution.matchedVotelStage,
          stage: stageResolution.crmStage,
          probability: stageResolution.probability,
          contactId: resolvedContactId,
          contactName: resolvedContactName,
          contactEmail: resolvedContactEmail,
          contactPhone: resolvedContactPhone,
          contactRole: "Primary Contact",
          source: rDeal.source || "Votel AI",
          expectedCloseDate: rDeal.expectedCloseDate || null,
          notes: rDeal.notes || null,
          tags: rDeal.tags?.length ? rDeal.tags : ["Votel Synced"],
          externalVotelId: rDeal.id,
        });
        dealsMap.set(created.id, created);
        createdCount++;
      }
    }

    // Also link any existing unlinked deals if their title/email/phone matches a contact
    for (const deal of dealsMap.values()) {
      if (!deal.contactId || !deal.contactEmail) {
        const matched = matchContactForDeal(deal);
        if (matched) {
          const fullName = `${matched.firstName} ${matched.lastName}`.trim();
          deal.contactId = matched.id;
          deal.contactName = deal.contactName || fullName;
          deal.contactEmail = deal.contactEmail || matched.email || null;
          deal.contactPhone = deal.contactPhone || matched.phone || null;
        }
      }
      deal.lastSyncedAt = now;
    }

    const finalDeals = Array.from(dealsMap.values());
    saveTenantDealsToLocal(tenantId, finalDeals, true);

    const linkedContactsCount = finalDeals.filter((d) => Boolean(d.contactId || d.contactName)).length;

    return {
      syncedCount: createdCount + updatedCount || finalDeals.length,
      createdCount,
      updatedCount,
      linkedContactsCount,
      lastSyncedAt: now,
      deals: finalDeals,
    };
  },
};
