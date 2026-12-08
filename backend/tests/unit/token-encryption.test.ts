import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  // 32 random bytes in base64
  process.env.TOKEN_ENCRYPTION_KEY = Buffer.from("a".repeat(32)).toString("base64");
});

import { encryptToken, decryptToken } from "../../src/security/token-encryption.js";

describe("token encryption", () => {
  it("round-trips a token", () => {
    const original = "ghl-access-token-abc123";
    const encrypted = encryptToken(original);
    expect(encrypted).not.toBe(original);
    expect(decryptToken(encrypted)).toBe(original);
  });

  it("produces different ciphertext each encryption (fresh IV)", () => {
    const original = "same-value";
    const a = encryptToken(original);
    const b = encryptToken(original);
    expect(a).not.toBe(b);
  });

  it("rejects malformed encrypted token", () => {
    expect(() => decryptToken("bad-format")).toThrow("Invalid encrypted token format");
  });
});
