import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { Request, Response } from "express";
import {
  hasReadPermission,
  hasWritePermission,
  mcpOAuthService,
  type McpAuthContext,
} from "./mcp-oauth.service.js";
import { mcpToolsService } from "./mcp-tools.service.js";

const lineItemInputSchema = z.object({
  description: z.string().min(1).describe("Line item description"),
  quantity: z.number().positive().describe("Quantity"),
  rate: z.number().nonnegative().describe("Unit price / rate"),
  code: z.string().optional().describe("Optional item/SKU code"),
});

function jsonResult(data: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

async function runAuditedTool<T>(
  auth: McpAuthContext,
  toolName: string,
  requiredAccess: "read" | "write",
  handler: () => Promise<T>
) {
  const start = Date.now();
  const allowed = requiredAccess === "write" ? hasWritePermission(auth) : hasReadPermission(auth);

  if (!allowed) {
    await mcpOAuthService.recordAudit({
      tenantId: auth.tenantId,
      organizationId: auth.organizationId,
      userId: auth.userId,
      tokenId: auth.tokenId,
      clientId: auth.clientId,
      action: "tool_call",
      toolName,
      status: "denied",
      latencyMs: Date.now() - start,
      details: { requiredAccess, userRole: auth.userRole, scopes: auth.scopes },
    });
    return jsonResult(
      {
        error: "FORBIDDEN",
        message: `Insufficient permissions or OAuth scope for '${toolName}' (requires ${requiredAccess} access).`,
      },
      true
    );
  }

  try {
    const result = await handler();
    await mcpOAuthService.recordAudit({
      tenantId: auth.tenantId,
      organizationId: auth.organizationId,
      userId: auth.userId,
      tokenId: auth.tokenId,
      clientId: auth.clientId,
      action: "tool_call",
      toolName,
      status: "success",
      latencyMs: Date.now() - start,
    });
    return jsonResult(result);
  } catch (err: any) {
    await mcpOAuthService.recordAudit({
      tenantId: auth.tenantId,
      organizationId: auth.organizationId,
      userId: auth.userId,
      tokenId: auth.tokenId,
      clientId: auth.clientId,
      action: "tool_call",
      toolName,
      status: "error",
      latencyMs: Date.now() - start,
      details: { error: err?.message || "Unknown error" },
    });
    return jsonResult(
      { error: "TOOL_EXECUTION_ERROR", message: err?.message || "Failed to execute tool." },
      true
    );
  }
}

export function createMetisMcpServer(auth: McpAuthContext): McpServer {
  const server = new McpServer({
    name: "metissuite-erp-mcp",
    version: "1.0.0",
  });

  // ─── Financial Data & Organization ───────────────────────────────────────

  server.registerTool(
    "get_organization_details",
    {
      title: "Get Organization Details",
      description: "Get profile, currency, address, and contact details for the authenticated MetisSuite organization.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "get_organization_details", "read", () =>
        mcpToolsService.getOrganizationDetails(auth)
      )
  );

  server.registerTool(
    "get_financial_summary",
    {
      title: "Get Financial Summary",
      description:
        "Get organization financial overview: total invoiced, collected, receivables, overdue invoices, quotations, purchase order commitments, inventory value, and net cashflow.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "get_financial_summary", "read", () =>
        mcpToolsService.getFinancialSummary(auth)
      )
  );

  // ─── Invoices ────────────────────────────────────────────────────────────

  server.registerTool(
    "list_invoices",
    {
      title: "List Invoices",
      description: "List invoices with optional status, search, and limit filters.",
      inputSchema: {
        status: z.enum(["draft", "sent", "paid", "overdue"]).optional(),
        search: z.string().optional().describe("Search by invoice number, client name, or email"),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_invoices", "read", () => mcpToolsService.listInvoices(auth, args))
  );

  server.registerTool(
    "get_invoice",
    {
      title: "Get Invoice",
      description: "Get full details and line items of an invoice by ID or invoice number.",
      inputSchema: {
        idOrNumber: z.string().min(1).describe("Invoice ID or invoice number (e.g., INV-2026-001)"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ idOrNumber }) =>
      runAuditedTool(auth, "get_invoice", "read", () => mcpToolsService.getInvoice(auth, idOrNumber))
  );

  server.registerTool(
    "create_invoice",
    {
      title: "Create Invoice",
      description: "Create a new invoice in MetisSuite ERP. Automatically calculates line totals, tax, discount, and balance due.",
      inputSchema: {
        clientName: z.string().min(1),
        clientEmail: z.string().optional(),
        clientPhone: z.string().optional(),
        clientAddress: z.string().optional(),
        invoiceNumber: z.string().optional().describe("Optional custom invoice number; auto-generated if omitted"),
        issueDate: z.string().optional().describe("YYYY-MM-DD (defaults to today)"),
        dueDate: z.string().optional().describe("YYYY-MM-DD (defaults to +15 days)"),
        status: z.enum(["draft", "sent", "paid", "overdue"]).optional(),
        currencyCode: z.string().optional().describe("e.g., USD, INR"),
        items: z.array(lineItemInputSchema).min(1),
        discountPercentage: z.number().min(0).max(100).optional(),
        taxPercentage: z.number().min(0).max(100).optional(),
        notes: z.string().optional(),
        paymentTerms: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "create_invoice", "write", () => mcpToolsService.createInvoice(auth, args))
  );

  // ─── Quotations ──────────────────────────────────────────────────────────

  server.registerTool(
    "list_quotations",
    {
      title: "List Quotations",
      description: "List quotations with optional status, search, and limit filters.",
      inputSchema: {
        status: z.enum(["draft", "sent", "accepted", "declined", "expired"]).optional(),
        search: z.string().optional().describe("Search by quotation number, client name, or email"),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_quotations", "read", () => mcpToolsService.listQuotations(auth, args))
  );

  server.registerTool(
    "get_quotation",
    {
      title: "Get Quotation",
      description: "Get full details and line items of a quotation by ID or quotation number.",
      inputSchema: {
        idOrNumber: z.string().min(1).describe("Quotation ID or quotation number"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ idOrNumber }) =>
      runAuditedTool(auth, "get_quotation", "read", () =>
        mcpToolsService.getQuotation(auth, idOrNumber)
      )
  );

  server.registerTool(
    "create_quotation",
    {
      title: "Create Quotation",
      description: "Create a new quotation in MetisSuite ERP. Automatically calculates line totals, discount, and tax.",
      inputSchema: {
        clientName: z.string().min(1),
        clientEmail: z.string().optional(),
        clientPhone: z.string().optional(),
        clientAddress: z.string().optional(),
        quotationNumber: z.string().optional(),
        issueDate: z.string().optional().describe("YYYY-MM-DD (defaults to today)"),
        validUntil: z.string().optional().describe("YYYY-MM-DD (defaults to +30 days)"),
        status: z.enum(["draft", "sent", "accepted", "declined", "expired"]).optional(),
        items: z.array(lineItemInputSchema).min(1),
        discountPercentage: z.number().min(0).max(100).optional(),
        taxPercentage: z.number().min(0).max(100).optional(),
        notes: z.string().optional(),
        estimateTerms: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "create_quotation", "write", () =>
        mcpToolsService.createQuotation(auth, args)
      )
  );

  // ─── Products ────────────────────────────────────────────────────────────

  server.registerTool(
    "list_products",
    {
      title: "List Products",
      description: "List products in inventory with optional category, status, search, and limit filters.",
      inputSchema: {
        category: z.string().optional(),
        status: z.enum(["active", "inactive", "out_of_stock"]).optional(),
        search: z.string().optional().describe("Search by product name, SKU, or description"),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_products", "read", () => mcpToolsService.listProducts(auth, args))
  );

  server.registerTool(
    "get_product",
    {
      title: "Get Product",
      description: "Get full details of a product by ID or SKU.",
      inputSchema: {
        idOrSku: z.string().min(1).describe("Product ID or SKU"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ idOrSku }) =>
      runAuditedTool(auth, "get_product", "read", () => mcpToolsService.getProduct(auth, idOrSku))
  );

  server.registerTool(
    "create_product",
    {
      title: "Create Product",
      description: "Create a new product in MetisSuite inventory.",
      inputSchema: {
        name: z.string().min(1).max(255),
        sku: z.string().min(1).max(100),
        category: z.string().max(120).optional(),
        price: z.number().nonnegative(),
        stock: z.number().int().nonnegative().optional(),
        status: z.enum(["active", "inactive", "out_of_stock"]).optional(),
        description: z.string().max(2000).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "create_product", "write", () => mcpToolsService.createProduct(auth, args))
  );

  // ─── Purchase Orders (PO) ────────────────────────────────────────────────

  server.registerTool(
    "list_purchase_orders",
    {
      title: "List Purchase Orders",
      description: "List purchase orders with optional status, approvalStatus, search, and limit filters.",
      inputSchema: {
        status: z.enum(["draft", "ordered", "received", "cancelled"]).optional(),
        approvalStatus: z.enum(["approved", "pending_approval", "rejected"]).optional(),
        search: z.string().optional().describe("Search by PO number, vendor name, or email"),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_purchase_orders", "read", () =>
        mcpToolsService.listPurchaseOrders(auth, args)
      )
  );

  server.registerTool(
    "get_purchase_order",
    {
      title: "Get Purchase Order",
      description: "Get full details and line items of a purchase order by ID or PO number.",
      inputSchema: {
        idOrNumber: z.string().min(1).describe("Purchase Order ID or PO number"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ idOrNumber }) =>
      runAuditedTool(auth, "get_purchase_order", "read", () =>
        mcpToolsService.getPurchaseOrder(auth, idOrNumber)
      )
  );

  server.registerTool(
    "create_purchase_order",
    {
      title: "Create Purchase Order",
      description: "Create a new purchase order (PO) in MetisSuite ERP. Automatically calculates line totals, discount, tax, and balance due.",
      inputSchema: {
        vendorName: z.string().min(1),
        vendorEmail: z.string().optional(),
        vendorPhone: z.string().optional(),
        vendorAddress: z.string().optional(),
        poNumber: z.string().optional(),
        issueDate: z.string().optional().describe("YYYY-MM-DD (defaults to today)"),
        deliveryDate: z.string().optional().describe("YYYY-MM-DD (defaults to +14 days)"),
        status: z.enum(["draft", "ordered", "received", "cancelled"]).optional(),
        approvalStatus: z.enum(["approved", "pending_approval", "rejected"]).optional(),
        items: z.array(lineItemInputSchema).min(1),
        discountPercentage: z.number().min(0).max(100).optional(),
        taxPercentage: z.number().min(0).max(100).optional(),
        notes: z.string().optional(),
        deliveryTerms: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "create_purchase_order", "write", () =>
        mcpToolsService.createPurchaseOrder(auth, args)
      )
  );

  return server;
}

/**
 * Handle a stateless Streamable HTTP MCP request for an authenticated user.
 */
export async function handleMcpStreamableHttp(
  req: Request,
  res: Response,
  auth: McpAuthContext
): Promise<void> {
  const server = createMetisMcpServer(auth);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless mode for horizontal scalability
    enableJsonResponse: true,
  });

  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  await server.connect(transport);
  await transport.handleRequest(req as any, res, req.body);
}
