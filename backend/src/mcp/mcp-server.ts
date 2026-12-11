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

  // ─── Phase 3: Read-Only Tools ────────────────────────────────────────────

  server.registerTool(
    "get_organization_details",
    {
      title: "Get Organization Details",
      description: "Retrieve profile, currency, address, and metadata for the authenticated user's MetisSuite organization.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "get_organization_details", "read", () =>
        mcpToolsService.getOrganizationDetails(auth)
      )
  );

  server.registerTool(
    "list_projects",
    {
      title: "List Projects",
      description: "List projects/deals in the authenticated organization with optional stage, search, and limit filters.",
      inputSchema: {
        stage: z.string().optional().describe("Filter by pipeline stage (e.g., new_lead, proposal_sent, closed_won)"),
        search: z.string().optional().describe("Search by project title, contact name, or notes"),
        limit: z.number().int().min(1).max(100).optional().describe("Maximum projects to return (default 50)"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_projects", "read", () => mcpToolsService.listProjects(auth, args))
  );

  server.registerTool(
    "get_project_details",
    {
      title: "Get Project Details",
      description: "Get full details, linked invoices, quotations, and purchase orders for a specific project.",
      inputSchema: {
        projectId: z.string().min(1).describe("The project/deal ID"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ projectId }) =>
      runAuditedTool(auth, "get_project_details", "read", () =>
        mcpToolsService.getProjectDetails(auth, projectId)
      )
  );

  server.registerTool(
    "get_project_progress",
    {
      title: "Get Project Progress",
      description: "Retrieve completion percentage, stage, delay status, and financial progress for a project.",
      inputSchema: {
        projectId: z.string().min(1).describe("The project/deal ID"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ projectId }) =>
      runAuditedTool(auth, "get_project_progress", "read", () =>
        mcpToolsService.getProjectProgress(auth, projectId)
      )
  );

  server.registerTool(
    "list_delayed_tasks",
    {
      title: "List Delayed Tasks",
      description: "List overdue project milestones, overdue unpaid invoices, and overdue purchase order deliveries.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "list_delayed_tasks", "read", () => mcpToolsService.listDelayedTasks(auth))
  );

  server.registerTool(
    "get_project_expenses",
    {
      title: "Get Project Expenses",
      description: "Retrieve purchase orders and expense totals for a specific project or the entire organization.",
      inputSchema: {
        projectId: z.string().optional().describe("Optional project ID to filter expenses"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ projectId }) =>
      runAuditedTool(auth, "get_project_expenses", "read", () =>
        mcpToolsService.getProjectExpenses(auth, projectId)
      )
  );

  server.registerTool(
    "get_budget_summary",
    {
      title: "Get Budget Summary",
      description: "Get organization-wide financial summary: pipeline value, invoiced, collected, receivables, committed expenses, and projected margin.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "get_budget_summary", "read", () => mcpToolsService.getBudgetSummary(auth))
  );

  server.registerTool(
    "list_inventory_items",
    {
      title: "List Inventory Items",
      description: "List products and inventory items with stock levels, SKU, category, price, and status.",
      inputSchema: {
        category: z.string().optional().describe("Filter by category"),
        status: z.enum(["active", "inactive", "out_of_stock"]).optional().describe("Filter by stock status"),
        search: z.string().optional().describe("Search by name, SKU, or description"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runAuditedTool(auth, "list_inventory_items", "read", () =>
        mcpToolsService.listInventoryItems(auth, args)
      )
  );

  server.registerTool(
    "list_employees",
    {
      title: "List Employees",
      description: "List users/employees belonging to the authenticated MetisSuite organization.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "list_employees", "read", () => mcpToolsService.listEmployees(auth))
  );

  server.registerTool(
    "get_pending_approvals",
    {
      title: "Get Pending Approvals",
      description: "List pending purchase orders and draft quotations awaiting approval.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      runAuditedTool(auth, "get_pending_approvals", "read", () =>
        mcpToolsService.getPendingApprovals(auth)
      )
  );

  // ─── Phase 4: Controlled Document Generation & Saving ────────────────────

  server.registerTool(
    "generate_project_report",
    {
      title: "Generate Project Report",
      description:
        "Generate a structured project status report draft for user review. Does NOT save to MetisSuite until the user confirms via save_generated_document.",
      inputSchema: {
        projectId: z.string().min(1).describe("Project/deal ID"),
        summaryNotes: z.string().optional().describe("Optional executive summary notes to include"),
        includeFinancials: z.boolean().optional().describe("Include invoice/PO financial summary (default true)"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "generate_project_report", "read", () =>
        mcpToolsService.generateProjectReport(auth, args)
      )
  );

  server.registerTool(
    "generate_meeting_minutes",
    {
      title: "Generate Meeting Minutes",
      description:
        "Generate formatted meeting minutes with action items for user review. Does NOT save until confirmed via save_generated_document.",
      inputSchema: {
        title: z.string().min(1).max(200),
        meetingDate: z.string().min(1).describe("Meeting date (YYYY-MM-DD)"),
        attendees: z.array(z.string().min(1)).min(1),
        discussionPoints: z.array(z.string().min(1)).min(1),
        actionItems: z
          .array(
            z.object({
              task: z.string().min(1),
              owner: z.string().optional(),
              dueDate: z.string().optional(),
            })
          )
          .optional(),
        projectId: z.string().optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "generate_meeting_minutes", "read", () =>
        mcpToolsService.generateMeetingMinutes(auth, args)
      )
  );

  server.registerTool(
    "generate_purchase_order_draft",
    {
      title: "Generate Purchase Order Draft",
      description:
        "Generate a validated Purchase Order draft with line-item totals for user review. Does NOT save until confirmed via save_generated_document.",
      inputSchema: {
        vendorName: z.string().min(1).max(255),
        vendorEmail: z.string().email().optional(),
        deliveryDate: z.string().min(1).describe("Expected delivery date (YYYY-MM-DD)"),
        items: z
          .array(
            z.object({
              description: z.string().min(1),
              quantity: z.number().positive(),
              rate: z.number().nonnegative(),
              code: z.string().optional(),
            })
          )
          .min(1),
        notes: z.string().optional(),
        projectId: z.string().optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "generate_purchase_order_draft", "read", () =>
        mcpToolsService.generatePurchaseOrderDraft(auth, args)
      )
  );

  server.registerTool(
    "save_generated_document",
    {
      title: "Save Generated Document",
      description:
        "Save a previously generated document (project report, meeting minutes, or purchase order draft) to MetisSuite. MUST ONLY be called with confirmed=true after explicit user confirmation.",
      inputSchema: {
        confirmed: z.boolean().describe("Must be true only after the user explicitly confirms saving"),
        documentType: z.enum(["project_report", "meeting_minutes", "purchase_order_draft", "custom"]),
        title: z.string().min(1).max(255),
        content: z.string().min(1),
        projectId: z.string().optional(),
        structuredData: z.record(z.string(), z.unknown()).optional(),
        createPurchaseOrder: z
          .boolean()
          .optional()
          .describe("When documentType is purchase_order_draft, also create a draft Purchase Order in MetisSuite ERP"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (args) =>
      runAuditedTool(auth, "save_generated_document", "write", () =>
        mcpToolsService.saveGeneratedDocument(auth, args)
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
