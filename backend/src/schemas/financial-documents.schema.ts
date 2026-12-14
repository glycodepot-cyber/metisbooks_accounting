import { z } from "zod";

export const lineItemSchema = z.object({
  id: z.string().trim().min(1),
  code: z.string().trim().default(""),
  description: z.string().trim().min(1, "Item description is required"),
  quantity: z.coerce.number().min(0).default(1),
  rate: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0).default(0),
});

export const invoiceStatusSchema = z.enum(["draft", "sent", "paid", "overdue"]);

export const invoiceCreateSchema = z.object({
  id: z.string().trim().optional(),
  invoiceNumber: z.string().trim().min(1, "Invoice number is required"),
  status: invoiceStatusSchema.default("draft"),
  issueDate: z.string().trim().min(1),
  dueDate: z.string().trim().min(1),
  companyName: z.string().trim().default("MetisSuite Solutions"),
  companyEmail: z.string().trim().default("billing@metissuite.com"),
  companyPhone: z.string().trim().default("(555) 234-5678"),
  companyAddress: z.string().trim().default("500 Innovation Way, Suite 400, Austin, TX"),
  website: z.string().trim().optional(),
  clientName: z.string().trim().min(1, "Client name is required"),
  clientEmail: z.string().trim().default(""),
  clientPhone: z.string().trim().default(""),
  clientAddress: z.string().trim().default(""),
  clientStreet: z.string().trim().optional(),
  clientCity: z.string().trim().optional(),
  clientState: z.string().trim().optional(),
  clientZip: z.string().trim().optional(),
  clientCountry: z.string().trim().optional(),
  purchaseOrderNumber: z.string().trim().optional(),
  purchaseOrderDate: z.string().trim().optional(),
  customerPONumber: z.string().trim().optional(),
  vendorCode: z.string().trim().optional(),
  quoteNumber: z.string().trim().optional(),
  vendorName: z.string().trim().optional(),
  shipToName: z.string().trim().optional(),
  shipToAddress: z.string().trim().optional(),
  shipToAttention: z.string().trim().optional(),
  freightAmount: z.coerce.number().min(0).default(0),
  currencyCode: z.string().trim().default("USD"),
  varianceNote: z.string().optional(),
  submissionNote: z.string().optional(),
  revisionNote: z.string().optional(),
  remittanceNote: z.string().optional(),
  items: z.array(lineItemSchema).default([]),
  subtotal: z.coerce.number().min(0).default(0),
  discountPercentage: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxPercentage: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0).default(0),
  amountPaid: z.coerce.number().min(0).default(0),
  balanceDue: z.coerce.number().min(0).default(0),
  notes: z.string().default(""),
  paymentTerms: z.string().default(""),
  dealId: z.string().trim().nullable().optional(),
  contactId: z.string().trim().nullable().optional(),
  publicToken: z.string().trim().nullable().optional(),
  clientResponseStatus: z.enum(["accepted", "rejected"]).nullable().optional(),
  clientRespondedAt: z.string().nullable().optional(),
  clientResponseNote: z.string().nullable().optional(),
  lastSentAt: z.string().nullable().optional(),
  lastSentTo: z.string().trim().nullable().optional(),
  createdAt: z.string().optional(),
});

export const invoiceUpdateSchema = invoiceCreateSchema.partial();

export const quotationStatusSchema = z.enum(["draft", "sent", "accepted", "declined", "expired"]);

export const quotationCreateSchema = z.object({
  id: z.string().trim().optional(),
  quotationNumber: z.string().trim().min(1, "Quotation number is required"),
  status: quotationStatusSchema.default("draft"),
  issueDate: z.string().trim().min(1),
  validUntil: z.string().trim().min(1),
  companyName: z.string().trim().default("MetisSuite Solutions"),
  companyEmail: z.string().trim().default("quotes@metissuite.com"),
  companyPhone: z.string().trim().default("(555) 234-5678"),
  companyAddress: z.string().trim().default("500 Innovation Way, Suite 400, Austin, TX"),
  clientName: z.string().trim().min(1, "Client name is required"),
  clientEmail: z.string().trim().default(""),
  clientPhone: z.string().trim().default(""),
  clientAddress: z.string().trim().default(""),
  items: z.array(lineItemSchema).default([]),
  subtotal: z.coerce.number().min(0).default(0),
  discountPercentage: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxPercentage: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0).default(0),
  notes: z.string().default(""),
  estimateTerms: z.string().default(""),
  revision: z.coerce.number().int().min(1).default(1),
  dealId: z.string().trim().nullable().optional(),
  contactId: z.string().trim().nullable().optional(),
  publicToken: z.string().trim().nullable().optional(),
  clientResponseStatus: z.enum(["accepted", "rejected"]).nullable().optional(),
  clientRespondedAt: z.string().nullable().optional(),
  clientResponseNote: z.string().nullable().optional(),
  shippingAddress: z.string().nullable().optional(),
  billingAddress: z.string().nullable().optional(),
  lastSentAt: z.string().nullable().optional(),
  lastSentTo: z.string().trim().nullable().optional(),
  createdAt: z.string().optional(),
});

