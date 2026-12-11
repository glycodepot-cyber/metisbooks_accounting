import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { financialDocumentsService } from "../services/financial-documents.service.js";
import { productService } from "../services/product.service.js";
import type { McpAuthContext } from "./mcp-oauth.service.js";

const logger = pino({ name: "mcp-tools-service", level: env.LOG_LEVEL });

interface SimpleLineItemInput {
  description: string;
  quantity: number;
  rate: number;
  code?: string;
}

function todayIso(): string {
  return new Date().toISOString().split("T")[0];
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function isPastDate(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const parsed = Date.parse(dateStr);
  return !Number.isNaN(parsed) && parsed < Date.now();
}

function computeFinancialTotals(
  items: SimpleLineItemInput[],
  discountPercentage = 0,
  taxPercentage = 0,
  amountPaid = 0
) {
  const normalizedItems = items.map((item, idx) => ({
    id: `item-${idx + 1}`,
    code: item.code || `ITEM-${idx + 1}`,
    description: item.description,
    quantity: item.quantity,
    rate: item.rate,
    total: Number((item.quantity * item.rate).toFixed(2)),
  }));
  const subtotal = Number(normalizedItems.reduce((s, i) => s + i.total, 0).toFixed(2));
  const discountAmount = Number(((subtotal * discountPercentage) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxable * taxPercentage) / 100).toFixed(2));
  const total = Number((taxable + taxAmount).toFixed(2));
  const balanceDue = Number(Math.max(0, total - amountPaid).toFixed(2));
  return { normalizedItems, subtotal, discountAmount, taxAmount, total, balanceDue };
}

