import { Router, type Request, type Response, type NextFunction } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { oauthRateLimit } from "../middleware/rate-limit.middleware.js";
import { orgAuthService } from "../services/org-auth.service.js";
import {
  isValidRedirectUri,
  mcpOAuthService,
  normalizeScopes,
  type McpAuthContext,
} from "../mcp/mcp-oauth.service.js";
import { handleMcpStreamableHttp } from "../mcp/mcp-server.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBaseUrl(req: Request): string {
  const host = req.get("host");
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol;
  return mcpOAuthService.getPublicBaseUrl(host, proto);
}

// ─── 1. Well-Known Discovery Router (mounted at /) ───────────────────────────

export const mcpWellKnownRouter = Router();

mcpWellKnownRouter.get("/.well-known/oauth-protected-resource", (req, res) => {
  res.json(mcpOAuthService.getProtectedResourceMetadata(getBaseUrl(req)));
});

mcpWellKnownRouter.get("/.well-known/oauth-protected-resource/mcp", (req, res) => {
  res.json(mcpOAuthService.getProtectedResourceMetadata(getBaseUrl(req)));
});

mcpWellKnownRouter.get("/.well-known/oauth-authorization-server", (req, res) => {
  res.json(mcpOAuthService.getAuthorizationServerMetadata(getBaseUrl(req)));
});

// ─── 2. OAuth 2.0 Authorization Server Router (mounted at /oauth) ────────────

export const mcpOAuthRouter = Router();

mcpOAuthRouter.post("/register", oauthRateLimit, async (req, res) => {
  try {
    const client = await mcpOAuthService.registerClient(req.body || {});
    res.status(201).json(client);
  } catch (err: any) {
    res.status(400).json({
      error: "invalid_client_metadata",
      error_description: err?.message || "Invalid client registration payload",
    });
  }
});

