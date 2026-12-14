import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
import { crmService } from "./crm.service.js";
import { financialSyncService } from "./financial-sync.service.js";
import { mailerService } from "./mailer.service.js";
import { generateFinancialDocumentPdf } from "../lib/document-pdf.js";
import type {
  InvoiceCreateInput,
  InvoiceUpdateInput,
  PublicDocumentResponseInput,
  PurchaseOrderCreateInput,
  PurchaseOrderUpdateInput,
  QuotationCreateInput,
  QuotationUpdateInput,
  SendDocumentEmailInput,
} from "../schemas/financial-documents.schema.js";

export type FinancialDocumentType = "invoice" | "quotation" | "purchase-order";

const logger = pino({ name: "financial-documents-service", level: env.LOG_LEVEL });

export interface InvoiceEntity extends InvoiceCreateInput {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationEntity extends QuotationCreateInput {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderEntity extends PurchaseOrderCreateInput {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_INVOICES: Omit<InvoiceEntity, "tenantId">[] = [
  {
    id: "inv-100",
    invoiceNumber: "INV-2026-0016",
    status: "sent",
    issueDate: "2026-11-24",
    dueDate: "2026-12-08",
    currencyCode: "INR",
    companyName: "Metissuite ERP",
    companyEmail: "billing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX",
    clientName: "Nikhil",
    clientEmail: "",
    clientPhone: "7561849356",
    clientAddress: "Kizhakkel H Nettithozhu, PO Kochera, 685551",
    clientStreet: "Kizhakkel H Nettithozhu",
    clientCity: "Kochera",
    clientState: "Kerala",
    clientZip: "685551",
    clientCountry: "India",
    freightAmount: 0,
    items: [
      { id: "item-p1", code: "PROD-001", description: "Product", quantity: 100, rate: 90, total: 9000 },
    ],
    subtotal: 9000,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 0,
    taxAmount: 0,
    total: 9000,
    amountPaid: 0,
    balanceDue: 9000,
    notes: "Payment due within 15 days of invoice date.",
    paymentTerms: "Due on Receipt",
    createdAt: "2026-11-24T10:00:00.000Z",
    updatedAt: "2026-11-24T10:00:00.000Z",
  },
  {
    id: "inv-101",
    invoiceNumber: "INV-2026-001",
    status: "paid",
    issueDate: "2026-10-15",
    dueDate: "2026-10-30",
    currencyCode: "USD",
    freightAmount: 0,
    companyName: "MetisSuite Solutions",
    companyEmail: "billing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "Jane Smith",
    clientEmail: "jane.smith@example.com",
    clientPhone: "+1 (555) 010-2345",
    clientAddress: "742 Evergreen Terrace, Austin, TX",
    items: [
      { id: "item-1", code: "SRV-CONSULT", description: "Strategic Business Consultation & Discovery", quantity: 1, rate: 150, total: 150 },
      { id: "item-2", code: "SRV-ONBOARD", description: "System Onboarding & Technical Implementation", quantity: 1, rate: 850, total: 850 },
    ],
    subtotal: 1000,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 0,
    taxAmount: 0,
    total: 1000,
    amountPaid: 1000,
    balanceDue: 0,
    notes: "Initial discovery and technical onboarding successfully completed.",
    paymentTerms: "Paid in full via VotelPayment Gateway",
    dealId: "deal-101",
    contactId: "1",
    createdAt: "2026-10-15T09:30:00.000Z",
    updatedAt: "2026-10-15T10:00:00.000Z",
  },
  {
    id: "inv-102",
    invoiceNumber: "INV-2026-002",
    status: "sent",
    issueDate: "2026-10-22",
    dueDate: "2026-11-05",
    currencyCode: "USD",
    freightAmount: 0,
    companyName: "MetisSuite Solutions",
    companyEmail: "billing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "Michael Chen",
    clientEmail: "michael.chen@example.com",
    clientPhone: "+1 (555) 010-6789",
    clientAddress: "450 Willow Creek Rd, Austin, TX",
    items: [
      { id: "item-3", code: "SRV-RETAINER", description: "Monthly Client Account Management & Retainer", quantity: 1, rate: 1200, total: 1200 },
    ],
    subtotal: 1200,
    discountPercentage: 10,
    discountAmount: 120,
    taxPercentage: 0,
    taxAmount: 0,
    total: 1080,
    amountPaid: 0,
    balanceDue: 1080,
    notes: "Applied 10% annual client loyalty discount on monthly management retainer.",
    paymentTerms: "Payment due within 14 calendar days",
    dealId: "deal-102",
    contactId: "2",
    createdAt: "2026-10-22T14:15:00.000Z",
    updatedAt: "2026-10-22T14:15:00.000Z",
  },
  {
    id: "inv-103",
    invoiceNumber: "INV-2026-003",
    status: "overdue",
    issueDate: "2026-09-28",
    dueDate: "2026-10-12",
    currencyCode: "USD",
    freightAmount: 0,
    companyName: "MetisSuite Solutions",
    companyEmail: "billing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "David Okafor",
    clientEmail: "david.okafor@example.com",
    clientPhone: "+1 (555) 010-1122",
    clientAddress: "1284 Oak Ridge Lane, Austin, TX",
    items: [
      { id: "item-4", code: "SRV-AUTOMATE", description: "Custom CRM Workflow Automation & Webhooks", quantity: 1, rate: 450, total: 450 },
      { id: "item-5", code: "SRV-SUPPORT", description: "Priority Technical Support & Maintenance SLA", quantity: 1, rate: 250, total: 250 },
    ],
    subtotal: 700,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 0,
    taxAmount: 0,
    total: 700,
    amountPaid: 250,
    balanceDue: 450,
    notes: "Initial deposit $250 received. Remaining balance is past due grace period.",
    paymentTerms: "Due upon completion of webhook deploy",
    dealId: "deal-104",
    contactId: "4",
    createdAt: "2026-09-28T11:00:00.000Z",
    updatedAt: "2026-10-13T08:00:00.000Z",
  },
];

const DEFAULT_QUOTATIONS: Omit<QuotationEntity, "tenantId">[] = [
  {
    id: "quot-101",
    quotationNumber: "QT-2026-001",
    status: "accepted",
    issueDate: "2026-10-18",
    validUntil: "2026-11-18",
    companyName: "MetisSuite Solutions",
    companyEmail: "quotes@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "Jane Smith",
    clientEmail: "jane.smith@example.com",
    clientPhone: "+1 (555) 010-2345",
    clientAddress: "320 Skyline Dr, Austin, TX 78746",
    items: [
      { id: "item-1", code: "TRT-IMPLANT", description: "Single Tooth Implant Placement & Surgical Guide", quantity: 1, rate: 2100, total: 2100 },
      { id: "item-2", code: "TRT-CROWN-ZR", description: "Zirconia High-Translucency Full Ceramic Crown", quantity: 1, rate: 950, total: 950 },
    ],
    subtotal: 3050,
    discountPercentage: 5,
    discountAmount: 152.5,
    taxPercentage: 0,
    taxAmount: 0,
    total: 2897.5,
    notes: "Patient approved treatment plan. Scheduled surgery for November 12th.",
    estimateTerms: "Estimate valid for 30 calendar days from issue date. Financing options available.",
    revision: 1,
    dealId: "deal-101",
    contactId: "1",
    createdAt: "2026-10-18T10:00:00.000Z",
    updatedAt: "2026-10-22T16:30:00.000Z",
  },
  {
    id: "quot-102",
    quotationNumber: "QT-2026-002",
    status: "sent",
    issueDate: "2026-10-24",
    validUntil: "2026-11-24",
    companyName: "MetisSuite Solutions",
    companyEmail: "quotes@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "Michael Chen",
    clientEmail: "michael.chen@example.com",
    clientPhone: "+1 (555) 010-6789",
    clientAddress: "1500 Congress Ave, Suite 1200, Austin, TX",
    items: [
      { id: "item-3", code: "TRT-INVISALIGN", description: "Clear Aligner Orthodontic Treatment Package", quantity: 1, rate: 3800, total: 3800 },
      { id: "item-4", code: "TRT-SEDATION", description: "IV Conscious Sedation & Monitoring (per hr)", quantity: 2, rate: 350, total: 700 },
    ],
    subtotal: 4500,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 0,
    taxAmount: 0,
    total: 4500,
    notes: "Awaiting patient insurance pre-authorization confirmation.",
    estimateTerms: "Includes all checkups, retainers, and follow-up adjustments.",
    revision: 1,
    dealId: "deal-102",
    contactId: "2",
    createdAt: "2026-10-24T14:15:00.000Z",
    updatedAt: "2026-10-24T14:15:00.000Z",
  },
  {
    id: "quot-103",
    quotationNumber: "QT-2026-003",
    status: "draft",
    issueDate: "2026-10-26",
    validUntil: "2026-11-26",
    companyName: "MetisSuite Solutions",
    companyEmail: "quotes@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    clientName: "Priya Patel",
    clientEmail: "priya.patel@example.com",
    clientPhone: "+91 98765 43210",
    clientAddress: "7820 Barton Springs Rd, Austin, TX",
    items: [
      { id: "item-5", code: "TRT-VENEERS", description: "Custom Porcelain Aesthetic Veneers (Per Tooth)", quantity: 6, rate: 850, total: 5100 },
    ],
    subtotal: 5100,
    discountPercentage: 10,
    discountAmount: 510,
    taxPercentage: 0,
    taxAmount: 0,
    total: 4590,
    notes: "Full smile makeover consultation package proposal.",
    estimateTerms: "50% deposit required upon scheduling fabrication. Balance due at seating.",
    revision: 1,
    dealId: "deal-103",
    contactId: "3",
    createdAt: "2026-10-26T11:00:00.000Z",
    updatedAt: "2026-10-26T11:00:00.000Z",
  },
];

const DEFAULT_PURCHASE_ORDERS: Omit<PurchaseOrderEntity, "tenantId">[] = [
  {
    id: "po-101",
    poNumber: "PO-2026-001",
    status: "received",
    issueDate: "2026-10-10",
    deliveryDate: "2026-10-20",
    companyName: "MetisSuite Solutions",
    companyEmail: "purchasing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    vendorName: "MedSupply Direct Ltd / David Clark",
    vendorEmail: "orders@medsupplydirect.com",
    vendorPhone: "(555) 829-1100",
    vendorAddress: "880 Industrial Pkwy, Dallas, TX 75201",
    items: [
      { id: "item-1", code: "SUP-DENT-01", description: "Dental Composite Resins & Bonding Adhesives", quantity: 5, rate: 120, total: 600 },
      { id: "item-2", code: "SUP-PPE-03", description: "Medical Grade Nitrile Examination Gloves (10 Boxes)", quantity: 4, rate: 95, total: 380 },
    ],
    subtotal: 980,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 5,
    taxAmount: 49,
    total: 1029,
    amountPaid: 1029,
    balanceDue: 0,
    notes: "Order fulfilled and inspected at clinic receiving dock. Quality verified.",
    deliveryTerms: "Net 30. Delivery to Suite 400 Loading Dock.",
    approvalStatus: "approved",
    dealId: "deal-101",
    contactId: "1",
    createdAt: "2026-10-10T09:30:00.000Z",
    updatedAt: "2026-10-20T14:00:00.000Z",
  },
  {
    id: "po-102",
    poNumber: "PO-2026-002",
    status: "ordered",
    issueDate: "2026-10-21",
    deliveryDate: "2026-11-04",
    companyName: "MetisSuite Solutions",
    companyEmail: "purchasing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    vendorName: "Apex Surgical Implants Co.",
    vendorEmail: "support@apeximplants.io",
    vendorPhone: "(555) 492-7711",
    vendorAddress: "1200 BioTech Blvd, San Jose, CA 95110",
    items: [
      { id: "item-3", code: "SUP-IMPL-04", description: "Titanium Dental Implant Fixtures (Grade 4)", quantity: 4, rate: 350, total: 1400 },
    ],
    subtotal: 1400,
    discountPercentage: 10,
    discountAmount: 140,
    taxPercentage: 0,
    taxAmount: 0,
    total: 1260,
    amountPaid: 0,
    balanceDue: 1260,
    notes: "Dispatched via express freight. Tracking ref: #EXP-99214.",
    deliveryTerms: "FOB Destination. Priority courier.",
    approvalStatus: "approved",
    dealId: "deal-102",
    contactId: "2",
    createdAt: "2026-10-21T11:15:00.000Z",
    updatedAt: "2026-10-21T11:15:00.000Z",
  },
  {
    id: "po-103",
    poNumber: "PO-2026-003",
    status: "draft",
    issueDate: "2026-10-25",
    deliveryDate: "2026-11-08",
    companyName: "MetisSuite Solutions",
    companyEmail: "purchasing@metissuite.com",
    companyPhone: "(555) 234-5678",
    companyAddress: "500 Innovation Way, Suite 400, Austin, TX 78701",
    vendorName: "SterilCare Technologies",
    vendorEmail: "sales@sterilcare.com",
    vendorPhone: "(555) 604-9812",
    vendorAddress: "340 Tech Ridge Lane, Houston, TX 77002",
    items: [
      { id: "item-4", code: "SUP-STER-02", description: "Autoclave Sterilization Pouches (Box of 200)", quantity: 10, rate: 45, total: 450 },
      { id: "item-5", code: "SUP-ANEST-06", description: "Articaine HCl 4% Dental Cartridges (50pk)", quantity: 5, rate: 78, total: 390 },
    ],
    subtotal: 840,
    discountPercentage: 0,
    discountAmount: 0,
    taxPercentage: 0,
    taxAmount: 0,
    total: 840,
    amountPaid: 0,
    balanceDue: 840,
    notes: "Pending internal supervisor sign-off before transmission to vendor.",
    deliveryTerms: "Standard ground shipping. Net 15 days.",
    approvalStatus: "pending_approval",
    dealId: "deal-103",
    contactId: "3",
    createdAt: "2026-10-25T15:00:00.000Z",
    updatedAt: "2026-10-25T15:00:00.000Z",
  },
];

interface LocalErpDocStore {
  invoicesByTenant: Record<string, InvoiceEntity[]>;
  quotationsByTenant: Record<string, QuotationEntity[]>;
  purchaseOrdersByTenant: Record<string, PurchaseOrderEntity[]>;
}

const LOCAL_ERP_DOCS_PATH = path.resolve(process.cwd(), ".erp_documents_store.json");

function readErpStore(): LocalErpDocStore {
  try {
    if (fs.existsSync(LOCAL_ERP_DOCS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_ERP_DOCS_PATH, "utf-8"));
      if (parsed && typeof parsed === "object") {
        return {
          invoicesByTenant: parsed.invoicesByTenant || {},
          quotationsByTenant: parsed.quotationsByTenant || {},
          purchaseOrdersByTenant: parsed.purchaseOrdersByTenant || {},
        };
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to read local ERP documents store");
  }
  return {
    invoicesByTenant: {},
    quotationsByTenant: {},
    purchaseOrdersByTenant: {},
  };
}

function writeErpStore(store: LocalErpDocStore): void {
  try {
    fs.writeFileSync(LOCAL_ERP_DOCS_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to write local ERP documents store");
  }
}

function getDelegate(modelName: "invoiceRecord" | "quotationRecord" | "purchaseOrderRecord"): any | null {
  const delegate = (prisma as any)[modelName];
  return delegate && typeof delegate.findMany === "function" ? delegate : null;
}

function toInvoiceEntity(row: any): InvoiceEntity {
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId || "default-clinic"),
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discountPercentage: Number(row.discountPercentage ?? 0),
    discountAmount: Number(row.discountAmount ?? 0),
    taxPercentage: Number(row.taxPercentage ?? 0),
    taxAmount: Number(row.taxAmount ?? 0),
    freightAmount: Number(row.freightAmount ?? 0),
    total: Number(row.total ?? 0),
    amountPaid: Number(row.amountPaid ?? 0),
    balanceDue: Number(row.balanceDue ?? 0),
    clientRespondedAt: row.clientRespondedAt ? new Date(row.clientRespondedAt).toISOString() : null,
    lastSentAt: row.lastSentAt ? new Date(row.lastSentAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toQuotationEntity(row: any): QuotationEntity {
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId || "default-clinic"),
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discountPercentage: Number(row.discountPercentage ?? 0),
    discountAmount: Number(row.discountAmount ?? 0),
    taxPercentage: Number(row.taxPercentage ?? 0),
    taxAmount: Number(row.taxAmount ?? 0),
    total: Number(row.total ?? 0),
    revision: Number(row.revision ?? 1),
    clientRespondedAt: row.clientRespondedAt ? new Date(row.clientRespondedAt).toISOString() : null,
    lastSentAt: row.lastSentAt ? new Date(row.lastSentAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toPurchaseOrderEntity(row: any): PurchaseOrderEntity {
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId || "default-clinic"),
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discountPercentage: Number(row.discountPercentage ?? 0),
    discountAmount: Number(row.discountAmount ?? 0),
    taxPercentage: Number(row.taxPercentage ?? 0),
    taxAmount: Number(row.taxAmount ?? 0),
    total: Number(row.total ?? 0),
    amountPaid: Number(row.amountPaid ?? 0),
    balanceDue: Number(row.balanceDue ?? 0),
    clientRespondedAt: row.clientRespondedAt ? new Date(row.clientRespondedAt).toISOString() : null,
    lastSentAt: row.lastSentAt ? new Date(row.lastSentAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

async function resolveDealForParty(
  tenantId: string,
  partyName: string,
  partyEmail?: string,
  explicitDealId?: string | null,
  explicitContactId?: string | null
): Promise<{ dealId: string; contactId: string | null }> {
  const deals = await crmService.listDeals(tenantId);
  if (explicitDealId) {
    const found = deals.find((d) => d.id === explicitDealId);
    if (found) return { dealId: found.id, contactId: explicitContactId || found.contactId || null };
  }
  const lowerName = (partyName || "").toLowerCase();
  const lowerEmail = (partyEmail || "").toLowerCase();
  const matched =
    deals.find((d) => lowerEmail && d.contactEmail?.toLowerCase() === lowerEmail) ||
    deals.find((d) => lowerName && d.contactName && lowerName.includes(d.contactName.toLowerCase())) ||
    deals[0];

  return {
    dealId: matched?.id || "deal-101",
    contactId: explicitContactId || matched?.contactId || null,
  };
}

export const financialDocumentsService = {
  // ─── 1. INVOICES ──────────────────────────────────────────────────────────────
  async listInvoices(tenantId: string): Promise<InvoiceEntity[]> {
    const delegate = getDelegate("invoiceRecord");
    if (delegate) {
      try {
        const rows = await delegate.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });
        const list = rows.map(toInvoiceEntity);
        const store = readErpStore();
        store.invoicesByTenant[tenantId] = list;
        writeErpStore(store);
        return list;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma listInvoices unavailable, using local DB store");
      }
    }

    const store = readErpStore();
    if (!store.invoicesByTenant[tenantId] || store.invoicesByTenant[tenantId].length === 0) {
      store.invoicesByTenant[tenantId] = DEFAULT_INVOICES.map((inv) => ({ ...inv, tenantId }));
      writeErpStore(store);
    }
    return store.invoicesByTenant[tenantId];
  },

  async createInvoice(tenantId: string, input: InvoiceCreateInput): Promise<InvoiceEntity> {
    const now = new Date().toISOString();
    const id = input.id || `inv-${crypto.randomUUID().slice(0, 8)}`;
    const link = await resolveDealForParty(
      tenantId,
      input.clientName,
      input.clientEmail,
      input.dealId,
      input.contactId
    );

    const entity: InvoiceEntity = {
      ...input,
      id,
      tenantId,
      dealId: link.dealId,
      contactId: link.contactId,
      createdAt: input.createdAt || now,
      updatedAt: now,
    };

    const delegate = getDelegate("invoiceRecord");
    if (delegate) {
      try {
        const created = await delegate.create({
          data: {
            ...entity,
            createdAt: new Date(entity.createdAt),
            updatedAt: new Date(now),
          },
        });
        const mapped = toInvoiceEntity(created);
        const current = await this.listInvoices(tenantId);
        const store = readErpStore();
        store.invoicesByTenant[tenantId] = [mapped, ...current.filter((i) => i.id !== mapped.id)];
        writeErpStore(store);
        await this.syncInvoiceToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma createInvoice fallback to local DB store");
      }
    }

    const current = await this.listInvoices(tenantId);
    const store = readErpStore();
    store.invoicesByTenant[tenantId] = [entity, ...current.filter((i) => i.id !== entity.id)];
    writeErpStore(store);
    await this.syncInvoiceToPhase5(tenantId, entity);
    return entity;
  },

  async updateInvoice(tenantId: string, id: string, input: InvoiceUpdateInput): Promise<InvoiceEntity> {
    const current = await this.listInvoices(tenantId);
    const existing = current.find((i) => i.id === id);
    if (!existing) {
      throw new AppError(404, "Invoice not found", "INVOICE_NOT_FOUND");
    }

    const now = new Date().toISOString();
    const updated: InvoiceEntity = {
      ...existing,
      ...input,
      id,
      tenantId,
      updatedAt: now,
    };

    const delegate = getDelegate("invoiceRecord");
    if (delegate) {
      try {
        const dbRow = await delegate.update({
          where: { id },
          data: {
            ...input,
            updatedAt: new Date(now),
          },
        });
        const mapped = toInvoiceEntity(dbRow);
        const store = readErpStore();
        store.invoicesByTenant[tenantId] = current.map((i) => (i.id === id ? mapped : i));
        writeErpStore(store);
        await this.syncInvoiceToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma updateInvoice fallback to local DB store");
      }
    }

    const store = readErpStore();
    store.invoicesByTenant[tenantId] = current.map((i) => (i.id === id ? updated : i));
    writeErpStore(store);
    await this.syncInvoiceToPhase5(tenantId, updated);
    return updated;
  },

  async deleteInvoice(tenantId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const delegate = getDelegate("invoiceRecord");
    if (delegate) {
      try {
        await delegate.delete({ where: { id } });
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma deleteInvoice fallback");
      }
    }

    const current = await this.listInvoices(tenantId);
    const store = readErpStore();
    store.invoicesByTenant[tenantId] = current.filter((i) => i.id !== id);
    writeErpStore(store);
    return { id, deleted: true };
  },

  async syncInvoiceToPhase5(tenantId: string, inv: InvoiceEntity): Promise<void> {
    try {
      const link = await resolveDealForParty(
        tenantId,
        inv.clientName,
        inv.clientEmail,
        inv.dealId,
        inv.contactId
      );
      const syncStatus =
        inv.status === "paid"
          ? "paid"
          : inv.amountPaid > 0 && inv.balanceDue > 0
            ? "partially_paid"
            : inv.status;
      await financialSyncService.syncDocumentToVotel(
        tenantId,
        {
          documentType: "invoice",
          documentId: inv.id,
          documentNumber: inv.invoiceNumber,
          dealId: link.dealId,
          contactId: link.contactId,
          status: syncStatus as any,
          subtotal: inv.subtotal,
          discountAmount: inv.discountAmount,
          taxAmount: inv.taxAmount,
          freightAmount: inv.freightAmount || 0,
          total: inv.total,
          amountPaid: inv.amountPaid,
          balanceDue: inv.balanceDue,
          currency: inv.currencyCode || "USD",
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          quoteNumber: inv.quoteNumber || null,
          purchaseOrderNumber: inv.purchaseOrderNumber || null,
          notes: inv.notes,
        },
        { dryRun: true }
      );
    } catch (err: any) {
      logger.debug({ err: err.message }, "Non-blocking Phase 5 invoice sync record update skipped");
    }
  },

  // ─── 2. QUOTATIONS ────────────────────────────────────────────────────────────
  async listQuotations(tenantId: string): Promise<QuotationEntity[]> {
    const delegate = getDelegate("quotationRecord");
    if (delegate) {
      try {
        const rows = await delegate.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });
        const list = rows.map(toQuotationEntity);
        const store = readErpStore();
        store.quotationsByTenant[tenantId] = list;
        writeErpStore(store);
        return list;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma listQuotations unavailable, using local DB store");
      }
    }

    const store = readErpStore();
    if (!store.quotationsByTenant[tenantId] || store.quotationsByTenant[tenantId].length === 0) {
      store.quotationsByTenant[tenantId] = DEFAULT_QUOTATIONS.map((q) => ({ ...q, tenantId }));
      writeErpStore(store);
    }
    return store.quotationsByTenant[tenantId];
  },

  async createQuotation(tenantId: string, input: QuotationCreateInput): Promise<QuotationEntity> {
    const now = new Date().toISOString();
    const id = input.id || `quot-${crypto.randomUUID().slice(0, 8)}`;
    const link = await resolveDealForParty(
      tenantId,
      input.clientName,
      input.clientEmail,
      input.dealId,
      input.contactId
    );

    const entity: QuotationEntity = {
      ...input,
      id,
      tenantId,
      dealId: link.dealId,
      contactId: link.contactId,
      createdAt: input.createdAt || now,
      updatedAt: now,
    };

    const delegate = getDelegate("quotationRecord");
    if (delegate) {
      try {
        const created = await delegate.create({
          data: {
            ...entity,
            createdAt: new Date(entity.createdAt),
            updatedAt: new Date(now),
          },
        });
        const mapped = toQuotationEntity(created);
        const current = await this.listQuotations(tenantId);
        const store = readErpStore();
        store.quotationsByTenant[tenantId] = [mapped, ...current.filter((q) => q.id !== mapped.id)];
        writeErpStore(store);
        await this.syncQuotationToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma createQuotation fallback to local DB store");
      }
    }

    const current = await this.listQuotations(tenantId);
    const store = readErpStore();
    store.quotationsByTenant[tenantId] = [entity, ...current.filter((q) => q.id !== entity.id)];
    writeErpStore(store);
    await this.syncQuotationToPhase5(tenantId, entity);
    return entity;
  },

  async updateQuotation(tenantId: string, id: string, input: QuotationUpdateInput): Promise<QuotationEntity> {
    const current = await this.listQuotations(tenantId);
    const existing = current.find((q) => q.id === id);
    if (!existing) {
      throw new AppError(404, "Quotation not found", "QUOTATION_NOT_FOUND");
    }

    const now = new Date().toISOString();
    const updated: QuotationEntity = {
      ...existing,
      ...input,
      id,
      tenantId,
      revision: input.revision ?? (existing.revision || 1) + 1,
      updatedAt: now,
    };

    const delegate = getDelegate("quotationRecord");
    if (delegate) {
      try {
        const dbRow = await delegate.update({
          where: { id },
          data: {
            ...input,
            revision: updated.revision,
            updatedAt: new Date(now),
          },
        });
        const mapped = toQuotationEntity(dbRow);
        const store = readErpStore();
        store.quotationsByTenant[tenantId] = current.map((q) => (q.id === id ? mapped : q));
        writeErpStore(store);
        await this.syncQuotationToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma updateQuotation fallback to local DB store");
      }
    }

    const store = readErpStore();
    store.quotationsByTenant[tenantId] = current.map((q) => (q.id === id ? updated : q));
    writeErpStore(store);
    await this.syncQuotationToPhase5(tenantId, updated);
    return updated;
  },

  async deleteQuotation(tenantId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const delegate = getDelegate("quotationRecord");
    if (delegate) {
      try {
        await delegate.delete({ where: { id } });
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma deleteQuotation fallback");
      }
    }

    const current = await this.listQuotations(tenantId);
    const store = readErpStore();
    store.quotationsByTenant[tenantId] = current.filter((q) => q.id !== id);
    writeErpStore(store);
    return { id, deleted: true };
  },

  async syncQuotationToPhase5(tenantId: string, q: QuotationEntity): Promise<void> {
    try {
      const link = await resolveDealForParty(
        tenantId,
        q.clientName,
        q.clientEmail,
        q.dealId,
        q.contactId
      );
      await financialSyncService.syncDocumentToVotel(
        tenantId,
        {
          documentType: "quotation",
          documentId: q.id,
          documentNumber: q.quotationNumber,
          dealId: link.dealId,
          contactId: link.contactId,
          status: q.status,
          subtotal: q.subtotal,
          discountAmount: q.discountAmount,
          taxAmount: q.taxAmount,
          total: q.total,
          currency: "USD",
          revision: q.revision || 1,
          issueDate: q.issueDate,
          validUntil: q.validUntil,
          notes: q.notes,
        },
        { dryRun: true }
      );
    } catch (err: any) {
      logger.debug({ err: err.message }, "Non-blocking Phase 5 quotation sync record update skipped");
    }
  },

  // ─── 3. PURCHASE ORDERS ───────────────────────────────────────────────────────
  async listPurchaseOrders(tenantId: string): Promise<PurchaseOrderEntity[]> {
    const delegate = getDelegate("purchaseOrderRecord");
    if (delegate) {
      try {
        const rows = await delegate.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });
        const list = rows.map(toPurchaseOrderEntity);
        const store = readErpStore();
        store.purchaseOrdersByTenant[tenantId] = list;
        writeErpStore(store);
        return list;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma listPurchaseOrders unavailable, using local DB store");
      }
    }

    const store = readErpStore();
    if (!store.purchaseOrdersByTenant[tenantId] || store.purchaseOrdersByTenant[tenantId].length === 0) {
      store.purchaseOrdersByTenant[tenantId] = DEFAULT_PURCHASE_ORDERS.map((po) => ({ ...po, tenantId }));
      writeErpStore(store);
    }
    return store.purchaseOrdersByTenant[tenantId];
  },

