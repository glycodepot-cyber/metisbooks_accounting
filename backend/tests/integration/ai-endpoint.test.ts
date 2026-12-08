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
    createEnquiry: vi.fn().mockResolvedValue({ id: "ghl-contact-999", locationId: "8456urOgJzHTKGF6mxJ9" }),
  },
}));

import { aiRouter } from "../../src/routes/ai.routes.js";
import { errorMiddleware } from "../../src/middleware/error.middleware.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/ai", aiRouter);
  app.use(errorMiddleware);
  return app;
}

describe("AI Endpoints", () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(() => {
    app = buildApp();
  });

  describe("GET /api/v1/ai/status", () => {
    it("returns 200 with AI service capabilities", async () => {
      const res = await request(app).get("/api/v1/ai/status");

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("online");
      expect(res.body.capabilities).toBeInstanceOf(Array);
      expect(res.body.service).toContain("Metis Dental AI CRM Layer");
    });
  });

  describe("POST /api/v1/ai/chat", () => {
    it("rejects unauthorized requests without token", async () => {
      const res = await request(app)
        .post("/api/v1/ai/chat")
        .send({ message: "Hello AI" });

      expect(res.status).toBe(401);
    });

    it("accepts dev test token and processes chat message", async () => {
      const res = await request(app)
        .post("/api/v1/ai/chat")
        .set("Authorization", "Bearer test")
        .send({ message: "What are your prices for teeth cleaning?" });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("reply");
      expect(res.body).toHaveProperty("intent");
      expect(res.body).toHaveProperty("suggestedReplies");
    });

    it("validates request schema and rejects empty messages", async () => {
      const res = await request(app)
        .post("/api/v1/ai/chat")
        .set("Authorization", "Bearer test")
        .send({ message: "" });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/ai/triage", () => {
    it("returns clinical triage assessment", async () => {
      const res = await request(app)
        .post("/api/v1/ai/triage")
        .send({
          symptoms: "Extreme throbbing toothache with gum bleeding",
          painScale: 8,
          durationDays: 2,
          swelling: true,
          fever: false,
          bleeding: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.urgency).toBe("EMERGENCY");
      expect(res.body).toHaveProperty("clinicalSummary");
      expect(res.body).toHaveProperty("recommendedAction");
    });
  });

  describe("POST /api/v1/ai/draft-message", () => {
    it("drafts patient appointment reminder message", async () => {
      const res = await request(app)
        .post("/api/v1/ai/draft-message")
        .set("Authorization", "Bearer test")
        .send({
          contactName: "Sarah Connor",
          type: "appointment_reminder",
          channel: "sms",
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toContain("Sarah Connor");
      expect(res.body.message).toContain("dental appointment");
    });
  });
});
