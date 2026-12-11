import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

const logger = pino({ name: "mcp-oauth-service", level: env.LOG_LEVEL });

export const MCP_SUPPORTED_SCOPES = ["mcp:read", "mcp:write"] as const;
export type McpScope = (typeof MCP_SUPPORTED_SCOPES)[number];

export interface McpAuthContext {
  tokenId: string;
  clientId: string;
  clientName: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  organizationId: string;
  tenantId: string;
  scopes: string[];
}

export interface OAuthClientRecord {
  clientId: string;
  clientSecretHash: string | null;
  clientName: string;
  redirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  tokenEndpointAuthMethod: string;
  scopes: string[];
  createdAt: Date;
}

interface AuthCodeRecord {
  id: string;
  codeHash: string;
  clientId: string;
  userId: string;
  organizationId: string;
  tenantId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scopes: string[];
  resource: string | null;
  expiresAt: Date;
  consumedAt: Date | null;
  userEmail?: string;
  userName?: string;
  userRole?: string;
}

export interface OAuthTokenRecord {
  id: string;
  clientId: string;
  clientName: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  organizationId: string;
  tenantId: string;
  accessTokenHash: string;
  refreshTokenHash: string | null;
  scopes: string[];
  resource: string | null;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date | null;
  revokedAt: Date | null;
  lastActivityAt: Date | null;
  createdAt: Date;
}

export interface McpAuditEntry {
  id: string;
  tenantId: string;
  organizationId: string;
  userId: string;
  tokenId?: string | null;
  clientId?: string | null;
  action: string;
  toolName?: string | null;
  status: "success" | "denied" | "error";
  latencyMs?: number | null;
  details?: Record<string, unknown>;
  createdAt: Date;
}

// In-memory fallback stores (used when PostgreSQL is unavailable, e.g., offline tests)
const memoryClients = new Map<string, OAuthClientRecord>();
const memoryAuthCodes = new Map<string, AuthCodeRecord>();
const memoryTokensByAccessHash = new Map<string, OAuthTokenRecord>();
const memoryTokensByRefreshHash = new Map<string, OAuthTokenRecord>();
const memoryTokensById = new Map<string, OAuthTokenRecord>();
const memoryAuditLogs: McpAuditEntry[] = [];