  async createPurchaseOrder(tenantId: string, input: PurchaseOrderCreateInput): Promise<PurchaseOrderEntity> {
    const now = new Date().toISOString();
    const id = input.id || `po-${crypto.randomUUID().slice(0, 8)}`;
    const link = await resolveDealForParty(
      tenantId,
      input.vendorName,
      input.vendorEmail,
      input.dealId,
      input.contactId
    );

    const entity: PurchaseOrderEntity = {
      ...input,
      id,
      tenantId,
      dealId: link.dealId,
      contactId: link.contactId,
      createdAt: input.createdAt || now,
      updatedAt: now,
    };

    const delegate = getDelegate("purchaseOrderRecord");
    if (delegate) {
      try {
        const created = await delegate.create({
          data: {
            ...entity,
            createdAt: new Date(entity.createdAt),
            updatedAt: new Date(now),
          },
        });
        const mapped = toPurchaseOrderEntity(created);
        const current = await this.listPurchaseOrders(tenantId);
        const store = readErpStore();
        store.purchaseOrdersByTenant[tenantId] = [mapped, ...current.filter((p) => p.id !== mapped.id)];
        writeErpStore(store);
        await this.syncPurchaseOrderToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma createPurchaseOrder fallback to local DB store");
      }
    }

    const current = await this.listPurchaseOrders(tenantId);
    const store = readErpStore();
    store.purchaseOrdersByTenant[tenantId] = [entity, ...current.filter((p) => p.id !== entity.id)];
    writeErpStore(store);
    await this.syncPurchaseOrderToPhase5(tenantId, entity);
    return entity;
  },

