import express from "express";
import path from "node:path";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { env } from "./config/env.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { defaultRateLimit } from "./middleware/rate-limit.middleware.js";
import { healthRouter } from "./routes/health.routes.js";
import { votelRouter } from "./routes/api-key.routes.js";
import { contactsRouter } from "./routes/contacts.routes.js";
import { productsRouter } from "./routes/products.routes.js";
import { crmRouter } from "./routes/crm.routes.js";
import {
  invoicesRouter,
  publicDocumentsRouter,
  purchaseOrdersRouter,
  quotationsRouter,
} from "./routes/financial-documents.routes.js";
import { integrationRouter } from "./routes/integration.routes.js";
import { eventsRouter } from "./routes/events.routes.js";
import { aiRouter } from "./routes/ai.routes.js";
import { aiStudioRouter } from "./routes/ai-studio.routes.js";
import { orgAuthRouter, organizationRouter } from "./routes/org-auth.routes.js";
import {
  mcpEndpointRouter,
  mcpManagementRouter,
  mcpOAuthRouter,
  mcpWellKnownRouter,
} from "./routes/mcp.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: [
        env.DASHBOARD_BASE_URL,
        "https://claude.ai",
        "https://claude.com",
        "https://app.claude.ai",
      ],
      credentials: true,
    })
  );
  app.use(requestIdMiddleware);

  app.use(pinoHttp({
    level: env.LOG_LEVEL,
    redact: {
      paths: ["req.headers.authorization", "*.email", "*.phone"],
      censor: "[REDACTED]",
    },
  }));

  
  app.use(defaultRateLimit);

  app.use(express.json({ limit: "5mb" }));
  app.use(express.urlencoded({ extended: false, limit: "5mb" }));
  const assetsDir = path.resolve(process.cwd(), "views/assets");
  app.use("/assets", express.static(assetsDir));
  app.use("/api/assets", express.static(assetsDir));

  // Remote MCP Server (Claude Custom Connector) — OAuth Discovery, OAuth 2.0 & Streamable HTTP
  app.use("/", mcpWellKnownRouter);
  app.use("/oauth", mcpOAuthRouter);
  app.use("/mcp", mcpEndpointRouter);
  app.use("/api/v1/integrations/claude-mcp", mcpManagementRouter);
  app.use("/api/integrations/claude-mcp", mcpManagementRouter);
  app.use("/integrations/claude-mcp", mcpManagementRouter);

  app.use("/health", healthRouter);
  app.use("/api/v1/auth", orgAuthRouter);
  app.use("/api/v1/organization", organizationRouter);
  app.use("/api/v1/integrations", votelRouter);
  app.use("/api/v1/contacts", contactsRouter);
  app.use("/api/v1/products", productsRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/v1/crm", crmRouter);
  app.use("/api/crm", crmRouter);
  app.use("/api/v1/invoices", invoicesRouter);
  app.use("/api/invoices", invoicesRouter);
  app.use("/api/v1/quotations", quotationsRouter);
  app.use("/api/quotations", quotationsRouter);
  app.use("/api/v1/purchase-orders", purchaseOrdersRouter);
  app.use("/api/purchase-orders", purchaseOrdersRouter);
  app.use("/api/v1/public/documents", publicDocumentsRouter);
  app.use("/api/public/documents", publicDocumentsRouter);
  app.use("/api/v1/integrations", integrationRouter);
  app.use("/integrations", integrationRouter);
  app.use("/api/integrations", integrationRouter);
  app.use("/api/v1/events", eventsRouter);
  app.use("/api/v1/ai", aiRouter);
  app.use("/api/v1/ai/studio", aiStudioRouter);
  app.use("/api/ai/studio", aiStudioRouter);
  app.use("/api/ai/mcp", aiStudioRouter);
  app.use("/ai/studio", aiStudioRouter);
  app.use("/ai/mcp", aiStudioRouter);

  app.use(errorMiddleware);

  return app;
}
