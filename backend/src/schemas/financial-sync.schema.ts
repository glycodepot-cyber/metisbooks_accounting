import { z } from "zod";

export const financialDocTypeSchema = z.enum([
  "quotation",
  "invoice",
  "payment",
  "purchase_order",
]);

export type FinancialDocType = z.infer<typeof financialDocTypeSchema>;

export const quotationSyncSchema = z.object({
  documentType: z.literal("quotation"),
  documentId: z.string().trim().min(1),
  documentNumber: z.string().trim().min(1),
  dealId: z.string().trim().min(1, "Deal ID is required"),
  contactId: z.string().trim().nullable().optional(),
  status: z.enum(["draft", "sent", "accepted", "declined", "expired"]).default("draft"),
  subtotal: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0),
  currency: z.string().trim().default("USD"),
  revision: z.coerce.number().int().min(1).default(1),
  issueDate: z.string().trim().optional(),
  validUntil: z.string().trim().optional(),
  documentUrl: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

export const invoiceSyncSchema = z.object({
  documentType: z.literal("invoice"),
  documentId: z.string().trim().min(1),
  documentNumber: z.string().trim().min(1),
  dealId: z.string().trim().min(1, "Deal ID is required"),
  contactId: z.string().trim().nullable().optional(),
  status: z.enum(["draft", "sent", "paid", "partially_paid", "overdue"]).default("draft"),
  subtotal: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  freightAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0),
  amountPaid: z.coerce.number().min(0).default(0),
  balanceDue: z.coerce.number().min(0).default(0),
  currency: z.string().trim().default("USD"),
  issueDate: z.string().trim().optional(),
  dueDate: z.string().trim().optional(),
  quoteNumber: z.string().trim().nullable().optional(),
  purchaseOrderNumber: z.string().trim().nullable().optional(),
  documentUrl: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

export const paymentSyncSchema = z.object({
  documentType: z.literal("payment"),
  documentId: z.string().trim().min(1),
  documentNumber: z.string().trim().min(1), // payment reference e.g. PAY-2026-001
  dealId: z.string().trim().min(1, "Deal ID is required"),
  contactId: z.string().trim().nullable().optional(),
  invoiceId: z.string().trim().min(1),
  invoiceNumber: z.string().trim().min(1),
  paymentStatus: z.enum(["unpaid", "partially_paid", "paid", "refunded", "failed"]).default("paid"),
  amount: z.coerce.number().min(0),
  paidAmountTotal: z.coerce.number().min(0),
  outstandingBalance: z.coerce.number().min(0).default(0),
  currency: z.string().trim().default("USD"),
  paymentMethod: z.string().trim().default("ACH / Wire"),
  paidAt: z.string().trim().optional(),
  notes: z.string().trim().nullable().optional(),
});

export const purchaseOrderSyncSchema = z.object({
  documentType: z.literal("purchase_order"),
  documentId: z.string().trim().min(1),
  documentNumber: z.string().trim().min(1),
  dealId: z.string().trim().min(1, "Deal ID is required"),
  contactId: z.string().trim().nullable().optional(),
  supplierName: z.string().trim().min(1, "Supplier name is required"),
  supplierEmail: z.string().trim().nullable().optional(),
  subtotal: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0),
  amountPaid: z.coerce.number().min(0).default(0),
  balanceDue: z.coerce.number().min(0).default(0),
  currency: z.string().trim().default("USD"),
  approvalStatus: z.enum(["pending_approval", "approved", "rejected"]).default("approved"),
  deliveryStatus: z.enum(["draft", "ordered", "partially_received", "received", "cancelled"]).default("ordered"),
  issueDate: z.string().trim().optional(),
  deliveryDate: z.string().trim().optional(),
  documentUrl: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

export const financialDocumentSyncInputSchema = z.discriminatedUnion("documentType", [
  quotationSyncSchema,
  invoiceSyncSchema,
  paymentSyncSchema,
  purchaseOrderSyncSchema,
]);

export const batchFinancialSyncInputSchema = z.object({
  documents: z.array(financialDocumentSyncInputSchema).min(1),
  dryRun: z.boolean().optional(),
  forceResync: z.boolean().optional(),
});

export type QuotationSyncInput = z.infer<typeof quotationSyncSchema>;
export type InvoiceSyncInput = z.infer<typeof invoiceSyncSchema>;
export type PaymentSyncInput = z.infer<typeof paymentSyncSchema>;
export type PurchaseOrderSyncInput = z.infer<typeof purchaseOrderSyncSchema>;
export type FinancialDocumentSyncInput = z.infer<typeof financialDocumentSyncInputSchema>;
