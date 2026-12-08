import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

interface SessionPayload {
  tenantId: string;
  userId?: string;
  organizationId?: string;
  type?: "access" | "refresh";
  iat: number;
  exp: number;
}

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 15; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function makeSignature(data: string): string {
  return createHmac("sha256", env.SESSION_SECRET).update(data).digest("base64url");
}

function signPayload(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${makeSignature(data)}`;
}

function parseAndVerify(token: string): SessionPayload {
  const dot = token.lastIndexOf(".");
  if (dot === -1) throw new Error("Malformed token");

  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = makeSignature(data);

  if (
    sig.length !== expected.length ||
    !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  ) {
    throw new Error("Invalid token signature");
  }

  const payload: SessionPayload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error("Token expired");
  }

  return payload;
}

export function issueAccessToken(
  tenantId: string,
  extra?: { userId?: string; organizationId?: string }
): string {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({
    tenantId,
    ...(extra?.userId ? { userId: extra.userId } : {}),
    ...(extra?.organizationId ? { organizationId: extra.organizationId } : {}),
    type: "access",
    iat: now,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function issueRefreshToken(
  tenantId: string,
  extra?: { userId?: string; organizationId?: string }
): string {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({
    tenantId,
    ...(extra?.userId ? { userId: extra.userId } : {}),
    ...(extra?.organizationId ? { organizationId: extra.organizationId } : {}),
    type: "refresh",
    iat: now,
    exp: now + REFRESH_TOKEN_TTL_SECONDS,
  });
}

export function issueSessionToken(
  tenantId: string,
  extra?: { userId?: string; organizationId?: string }
): string {
  return issueAccessToken(tenantId, extra);
}

export function verifySessionToken(token: string): {
  tenantId: string;
  userId?: string;
  organizationId?: string;
} {
  const payload = parseAndVerify(token);
  if (payload.type === "refresh") {
    throw new Error("Refresh token cannot be used as access token");
  }
  return {
    tenantId: payload.tenantId,
    userId: payload.userId,
    organizationId: payload.organizationId || payload.tenantId,
  };
}

export function verifyRefreshToken(token: string): {
  tenantId: string;
  userId?: string;
  organizationId?: string;
} {
  const payload = parseAndVerify(token);
  if (payload.type !== "refresh") {
    throw new Error("Invalid refresh token type");
  }
  return {
    tenantId: payload.tenantId,
    userId: payload.userId,
    organizationId: payload.organizationId || payload.tenantId,
  };
}
