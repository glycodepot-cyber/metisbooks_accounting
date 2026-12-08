import { describe, it, expect, vi, beforeEach } from "vitest";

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
    createEnquiry: vi.fn().mockResolvedValue({ id: "ghl-contact-123", locationId: "loc-test" }),
  },
}));

import { aiService } from "../../src/services/ai.service.js";
import { contactService } from "../../src/services/contact.service.js";

describe("aiService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("detectCreateContactIntent", () => {
    it("parses contact creation with name, email and phone", () => {
      const result = aiService.detectCreateContactIntent(
        "Add contact Michael Scott michael@dundermifflin.com 555-0199"
      );
      expect(result).not.toBeNull();
      expect(result?.firstName).toBe("Michael");
      expect(result?.lastName).toBe("Scott");
      expect(result?.email).toBe("michael@dundermifflin.com");
      expect(result?.phone).toBe("555-0199");
    });

    it("returns null for non-contact queries", () => {
      const result = aiService.detectCreateContactIntent("What are your clinic hours?");
      expect(result).toBeNull();
    });
  });

  describe("processChatMessage", () => {
    it("creates contact in CRM when add contact intent is detected", async () => {
      const response = await aiService.processChatMessage(
        {
          message: "Add contact Dwight Schrute dwight@beetfarm.com 555-2233",
          mode: "copilot",
        },
        "loc-test"
      );

      expect(contactService.createEnquiry).toHaveBeenCalledTimes(1);
      expect(response.intent).toBe("create_contact");
      expect(response.actionResult?.success).toBe(true);
      expect(response.reply).toContain("Contact successfully created in Votel CRM");
    });

    it("detects emergency dental distress and returns triage alert", async () => {
      const response = await aiService.processChatMessage(
        {
          message: "Patient has severe pain and facial swelling from a broken tooth",
          mode: "copilot",
        },
        "loc-test"
      );

      expect(response.intent).toBe("triage_emergency");
      expect(response.reply).toContain("Dental Triage Alert: Urgent Case Detected");
      expect(response.suggestedReplies.length).toBeGreaterThan(0);
    });

    it("returns dental procedure pricing and details", async () => {
      const response = await aiService.processChatMessage(
        {
          message: "How much does teeth whitening cost and how long does it take?",
          mode: "copilot",
        },
        "loc-test"
      );

      expect(response.intent).toBe("pricing_faq");
      expect(response.reply).toContain("Teeth Whitening");
      expect(response.reply).toContain("$350 - $550");
    });
  });

  describe("triageSymptoms", () => {
    it("grades high pain with swelling and fever as EMERGENCY", async () => {
      const result = await aiService.triageSymptoms({
        symptoms: "Swelling in lower jaw with difficulty swallowing",
        painScale: 9,
        durationDays: 2,
        swelling: true,
        fever: true,
        bleeding: false,
      });

      expect(result.urgency).toBe("EMERGENCY");
      expect(result.recommendedAction).toContain("IMMEDIATE MEDICAL/DENTAL INTERVENTION");
      expect(result.suggestedAppointmentType).toContain("Emergency");
    });

    it("grades mild sensitivity as ROUTINE", async () => {
      const result = await aiService.triageSymptoms({
        symptoms: "Slight cold sensitivity on upper molar",
        painScale: 2,
        durationDays: 5,
        swelling: false,
        fever: false,
        bleeding: false,
      });

      expect(result.urgency).toBe("ROUTINE");
      expect(result.suggestedAppointmentType).toContain("Standard");
    });
  });

  describe("draftMessage", () => {
    it("generates post-op instructions SMS", async () => {
      const result = await aiService.draftMessage({
        contactName: "Alex Rivera",
        type: "post_op",
        channel: "sms",
      });

      expect(result.message).toContain("Alex Rivera");
      expect(result.message).toContain("Avoid hot liquids");
    });
  });
});