export const mcpToolsService = {
  // ─── Organization & Financial Data ───────────────────────────────────────

  async getOrganizationDetails(auth: McpAuthContext) {
    try {
      const org = await prisma.organization.findUnique({
        where: { id: auth.organizationId },
        select: {
          id: true,
          name: true,
          legalName: true,
          slug: true,
          email: true,
          phone: true,
          website: true,
          niche: true,
          currency: true,
          streetAddress: true,
          city: true,
          stateProv: true,
          postalCode: true,
          country: true,
          timeZone: true,
          createdAt: true,
        },
      });
      if (org) {
        return { organization: org, tenantId: auth.tenantId };
      }
    } catch (err: any) {
      logger.warn({ err: err.message, tenantId: auth.tenantId }, "Prisma getOrganizationDetails fallback");
    }

    return {
      organization: {
        id: auth.organizationId,
        name: "MetisSuite Organization",
        currency: "USD",
        email: auth.userEmail || "billing@metissuite.com",
        phone: "",
        streetAddress: "",
      },
      tenantId: auth.tenantId,
    };
  },

  async getFinancialSummary(auth: McpAuthContext) {
    const [invoices, quotations, purchaseOrders, products] = await Promise.all([
      financialDocumentsService.listInvoices(auth.tenantId),
      financialDocumentsService.listQuotations(auth.tenantId),
      financialDocumentsService.listPurchaseOrders(auth.tenantId),
      productService.listProducts(auth.tenantId),
    ]);

    const totalInvoiced = Number(invoices.reduce((s, i) => s + Number(i.total || 0), 0).toFixed(2));
    const totalCollected = Number(invoices.reduce((s, i) => s + Number(i.amountPaid || 0), 0).toFixed(2));
    const totalReceivables = Number(invoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0).toFixed(2));
    const overdueInvoices = invoices.filter(
      (i) => i.status !== "paid" && Number(i.balanceDue || 0) > 0 && isPastDate(i.dueDate)
    );
    const overdueAmount = Number(
      overdueInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0).toFixed(2)
    );

    const totalQuoted = Number(quotations.reduce((s, q) => s + Number(q.total || 0), 0).toFixed(2));
    const totalPurchaseOrders = Number(
      purchaseOrders.reduce((s, p) => s + Number(p.total || 0), 0).toFixed(2)
    );
    const totalPoPaid = Number(
      purchaseOrders.reduce((s, p) => s + Number(p.amountPaid || 0), 0).toFixed(2)
    );
    const totalPayables = Number(
      purchaseOrders.reduce((s, p) => s + Number(p.balanceDue || 0), 0).toFixed(2)
    );
    const inventoryValue = Number(
      products.reduce((s, p) => s + Number(p.price || 0) * Number(p.stock || 0), 0).toFixed(2)
    );

    return {
      tenantId: auth.tenantId,
      invoices: {
        count: invoices.length,
        totalInvoiced,
        totalCollected,
        totalReceivables,
        overdueCount: overdueInvoices.length,
        overdueAmount,
      },
      quotations: {
        count: quotations.length,
        totalQuoted,
      },
      purchaseOrders: {
        count: purchaseOrders.length,
        totalCommitted: totalPurchaseOrders,
        totalPaid: totalPoPaid,
        totalPayables,
      },
      inventory: {
        productCount: products.length,
        outOfStockCount: products.filter((p) => p.stock <= 0 || p.status === "out_of_stock").length,
        estimatedInventoryValue: inventoryValue,
      },
      netPosition: {
        netBilledMinusCommitted: Number((totalInvoiced - totalPurchaseOrders).toFixed(2)),
        netCashflowCollectedMinusPaid: Number((totalCollected - totalPoPaid).toFixed(2)),
      },
    };
  },

  // ─── Invoices (Get / List / Create) ──────────────────────────────────────

  async listInvoices(
    auth: McpAuthContext,
    filter?: { status?: string; search?: string; limit?: number }
  ) {
    let items = await financialDocumentsService.listInvoices(auth.tenantId);
    if (filter?.status) {
      items = items.filter((i) => i.status.toLowerCase() === filter.status!.toLowerCase());
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      items = items.filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.clientName.toLowerCase().includes(q) ||
          (i.clientEmail || "").toLowerCase().includes(q)
      );
    }
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
    return {
      total: items.length,
      invoices: items.slice(0, limit).map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        status: i.status,
        clientName: i.clientName,
        issueDate: i.issueDate,
        dueDate: i.dueDate,
        currencyCode: i.currencyCode,
        total: i.total,
        amountPaid: i.amountPaid,
        balanceDue: i.balanceDue,
      })),
    };
  },

  async getInvoice(auth: McpAuthContext, idOrNumber: string) {
    const items = await financialDocumentsService.listInvoices(auth.tenantId);
    const key = idOrNumber.trim().toLowerCase();
    const found = items.find(
      (i) => i.id.toLowerCase() === key || i.invoiceNumber.toLowerCase() === key
    );
    if (!found) {
      return { found: false, error: `Invoice '${idOrNumber}' not found.` };
    }
    return { found: true, invoice: found };
  },

  async createInvoice(
    auth: McpAuthContext,
    input: {
      clientName: string;
      clientEmail?: string;
      clientPhone?: string;
      clientAddress?: string;
      invoiceNumber?: string;
      issueDate?: string;
      dueDate?: string;
      status?: "draft" | "sent" | "paid" | "overdue";
      currencyCode?: string;
      items: SimpleLineItemInput[];
      discountPercentage?: number;
      taxPercentage?: number;
      notes?: string;
      paymentTerms?: string;
    }
  ) {
    const orgInfo = await this.getOrganizationDetails(auth);
    const org = orgInfo.organization as any;
    const { normalizedItems, subtotal, discountAmount, taxAmount, total, balanceDue } =
      computeFinancialTotals(input.items, input.discountPercentage ?? 0, input.taxPercentage ?? 0, 0);

    const created = await financialDocumentsService.createInvoice(auth.tenantId, {
      invoiceNumber: input.invoiceNumber || `INV-${Date.now().toString().slice(-6)}`,
      status: input.status || "draft",
      issueDate: input.issueDate || todayIso(),
      dueDate: input.dueDate || addDaysIso(15),
      currencyCode: input.currencyCode || org.currency || "USD",
      companyName: org.name || "MetisSuite Solutions",
      companyEmail: org.email || auth.userEmail || "billing@metissuite.com",
      companyPhone: org.phone || "",
      companyAddress: org.streetAddress || "",
      clientName: input.clientName,
      clientEmail: input.clientEmail || "",
      clientPhone: input.clientPhone || "",
      clientAddress: input.clientAddress || "",
      freightAmount: 0,
      items: normalizedItems,
      subtotal,
      discountPercentage: input.discountPercentage ?? 0,
      discountAmount,
      taxPercentage: input.taxPercentage ?? 0,
      taxAmount,
      total,
      amountPaid: 0,
      balanceDue,
      notes: input.notes || "",
      paymentTerms: input.paymentTerms || "Net 15",
    });

    return { created: true, invoice: created };
  },

  // ─── Quotations (Get / List / Create) ────────────────────────────────────

  async listQuotations(
    auth: McpAuthContext,
    filter?: { status?: string; search?: string; limit?: number }
  ) {
    let items = await financialDocumentsService.listQuotations(auth.tenantId);
    if (filter?.status) {
      items = items.filter((q) => q.status.toLowerCase() === filter.status!.toLowerCase());
    }
    if (filter?.search) {
      const s = filter.search.toLowerCase();
      items = items.filter(
        (q) =>
          q.quotationNumber.toLowerCase().includes(s) ||
          q.clientName.toLowerCase().includes(s) ||
          (q.clientEmail || "").toLowerCase().includes(s)
      );
    }
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
    return {
      total: items.length,
      quotations: items.slice(0, limit).map((q) => ({
        id: q.id,
        quotationNumber: q.quotationNumber,
        status: q.status,
        clientName: q.clientName,
        issueDate: q.issueDate,
        validUntil: q.validUntil,
        total: q.total,
        revision: q.revision,
      })),
    };
  },

  async getQuotation(auth: McpAuthContext, idOrNumber: string) {
    const items = await financialDocumentsService.listQuotations(auth.tenantId);
    const key = idOrNumber.trim().toLowerCase();
    const found = items.find(
      (q) => q.id.toLowerCase() === key || q.quotationNumber.toLowerCase() === key
    );
    if (!found) {
      return { found: false, error: `Quotation '${idOrNumber}' not found.` };
    }
    return { found: true, quotation: found };
  },

  async createQuotation(
    auth: McpAuthContext,
    input: {
      clientName: string;
      clientEmail?: string;
      clientPhone?: string;
      clientAddress?: string;
      quotationNumber?: string;
      issueDate?: string;
      validUntil?: string;
      status?: "draft" | "sent" | "accepted" | "declined" | "expired";
      items: SimpleLineItemInput[];
      discountPercentage?: number;
      taxPercentage?: number;
      notes?: string;
      estimateTerms?: string;
    }
  ) {
    const orgInfo = await this.getOrganizationDetails(auth);
    const org = orgInfo.organization as any;
    const { normalizedItems, subtotal, discountAmount, taxAmount, total } = computeFinancialTotals(
      input.items,
      input.discountPercentage ?? 0,
      input.taxPercentage ?? 0,
      0
    );

    const created = await financialDocumentsService.createQuotation(auth.tenantId, {
      quotationNumber: input.quotationNumber || `QT-${Date.now().toString().slice(-6)}`,
      status: input.status || "draft",
      issueDate: input.issueDate || todayIso(),
      validUntil: input.validUntil || addDaysIso(30),
      companyName: org.name || "MetisSuite Solutions",
      companyEmail: org.email || auth.userEmail || "quotes@metissuite.com",
      companyPhone: org.phone || "",
      companyAddress: org.streetAddress || "",
      clientName: input.clientName,
      clientEmail: input.clientEmail || "",
      clientPhone: input.clientPhone || "",
      clientAddress: input.clientAddress || "",
      items: normalizedItems,
      subtotal,
      discountPercentage: input.discountPercentage ?? 0,
      discountAmount,
      taxPercentage: input.taxPercentage ?? 0,
      taxAmount,
      total,
      notes: input.notes || "",
      estimateTerms: input.estimateTerms || "Valid for 30 days",
      revision: 1,
    });

    return { created: true, quotation: created };
  },

  // ─── Products (Get / List / Create) ──────────────────────────────────────

  async listProducts(
    auth: McpAuthContext,
    filter?: { category?: string; status?: string; search?: string; limit?: number }
  ) {
    let items = await productService.listProducts(auth.tenantId);
    if (filter?.category) {
      items = items.filter((p) => p.category.toLowerCase() === filter.category!.toLowerCase());
    }
    if (filter?.status) {
      items = items.filter((p) => p.status.toLowerCase() === filter.status!.toLowerCase());
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q)
      );
    }
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
    return {
      total: items.length,
      products: items.slice(0, limit),
    };
  },

  async getProduct(auth: McpAuthContext, idOrSku: string) {
    const items = await productService.listProducts(auth.tenantId);
    const key = idOrSku.trim().toLowerCase();
    const found = items.find((p) => p.id.toLowerCase() === key || p.sku.toLowerCase() === key);
    if (!found) {
      return { found: false, error: `Product '${idOrSku}' not found.` };
    }
    return { found: true, product: found };
  },

  async createProduct(
    auth: McpAuthContext,
    input: {
      name: string;
      sku: string;
      category?: string;
      price: number;
      stock?: number;
      status?: "active" | "inactive" | "out_of_stock";
      description?: string;
    }
  ) {
    const created = await productService.createProduct(auth.tenantId, {
      name: input.name,
      sku: input.sku,
      category: input.category || "General",
      price: input.price,
      stock: input.stock ?? 0,
      status: input.status,
      description: input.description,
    });
    return { created: true, product: created };
  },

  // ─── Purchase Orders (Get / List / Create) ───────────────────────────────

  async listPurchaseOrders(
    auth: McpAuthContext,
    filter?: { status?: string; approvalStatus?: string; search?: string; limit?: number }
  ) {
    let items = await financialDocumentsService.listPurchaseOrders(auth.tenantId);
    if (filter?.status) {
      items = items.filter((p) => p.status.toLowerCase() === filter.status!.toLowerCase());
    }
    if (filter?.approvalStatus) {
      items = items.filter(
        (p) => (p.approvalStatus || "").toLowerCase() === filter.approvalStatus!.toLowerCase()
      );
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      items = items.filter(
        (p) =>
          p.poNumber.toLowerCase().includes(q) ||
          p.vendorName.toLowerCase().includes(q) ||
          (p.vendorEmail || "").toLowerCase().includes(q)
      );
    }
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
    return {
      total: items.length,
      purchaseOrders: items.slice(0, limit).map((p) => ({
        id: p.id,
        poNumber: p.poNumber,
        status: p.status,
        approvalStatus: p.approvalStatus,
        vendorName: p.vendorName,
        issueDate: p.issueDate,
        deliveryDate: p.deliveryDate,
        total: p.total,
        balanceDue: p.balanceDue,
      })),
    };
  },

  async getPurchaseOrder(auth: McpAuthContext, idOrNumber: string) {
    const items = await financialDocumentsService.listPurchaseOrders(auth.tenantId);
    const key = idOrNumber.trim().toLowerCase();
    const found = items.find((p) => p.id.toLowerCase() === key || p.poNumber.toLowerCase() === key);
    if (!found) {
      return { found: false, error: `Purchase Order '${idOrNumber}' not found.` };
    }
    return { found: true, purchaseOrder: found };
  },

  async createPurchaseOrder(
    auth: McpAuthContext,
    input: {
      vendorName: string;
      vendorEmail?: string;
      vendorPhone?: string;
      vendorAddress?: string;
      poNumber?: string;
      issueDate?: string;
      deliveryDate?: string;
      status?: "draft" | "ordered" | "received" | "cancelled";
      approvalStatus?: "approved" | "pending_approval" | "rejected";
      items: SimpleLineItemInput[];
      discountPercentage?: number;
      taxPercentage?: number;
      notes?: string;
      deliveryTerms?: string;
    }
  ) {
    const orgInfo = await this.getOrganizationDetails(auth);
    const org = orgInfo.organization as any;
    const { normalizedItems, subtotal, discountAmount, taxAmount, total, balanceDue } =
      computeFinancialTotals(input.items, input.discountPercentage ?? 0, input.taxPercentage ?? 0, 0);

    const created = await financialDocumentsService.createPurchaseOrder(auth.tenantId, {
      poNumber: input.poNumber || `PO-${Date.now().toString().slice(-6)}`,
      status: input.status || "draft",
      approvalStatus: input.approvalStatus || "pending_approval",
      issueDate: input.issueDate || todayIso(),
      deliveryDate: input.deliveryDate || addDaysIso(14),
      companyName: org.name || "MetisSuite Solutions",
      companyEmail: org.email || auth.userEmail || "purchasing@metissuite.com",
      companyPhone: org.phone || "",
      companyAddress: org.streetAddress || "",
      vendorName: input.vendorName,
      vendorEmail: input.vendorEmail || "",
      vendorPhone: input.vendorPhone || "",
      vendorAddress: input.vendorAddress || "",
      items: normalizedItems,
      subtotal,
      discountPercentage: input.discountPercentage ?? 0,
      discountAmount,
      taxPercentage: input.taxPercentage ?? 0,
      taxAmount,
      total,
      amountPaid: 0,
      balanceDue,
      notes: input.notes || "",
      deliveryTerms: input.deliveryTerms || "Standard",
    });

    return { created: true, purchaseOrder: created };
  },
};
