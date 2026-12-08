import { prisma } from "../lib/prisma.js";
import { encryptToken, decryptToken } from "../security/token-encryption.js";
import { issueSessionToken } from "../security/session-token.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { AppError } from "../middleware/error.middleware.js";
import { InstallationStatus } from "@prisma/client";

export const apiKeyService = {
  /**
   * Called when clinic admin pastes their Votel API key.
   * Validates against Votel API, encrypts key, upserts installation, and returns session token.
   * If tenantId is omitted, defaults to "default-clinic".
   */
  async connectClinic(
    tenantId: string | undefined,
    plainApiKey: string,
    authExtra?: { userId?: string; organizationId?: string }
  ): Promise<{ sessionToken: string; tenantId: string }> {
    if (!plainApiKey || !plainApiKey.trim()) {
      throw new AppError(400, "API key is required", "INVALID_API_KEY");
    }

    const trimmedKey = plainApiKey.trim();
    const normalizedTenant = (tenantId && tenantId.trim()) ? tenantId.trim().toLowerCase() : "default-clinic";

    // 1. Validate key against Votel API
    await votelClient.validateApiKey(trimmedKey);

    // 2. Encrypt key with AES-256-GCM
    const encryptedKey = encryptToken(trimmedKey);

    // 3. Upsert installation record
    await prisma.installation.upsert({
      where: { tenantId: normalizedTenant },
      update: {
        votelApiKeyEncrypted: encryptedKey,
        status: InstallationStatus.active,
        installedAt: new Date(),
        disconnectedAt: null,
      },
      create: {
        tenantId: normalizedTenant,
        votelApiKeyEncrypted: encryptedKey,
        status: InstallationStatus.active,
        installedAt: new Date(),
      },
    });

    // 4. Issue session token (preserving userId & organizationId if authenticated)
    const sessionToken = issueSessionToken(normalizedTenant, authExtra);

    return { sessionToken, tenantId: normalizedTenant };
  },

  /**
   * Disconnects a clinic installation and clears its encrypted key.
   */
  async disconnectClinic(tenantId: string): Promise<void> {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
    });

    if (!installation) {
      throw new AppError(404, "Installation not found", "INSTALLATION_NOT_FOUND");
    }

    await prisma.installation.update({
      where: { tenantId },
      data: {
        status: InstallationStatus.disconnected,
        votelApiKeyEncrypted: null,
        disconnectedAt: new Date(),
      },
    });
  },

  /**
   * Retrieves and decrypts the Votel API key for a tenant.
   */
  async getValidApiKey(tenantId: string): Promise<string> {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
    });

    if (!installation || installation.status !== InstallationStatus.active || !installation.votelApiKeyEncrypted) {
      throw new AppError(401, "Clinic is not connected or Votel integration inactive", "VOTEL_NOT_CONNECTED");
    }

    try {
      return decryptToken(installation.votelApiKeyEncrypted);
    } catch {
      throw new AppError(500, "Failed to decrypt Votel API key", "DECRYPTION_FAILED");
    }
  },

  /**
   * Returns current status of clinic's installation.
   */
  async getStatus(tenantId: string): Promise<{ tenantId: string; status: InstallationStatus; installedAt: Date | null }> {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
      select: {
        tenantId: true,
        status: true,
        installedAt: true,
      },
    });

    if (!installation) {
      return {
        tenantId,
        status: InstallationStatus.disconnected,
        installedAt: null,
      };
    }

    return installation;
  },
};

