import { describe, it, expect, vi, beforeAll } from "vitest";

beforeAll(() => {
  process.env.TOKEN_ENCRYPTION_KEY = Buffer.from("a".repeat(32)).toString("base64");
});

vi.mock("../../src/config/env.js", () => {
  const key = Buffer.from("a".repeat(32)).toString("base64");
  return {
    env: {
      NODE_ENV: "test",
      PORT: 4000,
      APP_BASE_URL: "http://localhost:4000",
      DASHBOARD_BASE_URL: "http://localhost:5173",
      DATABASE_URL: "postgresql://test",
      VOTEL_API_BASE_URL: "https://app.votel.ai",
      VOTEL_POLL_INTERVAL_MS: 60000,
      TOKEN_ENCRYPTION_KEY: key,
      SESSION_SECRET: "test-session-secret-that-is-at-least-32-chars!",
      LOG_LEVEL: "silent",
    },
  };
});

vi.mock("../../src/integrations/votel/votel.client.js", () => ({
  votelClient: {
    validateApiKey: vi.fn(async (key: string) => {
      if (key === "invalid-key") {
        const error = new Error("Invalid Votel API key") as any;
        error.statusCode = 401;
        throw error;
      }
      return { accountId: "acc-123", accountName: "Test Clinic" };
    }),
  },
}));

vi.mock("../../src/lib/prisma.js", () => {
  const store = new Map<string, any>();
  return {
    prisma: {
      installation: {
        upsert: vi.fn(async ({ where, update, create }) => {
          const existing = store.get(where.tenantId);
          const record = existing
            ? { ...existing, ...update }
            : { id: "inst-1", ...create };
          store.set(where.tenantId, record);
          return record;
        }),
        findUnique: vi.fn(async ({ where }) => {
          return store.get(where.tenantId) || null;
        }),
        update: vi.fn(async ({ where, data }) => {
          const existing = store.get(where.tenantId);
          const updated = { ...existing, ...data };
          store.set(where.tenantId, updated);
          return updated;
        }),
      },
    },
  };
});

import { apiKeyService } from "../../src/services/api-key.service.js";

describe("apiKeyService", () => {
  it("connects a clinic and issues session token", async () => {
    const result = await apiKeyService.connectClinic("bright-smiles", "sk_live_5aL_fspJKKpQknJxpD6hVjsmd6F5-u6X1d9hMKWKQTI");
    expect(result.tenantId).toBe("bright-smiles");
    expect(result.sessionToken).toBeDefined();

    const apiKey = await apiKeyService.getValidApiKey("bright-smiles");
    expect(apiKey).toBe("sk_live_5aL_fspJKKpQknJxpD6hVjsmd6F5-u6X1d9hMKWKQTI");

    const status = await apiKeyService.getStatus("bright-smiles");
    expect(status.status).toBe("active");
  });

  it("disconnects a clinic", async () => {
    await apiKeyService.disconnectClinic("bright-smiles");
    await expect(apiKeyService.getValidApiKey("bright-smiles")).rejects.toThrow();
  });
});

