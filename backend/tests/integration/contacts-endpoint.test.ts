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

vi.mock("../../src/services/contact.service.js", () => ({
  contactService: {
    createEnquiry: vi.fn().mockResolvedValue({ id: "c-001", locationId: "loc-test" }),
  },
}));

import { contactsRouter } from "../../src/routes/contacts.routes.js";
import { errorMiddleware } from "../../src/middleware/error.middleware.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/contacts", contactsRouter);
  app.use(errorMiddleware);
  return app;
}

describe("POST /api/v1/contacts", () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(() => {
    app = buildApp();
  });

  it("returns 401 when no Authorization header", async () => {
    const res = await request(app)
      .post("/api/v1/contacts")
      .send({ email: "a@b.com" });
    expect(res.status).toBe(401);
  });

  it("returns 401 when token is invalid", async () => {
    const res = await request(app)
      .post("/api/v1/contacts")
      .set("Authorization", "Bearer invalid-token-xyz")
      .send({ email: "a@b.com" });
    expect(res.status).toBe(401);
  });

  it("returns 400 when neither email nor phone is provided", async () => {
    const res = await request(app)
      .post("/api/v1/contacts")
      .set("Authorization", "Bearer test")
      .send({ firstName: "Jane" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/validation/i);
  });

  it("returns 201 with valid auth and valid contact data", async () => {
    const res = await request(app)
      .post("/api/v1/contacts")
      .set("Authorization", "Bearer test")
      .send({ firstName: "Jane", email: "jane@example.com" });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe("c-001");
  });

  it("locationId in the request body is ignored — it comes from auth", async () => {
    const { contactService } = await import("../../src/services/contact.service.js");
    vi.mocked(contactService.createEnquiry).mockClear();

    await request(app)
      .post("/api/v1/contacts")
      .set("Authorization", "Bearer test")
      .send({ email: "jane@example.com", locationId: "attacker-location" });

    const call = vi.mocked(contactService.createEnquiry).mock.calls[0]![0];
    // tenantId must come from the "test" dev-bypass (seeded clinic), not the body
    expect((call as any).tenantId).toBe("default-clinic");
  });
});
