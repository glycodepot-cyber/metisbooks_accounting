import { describe, it, expect, vi } from "vitest";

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
    SESSION_SECRET: "test-session-secret-that-is-at-least-32-chars!",
    LOG_LEVEL: "silent",
  },
}));

import { issueSessionToken, verifySessionToken } from "../../src/security/session-token.js";

describe("session token", () => {
  it("round-trips: issue then verify returns the same tenantId", () => {
    const token = issueSessionToken("tenant-abc");
    const { tenantId } = verifySessionToken(token);
    expect(tenantId).toBe("tenant-abc");
  });

  it("token has two parts separated by a dot", () => {
    const token = issueSessionToken("tenant-xyz");
    const parts = token.split(".");
    expect(parts).toHaveLength(2);
    expect(parts[0]!.length).toBeGreaterThan(0);
    expect(parts[1]!.length).toBeGreaterThan(0);
  });

  it("throws on a tampered signature", () => {
    const token = issueSessionToken("tenant-abc");
    const [data] = token.split(".");
    const tampered = `${data}.invalidsignature12345678901234567890123`;
    expect(() => verifySessionToken(tampered)).toThrow();
  });

  it("throws on a tampered payload", () => {
    const token = issueSessionToken("tenant-abc");
    const [, sig] = token.split(".");
    const fakeData = Buffer.from(JSON.stringify({ tenantId: "tenant-evil", iat: 0, exp: 9999999999 })).toString("base64url");
    const tampered = `${fakeData}.${sig}`;
    expect(() => verifySessionToken(tampered)).toThrow();
  });

  it("throws on a malformed token with no dot", () => {
    expect(() => verifySessionToken("nodotinhere")).toThrow("Malformed token");
  });

  it("throws on an expired token", () => {
    const now = Math.floor(Date.now() / 1000);
    const payload = { tenantId: "tenant-abc", iat: now - 7200, exp: now - 3600 };
    const { createHmac } = require("node:crypto");
    const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = createHmac("sha256", "test-session-secret-that-is-at-least-32-chars!")
      .update(data)
      .digest("base64url");
    const expiredToken = `${data}.${sig}`;
    expect(() => verifySessionToken(expiredToken)).toThrow("expired");
  });
});
