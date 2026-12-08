import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express from "express";
import { healthRouter } from "../../src/routes/health.routes.js";

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1n }]),
  },
}));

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

function buildApp() {
  const app = express();
  app.use("/health", healthRouter);
  return app;
}

describe("health endpoints", () => {
  it("GET /health/live returns 200 ok", async () => {
    const res = await request(buildApp()).get("/health/live");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health/ready returns 200 when DB is reachable", async () => {
    const res = await request(buildApp()).get("/health/ready");
    expect(res.status).toBe(200);
    expect(res.body.database).toBe("connected");
  });
});
