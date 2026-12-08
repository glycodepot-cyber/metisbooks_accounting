import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";
import express from "express";

vi.mock("../../src/config/env.js", () => ({
  env: {
    NODE_ENV: "test",
    PORT: 4000,
    APP_BASE_URL: "http://localhost:4000",
    DASHBOARD_BASE_URL: "http://localhost:5173",
    DATABASE_URL: "postgresql://test",
    GHL_CLIENT_ID: "test-id",
    GHL_CLIENT_SECRET: "test-secret",
    GHL_REDIRECT_URI: "http://localhost:4000/callback",
    GHL_INSTALL_URL: "https://ghl.com/install",
    GHL_USER_TYPE: "Location",
    GHL_API_BASE_URL: "https://services.leadconnectorhq.com",
    TOKEN_ENCRYPTION_KEY: Buffer.from("a".repeat(32)).toString("base64"),
    OAUTH_STATE_SECRET: "x".repeat(32),
    GHL_WEBHOOK_PUBLIC_KEY: "test-key",
    WEBHOOK_POLL_INTERVAL_MS: 1000,
    WEBHOOK_BATCH_SIZE: 25,
    WEBHOOK_MAX_ATTEMPTS: 8,
    LOG_LEVEL: "silent",
  },
}));

vi.mock("../../src/lib/prisma.js", () => ({ prisma: {} }));

// Mocks defined inside factory to avoid hoisting reference errors
vi.mock("../../src/services/events.service.js", () => ({
  eventsService: {
    listEvents: vi.fn().mockResolvedValue({ events: [], total: 0, limit: 25, offset: 0 }),
    getEventById: vi.fn().mockResolvedValue(null),
    getMetrics: vi.fn().mockResolvedValue({ counts: { pending: 2 }, oldestPendingAgeMs: 500 }),
  },
}));

import { eventsRouter } from "../../src/routes/events.routes.js";
import { errorMiddleware } from "../../src/middleware/error.middleware.js";
import { eventsService } from "../../src/services/events.service.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/events", eventsRouter);
  app.use(errorMiddleware);
  return app;
}

describe("Events API", () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(() => {
    app = buildApp();
  });

  describe("GET /api/v1/events/metrics", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/events/metrics");
      expect(res.status).toBe(401);
    });

    it("returns 200 with counts when authenticated", async () => {
      const res = await request(app)
        .get("/api/v1/events/metrics")
        .set("Authorization", "Bearer test");
      expect(res.status).toBe(200);
      expect(res.body.counts).toBeDefined();
      expect(res.body.counts.pending).toBe(2);
    });

    it("passes auth locationId to getMetrics", async () => {
      vi.mocked(eventsService.getMetrics).mockClear();
      await request(app)
        .get("/api/v1/events/metrics")
        .set("Authorization", "Bearer test");
      expect(vi.mocked(eventsService.getMetrics)).toHaveBeenCalledWith("default-clinic");
    });
  });

  describe("GET /api/v1/events", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/events");
      expect(res.status).toBe(401);
    });

    it("returns 200 with event list when authenticated", async () => {
      const res = await request(app)
        .get("/api/v1/events")
        .set("Authorization", "Bearer test");
      expect(res.status).toBe(200);
      expect(res.body.events).toBeInstanceOf(Array);
    });

    it("scopes list query to auth locationId", async () => {
      vi.mocked(eventsService.listEvents).mockClear();
      await request(app)
        .get("/api/v1/events")
        .set("Authorization", "Bearer test");
      const args = vi.mocked(eventsService.listEvents).mock.calls[0]![0];
      expect((args as any).tenantId).toBe("default-clinic");
    });
  });

  describe("GET /api/v1/events/:id", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/events/evt-001");
      expect(res.status).toBe(401);
    });

    it("returns 404 when event is not found", async () => {
      vi.mocked(eventsService.getEventById).mockResolvedValueOnce(null);
      const res = await request(app)
        .get("/api/v1/events/evt-not-found")
        .set("Authorization", "Bearer test");
      expect(res.status).toBe(404);
    });

    it("returns 200 with event data when found", async () => {
      vi.mocked(eventsService.getEventById).mockResolvedValueOnce(
        { id: "evt-001", eventType: "ContactCreate" } as Awaited<ReturnType<typeof eventsService.getEventById>>,
      );
      const res = await request(app)
        .get("/api/v1/events/evt-001")
        .set("Authorization", "Bearer test");
      expect(res.status).toBe(200);
      expect(res.body.id).toBe("evt-001");
    });
  });
});