  async updatePurchaseOrder(
    tenantId: string,
    id: string,
    input: PurchaseOrderUpdateInput
  ): Promise<PurchaseOrderEntity> {
    const current = await this.listPurchaseOrders(tenantId);
    const existing = current.find((p) => p.id === id);
    if (!existing) {
      throw new AppError(404, "Purchase Order not found", "PO_NOT_FOUND");
    }

    const now = new Date().toISOString();
    const updated: PurchaseOrderEntity = {
      ...existing,
      ...input,
      id,
      tenantId,
      updatedAt: now,
    };

    const delegate = getDelegate("purchaseOrderRecord");
    if (delegate) {
      try {
        const dbRow = await delegate.update({
          where: { id },
          data: {
            ...input,
            updatedAt: new Date(now),
          },
        });
        const mapped = toPurchaseOrderEntity(dbRow);
        const store = readErpStore();
        store.purchaseOrdersByTenant[tenantId] = current.map((p) => (p.id === id ? mapped : p));
        writeErpStore(store);
        await this.syncPurchaseOrderToPhase5(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma updatePurchaseOrder fallback to local DB store");
      }
    }

    const store = readErpStore();
    store.purchaseOrdersByTenant[tenantId] = current.map((p) => (p.id === id ? updated : p));
    writeErpStore(store);
    await this.syncPurchaseOrderToPhase5(tenantId, updated);
    return updated;
  },

  async deletePurchaseOrder(tenantId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const delegate = getDelegate("purchaseOrderRecord");
    if (delegate) {
      try {
        await delegate.delete({ where: { id } });
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma deletePurchaseOrder fallback");
      }
    }

    const current = await this.listPurchaseOrders(tenantId);
    const store = readErpStore();
    store.purchaseOrdersByTenant[tenantId] = current.filter((p) => p.id !== id);
    writeErpStore(store);
    return { id, deleted: true };
  },

  async syncPurchaseOrderToPhase5(tenantId: string, po: PurchaseOrderEntity): Promise<void> {
    try {
      const link = await resolveDealForParty(
        tenantId,
        po.vendorName,
        po.vendorEmail,
        po.dealId,
        po.contactId
      );
      await financialSyncService.syncDocumentToVotel(
        tenantId,
        {
          documentType: "purchase_order",
          documentId: po.id,
          documentNumber: po.poNumber,
          dealId: link.dealId,
          contactId: link.contactId,
          supplierName: po.vendorName,
          supplierEmail: po.vendorEmail || null,
          subtotal: po.subtotal,
          discountAmount: po.discountAmount,
          taxAmount: po.taxAmount,
          total: po.total,
          amountPaid: po.amountPaid,
          balanceDue: po.balanceDue,
          currency: "USD",
          approvalStatus: po.approvalStatus || "approved",
          deliveryStatus: po.status,
          issueDate: po.issueDate,
          deliveryDate: po.deliveryDate,
          notes: po.notes,
        },
        { dryRun: true }
      );
    } catch (err: any) {
      logger.debug({ err: err.message }, "Non-blocking Phase 5 PO sync record update skipped");
    }
  },

  // ─── 4. PUBLIC LINK, EMAIL SENDING & ACCEPT/REJECT ───────────────────────────

  buildPublicUrl(docType: FinancialDocumentType, token: string): string {
    const base = env.DASHBOARD_BASE_URL.replace(/\/+$/, "");
    return `${base}/public/document/${docType}/${token}`;
  },

  buildPublicPdfUrl(docType: FinancialDocumentType, token: string): string {
    const base = env.APP_BASE_URL.replace(/\/+$/, "");
    return `${base}/api/v1/public/documents/${docType}/${token}/pdf`;
  },

  async ensurePublicLink(
    docType: FinancialDocumentType,
    tenantId: string,
    id: string
  ): Promise<{ token: string; publicUrl: string }> {
    const generateToken = () => crypto.randomBytes(24).toString("hex");

    if (docType === "invoice") {
      const list = await this.listInvoices(tenantId);
      const doc = list.find((i) => i.id === id);
      if (!doc) throw new AppError(404, "Invoice not found", "INVOICE_NOT_FOUND");
      const token = doc.publicToken || generateToken();
      if (!doc.publicToken) {
        await this.updateInvoice(tenantId, id, { publicToken: token });
      }
      return { token, publicUrl: this.buildPublicUrl(docType, token) };
    }

    if (docType === "quotation") {
      const list = await this.listQuotations(tenantId);
      const doc = list.find((q) => q.id === id);
      if (!doc) throw new AppError(404, "Quotation not found", "QUOTATION_NOT_FOUND");
      const token = doc.publicToken || generateToken();
      if (!doc.publicToken) {
        await this.updateQuotation(tenantId, id, { publicToken: token });
      }
      return { token, publicUrl: this.buildPublicUrl(docType, token) };
    }

    const list = await this.listPurchaseOrders(tenantId);
    const doc = list.find((p) => p.id === id);
    if (!doc) throw new AppError(404, "Purchase Order not found", "PO_NOT_FOUND");
    const token = doc.publicToken || generateToken();
    if (!doc.publicToken) {
      await this.updatePurchaseOrder(tenantId, id, { publicToken: token });
    }
    return { token, publicUrl: this.buildPublicUrl(docType, token) };
  },

  async sendDocumentByEmail(
    docType: FinancialDocumentType,
    tenantId: string,
    id: string,
    input: SendDocumentEmailInput
  ): Promise<{
    sent: boolean;
    provider: string;
    publicUrl: string;
    token: string;
    error?: string;
    document: InvoiceEntity | QuotationEntity | PurchaseOrderEntity;
  }> {
    const needsPublicLink = docType === "quotation" || docType === "purchase-order";
    const { token, publicUrl } = needsPublicLink
      ? await this.ensurePublicLink(docType, tenantId, id)
      : { token: "", publicUrl: "" };
    const now = new Date().toISOString();

    let docNumber = "";
    let companyName = "MetisSuite";
    let recipientName = "Customer";
    let total = 0;
    let currency = "USD";
    let dateLabel = "";
    let dateValue = "";
    let docLabel = "Document";

    let docEntity: InvoiceEntity | QuotationEntity | PurchaseOrderEntity;

    if (docType === "invoice") {
      const doc = (await this.listInvoices(tenantId)).find((i) => i.id === id);
      if (!doc) throw new AppError(404, "Invoice not found", "INVOICE_NOT_FOUND");
      docEntity = doc;
      docLabel = "Invoice";
      docNumber = doc.invoiceNumber;
      companyName = doc.companyName || companyName;
      recipientName = doc.clientName || recipientName;
      total = doc.total;
      currency = doc.currencyCode || "USD";
      dateLabel = "Due Date";
      dateValue = doc.dueDate;
    } else if (docType === "quotation") {
      const doc = (await this.listQuotations(tenantId)).find((q) => q.id === id);
      if (!doc) throw new AppError(404, "Quotation not found", "QUOTATION_NOT_FOUND");
      docEntity = doc;
      docLabel = "Quotation";
      docNumber = doc.quotationNumber;
      companyName = doc.companyName || companyName;
      recipientName = doc.clientName || recipientName;
      total = doc.total;
      dateLabel = "Valid Until";
      dateValue = doc.validUntil;
    } else {
      const doc = (await this.listPurchaseOrders(tenantId)).find((p) => p.id === id);
      if (!doc) throw new AppError(404, "Purchase Order not found", "PO_NOT_FOUND");
      docEntity = doc;
      docLabel = "Purchase Order";
      docNumber = doc.poNumber;
      companyName = doc.companyName || companyName;
      recipientName = doc.vendorName || "Vendor";
      total = doc.total;
      dateLabel = "Expected Delivery";
      dateValue = doc.deliveryDate;
    }

    const pdfUrl = needsPublicLink ? this.buildPublicPdfUrl(docType, token) : "";
    const pdfFile = generateFinancialDocumentPdf(docType, docEntity, needsPublicLink ? publicUrl : undefined);

    const subject = input.subject?.trim() || `${docLabel} ${docNumber} from ${companyName}`;
    const bodyLines = [
      `Hi ${recipientName},`,
      "",
      input.message?.trim() ||
        (docType === "invoice"
          ? `Please find attached Invoice ${docNumber} from ${companyName}.`
          : `Please review ${docLabel} ${docNumber} from ${companyName}.`),
      "",
      `${docLabel} Number: ${docNumber}`,
      `Total Amount: ${currency} ${Number(total || 0).toFixed(2)}`,
      dateValue ? `${dateLabel}: ${dateValue}` : "",
      ...(needsPublicLink
        ? [
            "",
            `View and Accept or Reject online:`,
            publicUrl,
            "",
            `Download PDF Copy:`,
            pdfUrl,
          ]
        : ["", "A PDF copy of this invoice is attached to this email."]),
      "",
      docType === "quotation"
        ? "When accepting this quotation, you will be asked to confirm your Shipping and Billing Address."
        : "",
      "",
      `Best regards,`,
      companyName,
    ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""));

    const mailResult = await mailerService.sendMail({
      to: input.to,
      cc: input.cc,
      bcc: input.bcc,
      subject,
      body: bodyLines.join("\n"),
      attachments: [
        {
          filename: pdfFile.filename,
          content: pdfFile.buffer.toString("base64"),
          contentType: "application/pdf",
        },
      ],
      tenantId,
    });

    let updatedDoc: InvoiceEntity | QuotationEntity | PurchaseOrderEntity;
    if (docType === "invoice") {
      const current = (await this.listInvoices(tenantId)).find((i) => i.id === id)!;
      updatedDoc = await this.updateInvoice(tenantId, id, {
        lastSentAt: now,
        lastSentTo: input.to,
        status: current.status === "draft" ? "sent" : current.status,
      });
    } else if (docType === "quotation") {
      const current = (await this.listQuotations(tenantId)).find((q) => q.id === id)!;
      updatedDoc = await this.updateQuotation(tenantId, id, {
        publicToken: token,
        lastSentAt: now,
        lastSentTo: input.to,
        status: current.status === "draft" ? "sent" : current.status,
      });
    } else {
      const current = (await this.listPurchaseOrders(tenantId)).find((p) => p.id === id)!;
      updatedDoc = await this.updatePurchaseOrder(tenantId, id, {
        publicToken: token,
        lastSentAt: now,
        lastSentTo: input.to,
        status: current.status === "draft" ? "ordered" : current.status,
      });
    }

    return {
      sent: mailResult.sent,
      provider: mailResult.provider,
      error: mailResult.error,
      publicUrl,
      token,
      document: updatedDoc,
    };
  },

