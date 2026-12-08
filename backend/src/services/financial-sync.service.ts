import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
import { crmService, type CrmDealRecord } from "./crm.service.js";
import type {
  FinancialDocType,
  FinancialDocumentSyncInput,
} from "../schemas/financial-sync.schema.js";

const logger = pino({ name: "financial-sync-service", level: env.LOG_LEVEL });

export const ORIGIN_SOURCE_TAG = "metissuite_erp";
export const SYNC_DIRECTION = "METISSUITE_TO_VOTEL";

/**
 * Capability Audit Report documenting which Votel endpoints exist vs. which
 * financial document resources are unsupported natively in Votel and mapped
 * via Deal / Contact metadata instead.
 */
export const VOTEL_FINANCIAL_CAPABILITY_MATRIX = {
  sourceOfTruth: "MetisSuite ERP",
  syncDirection: SYNC_DIRECTION,
  supportedVotelEndpointsUsed: [
    {
      endpoint: "PATCH /api/leads/:id (or PATCH /api/contacts/:id)",
      capability: "Sync financial status tags and customFields summary onto linked Votel Contact",
    },
    {
      endpoint: "PATCH /api/deals/:id",
      capability: "Sync aggregated financial visibility notes and deal value onto linked Votel Deal",
    },
  ],
  unsupportedNativeVotelEndpoints: [
    {
      resource: "Native Quotations API (/api/quotations)",
      status: "UNSUPPORTED_IN_VOTEL",
      handling: "Mapped as read-only Quotation summary (number, status, total, revision, documentUrl) in Votel Deal notes & Contact customFields",
    },
    {
      resource: "Native Invoices & Line Items API (/api/invoices)",
      status: "UNSUPPORTED_IN_VOTEL",
      handling: "Mapped as read-only Invoice summary (number, status, total, dueDate, paidAmount, balanceDue, documentUrl) on Votel Deal & Contact",
    },
    {
      resource: "Native Payment Ledger & Checkout Processing (/api/payments)",
      status: "UNSUPPORTED_IN_VOTEL",
      handling: "Payment processing remains strictly in MetisSuite. Votel receives read-only payment status summary & balance updates",
    },
    {
      resource: "Native Purchase Orders & Supplier Procurement (/api/purchase-orders)",
      status: "UNSUPPORTED_IN_VOTEL",
      handling: "Mapped as read-only PO visibility (PO number, supplier, total, approvalStatus, deliveryStatus, documentUrl) on linked Votel Deal",
    },
  ],
};