export const quotationUpdateSchema = quotationCreateSchema.partial();

export const purchaseOrderStatusSchema = z.enum(["draft", "ordered", "received", "cancelled"]);

export const purchaseOrderCreateSchema = z.object({
  id: z.string().trim().optional(),
  poNumber: z.string().trim().min(1, "PO number is required"),
  status: purchaseOrderStatusSchema.default("draft"),
  issueDate: z.string().trim().min(1),
  deliveryDate: z.string().trim().min(1),
  companyName: z.string().trim().default("MetisSuite Solutions"),
  companyEmail: z.string().trim().default("purchasing@metissuite.com"),
  companyPhone: z.string().trim().default("(555) 234-5678"),
  companyAddress: z.string().trim().default("500 Innovation Way, Suite 400, Austin, TX"),
  vendorName: z.string().trim().min(1, "Vendor name is required"),
  vendorEmail: z.string().trim().default(""),
  vendorPhone: z.string().trim().default(""),
  vendorAddress: z.string().trim().default(""),
  items: z.array(lineItemSchema).default([]),
  subtotal: z.coerce.number().min(0).default(0),
  discountPercentage: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxPercentage: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  total: z.coerce.number().min(0).default(0),
  amountPaid: z.coerce.number().min(0).default(0),
  balanceDue: z.coerce.number().min(0).default(0),
  notes: z.string().default(""),
  deliveryTerms: z.string().default(""),
  approvalStatus: z.enum(["pending_approval", "approved", "rejected"]).default("approved"),
  dealId: z.string().trim().nullable().optional(),
  contactId: z.string().trim().nullable().optional(),
  publicToken: z.string().trim().nullable().optional(),
  clientResponseStatus: z.enum(["accepted", "rejected"]).nullable().optional(),
  clientRespondedAt: z.string().nullable().optional(),
  clientResponseNote: z.string().nullable().optional(),
  lastSentAt: z.string().nullable().optional(),
  lastSentTo: z.string().trim().nullable().optional(),
  createdAt: z.string().optional(),
});

export const purchaseOrderUpdateSchema = purchaseOrderCreateSchema.partial();

export const sendDocumentEmailSchema = z.object({
  to: z.string().trim().email("Valid recipient email is required"),
  cc: z.string().trim().optional(),
  bcc: z.string().trim().optional(),
  subject: z.string().trim().optional(),
  message: z.string().trim().optional(),
});

export const publicDocumentResponseSchema = z.object({
  action: z.enum(["accept", "reject"]),
  note: z.string().trim().max(2000).optional(),
  shippingAddress: z.string().trim().max(1000).optional(),
  billingAddress: z.string().trim().max(1000).optional(),
});

export type SendDocumentEmailInput = z.infer<typeof sendDocumentEmailSchema>;
export type PublicDocumentResponseInput = z.infer<typeof publicDocumentResponseSchema>;

export type LineItemDto = z.infer<typeof lineItemSchema>;
export type InvoiceCreateInput = z.infer<typeof invoiceCreateSchema>;
export type InvoiceUpdateInput = z.infer<typeof invoiceUpdateSchema>;
export type QuotationCreateInput = z.infer<typeof quotationCreateSchema>;
export type QuotationUpdateInput = z.infer<typeof quotationUpdateSchema>;
export type PurchaseOrderCreateInput = z.infer<typeof purchaseOrderCreateSchema>;
export type PurchaseOrderUpdateInput = z.infer<typeof purchaseOrderUpdateSchema>;
