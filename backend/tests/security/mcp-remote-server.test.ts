import crypto from "node:crypto";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { createApp } from "../../src/app.js";
import { mcpOAuthService } from "../../src/mcp/mcp-oauth.service.js";
import { issueSessionToken } from "../../src/security/session-token.js";

const app = createApp();

function makePkcePair() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

describe("Remote MCP Server (OAuth 2.0, Streamable HTTP, RBAC & Tenant Isolation)", () => {
  it("exposes RFC 9728 protected resource and RFC 8414 authorization server metadata", async () => {
    const pr = await request(app).get("/.well-known/oauth-protected-resource");
    expect(pr.status).toBe(200);
    expect(pr.body.resource).toMatch(/\/mcp$/);
    expect(Array.isArray(pr.body.authorization_servers)).toBe(true);
    expect(pr.body.scopes_supported).toContain("mcp:read");

    const as = await request(app).get("/.well-known/oauth-authorization-server");
    expect(as.status).toBe(200);
    expect(as.body.authorization_endpoint).toMatch(/\/oauth\/authorize$/);
    expect(as.body.token_endpoint).toMatch(/\/oauth\/token$/);
    expect(as.body.registration_endpoint).toMatch(/\/oauth\/register$/);
    expect(as.body.revocation_endpoint).toMatch(/\/oauth\/revoke$/);
    expect(as.body.code_challenge_methods_supported).toContain("S256");
  });

  it("validates redirect_uris during Dynamic Client Registration", async () => {
    const allowed = await request(app)
      .post("/oauth/register")
      .send({
        client_name: "Claude Custom Connector",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      });
    expect(allowed.status).toBe(201);
    expect(allowed.body.client_id).toMatch(/^mcp_cli_/);

    const rejected = await request(app)
      .post("/oauth/register")
      .send({
        client_name: "Evil Client",
        redirect_uris: ["https://evil.example.com/steal"],
      });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error).toBe("invalid_client_metadata");
  });

  it("enforces PKCE S256, code replay protection, refresh rotation, and revocation", async () => {
    const reg = await request(app)
      .post("/oauth/register")
      .send({
        client_name: "Claude Test",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      });
    const clientId = reg.body.client_id;
    const { verifier, challenge } = makePkcePair();

    const code = await mcpOAuthService.createAuthorizationCode({
      clientId,
      userId: "user-org-a",
      userEmail: "alice@orga.test",
      userName: "Alice Owner",
      userRole: "owner",
      organizationId: "org-a",
      tenantId: "org-a",
      redirectUri: "https://claude.ai/api/mcp/auth_callback",
      codeChallenge: challenge,
      codeChallengeMethod: "S256",
      scopes: ["mcp:read", "mcp:write"],
    });

    // Wrong PKCE verifier must fail
    const badPkce = await request(app).post("/oauth/token").send({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_verifier: "wrong-verifier-value",
    });
    expect(badPkce.status).toBe(400);
    expect(badPkce.body.error).toBe("invalid_grant");

    // Valid PKCE exchange succeeds
    const tokenRes = await request(app).post("/oauth/token").send({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_verifier: verifier,
    });
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.access_token).toMatch(/^mcp_at_/);
    expect(tokenRes.body.refresh_token).toMatch(/^mcp_rt_/);

    // Replaying the same authorization code must fail
    const replay = await request(app).post("/oauth/token").send({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_verifier: verifier,
    });
    expect(replay.status).toBe(400);

    // Refresh token rotation
    const refreshRes = await request(app).post("/oauth/token").send({
      grant_type: "refresh_token",
      refresh_token: tokenRes.body.refresh_token,
      client_id: clientId,
    });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.access_token).not.toBe(tokenRes.body.access_token);

    // Revoke rotated token and verify it is rejected on /mcp
    const revokeRes = await request(app)
      .post("/oauth/revoke")
      .send({ token: refreshRes.body.access_token });
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${refreshRes.body.access_token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    expect(afterRevoke.status).toBe(401);
  });

  it("returns 401 with WWW-Authenticate resource_metadata when /mcp is unauthenticated", async () => {
    const res = await request(app)
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    expect(res.status).toBe(401);
    expect(res.headers["www-authenticate"]).toContain("resource_metadata=");
  });

  it("lists all 14 tools and executes read-only & controlled write tools with confirmation and RBAC", async () => {
    const ownerTokens = await mcpOAuthService.issueTokenPair({
      clientId: "mcp_cli_owner",
      clientName: "Claude Owner",
      userId: "user-owner-1",
      userEmail: "owner@tenant1.test",
      userName: "Owner One",
      userRole: "owner",
      organizationId: "tenant-1",
      tenantId: "tenant-1",
      scopes: ["mcp:read", "mcp:write"],
    });

    const viewerTokens = await mcpOAuthService.issueTokenPair({
      clientId: "mcp_cli_viewer",
      clientName: "Claude Viewer",
      userId: "user-viewer-1",
      userEmail: "viewer@tenant1.test",
      userName: "Viewer One",
      userRole: "viewer",
      organizationId: "tenant-1",
      tenantId: "tenant-1",
      scopes: ["mcp:read"],
    });

    // 1. tools/list returns all 14 tools
    const listRes = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${ownerTokens.access_token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    expect(listRes.status).toBe(200);
    const toolNames = (listRes.body?.result?.tools || []).map((t: any) => t.name);
    expect(toolNames).toContain("get_organization_details");
    expect(toolNames).toContain("list_projects");
    expect(toolNames).toContain("get_budget_summary");
    expect(toolNames).toContain("list_inventory_items");
    expect(toolNames).toContain("generate_purchase_order_draft");
    expect(toolNames).toContain("save_generated_document");
    expect(toolNames.length).toBe(14);

    // 2. Viewer is denied save_generated_document
    const viewerSave = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${viewerTokens.access_token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "save_generated_document",
          arguments: {
            confirmed: true,
            documentType: "meeting_minutes",
            title: "Unauthorized Save",
            content: "Should fail",
          },
        },
      });
    expect(viewerSave.status).toBe(200);
    expect(viewerSave.body?.result?.isError).toBe(true);
    expect(viewerSave.body?.result?.content?.[0]?.text).toContain("FORBIDDEN");

    // 3. Owner cannot save when confirmed=false
    const unconfirmedSave = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${ownerTokens.access_token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "save_generated_document",
          arguments: {
            confirmed: false,
            documentType: "meeting_minutes",
            title: "Unconfirmed Minutes",
            content: "Needs confirmation",
          },
        },
      });
    expect(unconfirmedSave.status).toBe(200);
    const unconfirmedPayload = JSON.parse(unconfirmedSave.body.result.content[0].text);
    expect(unconfirmedPayload.saved).toBe(false);

    // 4. Owner saves when confirmed=true
    const confirmedSave = await request(app)
      .post("/mcp")
      .set("Authorization", `Bearer ${ownerTokens.access_token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "save_generated_document",
          arguments: {
            confirmed: true,
            documentType: "meeting_minutes",
            title: "Q4 Sprint Review",
            content: "# Q4 Sprint Review\nAll milestones on track.",
          },
        },
      });
    expect(confirmedSave.status).toBe(200);
    const confirmedPayload = JSON.parse(confirmedSave.body.result.content[0].text);
    expect(confirmedPayload.saved).toBe(true);
    expect(confirmedPayload.document.source).toBe("claude_mcp");
    expect(confirmedPayload.document.organizationId).toBe("tenant-1");
  });

  it("enforces tenant isolation on Claude MCP connection management endpoints", async () => {
    await mcpOAuthService.issueTokenPair({
      clientId: "mcp_cli_iso_a",
      clientName: "Claude Tenant A",
      userId: "user-iso-a",
      userEmail: "a@tenanta.test",
      userName: "Tenant A User",
      userRole: "owner",
      organizationId: "tenant-iso-a",
      tenantId: "tenant-iso-a",
      scopes: ["mcp:read"],
    });

    const sessionA = issueSessionToken("tenant-iso-a", { userId: "user-iso-a", organizationId: "tenant-iso-a" });
    const sessionB = issueSessionToken("tenant-iso-b", { userId: "user-iso-b", organizationId: "tenant-iso-b" });

    const statusA = await request(app)
      .get("/api/v1/integrations/claude-mcp/status")
      .set("Authorization", `Bearer ${sessionA}`);
    expect(statusA.status).toBe(200);
    expect(statusA.body.connected).toBe(true);
    expect(statusA.body.connections.some((c: any) => c.userEmail === "a@tenanta.test")).toBe(true);

    // Tenant B must not see Tenant A's connection
    const statusB = await request(app)
      .get("/api/v1/integrations/claude-mcp/status")
      .set("Authorization", `Bearer ${sessionB}`);
    expect(statusB.status).toBe(200);
    expect(statusB.body.connections.some((c: any) => c.userEmail === "a@tenanta.test")).toBe(false);
  });
});
