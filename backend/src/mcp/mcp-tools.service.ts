import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { crmService } from "../services/crm.service.js";
import { financialDocumentsService } from "../services/financial-documents.service.js";
import { productService } from "../services/product.service.js";
import type { McpAuthContext } from "./mcp-oauth.service.js";

const logger = pino({ name: "mcp-tools-service", level: env.LOG_LEVEL });

export interface SavedGeneratedDocumentRecord {
  id: string;
  tenantId: string;
  organizationId: string;
  createdByUserId: string;
  createdByEmail: string;
  documentType: "project_report" | "meeting_minutes" | "purchase_order_draft" | "custom";
  title: string;
  content: string;
  structuredData: Record<string, unknown>;
  projectId: string | null;
  source: string;
  status: string;
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdAt: string;
}

const memoryGeneratedDocs: SavedGeneratedDocumentRecord[] = [];

function isPastDate(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return false;
  return parsed < Date.now();
}

export const mcpToolsService = {
  // ─── Phase 3: Read-Only Tools ────────────────────────────────────────────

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
        email: auth.userEmail || null,
      },
      tenantId: auth.tenantId,
    };
  },

  async listProjects(auth: McpAuthContext, filter?: { stage?: string; search?: string; limit?: number }) {
    const deals = await crmService.listDeals(auth.tenantId);
    let filtered = deals;

    if (filter?.stage) {
      const stageLower = filter.stage.toLowerCase();
      filtered = filtered.filter((d) => d.stage.toLowerCase() === stageLower);
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      filtered = filtered.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          (d.contactName || "").toLowerCase().includes(q) ||
          (d.notes || "").toLowerCase().includes(q)
      );
    }

    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
    const items = filtered.slice(0, limit).map((d) => ({
      id: d.id,
      title: d.title,
      stage: d.stage,
      probability: d.probability,
      value: d.value,
      currency: d.currency,
      contactName: d.contactName,
      expectedCloseDate: d.expectedCloseDate,
      updatedAt: d.updatedAt,
    }));

    return {
      total: filtered.length,
      returned: items.length,
      projects: items,
    };
  },

  async getProjectDetails(auth: McpAuthContext, projectId: string) {
    const deals = await crmService.listDeals(auth.tenantId);
    const project = deals.find((d) => d.id === projectId);
    if (!project) {
      return { found: false, error: `Project '${projectId}' not found in your organization.` };
    }

    const [invoices, quotations, purchaseOrders] = await Promise.all([
      financialDocumentsService.listInvoices(auth.tenantId),
      financialDocumentsService.listQuotations(auth.tenantId),
      financialDocumentsService.listPurchaseOrders(auth.tenantId),
    ]);

    const linkedInvoices = invoices.filter((i) => i.dealId === projectId);
    const linkedQuotations = quotations.filter((q) => q.dealId === projectId);
    const linkedPurchaseOrders = purchaseOrders.filter((p) => p.dealId === projectId);

    return {
      found: true,
      project,
      financials: {
        invoicesCount: linkedInvoices.length,
        invoicedTotal: linkedInvoices.reduce((s, i) => s + Number(i.total || 0), 0),
        balanceDue: linkedInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0),
        quotationsCount: linkedQuotations.length,
        purchaseOrdersCount: linkedPurchaseOrders.length,
        purchaseOrdersTotal: linkedPurchaseOrders.reduce((s, p) => s + Number(p.total || 0), 0),
      },
      linkedInvoices: linkedInvoices.map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        status: i.status,
        total: i.total,
        balanceDue: i.balanceDue,
        dueDate: i.dueDate,
      })),
      linkedPurchaseOrders: linkedPurchaseOrders.map((p) => ({
        id: p.id,
        poNumber: p.poNumber,
        vendorName: p.vendorName,
        status: p.status,
        approvalStatus: p.approvalStatus,
        total: p.total,
      })),
    };
  },

  async getProjectProgress(auth: McpAuthContext, projectId: string) {
    const details = await this.getProjectDetails(auth, projectId);
    if (!details.found || !details.project) {
      return details;
    }

    const project = details.project;
    const stageProgressMap: Record<string, number> = {
      new_lead: 10,
      qualified: 25,
      consultation_scheduled: 45,
      proposal_sent: 65,
      negotiation: 80,
      closed_won: 100,
      closed_lost: 0,
    };

    const percentComplete = stageProgressMap[project.stage] ?? project.probability ?? 0;
    const overdue = project.stage !== "closed_won" && project.stage !== "closed_lost" && isPastDate(project.expectedCloseDate);

    return {
      projectId: project.id,
      title: project.title,
      stage: project.stage,
      percentComplete,
      probability: project.probability,
      expectedCloseDate: project.expectedCloseDate || null,
      isDelayed: overdue,
      financials: details.financials,
    };
  },

  async listDelayedTasks(auth: McpAuthContext) {
    const [deals, invoices, purchaseOrders] = await Promise.all([
      crmService.listDeals(auth.tenantId),
      financialDocumentsService.listInvoices(auth.tenantId),
      financialDocumentsService.listPurchaseOrders(auth.tenantId),
    ]);

    const delayedItems: Array<{
      type: "project_milestone" | "overdue_invoice" | "overdue_purchase_order";
      id: string;
      reference: string;
      title: string;
      dueDate: string;
      status: string;
      amount?: number;
    }> = [];

    for (const d of deals) {
      if (d.stage !== "closed_won" && d.stage !== "closed_lost" && isPastDate(d.expectedCloseDate)) {
        delayedItems.push({
          type: "project_milestone",
          id: d.id,
          reference: d.id,
          title: d.title,
          dueDate: d.expectedCloseDate!,
          status: d.stage,
          amount: d.value,
        });
      }
    }

    for (const inv of invoices) {
      if (inv.status !== "paid" && Number(inv.balanceDue || 0) > 0 && isPastDate(inv.dueDate)) {
        delayedItems.push({
          type: "overdue_invoice",
          id: inv.id,
          reference: inv.invoiceNumber,
          title: `Overdue invoice for ${inv.clientName}`,
          dueDate: inv.dueDate,
          status: inv.status,
          amount: inv.balanceDue,
        });
      }
    }

    for (const po of purchaseOrders) {
      if (po.status !== "received" && po.status !== "cancelled" && isPastDate(po.deliveryDate)) {
        delayedItems.push({
          type: "overdue_purchase_order",
          id: po.id,
          reference: po.poNumber,
          title: `Overdue PO delivery from ${po.vendorName}`,
          dueDate: po.deliveryDate,
          status: po.status,
          amount: po.total,
        });
      }
    }

    return {
      totalDelayed: delayedItems.length,
      items: delayedItems,
    };
  },

  async getProjectExpenses(auth: McpAuthContext, projectId?: string) {
    const purchaseOrders = await financialDocumentsService.listPurchaseOrders(auth.tenantId);
    const filtered = projectId ? purchaseOrders.filter((p) => p.dealId === projectId) : purchaseOrders;

    const totalExpenses = filtered.reduce((sum, p) => sum + Number(p.total || 0), 0);
    const totalPaid = filtered.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);
    const totalOutstanding = filtered.reduce((sum, p) => sum + Number(p.balanceDue || 0), 0);

    return {
      projectId: projectId || "all",
      count: filtered.length,
      totalExpenses,
      totalPaid,
      totalOutstanding,
      expenses: filtered.map((p) => ({
        id: p.id,
        poNumber: p.poNumber,
        vendorName: p.vendorName,
        issueDate: p.issueDate,
        deliveryDate: p.deliveryDate,
        status: p.status,
        approvalStatus: p.approvalStatus,
        total: p.total,
        amountPaid: p.amountPaid,
        balanceDue: p.balanceDue,
        dealId: p.dealId || null,
      })),
    };
  },

  async getBudgetSummary(auth: McpAuthContext) {
    const [deals, invoices, quotations, purchaseOrders] = await Promise.all([
      crmService.listDeals(auth.tenantId),
      financialDocumentsService.listInvoices(auth.tenantId),
      financialDocumentsService.listQuotations(auth.tenantId),
      financialDocumentsService.listPurchaseOrders(auth.tenantId),
    ]);

    const totalPipelineValue = deals
      .filter((d) => d.stage !== "closed_lost")
      .reduce((s, d) => s + Number(d.value || 0), 0);
    const totalInvoiced = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
    const totalCollected = invoices.reduce((s, i) => s + Number(i.amountPaid || 0), 0);
    const totalReceivables = invoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0);
    const totalQuoted = quotations.reduce((s, q) => s + Number(q.total || 0), 0);
    const totalCommittedExpenses = purchaseOrders.reduce((s, p) => s + Number(p.total || 0), 0);

    return {
      tenantId: auth.tenantId,
      summary: {
        totalPipelineValue,
        totalQuoted,
        totalInvoiced,
        totalCollected,
        totalReceivables,
        totalCommittedExpenses,
        netProjectedMargin: totalInvoiced - totalCommittedExpenses,
      },
      counts: {
        projects: deals.length,
        invoices: invoices.length,
        quotations: quotations.length,
        purchaseOrders: purchaseOrders.length,
      },
    };
  },

  async listInventoryItems(auth: McpAuthContext, filter?: { category?: string; status?: string; search?: string }) {
    const products = await productService.listProducts(auth.tenantId);
    let filtered = products;

    if (filter?.category) {
      const cat = filter.category.toLowerCase();
      filtered = filtered.filter((p) => p.category.toLowerCase() === cat);
    }
    if (filter?.status) {
      const st = filter.status.toLowerCase();
      filtered = filtered.filter((p) => p.status.toLowerCase() === st);
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q)
      );
    }

    return {
      total: filtered.length,
      items: filtered.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        price: p.price,
        stock: p.stock,
        status: p.status,
      })),
    };
  },

  async listEmployees(auth: McpAuthContext) {
    try {
      const users = await prisma.user.findMany({
        where: { organizationId: auth.organizationId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      });
      return {
        total: users.length,
        employees: users,
      };
    } catch (err: any) {
      logger.warn({ err: err.message, tenantId: auth.tenantId }, "Prisma listEmployees fallback");
      return {
        total: 1,
        employees: [
          {
            id: auth.userId,
            fullName: auth.userName || "Organization Owner",
            email: auth.userEmail,
            role: auth.userRole,
          },
        ],
      };
    }
  },

  async getPendingApprovals(auth: McpAuthContext) {
    const [purchaseOrders, quotations] = await Promise.all([
      financialDocumentsService.listPurchaseOrders(auth.tenantId),
      financialDocumentsService.listQuotations(auth.tenantId),
    ]);

    const pendingPOs = purchaseOrders
      .filter((p) => p.approvalStatus === "pending_approval" || p.status === "draft")
      .map((p) => ({
        entityType: "purchase_order",
        id: p.id,
        reference: p.poNumber,
        party: p.vendorName,
        total: p.total,
        status: p.status,
        approvalStatus: p.approvalStatus,
        issueDate: p.issueDate,
      }));

    const pendingQuotations = quotations
      .filter((q) => q.status === "draft" || q.status === "sent")
      .map((q) => ({
        entityType: "quotation",
        id: q.id,
        reference: q.quotationNumber,
        party: q.clientName,
        total: q.total,
        status: q.status,
        issueDate: q.issueDate,
      }));

    const items = [...pendingPOs, ...pendingQuotations];
    return {
      totalPending: items.length,
      items,
    };
  },

  // ─── Phase 4: Controlled Document Generation & Saving ────────────────────

  async generateProjectReport(
    auth: McpAuthContext,
    input: { projectId: string; summaryNotes?: string; includeFinancials?: boolean }
  ) {
    const details = await this.getProjectDetails(auth, input.projectId);
    if (!details.found || !details.project) {
      return { error: `Project '${input.projectId}' not found.` };
    }

    const project = details.project;
    const includeFinancials = input.includeFinancials !== false;
    const lines = [
      `# Project Status Report: ${project.title}`,
      `**Project ID:** ${project.id}`,
      `**Stage:** ${project.stage} (${project.probability}% probability)`,
      `**Estimated Value:** ${project.currency} ${project.value.toLocaleString()}`,
      `**Expected Close Date:** ${project.expectedCloseDate || "Not set"}`,
      "",
    ];

    if (includeFinancials && details.financials) {
      lines.push(
        "## Financial Summary",
        `- Invoices: ${details.financials.invoicesCount} (Total: ${details.financials.invoicedTotal}, Balance Due: ${details.financials.balanceDue})`,
        `- Quotations: ${details.financials.quotationsCount}`,
        `- Purchase Orders: ${details.financials.purchaseOrdersCount} (Total: ${details.financials.purchaseOrdersTotal})`,
        ""
      );
    }

    if (input.summaryNotes) {
      lines.push("## Executive Notes", input.summaryNotes, "");
    }

    const content = lines.join("\n");
    return {
      status: "draft_for_review",
      requiresConfirmation: true,
      message:
        "Review this generated project report with the user. Only call save_generated_document with confirmed=true after the user explicitly confirms saving.",
      draft: {
        documentType: "project_report" as const,
        title: `Project Report - ${project.title}`,
        projectId: project.id,
        content,
        structuredData: {
          projectId: project.id,
          stage: project.stage,
          financials: details.financials,
        },
      },
    };
  },

  async generateMeetingMinutes(
    _auth: McpAuthContext,
    input: {
      title: string;
      meetingDate: string;
      attendees: string[];
      discussionPoints: string[];
      actionItems?: Array<{ task: string; owner?: string; dueDate?: string }>;
      projectId?: string;
    }
  ) {
    const lines = [
      `# Meeting Minutes: ${input.title}`,
      `**Date:** ${input.meetingDate}`,
      `**Attendees:** ${input.attendees.join(", ")}`,
      "",
      "## Discussion Points",
      ...input.discussionPoints.map((pt) => `- ${pt}`),
      "",
    ];

    if (input.actionItems && input.actionItems.length > 0) {
      lines.push("## Action Items");
      for (const item of input.actionItems) {
        const ownerPart = item.owner ? ` (Owner: ${item.owner})` : "";
        const duePart = item.dueDate ? ` [Due: ${item.dueDate}]` : "";
        lines.push(`- [ ] ${item.task}${ownerPart}${duePart}`);
      }
      lines.push("");
    }

    const content = lines.join("\n");
    return {
      status: "draft_for_review",
      requiresConfirmation: true,
      message:
        "Review these meeting minutes with the user. Only call save_generated_document with confirmed=true after explicit user confirmation.",
      draft: {
        documentType: "meeting_minutes" as const,
        title: input.title,
        projectId: input.projectId || null,
        content,
        structuredData: {
          meetingDate: input.meetingDate,
          attendees: input.attendees,
          actionItems: input.actionItems || [],
        },
      },
    };
  },

  async generatePurchaseOrderDraft(
    auth: McpAuthContext,
    input: {
      vendorName: string;
      vendorEmail?: string;
      deliveryDate: string;
      items: Array<{ description: string; quantity: number; rate: number; code?: string }>;
      notes?: string;
      projectId?: string;
    }
  ) {
    const computedItems = input.items.map((item, idx) => ({
      id: `item-${idx + 1}`,
      code: item.code || `ITEM-${idx + 1}`,
      description: item.description,
      quantity: item.quantity,
      rate: item.rate,
      total: Number((item.quantity * item.rate).toFixed(2)),
    }));
    const subtotal = Number(computedItems.reduce((s, i) => s + i.total, 0).toFixed(2));
    const poNumber = `PO-DRAFT-${Date.now().toString().slice(-6)}`;

    const content = [
      `# Purchase Order Draft: ${poNumber}`,
      `**Vendor:** ${input.vendorName}${input.vendorEmail ? ` (${input.vendorEmail})` : ""}`,
      `**Requested Delivery Date:** ${input.deliveryDate}`,
      "",
      "## Line Items",
      ...computedItems.map((i) => `- ${i.description} — Qty ${i.quantity} × ${i.rate} = ${i.total}`),
      "",
      `**Estimated Total:** ${subtotal}`,
      input.notes ? `\n## Notes\n${input.notes}` : "",
    ].join("\n");

    return {
      status: "draft_for_review",
      requiresConfirmation: true,
      message:
        "Review this Purchase Order draft with the user. Only call save_generated_document with confirmed=true after explicit user confirmation.",
      draft: {
        documentType: "purchase_order_draft" as const,
        title: `Purchase Order Draft - ${input.vendorName} (${poNumber})`,
        projectId: input.projectId || null,
        content,
        structuredData: {
          poNumber,
          vendorName: input.vendorName,
          vendorEmail: input.vendorEmail || "",
          deliveryDate: input.deliveryDate,
          items: computedItems,
          subtotal,
          total: subtotal,
          notes: input.notes || "",
          tenantId: auth.tenantId,
        },
      },
    };
  },

  async saveGeneratedDocument(
    auth: McpAuthContext,
    input: {
      confirmed: boolean;
      documentType: "project_report" | "meeting_minutes" | "purchase_order_draft" | "custom";
      title: string;
      content: string;
      projectId?: string;
      structuredData?: Record<string, unknown>;
      createPurchaseOrder?: boolean;
    }
  ) {
    if (!input.confirmed) {
      return {
        saved: false,
        error:
          "Explicit user confirmation is required before saving. Present the generated content to the user and call save_generated_document with confirmed=true only after they approve.",
      };
    }

    let linkedEntityType: string | null = null;
    let linkedEntityId: string | null = null;

    // Optionally persist a draft Purchase Order into MetisSuite's existing PO workflow
    if (input.documentType === "purchase_order_draft" && input.createPurchaseOrder && input.structuredData) {
      const sd = input.structuredData as any;
      const orgInfo = await this.getOrganizationDetails(auth);
      const createdPo = await financialDocumentsService.createPurchaseOrder(auth.tenantId, {
        poNumber: String(sd.poNumber || `PO-${Date.now().toString().slice(-6)}`),
        status: "draft",
        approvalStatus: "pending_approval",
        issueDate: new Date().toISOString().split("T")[0],
        deliveryDate: String(sd.deliveryDate || new Date().toISOString().split("T")[0]),
        companyName: orgInfo.organization.name || "MetisSuite Organization",
        companyEmail: orgInfo.organization.email || auth.userEmail || "procurement@metissuite.com",
        companyPhone: (orgInfo.organization as any).phone || "",
        companyAddress: (orgInfo.organization as any).streetAddress || "",
        vendorName: String(sd.vendorName || "Vendor"),
        vendorEmail: String(sd.vendorEmail || ""),
        vendorPhone: "",
        vendorAddress: "",
        items: Array.isArray(sd.items) ? sd.items : [],
        subtotal: Number(sd.subtotal || 0),
        discountPercentage: 0,
        discountAmount: 0,
        taxPercentage: 0,
        taxAmount: 0,
        total: Number(sd.total || sd.subtotal || 0),
        amountPaid: 0,
        balanceDue: Number(sd.total || sd.subtotal || 0),
        notes: String(sd.notes || `Created via Claude MCP by ${auth.userEmail}`),
        deliveryTerms: "Standard",
        dealId: input.projectId || undefined,
      });
      linkedEntityType = "purchase_order";
      linkedEntityId = createdPo.id;
    }

    const record: SavedGeneratedDocumentRecord = {
      id: crypto.randomUUID(),
      tenantId: auth.tenantId,
      organizationId: auth.organizationId,
      createdByUserId: auth.userId,
      createdByEmail: auth.userEmail,
      documentType: input.documentType,
      title: input.title.trim(),
      content: input.content,
      structuredData: input.structuredData || {},
      projectId: input.projectId || null,
      source: "claude_mcp",
      status: "saved",
      linkedEntityType,
      linkedEntityId,
      createdAt: new Date().toISOString(),
    };

    memoryGeneratedDocs.unshift(record);
    try {
      await prisma.mcpGeneratedDocument.create({
        data: {
          id: record.id,
          tenantId: record.tenantId,
          organizationId: record.organizationId,
          createdByUserId: record.createdByUserId,
          createdByEmail: record.createdByEmail,
          documentType: record.documentType,
          title: record.title,
          content: record.content,
          structuredData: record.structuredData as any,
          projectId: record.projectId,
          source: record.source,
          status: record.status,
          linkedEntityType: record.linkedEntityType,
          linkedEntityId: record.linkedEntityId,
        },
      });
    } catch (err: any) {
      logger.warn({ err: err.message, tenantId: auth.tenantId }, "Prisma saveGeneratedDocument fallback to memory");
    }

    return {
      saved: true,
      document: {
        id: record.id,
        documentType: record.documentType,
        title: record.title,
        source: record.source,
        createdBy: record.createdByEmail || record.createdByUserId,
        organizationId: record.organizationId,
        linkedEntityType: record.linkedEntityType,
        linkedEntityId: record.linkedEntityId,
        createdAt: record.createdAt,
      },
    };
  },
};
