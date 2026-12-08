import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";
import express from "express";

/**
 * Tenant isolation: verifies that a caller authenticated for location A
 * cannot read or act on data belonging to location B.
 */

// String literal used in vi.mock factory (hoisted — cannot reference outer variables)
vi.mock("../../src/config/env.js", () => ({
  env: {
    NODE_ENV: "test",
    PORT: 4000,
    APP_BASE_URL: "http://localhost:4000",
    DASHBOARD_BASE_URL: "http://localhost:5173",
    DATABASE_URL: "postgresql://test",
    VOTEL_API_BASE_URL: "https://app.votel.ai",
    VOTEL_POLL_INTERVAL_MS: 60000,
    TOKEN_ENCRYPTION_KEY: Buffer.from("a".repeat(32)).toString("base64"),
    SESSION_SECRET: "tenant-isolation-test-secret-must-be-32chars!!",
    LOG_LEVEL: "silent",
  },
}));

vi.mock("../../src/lib/prisma.js", () => ({ prisma: {} }));

const LOCATION_B_EVENT = {
  id: "evt-from-b",
  webhookId: "wh-b-001",
  providerLocationId: "location-B",
  eventType: "ContactCreate",
  status: "processed",
};

vi.mock("../../src/services/events.service.js", () => ({
  eventsService: {
    listEvents: vi.fn(),
    getEventById: vi.fn(),
    getMetrics: vi.fn().mockResolvedValue({ counts: {}, oldestPendingAgeMs: null }),
  },
}));

import { eventsRouter } from "../../src/routes/events.routes.js";
import { errorMiddleware } from "../../src/middleware/error.middleware.js";
import { eventsService } from "../../src/services/events.service.js";
import { issueSessionToken } from "../../src/security/session-token.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/events", eventsRouter);
  app.use(errorMiddleware);
  return app;
}

describe("Tenant isolation", () => {
  let app: ReturnType<typeof buildApp>;
  let tokenForA: string;

  beforeAll(() => {
    app = buildApp();
    tokenForA = issueSessionToken("tenant-A");

    // listEvents returns tenant-B events only if not scoped (simulates a no-scope bug)
    vi.mocked(eventsService.listEvents).mockImplementation(async (filters) => ({
      events: filters.tenantId === "tenant-A" ? [] : [LOCATION_B_EVENT],
      total: filters.tenantId === "tenant-A" ? 0 : 1,
      limit: 25,
      offset: 0,
    }));

    // getEventById returns the event only if the tenantId matches
    vi.mocked(eventsService.getEventById).mockImplementation(
      async (id, tenantId) =>
        id === "evt-from-b" && tenantId === "tenant-B"
          ? (LOCATION_B_EVENT as Awaited<ReturnType<typeof eventsService.getEventById>>)
          : null,
    );
  });

  it("GET /events: tenant-A token sees only tenant-A events (not tenant-B)", async () => {
    const res = await request(app)
      .get("/api/v1/events")
      .set("Authorization", `Bearer ${tokenForA}`);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.events).toHaveLength(0);
  });

  it("GET /events/:id: event owned by tenant-B is 404 for tenant-A caller", async () => {
    const res = await request(app)
      .get("/api/v1/events/evt-from-b")
      .set("Authorization", `Bearer ${tokenForA}`);

    expect(res.status).toBe(404);
  });

  it("listEvents receives tenantId from auth context — not from query string", async () => {
    vi.mocked(eventsService.listEvents).mockClear();
    // Even if the caller tries to pass a different tenantId in the query,
    // the controller must use the one from auth.
    await request(app)
      .get("/api/v1/events?tenantId=tenant-B")
      .set("Authorization", `Bearer ${tokenForA}`);

    const [filters] = vi.mocked(eventsService.listEvents).mock.calls[0]!;
    expect(filters.tenantId).toBe("tenant-A");
  });

  it("getMetrics is called with auth tenantId — not any injected value", async () => {
    vi.mocked(eventsService.getMetrics).mockClear();
    await request(app)
      .get("/api/v1/events/metrics")
      .set("Authorization", `Bearer ${tokenForA}`);

    expect(vi.mocked(eventsService.getMetrics)).toHaveBeenCalledWith("tenant-A");
  });
});
