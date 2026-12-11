-- CreateTable: mcp_oauth_clients
CREATE TABLE IF NOT EXISTS "mcp_oauth_clients" (
    "id" TEXT NOT NULL,
    "clientId" VARCHAR(120) NOT NULL,
    "clientSecretHash" VARCHAR(128),
    "clientName" VARCHAR(255) NOT NULL,
    "redirectUris" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "grantTypes" TEXT[] DEFAULT ARRAY['authorization_code', 'refresh_token']::TEXT[],
    "responseTypes" TEXT[] DEFAULT ARRAY['code']::TEXT[],
    "tokenEndpointAuthMethod" VARCHAR(48) NOT NULL DEFAULT 'none',
    "scopes" TEXT[] DEFAULT ARRAY['mcp:read', 'mcp:write']::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_oauth_clients_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_clients_clientId_key" ON "mcp_oauth_clients"("clientId");

-- CreateTable: mcp_oauth_authorization_codes
CREATE TABLE IF NOT EXISTS "mcp_oauth_authorization_codes" (
    "id" TEXT NOT NULL,
    "codeHash" VARCHAR(128) NOT NULL,
    "clientId" VARCHAR(120) NOT NULL,
    "userId" VARCHAR(120) NOT NULL,
    "organizationId" VARCHAR(120) NOT NULL,
    "tenantId" VARCHAR(120) NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "codeChallenge" VARCHAR(255) NOT NULL,
    "codeChallengeMethod" VARCHAR(16) NOT NULL DEFAULT 'S256',
    "scopes" TEXT[] DEFAULT ARRAY['mcp:read']::TEXT[],
    "resource" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_oauth_authorization_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_authorization_codes_codeHash_key" ON "mcp_oauth_authorization_codes"("codeHash");
CREATE INDEX IF NOT EXISTS "mcp_oauth_authorization_codes_clientId_idx" ON "mcp_oauth_authorization_codes"("clientId");
CREATE INDEX IF NOT EXISTS "mcp_oauth_authorization_codes_expiresAt_idx" ON "mcp_oauth_authorization_codes"("expiresAt");

-- CreateTable: mcp_oauth_tokens
CREATE TABLE IF NOT EXISTS "mcp_oauth_tokens" (
    "id" TEXT NOT NULL,
    "clientId" VARCHAR(120) NOT NULL,
    "clientName" VARCHAR(255) NOT NULL DEFAULT 'Claude',
    "userId" VARCHAR(120) NOT NULL,
    "userEmail" VARCHAR(255) NOT NULL DEFAULT '',
    "userName" VARCHAR(255) NOT NULL DEFAULT '',
    "userRole" VARCHAR(64) NOT NULL DEFAULT 'owner',
    "organizationId" VARCHAR(120) NOT NULL,
    "tenantId" VARCHAR(120) NOT NULL,
    "accessTokenHash" VARCHAR(128) NOT NULL,
    "refreshTokenHash" VARCHAR(128),
    "scopes" TEXT[] DEFAULT ARRAY['mcp:read']::TEXT[],
    "resource" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_oauth_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_tokens_accessTokenHash_key" ON "mcp_oauth_tokens"("accessTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_tokens_refreshTokenHash_key" ON "mcp_oauth_tokens"("refreshTokenHash");
CREATE INDEX IF NOT EXISTS "mcp_oauth_tokens_tenantId_idx" ON "mcp_oauth_tokens"("tenantId");
CREATE INDEX IF NOT EXISTS "mcp_oauth_tokens_organizationId_userId_idx" ON "mcp_oauth_tokens"("organizationId", "userId");
CREATE INDEX IF NOT EXISTS "mcp_oauth_tokens_revokedAt_idx" ON "mcp_oauth_tokens"("revokedAt");

-- CreateTable: mcp_audit_logs
CREATE TABLE IF NOT EXISTS "mcp_audit_logs" (
    "id" TEXT NOT NULL,
    "tenantId" VARCHAR(120) NOT NULL,
    "organizationId" VARCHAR(120) NOT NULL,
    "userId" VARCHAR(120) NOT NULL,
    "tokenId" VARCHAR(120),
    "clientId" VARCHAR(120),
    "action" VARCHAR(64) NOT NULL,
    "toolName" VARCHAR(120),
    "status" VARCHAR(32) NOT NULL DEFAULT 'success',
    "latencyMs" INTEGER,
    "details" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "mcp_audit_logs_tenantId_createdAt_idx" ON "mcp_audit_logs"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "mcp_audit_logs_userId_createdAt_idx" ON "mcp_audit_logs"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "mcp_audit_logs_toolName_idx" ON "mcp_audit_logs"("toolName");

-- CreateTable: mcp_generated_documents
CREATE TABLE IF NOT EXISTS "mcp_generated_documents" (
    "id" TEXT NOT NULL,
    "tenantId" VARCHAR(120) NOT NULL,
    "organizationId" VARCHAR(120) NOT NULL,
    "createdByUserId" VARCHAR(120) NOT NULL,
    "createdByEmail" VARCHAR(255) NOT NULL DEFAULT '',
    "documentType" VARCHAR(64) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "content" TEXT NOT NULL,
    "structuredData" JSONB NOT NULL DEFAULT '{}',
    "projectId" VARCHAR(120),
    "source" VARCHAR(64) NOT NULL DEFAULT 'claude_mcp',
    "status" VARCHAR(32) NOT NULL DEFAULT 'saved',
    "linkedEntityType" VARCHAR(64),
    "linkedEntityId" VARCHAR(120),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_generated_documents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "mcp_generated_documents_tenantId_documentType_idx" ON "mcp_generated_documents"("tenantId", "documentType");
CREATE INDEX IF NOT EXISTS "mcp_generated_documents_organizationId_createdAt_idx" ON "mcp_generated_documents"("organizationId", "createdAt");