function renderAuthorizePage(params: {
  clientId: string;
  clientName: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  resource: string;
  error?: string;
}): string {
  const scopes = normalizeScopes(params.scope);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Connect MetisSuite to Claude</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; max-width: 440px; width: 100%; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p.sub { font-size: 13px; color: #94a3b8; margin: 0 0 20px; line-height: 1.5; }
    .scope-box { background: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; font-size: 13px; }
    .scope-box ul { margin: 6px 0 0; padding-left: 18px; color: #cbd5e1; }
    label { display: block; font-size: 12px; color: #cbd5e1; margin-bottom: 6px; font-weight: 600; }
    input[type="email"], input[type="password"] { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 14px; margin-bottom: 14px; }
    .error { background: #7f1d1d; border: 1px solid #dc2626; color: #fecaca; padding: 10px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 14px; }
    .actions { display: flex; gap: 10px; margin-top: 8px; }
    button { flex: 1; padding: 11px 16px; border-radius: 8px; border: none; font-weight: 600; font-size: 14px; cursor: pointer; }
    button.primary { background: #2563eb; color: #fff; }
    button.secondary { background: #334155; color: #e2e8f0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Authorize ${escapeHtml(params.clientName)}</h1>
    <p class="sub">Sign in with your MetisSuite ERP account to connect your organization to Claude via Remote MCP.</p>
    <div class="scope-box">
      <strong>Requested Permissions:</strong>
      <ul>
        ${scopes.includes("mcp:read") ? "<li>Read your organization's projects, budgets, inventory, and approvals</li>" : ""}
        ${scopes.includes("mcp:write") ? "<li>Save AI-generated reports, meeting minutes, and PO drafts after your confirmation</li>" : ""}
      </ul>
    </div>
    ${params.error ? `<div class="error">${escapeHtml(params.error)}</div>` : ""}
    <form method="POST" action="/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
      <input type="hidden" name="scope" value="${escapeHtml(scopes.join(" "))}" />
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}" />

      <label for="email">MetisSuite Email</label>
      <input id="email" name="email" type="email" required autocomplete="email" placeholder="you@company.com" />

      <label for="password">Password</label>
      <input id="password" name="password" type="password" required autocomplete="current-password" placeholder="Enter your password" />

      <div class="actions">
        <button type="submit" name="decision" value="deny" class="secondary" formnovalidate>Cancel</button>
        <button type="submit" name="decision" value="approve" class="primary">Sign In &amp; Authorize</button>
      </div>
    </form>
  </div>
</body>
</html>`;
}

mcpOAuthRouter.get("/authorize", oauthRateLimit, async (req, res) => {
  const clientId = String(req.query.client_id || "");
  const redirectUri = String(req.query.redirect_uri || "");
  const responseType = String(req.query.response_type || "code");
  const state = String(req.query.state || "");
  const codeChallenge = String(req.query.code_challenge || "");
  const codeChallengeMethod = String(req.query.code_challenge_method || "S256");
  const scope = String(req.query.scope || "mcp:read mcp:write");
  const resource = String(req.query.resource || "");

  if (!clientId || !redirectUri || responseType !== "code") {
    res.status(400).json({ error: "invalid_request", error_description: "Missing or invalid OAuth parameters." });
    return;
  }
  if (!isValidRedirectUri(redirectUri)) {
    res.status(400).json({ error: "invalid_request", error_description: "Disallowed redirect_uri." });
    return;
  }
  if (!codeChallenge || codeChallengeMethod !== "S256") {
    res.status(400).json({ error: "invalid_request", error_description: "PKCE with S256 is required." });
    return;
  }

  const client = await mcpOAuthService.findClient(clientId);
  if (client && client.redirectUris.length > 0 && !client.redirectUris.includes(redirectUri)) {
    res.status(400).json({ error: "invalid_request", error_description: "redirect_uri not registered for client." });
    return;
  }

  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'"
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(
    renderAuthorizePage({
      clientId,
      clientName: client?.clientName || "Claude",
      redirectUri,
      state,
      codeChallenge,
      codeChallengeMethod,
      scope,
      resource,
    })
  );
});

mcpOAuthRouter.post("/authorize", oauthRateLimit, async (req, res) => {
  const {
    client_id: clientId = "",
    redirect_uri: redirectUri = "",
    state = "",
    code_challenge: codeChallenge = "",
    code_challenge_method: codeChallengeMethod = "S256",
    scope = "mcp:read mcp:write",
    resource = "",
    email = "",
    password = "",
    decision = "approve",
  } = req.body || {};

  if (!clientId || !redirectUri || !isValidRedirectUri(redirectUri)) {
    res.status(400).json({ error: "invalid_request", error_description: "Invalid client_id or redirect_uri." });
    return;
  }

  const target = new URL(redirectUri);
  if (decision === "deny") {
    target.searchParams.set("error", "access_denied");
    if (state) target.searchParams.set("state", state);
    res.redirect(302, target.toString());
    return;
  }

  try {
    const loginResult = await orgAuthService.login({ email: String(email), password: String(password) });
    const scopes = normalizeScopes(String(scope));
    const code = await mcpOAuthService.createAuthorizationCode({
      clientId: String(clientId),
      userId: loginResult.user.id,
      userEmail: loginResult.user.email,
      userName: loginResult.user.fullName,
      userRole: loginResult.user.role,
      organizationId: loginResult.user.organizationId,
      tenantId: loginResult.tenantId,
      redirectUri: String(redirectUri),
      codeChallenge: String(codeChallenge),
      codeChallengeMethod: String(codeChallengeMethod),
      scopes,
      resource: resource ? String(resource) : null,
    });

    target.searchParams.set("code", code);
    if (state) target.searchParams.set("state", String(state));
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; form-action 'self' https: http://localhost:* http://127.0.0.1:*"
    );
    res.redirect(302, target.toString());
  } catch (err: any) {
    const client = await mcpOAuthService.findClient(String(clientId));
    res.status(401).setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(
      renderAuthorizePage({
        clientId: String(clientId),
        clientName: client?.clientName || "Claude",
        redirectUri: String(redirectUri),
        state: String(state),
        codeChallenge: String(codeChallenge),
        codeChallengeMethod: String(codeChallengeMethod),
        scope: String(scope),
        resource: String(resource),
        error: err?.message || "Invalid email or password.",
      })
    );
  }
});

mcpOAuthRouter.post("/token", oauthRateLimit, async (req, res) => {
  const grantType = String(req.body?.grant_type || "");

  try {
    if (grantType === "authorization_code") {
      const code = String(req.body?.code || "");
      const clientId = String(req.body?.client_id || "");
      const redirectUri = String(req.body?.redirect_uri || "");
      const codeVerifier = String(req.body?.code_verifier || "");

      if (!code || !clientId || !redirectUri || !codeVerifier) {
        res.status(400).json({
          error: "invalid_request",
          error_description: "code, client_id, redirect_uri, and code_verifier are required.",
        });
        return;
      }

      const tokenResponse = await mcpOAuthService.exchangeAuthorizationCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(tokenResponse);
      return;
    }

    if (grantType === "refresh_token") {
      const refreshToken = String(req.body?.refresh_token || "");
      const clientId = req.body?.client_id ? String(req.body.client_id) : undefined;
      if (!refreshToken) {
        res.status(400).json({
          error: "invalid_request",
          error_description: "refresh_token is required.",
        });
        return;
      }

      const tokenResponse = await mcpOAuthService.refreshAccessToken({ refreshToken, clientId });
      res.setHeader("Cache-Control", "no-store");
      res.json(tokenResponse);
      return;
    }

    res.status(400).json({
      error: "unsupported_grant_type",
      error_description: `Unsupported grant_type '${grantType}'.`,
    });
  } catch (err: any) {
    res.status(400).json({
      error: "invalid_grant",
      error_description: err?.message || "Token exchange failed.",
    });
  }
});

mcpOAuthRouter.post("/revoke", oauthRateLimit, async (req, res) => {
  const token = String(req.body?.token || "");
  if (token) {
    await mcpOAuthService.revokeRawToken(token);
  }
  // Per RFC 7009, always respond 200 OK
  res.status(200).json({ revoked: true });
});

// ─── 3. Remote MCP Streamable HTTP Endpoint (mounted at /mcp) ────────────────

export const mcpEndpointRouter = Router();

async function requireMcpBearerAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const baseUrl = getBaseUrl(req);
  const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;
  const authHeader = req.headers["authorization"];
  const rawToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!rawToken) {
    res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${resourceMetadataUrl}"`);
    res.status(401).json({
      error: "unauthorized",
      error_description: "Bearer access token required for MetisSuite MCP server.",
    });
    return;
  }

  const verified = await mcpOAuthService.verifyAccessToken(rawToken);
  if (!verified) {
    res.setHeader(
      "WWW-Authenticate",
      `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`
    );
    res.status(401).json({
      error: "invalid_token",
      error_description: "Access token is invalid, expired, or revoked.",
    });
    return;
  }

  (req as any).mcpAuth = verified;
  next();
}

mcpEndpointRouter.all("/", requireMcpBearerAuth, async (req, res, next) => {
  try {
    const auth = (req as any).mcpAuth as McpAuthContext;
    await handleMcpStreamableHttp(req, res, auth);
  } catch (err) {
    next(err);
  }
});

// ─── 4. MetisSuite Connection Management API (Settings UI) ───────────────────

export const mcpManagementRouter = Router();

mcpManagementRouter.get("/status", requireAuth, async (req, res, next) => {
  try {
    const tenantId = req.auth!.tenantId;
    const baseUrl = getBaseUrl(req);
    const [connections, recentAuditLogs] = await Promise.all([
      mcpOAuthService.listConnectionsForTenant(tenantId),
      mcpOAuthService.listRecentAuditLogs(tenantId, 15),
    ]);

    res.json({
      mcpServerUrl: `${baseUrl}/mcp`,
      oauthMetadataUrl: `${baseUrl}/.well-known/oauth-authorization-server`,
      protectedResourceUrl: `${baseUrl}/.well-known/oauth-protected-resource`,
      connected: connections.length > 0,
      connections,
      recentAuditLogs,
    });
  } catch (err) {
    next(err);
  }
});

mcpManagementRouter.post("/revoke", requireAuth, async (req, res, next) => {
  try {
    const tenantId = req.auth!.tenantId;
    const tokenId = req.body?.tokenId ? String(req.body.tokenId) : null;

    if (tokenId) {
      const revoked = await mcpOAuthService.revokeTokenById(tokenId, tenantId);
      res.json({ revoked, scope: "single", tokenId });
      return;
    }

    const revokedCount = await mcpOAuthService.revokeAllForTenant(tenantId);
    res.json({ revoked: revokedCount > 0, scope: "all", revokedCount });
  } catch (err) {
    next(err);
  }
});