  async findDocumentByPublicToken(
    docType: FinancialDocumentType,
    token: string
  ): Promise<{ tenantId: string; document: InvoiceEntity | QuotationEntity | PurchaseOrderEntity } | null> {
    if (!token || token.length < 8) return null;

    const modelName =
      docType === "invoice"
        ? "invoiceRecord"
        : docType === "quotation"
          ? "quotationRecord"
          : "purchaseOrderRecord";

    const delegate = getDelegate(modelName);
    if (delegate) {
      try {
        const row = await delegate.findFirst({ where: { publicToken: token } });
        if (row) {
          const entity =
            docType === "invoice"
              ? toInvoiceEntity(row)
              : docType === "quotation"
                ? toQuotationEntity(row)
                : toPurchaseOrderEntity(row);
          return { tenantId: entity.tenantId, document: entity };
        }
      } catch (err: any) {
        logger.warn({ docType, err: err.message }, "Prisma findDocumentByPublicToken fallback to local store");
      }
    }

    const store = readErpStore();
    const bucket =
      docType === "invoice"
        ? store.invoicesByTenant
        : docType === "quotation"
          ? store.quotationsByTenant
          : store.purchaseOrdersByTenant;

    for (const [tenantId, docs] of Object.entries(bucket)) {
      const match = docs.find((d: any) => d.publicToken === token);
      if (match) {
        return { tenantId, document: match };
      }
    }
    return null;
  },