export function hashSecret(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateOpaqueToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(32).toString("base64url")}`;
}

export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  if (!codeVerifier || !codeChallenge) return false;
  const computed = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  const a = Buffer.from(computed);
  const b = Buffer.from(codeChallenge);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getAllowedRedirectOrigins(): string[] {
  return env.MCP_ALLOWED_REDIRECT_ORIGINS.split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isValidRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    const origin = parsed.origin.toLowerCase();
    const allowed = getAllowedRedirectOrigins();

    // Allow exact origin match or localhost/127.0.0.1 with any port in dev/test
    if (allowed.includes(origin)) return true;
    if (
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      (allowed.includes("http://localhost") || allowed.includes("http://127.0.0.1"))
    ) {
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeScopes(scopeInput?: string | string[]): string[] {
  const rawList = Array.isArray(scopeInput)
    ? scopeInput
    : (scopeInput || "mcp:read mcp:write").split(/\s+/);
  const valid = rawList
    .map((s) => s.trim())
    .filter((s): s is McpScope => (MCP_SUPPORTED_SCOPES as readonly string[]).includes(s));
  return valid.length > 0 ? Array.from(new Set(valid)) : ["mcp:read"];
}

export function hasWritePermission(auth: McpAuthContext): boolean {
  const allowedRoles = new Set(["owner", "admin", "manager", "accountant"]);
  return (
    auth.scopes.includes("mcp:write") &&
    allowedRoles.has((auth.userRole || "owner").toLowerCase())
  );
}

export function hasReadPermission(auth: McpAuthContext): boolean {
  return auth.scopes.includes("mcp:read") || auth.scopes.includes("mcp:write");
}

export const mcpOAuthService = {
  /**
   * Public base URL for OAuth discovery metadata and MCP endpoint.
   */
  getPublicBaseUrl(reqHost?: string, reqProto?: string): string {
    if (env.NODE_ENV === "production") {
      return env.MCP_PUBLIC_BASE_URL.replace(/\/+$/, "");
    }
    if (reqHost) {
      const proto = reqProto || "http";
      return `${proto}://${reqHost}`.replace(/\/+$/, "");
    }
    return env.APP_BASE_URL.replace(/\/+$/, "");
  },

  /**
   * RFC 9728 OAuth Protected Resource Metadata
   */
  getProtectedResourceMetadata(baseUrl: string) {
    return {
      resource: `${baseUrl}/mcp`,
      authorization_servers: [baseUrl],
      scopes_supported: [...MCP_SUPPORTED_SCOPES],
      bearer_methods_supported: ["header"],
      resource_name: "MetisSuite ERP Remote MCP Server",
      resource_documentation: `${env.DASHBOARD_BASE_URL}/settings`,
    };
  },

  /**
   * RFC 8414 OAuth 2.0 Authorization Server Metadata
   */
  getAuthorizationServerMetadata(baseUrl: string) {
    return {
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      registration_endpoint: `${baseUrl}/oauth/register`,
      revocation_endpoint: `${baseUrl}/oauth/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      scopes_supported: [...MCP_SUPPORTED_SCOPES],
      service_documentation: `${env.DASHBOARD_BASE_URL}/settings`,
    };
  },

  /**
   * RFC 7591 Dynamic Client Registration (used by Claude Custom Connectors)
   */
  async registerClient(input: {
    client_name?: string;
    redirect_uris?: string[];
    grant_types?: string[];
    response_types?: string[];
    token_endpoint_auth_method?: string;
    scope?: string;
  }) {
    const redirectUris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
    if (redirectUris.length === 0) {
      throw new Error("At least one redirect_uri is required");
    }
    for (const uri of redirectUris) {
      if (!isValidRedirectUri(uri)) {
        throw new Error(`Disallowed redirect_uri: ${uri}`);
      }
    }

    const clientId = `mcp_cli_${crypto.randomBytes(16).toString("hex")}`;
    const authMethod = input.token_endpoint_auth_method || "none";
    const clientSecret = authMethod !== "none" ? generateOpaqueToken("mcp_sec") : undefined;
    const clientSecretHash = clientSecret ? hashSecret(clientSecret) : null;
    const clientName = (input.client_name || "Claude MCP Client").slice(0, 255);
    const grantTypes =
      Array.isArray(input.grant_types) && input.grant_types.length > 0
        ? input.grant_types
        : ["authorization_code", "refresh_token"];
    const responseTypes =
      Array.isArray(input.response_types) && input.response_types.length > 0
        ? input.response_types
        : ["code"];
    const scopes = normalizeScopes(input.scope);

    const record: OAuthClientRecord = {
      clientId,
      clientSecretHash,
      clientName,
      redirectUris,
      grantTypes,
      responseTypes,
      tokenEndpointAuthMethod: authMethod,
      scopes,
      createdAt: new Date(),
    };

    memoryClients.set(clientId, record);
    try {
      await prisma.mcpOAuthClient.create({
        data: {
          clientId,
          clientSecretHash,
          clientName,
          redirectUris,
          grantTypes,
          responseTypes,
          tokenEndpointAuthMethod: authMethod,
          scopes,
        },
      });
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma registerClient fallback to memory store");
    }

    return {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret } : {}),
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: authMethod,
      scope: scopes.join(" "),
      client_id_issued_at: Math.floor(record.createdAt.getTime() / 1000),
    };
  },

  async findClient(clientId: string): Promise<OAuthClientRecord | null> {
    try {
      const row = await prisma.mcpOAuthClient.findUnique({ where: { clientId } });
      if (row) {
        return {
          clientId: row.clientId,
          clientSecretHash: row.clientSecretHash,
          clientName: row.clientName,
          redirectUris: row.redirectUris,
          grantTypes: row.grantTypes,
          responseTypes: row.responseTypes,
          tokenEndpointAuthMethod: row.tokenEndpointAuthMethod,
          scopes: row.scopes,
          createdAt: row.createdAt,
        };
      }
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma findClient fallback to memory store");
    }
    return memoryClients.get(clientId) || null;
  },

  /**
   * Issue a short-lived PKCE authorization code after user authenticates and consents.
   */
  async createAuthorizationCode(input: {
    clientId: string;
    userId: string;
    userEmail: string;
    userName: string;
    userRole: string;
    organizationId: string;
    tenantId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    scopes: string[];
    resource?: string | null;
  }): Promise<string> {
    if (!isValidRedirectUri(input.redirectUri)) {
      throw new Error("Invalid redirect_uri");
    }
    if (input.codeChallengeMethod !== "S256" || !input.codeChallenge) {
      throw new Error("PKCE with S256 code_challenge is required");
    }

    const code = generateOpaqueToken("mcp_code");
    const codeHash = hashSecret(code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    const record: AuthCodeRecord = {
      id: crypto.randomUUID(),
      codeHash,
      clientId: input.clientId,
      userId: input.userId,
      organizationId: input.organizationId,
      tenantId: input.tenantId,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: input.codeChallengeMethod,
      scopes: input.scopes,
      resource: input.resource || null,
      expiresAt,
      consumedAt: null,
      userEmail: input.userEmail,
      userName: input.userName,
      userRole: input.userRole,
    };

    memoryAuthCodes.set(codeHash, record);
    try {
      await prisma.mcpOAuthAuthorizationCode.create({
        data: {
          codeHash,
          clientId: input.clientId,
          userId: input.userId,
          organizationId: input.organizationId,
          tenantId: input.tenantId,
          redirectUri: input.redirectUri,
          codeChallenge: input.codeChallenge,
          codeChallengeMethod: input.codeChallengeMethod,
          scopes: input.scopes,
          resource: input.resource || null,
          expiresAt,
        },
      });
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma createAuthorizationCode fallback to memory store");
    }

    return code;
  },

  /**
   * Exchange authorization_code + PKCE code_verifier for access_token & refresh_token.
   */
  async exchangeAuthorizationCode(input: {
    code: string;
    clientId: string;
    redirectUri: string;
    codeVerifier: string;
  }) {
    const codeHash = hashSecret(input.code);
    let authCode: AuthCodeRecord | null = null;
    let fromDb = false;

    try {
      const row = await prisma.mcpOAuthAuthorizationCode.findUnique({ where: { codeHash } });
      if (row) {
        fromDb = true;
        authCode = {
          id: row.id,
          codeHash: row.codeHash,
          clientId: row.clientId,
          userId: row.userId,
          organizationId: row.organizationId,
          tenantId: row.tenantId,
          redirectUri: row.redirectUri,
          codeChallenge: row.codeChallenge,
          codeChallengeMethod: row.codeChallengeMethod,
          scopes: row.scopes,
          resource: row.resource,
          expiresAt: row.expiresAt,
          consumedAt: row.consumedAt,
        };
      }
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma exchangeAuthorizationCode fallback to memory store");
    }

    if (!authCode) {
      authCode = memoryAuthCodes.get(codeHash) || null;
    }

    if (!authCode) {
      throw new Error("invalid_grant: Authorization code not found");
    }
    if (authCode.consumedAt) {
      throw new Error("invalid_grant: Authorization code already used");
    }
    if (authCode.expiresAt.getTime() < Date.now()) {
      throw new Error("invalid_grant: Authorization code expired");
    }
    if (authCode.clientId !== input.clientId) {
      throw new Error("invalid_grant: client_id mismatch");
    }
    if (authCode.redirectUri !== input.redirectUri) {
      throw new Error("invalid_grant: redirect_uri mismatch");
    }
    if (!verifyPkceS256(input.codeVerifier, authCode.codeChallenge)) {
      throw new Error("invalid_grant: PKCE code_verifier verification failed");
    }

    // Mark code consumed
    const now = new Date();
    authCode.consumedAt = now;
    const memCode = memoryAuthCodes.get(codeHash);
    if (memCode) memCode.consumedAt = now;
    if (fromDb) {
      try {
        await prisma.mcpOAuthAuthorizationCode.update({
          where: { codeHash },
          data: { consumedAt: now },
        });
      } catch {
        // ignore
      }
    }

    // Resolve user details from DB or memory fallback
    let userEmail = authCode.userEmail || "";
    let userName = authCode.userName || "";
    let userRole = authCode.userRole || "owner";
    if (!userEmail) {
      try {
        const user = await prisma.user.findUnique({ where: { id: authCode.userId } });
        if (user) {
          userEmail = user.email;
          userName = user.fullName;
          userRole = user.role;
        }
      } catch {
        // fallback
      }
    }

    const client = await this.findClient(input.clientId);
    const clientName = client?.clientName || "Claude";

    return this.issueTokenPair({
      clientId: authCode.clientId,
      clientName,
      userId: authCode.userId,
      userEmail,
      userName,
      userRole,
      organizationId: authCode.organizationId,
      tenantId: authCode.tenantId,
      scopes: authCode.scopes,
      resource: authCode.resource,
    });
  },

  /**
   * Issue a new access + refresh token pair and store their SHA-256 hashes.
   */
  async issueTokenPair(input: {
    clientId: string;
    clientName: string;
    userId: string;
    userEmail: string;
    userName: string;
    userRole: string;
    organizationId: string;
    tenantId: string;
    scopes: string[];
    resource?: string | null;
  }) {
    const accessToken = generateOpaqueToken("mcp_at");
    const refreshToken = generateOpaqueToken("mcp_rt");
    const accessTokenHash = hashSecret(accessToken);
    const refreshTokenHash = hashSecret(refreshToken);

    const now = Date.now();
    const accessTokenExpiresAt = new Date(now + env.MCP_ACCESS_TOKEN_TTL_SECONDS * 1000);
    const refreshTokenExpiresAt = new Date(now + env.MCP_REFRESH_TOKEN_TTL_SECONDS * 1000);

    const id = crypto.randomUUID();
    const record: OAuthTokenRecord = {
      id,
      clientId: input.clientId,
      clientName: input.clientName,
      userId: input.userId,
      userEmail: input.userEmail,
      userName: input.userName,
      userRole: input.userRole,
      organizationId: input.organizationId,
      tenantId: input.tenantId,
      accessTokenHash,
      refreshTokenHash,
      scopes: input.scopes,
      resource: input.resource || null,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      revokedAt: null,
      lastActivityAt: new Date(now),
      createdAt: new Date(now),
    };

    memoryTokensByAccessHash.set(accessTokenHash, record);
    memoryTokensByRefreshHash.set(refreshTokenHash, record);
    memoryTokensById.set(id, record);

    try {
      await prisma.mcpOAuthToken.create({
        data: {
          id,
          clientId: record.clientId,
          clientName: record.clientName,
          userId: record.userId,
          userEmail: record.userEmail,
          userName: record.userName,
          userRole: record.userRole,
          organizationId: record.organizationId,
          tenantId: record.tenantId,
          accessTokenHash: record.accessTokenHash,
          refreshTokenHash: record.refreshTokenHash,
          scopes: record.scopes,
          resource: record.resource,
          accessTokenExpiresAt: record.accessTokenExpiresAt,
          refreshTokenExpiresAt: record.refreshTokenExpiresAt,
          lastActivityAt: record.lastActivityAt,
        },
      });
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma issueTokenPair fallback to memory store");
    }

    await this.recordAudit({
      tenantId: record.tenantId,
      organizationId: record.organizationId,
      userId: record.userId,
      tokenId: record.id,
      clientId: record.clientId,
      action: "oauth_token_issued",
      status: "success",
      details: { scopes: record.scopes, clientName: record.clientName },
    });

    return {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: env.MCP_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: record.scopes.join(" "),
    };
  },

  /**
   * Rotate refresh_token for a new access_token + refresh_token pair.
   */
  async refreshAccessToken(input: { refreshToken: string; clientId?: string }) {
    const refreshHash = hashSecret(input.refreshToken);
    let existing: OAuthTokenRecord | null = null;

    try {
      const row = await prisma.mcpOAuthToken.findUnique({ where: { refreshTokenHash: refreshHash } });
      if (row) existing = row;
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma refreshAccessToken fallback to memory store");
    }

    if (!existing) {
      existing = memoryTokensByRefreshHash.get(refreshHash) || null;
    }

    if (!existing || existing.revokedAt) {
      throw new Error("invalid_grant: Refresh token is invalid or revoked");
    }
    if (existing.refreshTokenExpiresAt && existing.refreshTokenExpiresAt.getTime() < Date.now()) {
      throw new Error("invalid_grant: Refresh token expired");
    }
    if (input.clientId && existing.clientId !== input.clientId) {
      throw new Error("invalid_grant: client_id mismatch");
    }

    // Revoke old token pair (rotation)
    await this.revokeTokenById(existing.id, existing.tenantId);

    return this.issueTokenPair({
      clientId: existing.clientId,
      clientName: existing.clientName,
      userId: existing.userId,
      userEmail: existing.userEmail,
      userName: existing.userName,
      userRole: existing.userRole,
      organizationId: existing.organizationId,
      tenantId: existing.tenantId,
      scopes: existing.scopes,
      resource: existing.resource,
    });
  },

  /**
   * Verify a Bearer access token on every MCP request and return server-side auth context.
   */
  async verifyAccessToken(rawToken: string): Promise<McpAuthContext | null> {
    if (!rawToken) return null;
    const accessHash = hashSecret(rawToken);
    let record: OAuthTokenRecord | null = null;
    let fromDb = false;

    try {
      const row = await prisma.mcpOAuthToken.findUnique({ where: { accessTokenHash: accessHash } });
      if (row) {
        record = row;
        fromDb = true;
      }
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma verifyAccessToken fallback to memory store");
    }

    if (!record) {
      record = memoryTokensByAccessHash.get(accessHash) || null;
    }

    if (!record || record.revokedAt) return null;
    if (record.accessTokenExpiresAt.getTime() < Date.now()) return null;

    // Update lastActivityAt asynchronously
    const now = new Date();
    record.lastActivityAt = now;
    if (fromDb) {
      prisma.mcpOAuthToken
        .update({ where: { id: record.id }, data: { lastActivityAt: now } })
        .catch(() => {});
    }

    return {
      tokenId: record.id,
      clientId: record.clientId,
      clientName: record.clientName,
      userId: record.userId,
      userEmail: record.userEmail,
      userName: record.userName,
      userRole: record.userRole,
      organizationId: record.organizationId,
      tenantId: record.tenantId,
      scopes: record.scopes,
    };
  },

  /**
   * RFC 7009 Token Revocation (by raw access or refresh token)
   */
  async revokeRawToken(rawToken: string): Promise<boolean> {
    const tokenHash = hashSecret(rawToken);
    const now = new Date();
    let revoked = false;

    const memAccess = memoryTokensByAccessHash.get(tokenHash);
    if (memAccess) {
      memAccess.revokedAt = now;
      revoked = true;
    }
    const memRefresh = memoryTokensByRefreshHash.get(tokenHash);
    if (memRefresh) {
      memRefresh.revokedAt = now;
      revoked = true;
    }

    try {
      const res = await prisma.mcpOAuthToken.updateMany({
        where: {
          OR: [{ accessTokenHash: tokenHash }, { refreshTokenHash: tokenHash }],
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      if (res.count > 0) revoked = true;
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma revokeRawToken fallback to memory store");
    }

    return revoked;
  },

  /**
   * Revoke a specific connection by ID, scoped strictly to tenantId.
   */
  async revokeTokenById(tokenId: string, tenantId: string): Promise<boolean> {
    const now = new Date();
    let revoked = false;

    const mem = memoryTokensById.get(tokenId);
    if (mem && mem.tenantId === tenantId) {
      mem.revokedAt = now;
      revoked = true;
    }

    try {
      const res = await prisma.mcpOAuthToken.updateMany({
        where: { id: tokenId, tenantId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (res.count > 0) revoked = true;
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma revokeTokenById fallback to memory store");
    }

    return revoked;
  },

  /**
   * Revoke all active Claude MCP connections for a tenant.
   */
  async revokeAllForTenant(tenantId: string): Promise<number> {
    const now = new Date();
    let count = 0;

    for (const token of memoryTokensById.values()) {
      if (token.tenantId === tenantId && !token.revokedAt) {
        token.revokedAt = now;
        count++;
      }
    }

    try {
      const res = await prisma.mcpOAuthToken.updateMany({
        where: { tenantId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (res.count > count) count = res.count;
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma revokeAllForTenant fallback to memory store");
    }

    return count;
  },

  /**
   * List active connections for the MetisSuite Settings -> Integrations -> AI Connections -> Claude MCP UI.
   */
  async listConnectionsForTenant(tenantId: string) {
    let rows: OAuthTokenRecord[] = [];
    try {
      rows = await prisma.mcpOAuthToken.findMany({
        where: { tenantId, revokedAt: null },
        orderBy: { createdAt: "desc" },
        take: 25,
      });
    } catch (err: any) {
      logger.warn({ err: err.message }, "Prisma listConnectionsForTenant fallback to memory store");
      rows = Array.from(memoryTokensById.values())
        .filter((t) => t.tenantId === tenantId && !t.revokedAt)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }

    return rows.map((r) => ({
      id: r.id,
      clientId: r.clientId,
      clientName: r.clientName,
      userId: r.userId,
      userEmail: r.userEmail,
      userName: r.userName,
      userRole: r.userRole,
      scopes: r.scopes,
      connectedAt: r.createdAt.toISOString(),
      lastActivityAt: r.lastActivityAt ? r.lastActivityAt.toISOString() : null,
      accessTokenExpiresAt: r.accessTokenExpiresAt.toISOString(),
    }));
  },

  /**
   * Record an MCP audit log entry.
   */
  async recordAudit(input: Omit<McpAuditEntry, "id" | "createdAt">) {
    const entry: McpAuditEntry = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date(),
    };
    memoryAuditLogs.unshift(entry);
    if (memoryAuditLogs.length > 500) memoryAuditLogs.pop();

    try {
      await prisma.mcpAuditLog.create({
        data: {
          id: entry.id,
          tenantId: entry.tenantId,
          organizationId: entry.organizationId,
          userId: entry.userId,
          tokenId: entry.tokenId || null,
          clientId: entry.clientId || null,
          action: entry.action,
          toolName: entry.toolName || null,
          status: entry.status,
          latencyMs: entry.latencyMs ?? null,
          details: (entry.details || {}) as any,
        },
      });
    } catch {
      // ignore in offline/test mode
    }
  },

  async listRecentAuditLogs(tenantId: string, limit = 20) {
    try {
      const rows = await prisma.mcpAuditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map((r) => ({
        id: r.id,
        action: r.action,
        toolName: r.toolName,
        status: r.status,
        latencyMs: r.latencyMs,
        userId: r.userId,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      return memoryAuditLogs
        .filter((l) => l.tenantId === tenantId)
        .slice(0, limit)
        .map((r) => ({
          id: r.id,
          action: r.action,
          toolName: r.toolName || null,
          status: r.status,
          latencyMs: r.latencyMs ?? null,
          userId: r.userId,
          createdAt: r.createdAt.toISOString(),
        }));
    }
  },
};