export interface FinancialSyncRecord {
  id: string;
  tenantId: string;
  documentType: FinancialDocType;
  documentId: string;
  documentNumber: string;
  dealId: string;
  externalVotelDealId?: string | null;
  contactId?: string | null;
  externalVotelContactId?: string | null;
  status: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  revision: number;
  documentUrl?: string | null;
  metadataPayload: Record<string, any>;
  outboundVotelPayload: Record<string, any>;
  payloadHash: string;
  idempotencyKey: string;
  syncStatus:
    | "queued"
    | "dry_run_recorded"
    | "synced"
    | "skipped_idempotent"
    | "retry_scheduled"
    | "dead_letter";
  syncMode: "disabled_flag" | "dry_run" | "live";
  originSource: string;
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: string | null;
  lastErrorCode?: string | null;
  lastError?: string | null;
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialSyncAuditLog {
  id: string;
  tenantId: string;
  recordId: string;
  documentType: FinancialDocType;
  documentNumber: string;
  dealId: string;
  contactId?: string | null;
  action: "dry_run_sync" | "idempotent_skip" | "retry_scheduled" | "dead_letter" | "outbound_blocked_flag";
  syncMode: "disabled_flag" | "dry_run" | "live";
  payloadHash: string;
  message: string;
  timestamp: string;
}

export interface DealFinancialRollup {
  dealId: string;
  dealTitle: string;
  externalVotelDealId?: string | null;
  contactId?: string | null;
  contactName?: string | null;
  quotations: FinancialSyncRecord[];
  invoices: FinancialSyncRecord[];
  payments: FinancialSyncRecord[];
  purchaseOrders: FinancialSyncRecord[];
  totals: {
    quotedTotal: number;
    acceptedQuoteTotal: number;
    invoicedTotal: number;
    paidTotal: number;
    outstandingBalance: number;
    poCommittedTotal: number;
  };
}

interface LocalFinancialSyncStore {
  recordsByTenant: Record<string, FinancialSyncRecord[]>;
  logsByTenant: Record<string, FinancialSyncAuditLog[]>;
}

const LOCAL_FIN_STORE_PATH = path.resolve(process.cwd(), ".financial_sync_store.json");

const DEFAULT_SEED_DOCS: FinancialDocumentSyncInput[] = [
  // Deal 101 (Jane Smith) - Multiple Quotations (Revisions 1 & 2), Invoice, Payment, and PO
  {
    documentType: "quotation",
    documentId: "quot-101-r1",
    documentNumber: "QT-2026-001",
    dealId: "deal-101",
    contactId: "1",
    status: "accepted",
    subtotal: 5000,
    discountAmount: 200,
    taxAmount: 0,
    total: 4800,
    currency: "USD",
    revision: 2,
    issueDate: "2026-10-18",
    validUntil: "2026-11-18",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-quotation-quot-101",
    notes: "Revision 2 accepted by Jane Smith",
  },
  {
    documentType: "invoice",
    documentId: "inv-101",
    documentNumber: "INV-2026-001",
    dealId: "deal-101",
    contactId: "1",
    status: "partially_paid",
    subtotal: 4800,
    discountAmount: 0,
    taxAmount: 0,
    freightAmount: 0,
    total: 4800,
    amountPaid: 2400,
    balanceDue: 2400,
    currency: "USD",
    issueDate: "2026-10-20",
    dueDate: "2026-11-20",
    quoteNumber: "QT-2026-001",
    purchaseOrderNumber: "PO-2026-001",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-invoice-inv-101",
    notes: "50% milestone deposit received; remaining $2,400 due on completion",
  },
  {
    documentType: "payment",
    documentId: "pay-101-1",
    documentNumber: "PAY-2026-001",
    dealId: "deal-101",
    contactId: "1",
    invoiceId: "inv-101",
    invoiceNumber: "INV-2026-001",
    paymentStatus: "partially_paid",
    amount: 2400,
    paidAmountTotal: 2400,
    outstandingBalance: 2400,
    currency: "USD",
    paymentMethod: "ACH Wire Transfer",
    paidAt: "2026-10-21T14:30:00.000Z",
    notes: "Initial 50% milestone payment cleared",
  },
  {
    documentType: "purchase_order",
    documentId: "po-101",
    documentNumber: "PO-2026-001",
    dealId: "deal-101",
    contactId: "1",
    supplierName: "MedSupply Direct Ltd",
    supplierEmail: "orders@medsupplydirect.com",
    subtotal: 980,
    discountAmount: 0,
    taxAmount: 49,
    total: 1029,
    amountPaid: 1029,
    balanceDue: 0,
    currency: "USD",
    approvalStatus: "approved",
    deliveryStatus: "received",
    issueDate: "2026-10-10",
    deliveryDate: "2026-10-20",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-purchase_order-po-101",
    notes: "Hardware & onboarding kit fulfilled",
  },
  // Deal 102 (Michael Chen) - Quotation, Invoice, Purchase Order
  {
    documentType: "quotation",
    documentId: "quot-102",
    documentNumber: "QT-2026-002",
    dealId: "deal-102",
    contactId: "2",
    status: "sent",
    subtotal: 8500,
    discountAmount: 0,
    taxAmount: 0,
    total: 8500,
    currency: "USD",
    revision: 1,
    issueDate: "2026-10-24",
    validUntil: "2026-11-24",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-quotation-quot-102",
    notes: "Multi-location automation proposal sent",
  },
  {
    documentType: "invoice",
    documentId: "inv-102",
    documentNumber: "INV-2026-002",
    dealId: "deal-102",
    contactId: "2",
    status: "sent",
    subtotal: 8500,
    discountAmount: 850,
    taxAmount: 0,
    freightAmount: 0,
    total: 7650,
    amountPaid: 0,
    balanceDue: 7650,
    currency: "USD",
    issueDate: "2026-10-25",
    dueDate: "2026-11-15",
    quoteNumber: "QT-2026-002",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-invoice-inv-102",
    notes: "10% loyalty discount applied",
  },
  {
    documentType: "purchase_order",
    documentId: "po-102",
    documentNumber: "PO-2026-002",
    dealId: "deal-102",
    contactId: "2",
    supplierName: "Apex Surgical Implants Co.",
    supplierEmail: "support@apeximplants.io",
    subtotal: 1400,
    discountAmount: 140,
    taxAmount: 0,
    total: 1260,
    amountPaid: 0,
    balanceDue: 1260,
    currency: "USD",
    approvalStatus: "approved",
    deliveryStatus: "ordered",
    issueDate: "2026-10-21",
    deliveryDate: "2026-11-04",
    documentUrl: "https://drive.google.com/drive/my-drive?preview=gdrive-purchase_order-po-102",
    notes: "Dispatched via express courier",
  },
];

export function isFinancialSyncFeatureEnabled(): boolean {
  return env.VOTEL_FINANCIAL_SYNC_ENABLED === "true";
}

export function isFinancialSyncDryRun(overrideDryRun?: boolean): boolean {
  if (!isFinancialSyncFeatureEnabled()) return true;
  if (env.VOTEL_FINANCIAL_SYNC_DRY_RUN !== "false") return true;
  return overrideDryRun !== false;
}

/**
 * Webhook Loop Prevention:
 * Detects if an incoming webhook or polled record originated from MetisSuite's
 * outbound financial sync so we never re-trigger a sync loop.
 */
export function isOutboundEchoEvent(payload: Record<string, any> | null | undefined): boolean {
  if (!payload || typeof payload !== "object") return false;
  if (payload.originSource === ORIGIN_SOURCE_TAG) return true;
  if (payload.syncDirection === SYNC_DIRECTION) return true;
  if (payload.metadata?.originSource === ORIGIN_SOURCE_TAG) return true;
  if (payload.customFields?.metissuite_origin === ORIGIN_SOURCE_TAG) return true;
  if (Array.isArray(payload.tags) && payload.tags.includes("metissuite_fin_sync_echo")) return true;
  return false;
}

/**
 * Computes a deterministic SHA-256 hash over canonical financial document fields
 * for idempotency checking.
 */
export function computeFinancialPayloadHash(
  tenantId: string,
  input: FinancialDocumentSyncInput
): { payloadHash: string; idempotencyKey: string } {
  const canonical = JSON.stringify({
    tenantId,
    documentType: input.documentType,
    documentId: input.documentId,
    documentNumber: input.documentNumber,
    dealId: input.dealId,
    contactId: input.contactId || null,
    ...(input.documentType === "quotation"
      ? {
          status: input.status,
          total: Number(input.total),
          revision: Number(input.revision),
          validUntil: input.validUntil || null,
          documentUrl: input.documentUrl || null,
        }
      : input.documentType === "invoice"
        ? {
            status: input.status,
            total: Number(input.total),
            amountPaid: Number(input.amountPaid),
            balanceDue: Number(input.balanceDue),
            dueDate: input.dueDate || null,
            documentUrl: input.documentUrl || null,
          }
        : input.documentType === "payment"
          ? {
              paymentStatus: input.paymentStatus,
              amount: Number(input.amount),
              paidAmountTotal: Number(input.paidAmountTotal),
              outstandingBalance: Number(input.outstandingBalance),
              invoiceId: input.invoiceId,
            }
          : {
              supplierName: input.supplierName,
              total: Number(input.total),
              approvalStatus: input.approvalStatus,
              deliveryStatus: input.deliveryStatus,
              documentUrl: input.documentUrl || null,
            }),
  });

  const payloadHash = crypto.createHash("sha256").update(canonical).digest("hex");
  const idempotencyKey = `fin_${tenantId}_${input.documentType}_${input.documentId}_${input.dealId}_${payloadHash.slice(0, 16)}`;
  return { payloadHash, idempotencyKey };
}

/**
 * Calculates exponential backoff retry timestamp for failed sync items.
 */
export function calculateNextRetryAt(attempts: number, baseDelayMs = 30000): Date {
  const exponent = Math.max(0, Math.min(attempts, 6));
  const delay = baseDelayMs * Math.pow(2, exponent);
  return new Date(Date.now() + delay);
}

/**
 * Builds the read-only Votel CRM outbound visibility payload for a financial document
 * using only existing Votel Contact customFields/tags and Deal metadata/notes.
 */
export function buildOutboundVotelPayload(
  input: FinancialDocumentSyncInput,
  deal?: CrmDealRecord | null
): Record<string, any> {
  const externalVotelDealId = deal?.externalVotelId || `votel_${input.dealId}`;
  const externalVotelContactId = input.contactId || deal?.contactId || null;

  const baseEnvelope = {
    syncDirection: SYNC_DIRECTION,
    originSource: ORIGIN_SOURCE_TAG,
    readOnlyInVotel: true,
    targetVotelDealId: externalVotelDealId,
    targetVotelContactId: externalVotelContactId,
  };

  if (input.documentType === "quotation") {
    return {
      ...baseEnvelope,
      votelDealPatch: {
        endpoint: `PATCH /api/deals/${externalVotelDealId}`,
        body: {
          notes: `[MetisSuite Quotation ${input.documentNumber} (Rev ${input.revision})] Status: ${input.status.toUpperCase()} | Total: ${input.currency} ${input.total.toFixed(2)} | Valid Until: ${input.validUntil || "N/A"}${input.documentUrl ? ` | View: ${input.documentUrl}` : ""}`,
        },
      },
      votelContactPatch: externalVotelContactId
        ? {
            endpoint: `PATCH /api/leads/${externalVotelContactId}`,
            body: {
              tags: [`quote:${input.status}`, `quote_rev:${input.revision}`],
              customFields: {
                metissuite_origin: ORIGIN_SOURCE_TAG,
                latest_quote_number: input.documentNumber,
                latest_quote_status: input.status,
                latest_quote_total: input.total,
                latest_quote_revision: input.revision,
                latest_quote_url: input.documentUrl || null,
              },
            },
          }
        : null,
    };
  }

  if (input.documentType === "invoice") {
    return {
      ...baseEnvelope,
      votelDealPatch: {
        endpoint: `PATCH /api/deals/${externalVotelDealId}`,
        body: {
          notes: `[MetisSuite Invoice ${input.documentNumber}] Status: ${input.status.toUpperCase()} | Total: ${input.currency} ${input.total.toFixed(2)} | Paid: ${input.currency} ${input.amountPaid.toFixed(2)} | Balance Due: ${input.currency} ${input.balanceDue.toFixed(2)} | Due: ${input.dueDate || "N/A"}${input.documentUrl ? ` | View: ${input.documentUrl}` : ""}`,
        },
      },
      votelContactPatch: externalVotelContactId
        ? {
            endpoint: `PATCH /api/leads/${externalVotelContactId}`,
            body: {
              tags: [`invoice:${input.status}`, input.balanceDue > 0 ? "balance_due" : "invoice_settled"],
              customFields: {
                metissuite_origin: ORIGIN_SOURCE_TAG,
                latest_invoice_number: input.documentNumber,
                latest_invoice_status: input.status,
                latest_invoice_total: input.total,
                latest_invoice_paid: input.amountPaid,
                latest_invoice_balance_due: input.balanceDue,
                latest_invoice_due_date: input.dueDate || null,
                latest_invoice_url: input.documentUrl || null,
              },
            },
          }
        : null,
    };
  }

  if (input.documentType === "payment") {
    return {
      ...baseEnvelope,
      votelDealPatch: {
        endpoint: `PATCH /api/deals/${externalVotelDealId}`,
        body: {
          notes: `[MetisSuite Payment ${input.documentNumber} for Invoice ${input.invoiceNumber}] Payment Status: ${input.paymentStatus.toUpperCase()} | Paid: ${input.currency} ${input.amount.toFixed(2)} (${input.paymentMethod}) | Total Paid: ${input.currency} ${input.paidAmountTotal.toFixed(2)} | Remaining Balance: ${input.currency} ${input.outstandingBalance.toFixed(2)}`,
        },
      },
      votelContactPatch: externalVotelContactId
        ? {
            endpoint: `PATCH /api/leads/${externalVotelContactId}`,
            body: {
              tags: [`payment:${input.paymentStatus}`],
              customFields: {
                metissuite_origin: ORIGIN_SOURCE_TAG,
                last_payment_reference: input.documentNumber,
                last_payment_invoice: input.invoiceNumber,
                last_payment_status: input.paymentStatus,
                last_payment_amount: input.amount,
                total_paid_amount: input.paidAmountTotal,
                outstanding_balance: input.outstandingBalance,
                last_payment_at: input.paidAt || new Date().toISOString(),
              },
            },
          }
        : null,
    };
  }

  // purchase_order
  return {
    ...baseEnvelope,
    votelDealPatch: {
      endpoint: `PATCH /api/deals/${externalVotelDealId}`,
      body: {
        notes: `[MetisSuite PO ${input.documentNumber}] Supplier: ${input.supplierName} | Total: ${input.currency} ${input.total.toFixed(2)} | Approval: ${input.approvalStatus.toUpperCase()} | Delivery: ${input.deliveryStatus.toUpperCase()}${input.documentUrl ? ` | View: ${input.documentUrl}` : ""}`,
      },
    },
    votelContactPatch: externalVotelContactId
      ? {
          endpoint: `PATCH /api/leads/${externalVotelContactId}`,
          body: {
            tags: [`po_approval:${input.approvalStatus}`, `po_delivery:${input.deliveryStatus}`],
            customFields: {
              metissuite_origin: ORIGIN_SOURCE_TAG,
              latest_po_number: input.documentNumber,
              latest_po_supplier: input.supplierName,
              latest_po_total: input.total,
              latest_po_approval_status: input.approvalStatus,
              latest_po_delivery_status: input.deliveryStatus,
              latest_po_url: input.documentUrl || null,
            },
          },
        }
      : null,
  };
}

function readLocalFinancialStore(): LocalFinancialSyncStore {
  try {
    if (fs.existsSync(LOCAL_FIN_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_FIN_STORE_PATH, "utf-8"));
      if (parsed && typeof parsed === "object") {
        return {
          recordsByTenant: parsed.recordsByTenant || {},
          logsByTenant: parsed.logsByTenant || {},
        };
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to read local financial sync store");
  }
  return { recordsByTenant: {}, logsByTenant: {} };
}

function writeLocalFinancialStore(store: LocalFinancialSyncStore): void {
  try {
    fs.writeFileSync(LOCAL_FIN_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to write local financial sync store");
  }
}

function inputToRecordFields(input: FinancialDocumentSyncInput) {
  if (input.documentType === "quotation") {
    return {
      status: input.status,
      totalAmount: Number(input.total),
      paidAmount: 0,
      balanceDue: 0,
      revision: Number(input.revision || 1),
      documentUrl: input.documentUrl || null,
    };
  }
  if (input.documentType === "invoice") {
    return {
      status: input.status,
      totalAmount: Number(input.total),
      paidAmount: Number(input.amountPaid || 0),
      balanceDue: Number(input.balanceDue || 0),
      revision: 1,
      documentUrl: input.documentUrl || null,
    };
  }
  if (input.documentType === "payment") {
    return {
      status: input.paymentStatus,
      totalAmount: Number(input.amount),
      paidAmount: Number(input.paidAmountTotal),
      balanceDue: Number(input.outstandingBalance),
      revision: 1,
      documentUrl: null,
    };
  }
  return {
    status: `${input.approvalStatus}:${input.deliveryStatus}`,
    totalAmount: Number(input.total),
    paidAmount: Number(input.amountPaid || 0),
    balanceDue: Number(input.balanceDue || 0),
    revision: 1,
    documentUrl: input.documentUrl || null,
  };
}

export const financialSyncService = {
  getSafetyStatus() {
    const featureEnabled = isFinancialSyncFeatureEnabled();
    const dryRun = isFinancialSyncDryRun();
    return {
      phase: "Phase 5 — Financial Document Synchronization (MetisSuite -> Votel)",
      sourceOfTruth: "MetisSuite ERP",
      syncDirection: SYNC_DIRECTION,
      featureFlagEnabled: featureEnabled,
      dryRunMode: dryRun,
      liveVotelWritesBlocked: !featureEnabled || dryRun,
      maxRetryAttempts: env.VOTEL_FINANCIAL_SYNC_MAX_ATTEMPTS,
      capabilityMatrix: VOTEL_FINANCIAL_CAPABILITY_MATRIX,
    };
  },

  async ensureSeeded(tenantId: string): Promise<FinancialSyncRecord[]> {
    const store = readLocalFinancialStore();
    if (!store.recordsByTenant[tenantId]) {
      store.recordsByTenant[tenantId] = [];
      store.logsByTenant[tenantId] = store.logsByTenant[tenantId] || [];
      writeLocalFinancialStore(store);
    }
    return store.recordsByTenant[tenantId] || [];
  },

  async listSyncRecords(
    tenantId: string,
    filters?: { dealId?: string; contactId?: string; documentType?: FinancialDocType }
  ): Promise<FinancialSyncRecord[]> {
    let records = await this.ensureSeeded(tenantId);
    if (filters?.dealId) {
      records = records.filter((r) => r.dealId === filters.dealId);
    }
    if (filters?.contactId) {
      records = records.filter((r) => r.contactId === filters.contactId);
    }
    if (filters?.documentType) {
      records = records.filter((r) => r.documentType === filters.documentType);
    }
    return records;
  },

  async listSyncLogs(tenantId: string, limit = 50): Promise<FinancialSyncAuditLog[]> {
    await this.ensureSeeded(tenantId);
    const store = readLocalFinancialStore();
    const logs = store.logsByTenant[tenantId] || [];
    return logs.slice(0, limit);
  },

  /**
   * Synchronizes a single MetisSuite financial document (Quotation, Invoice, Payment, or PO)
   * to Votel Deal & Contact visibility.
   *
   * PRODUCTION SAFETY ENFORCEMENT:
   * - Never performs live HTTP writes to Votel when `VOTEL_FINANCIAL_SYNC_ENABLED !== "true"`
   *   or when `dryRun` is enabled.
   * - Enforces idempotency via SHA-256 payload hashing.
   * - Blocks webhook echo loops via `isOutboundEchoEvent`.
   */
  async syncDocumentToVotel(
    tenantId: string,
    input: FinancialDocumentSyncInput,
    options?: { dryRun?: boolean; forceResync?: boolean; simulateUpstreamFailure?: boolean }
  ): Promise<{
    record: FinancialSyncRecord;
    idempotentSkipped: boolean;
    liveWriteExecuted: false;
    log: FinancialSyncAuditLog;
  }> {
    if (isOutboundEchoEvent(input as any)) {
      throw new AppError(400, "Ignored outbound echo event to prevent webhook sync loop", "WEBHOOK_LOOP_DETECTED");
    }

    const deals = await crmService.listDeals(tenantId);
    const linkedDeal = deals.find((d) => d.id === input.dealId) || null;
    const resolvedContactId = input.contactId || linkedDeal?.contactId || null;

    const normalizedInput: FinancialDocumentSyncInput = {
      ...input,
      contactId: resolvedContactId,
    };

    const { payloadHash, idempotencyKey } = computeFinancialPayloadHash(tenantId, normalizedInput);
    const store = readLocalFinancialStore();
    const tenantRecords = store.recordsByTenant[tenantId] || [];
    const tenantLogs = store.logsByTenant[tenantId] || [];

    const existingIdx = tenantRecords.findIndex(
      (r) =>
        r.documentType === normalizedInput.documentType &&
        r.documentId === normalizedInput.documentId &&
        r.dealId === normalizedInput.dealId
    );
    const existing = existingIdx >= 0 ? tenantRecords[existingIdx] : null;

    const featureEnabled = isFinancialSyncFeatureEnabled();
    const dryRun = isFinancialSyncDryRun(options?.dryRun);
    const syncMode: FinancialSyncRecord["syncMode"] = !featureEnabled
      ? "disabled_flag"
      : dryRun
        ? "dry_run"
        : "live";

    const now = new Date().toISOString();

    // 1. Idempotency check: if payload hash hasn't changed and not forced, skip duplicate dispatch
    if (
      existing &&
      existing.payloadHash === payloadHash &&
      !options?.forceResync &&
      !options?.simulateUpstreamFailure
    ) {
      const skippedRecord: FinancialSyncRecord = {
        ...existing,
        syncStatus: "skipped_idempotent",
        updatedAt: now,
      };
      tenantRecords[existingIdx] = skippedRecord;
      const log: FinancialSyncAuditLog = {
        id: `flog-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        recordId: skippedRecord.id,
        documentType: skippedRecord.documentType,
        documentNumber: skippedRecord.documentNumber,
        dealId: skippedRecord.dealId,
        contactId: skippedRecord.contactId,
        action: "idempotent_skip",
        syncMode,
        payloadHash,
        message: `Skipped duplicate sync for ${skippedRecord.documentType} ${skippedRecord.documentNumber} (identical payload hash ${payloadHash.slice(0, 12)})`,
        timestamp: now,
      };
      store.recordsByTenant[tenantId] = tenantRecords;
      store.logsByTenant[tenantId] = [log, ...tenantLogs].slice(0, 200);
      writeLocalFinancialStore(store);

      return {
        record: skippedRecord,
        idempotentSkipped: true,
        liveWriteExecuted: false,
        log,
      };
    }

    const outboundVotelPayload = buildOutboundVotelPayload(normalizedInput, linkedDeal);
    const fields = inputToRecordFields(normalizedInput);
    const maxAttempts = env.VOTEL_FINANCIAL_SYNC_MAX_ATTEMPTS;

    // 2. Simulate retry / backoff handling when requested in test fixtures
    if (options?.simulateUpstreamFailure) {
      const nextAttempts = (existing?.attempts || 0) + 1;
      const isDeadLetter = nextAttempts >= maxAttempts;
      const nextRetry = isDeadLetter ? null : calculateNextRetryAt(nextAttempts).toISOString();

      const failedRecord: FinancialSyncRecord = {
        id: existing?.id || `fsync-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        documentType: normalizedInput.documentType,
        documentId: normalizedInput.documentId,
        documentNumber: normalizedInput.documentNumber,
        dealId: normalizedInput.dealId,
        externalVotelDealId: linkedDeal?.externalVotelId || `votel_${normalizedInput.dealId}`,
        contactId: resolvedContactId,
        externalVotelContactId: resolvedContactId,
        status: fields.status,
        currency: normalizedInput.currency || "USD",
        totalAmount: fields.totalAmount,
        paidAmount: fields.paidAmount,
        balanceDue: fields.balanceDue,
        revision: fields.revision,
        documentUrl: fields.documentUrl,
        metadataPayload: normalizedInput as unknown as Record<string, any>,
        outboundVotelPayload,
        payloadHash,
        idempotencyKey,
        syncStatus: isDeadLetter ? "dead_letter" : "retry_scheduled",
        syncMode,
        originSource: ORIGIN_SOURCE_TAG,
        attempts: nextAttempts,
        maxAttempts,
        nextRetryAt: nextRetry,
        lastErrorCode: "VOTEL_UPSTREAM_TIMEOUT",
        lastError: "Simulated upstream timeout during sync verification",
        lastSyncedAt: existing?.lastSyncedAt || null,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        tenantRecords[existingIdx] = failedRecord;
      } else {
        tenantRecords.unshift(failedRecord);
      }

      const log: FinancialSyncAuditLog = {
        id: `flog-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        recordId: failedRecord.id,
        documentType: failedRecord.documentType,
        documentNumber: failedRecord.documentNumber,
        dealId: failedRecord.dealId,
        contactId: failedRecord.contactId,
        action: isDeadLetter ? "dead_letter" : "retry_scheduled",
        syncMode,
        payloadHash,
        message: isDeadLetter
          ? `Max attempts (${maxAttempts}) reached for ${failedRecord.documentNumber}; moved to dead_letter`
          : `Scheduled retry #${nextAttempts} for ${failedRecord.documentNumber} at ${nextRetry}`,
        timestamp: now,
      };

      store.recordsByTenant[tenantId] = tenantRecords;
      store.logsByTenant[tenantId] = [log, ...tenantLogs].slice(0, 200);
      writeLocalFinancialStore(store);

      return {
        record: failedRecord,
        idempotentSkipped: false,
        liveWriteExecuted: false,
        log,
      };
    }

    // 3. Safe Dry-Run / Feature-Flag Gated Recording (Zero Live Writes to Production Votel)
    const record: FinancialSyncRecord = {
      id: existing?.id || `fsync-${crypto.randomUUID().slice(0, 8)}`,
      tenantId,
      documentType: normalizedInput.documentType,
      documentId: normalizedInput.documentId,
      documentNumber: normalizedInput.documentNumber,
      dealId: normalizedInput.dealId,
      externalVotelDealId: linkedDeal?.externalVotelId || `votel_${normalizedInput.dealId}`,
      contactId: resolvedContactId,
      externalVotelContactId: resolvedContactId,
      status: fields.status,
      currency: normalizedInput.currency || "USD",
      totalAmount: fields.totalAmount,
      paidAmount: fields.paidAmount,
      balanceDue: fields.balanceDue,
      revision: fields.revision,
      documentUrl: fields.documentUrl,
      metadataPayload: normalizedInput as unknown as Record<string, any>,
      outboundVotelPayload,
      payloadHash,
      idempotencyKey,
      syncStatus: "dry_run_recorded",
      syncMode,
      originSource: ORIGIN_SOURCE_TAG,
      attempts: (existing?.attempts || 0) + 1,
      maxAttempts,
      nextRetryAt: null,
      lastErrorCode: null,
      lastError: null,
      lastSyncedAt: now,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      tenantRecords[existingIdx] = record;
    } else {
      tenantRecords.unshift(record);
    }

    // If a payment was recorded in MetisSuite, automatically update the linked invoice record in our sync store
    if (normalizedInput.documentType === "payment") {
      const invIdx = tenantRecords.findIndex(
        (r) =>
          r.documentType === "invoice" &&
          (r.documentId === normalizedInput.invoiceId || r.documentNumber === normalizedInput.invoiceNumber) &&
          r.dealId === normalizedInput.dealId
      );
      if (invIdx >= 0) {
        const invRec = tenantRecords[invIdx];
        const nextInvStatus =
          normalizedInput.outstandingBalance <= 0
            ? "paid"
            : normalizedInput.paidAmountTotal > 0
              ? "partially_paid"
              : invRec.status;
        tenantRecords[invIdx] = {
          ...invRec,
          paidAmount: normalizedInput.paidAmountTotal,
          balanceDue: normalizedInput.outstandingBalance,
          status: nextInvStatus,
          updatedAt: now,
        };
      }
    }

    const log: FinancialSyncAuditLog = {
      id: `flog-${crypto.randomUUID().slice(0, 8)}`,
      tenantId,
      recordId: record.id,
      documentType: record.documentType,
      documentNumber: record.documentNumber,
      dealId: record.dealId,
      contactId: record.contactId,
      action: !featureEnabled ? "outbound_blocked_flag" : "dry_run_sync",
      syncMode,
      payloadHash,
      message: `[SAFE ${syncMode.toUpperCase()}] Validated & prepared ${record.documentType.toUpperCase()} ${record.documentNumber} -> Votel Deal (${record.externalVotelDealId}) & Contact (${record.externalVotelContactId || "unlinked"}). No live Votel write executed.`,
      timestamp: now,
    };

    store.recordsByTenant[tenantId] = tenantRecords;
    store.logsByTenant[tenantId] = [log, ...tenantLogs].slice(0, 200);
    writeLocalFinancialStore(store);

    return {
      record,
      idempotentSkipped: false,
      liveWriteExecuted: false,
      log,
    };
  },

  async syncBatchDocuments(
    tenantId: string,
    documents: FinancialDocumentSyncInput[],
    options?: { dryRun?: boolean; forceResync?: boolean }
  ) {
    const results = [];
    let syncedOrDryRunCount = 0;
    let skippedIdempotentCount = 0;

    for (const doc of documents) {
      const res = await this.syncDocumentToVotel(tenantId, doc, options);
      results.push(res);
      if (res.idempotentSkipped) {
        skippedIdempotentCount++;
      } else {
        syncedOrDryRunCount++;
      }
    }

    return {
      safetyStatus: this.getSafetyStatus(),
      processedTotal: documents.length,
      syncedOrDryRunCount,
      skippedIdempotentCount,
      liveWriteExecuted: false,
      results,
    };
  },

  async getDealFinancialRollups(tenantId: string, dealIdFilter?: string): Promise<DealFinancialRollup[]> {
    const [deals, records] = await Promise.all([
      crmService.listDeals(tenantId),
      this.listSyncRecords(tenantId, dealIdFilter ? { dealId: dealIdFilter } : undefined),
    ]);

    const targetDeals = dealIdFilter ? deals.filter((d) => d.id === dealIdFilter) : deals;

    return targetDeals.map((deal) => {
      const dealRecords = records.filter((r) => r.dealId === deal.id);
      const quotations = dealRecords.filter((r) => r.documentType === "quotation");
      const invoices = dealRecords.filter((r) => r.documentType === "invoice");
      const payments = dealRecords.filter((r) => r.documentType === "payment");
      const purchaseOrders = dealRecords.filter((r) => r.documentType === "purchase_order");

      const quotedTotal = quotations.reduce((sum, q) => sum + Number(q.totalAmount || 0), 0);
      const acceptedQuoteTotal = quotations
        .filter((q) => q.status === "accepted")
        .reduce((sum, q) => sum + Number(q.totalAmount || 0), 0);
      const invoicedTotal = invoices.reduce((sum, i) => sum + Number(i.totalAmount || 0), 0);
      const paidTotal = invoices.reduce((sum, i) => sum + Number(i.paidAmount || 0), 0);
      const outstandingBalance = invoices.reduce((sum, i) => sum + Number(i.balanceDue || 0), 0);
      const poCommittedTotal = purchaseOrders.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

      return {
        dealId: deal.id,
        dealTitle: deal.title,
        externalVotelDealId: deal.externalVotelId,
        contactId: deal.contactId,
        contactName: deal.contactName,
        quotations,
        invoices,
        payments,
        purchaseOrders,
        totals: {
          quotedTotal,
          acceptedQuoteTotal,
          invoicedTotal,
          paidTotal,
          outstandingBalance,
          poCommittedTotal,
        },
      };
    });
  },
};