  async getPublicDocument(docType: FinancialDocumentType, token: string) {
    if (docType === "invoice") {
      throw new AppError(404, "Public accept/reject links are only available for quotations and purchase orders", "PUBLIC_DOCUMENT_NOT_FOUND");
    }
    const found = await this.findDocumentByPublicToken(docType, token);
    if (!found) {
      throw new AppError(404, "Document link is invalid or expired", "PUBLIC_DOCUMENT_NOT_FOUND");
    }
    return {
      docType,
      document: found.document,
      pdfUrl: this.buildPublicPdfUrl(docType, token),
    };
  },

  async getPublicDocumentPdf(docType: FinancialDocumentType, token: string) {
    const found = await this.findDocumentByPublicToken(docType, token);
    if (!found) {
      throw new AppError(404, "Document link is invalid or expired", "PUBLIC_DOCUMENT_NOT_FOUND");
    }
    const publicUrl = this.buildPublicUrl(docType, token);
    return generateFinancialDocumentPdf(docType, found.document, publicUrl);
  },

  async respondToPublicDocument(
    docType: FinancialDocumentType,
    token: string,
    input: PublicDocumentResponseInput
  ) {
    if (docType === "invoice") {
      throw new AppError(404, "Public accept/reject is only available for quotations and purchase orders", "PUBLIC_DOCUMENT_NOT_FOUND");
    }
    const found = await this.findDocumentByPublicToken(docType, token);
    if (!found) {
      throw new AppError(404, "Document link is invalid or expired", "PUBLIC_DOCUMENT_NOT_FOUND");
    }

    const { tenantId, document } = found;
    const now = new Date().toISOString();
    const responseStatus: "accepted" | "rejected" = input.action === "accept" ? "accepted" : "rejected";

    if (docType === "quotation" && input.action === "accept") {
      if (!input.shippingAddress?.trim() || !input.billingAddress?.trim()) {
        throw new AppError(
          400,
          "Shipping address and billing address are required to accept a quotation",
          "ADDRESS_REQUIRED"
        );
      }
    }

    let updated: QuotationEntity | PurchaseOrderEntity;

    if (docType === "quotation") {
      updated = await this.updateQuotation(tenantId, document.id, {
        status: responseStatus === "accepted" ? "accepted" : "declined",
        clientResponseStatus: responseStatus,
        clientRespondedAt: now,
        clientResponseNote: input.note || null,
        shippingAddress: input.action === "accept" ? input.shippingAddress?.trim() || null : (document as QuotationEntity).shippingAddress ?? null,
        billingAddress: input.action === "accept" ? input.billingAddress?.trim() || null : (document as QuotationEntity).billingAddress ?? null,
      });
    } else {
      updated = await this.updatePurchaseOrder(tenantId, document.id, {
        approvalStatus: responseStatus === "accepted" ? "approved" : "rejected",
        status: responseStatus === "rejected" ? "cancelled" : (document as PurchaseOrderEntity).status,
        clientResponseStatus: responseStatus,
        clientRespondedAt: now,
        clientResponseNote: input.note || null,
      });
    }

    return {
      docType,
      responseStatus,
      respondedAt: now,
      document: updated,
    };
  },
};
