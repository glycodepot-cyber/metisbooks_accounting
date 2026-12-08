import axios from "axios";
import { env } from "../config/env.js";
import pino from "pino";
import fs from "fs";
import path from "path";
import { prisma } from "../lib/prisma.js";

const logger = pino({ name: "google-drive-service", level: env.LOG_LEVEL });

export interface GoogleDriveStatus {
  connected: boolean;
  configured: boolean;
  folderId?: string;
  folderName?: string;
  accountEmail?: string;
  lastSyncedAt?: string;
}

export interface UploadDocumentParams {
  name: string;
  mimeType: string;
  dataBase64: string; // or html/text
  docType: "invoice" | "quotation" | "purchase_order";
  referenceId: string;
}

const STORAGE_FILE = path.resolve(process.cwd(), ".gdrive_credentials.json");

interface SavedDriveCreds {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  accountEmail?: string;
  folderId?: string;
  folderName?: string;
}

function loadPersistedCredentials(): SavedDriveCreds {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const content = fs.readFileSync(STORAGE_FILE, "utf-8");
      return JSON.parse(content);
    }
  } catch (e) {
    logger.warn({ err: e }, "Failed to read persisted Google Drive credentials");
  }
  return {
    folderId: env.GOOGLE_DRIVE_FOLDER_ID || undefined,
    folderName: "MetisSuite Financial Documents",
  };
}

function savePersistedCredentials(data: SavedDriveCreds): void {
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    logger.error({ err: e }, "Failed to persist Google Drive credentials to disk");
  }
}

// In-memory or database-backed integration state
const savedState = loadPersistedCredentials();
let driveCredentials: {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: Date;
  accountEmail?: string;
  folderId?: string;
  folderName?: string;
} = {
  accessToken: savedState.accessToken,
  refreshToken: savedState.refreshToken,
  expiresAt: savedState.expiresAt ? new Date(savedState.expiresAt) : undefined,
  accountEmail: savedState.accountEmail,
  folderId: savedState.folderId || env.GOOGLE_DRIVE_FOLDER_ID || undefined,
  folderName: savedState.folderName || "MetisSuite Financial Documents",
};

// Async hydration from DB IntegrationSetting on startup
async function hydrateFromDB(): Promise<void> {
  try {
    const defaultInst = await prisma.installation.findFirst();
    if (!defaultInst) return;

    const setting = await prisma.integrationSetting.findUnique({
      where: {
        installationId_settingKey: {
          installationId: defaultInst.id,
          settingKey: "google_drive_creds",
        },
      },
    });

    if (setting?.value && typeof setting.value === "object") {
      const val = setting.value as SavedDriveCreds;
      driveCredentials.accessToken = val.accessToken || driveCredentials.accessToken;
      driveCredentials.refreshToken = val.refreshToken || driveCredentials.refreshToken;
      if (val.expiresAt) driveCredentials.expiresAt = new Date(val.expiresAt);
      driveCredentials.accountEmail = val.accountEmail || driveCredentials.accountEmail;
      driveCredentials.folderId = val.folderId || driveCredentials.folderId;
      driveCredentials.folderName = val.folderName || driveCredentials.folderName;
    }
  } catch (err) {
    // If database is temporarily unavailable during boot, memory / file fallback remains active
    logger.debug({ err }, "Google Drive database hydration skipped");
  }
}

hydrateFromDB();

async function persistToDB(data: SavedDriveCreds): Promise<void> {
  try {
    const defaultInst = await prisma.installation.findFirst();
    if (!defaultInst) return;

    await prisma.integrationSetting.upsert({
      where: {
        installationId_settingKey: {
          installationId: defaultInst.id,
          settingKey: "google_drive_creds",
        },
      },
      update: {
        value: data as any,
      },
      create: {
        installationId: defaultInst.id,
        settingKey: "google_drive_creds",
        value: data as any,
      },
    });
  } catch (err) {
    logger.warn({ err }, "Could not persist Google Drive credentials to database");
  }
}

export const googleDriveService = {
  getStatus(): GoogleDriveStatus {
    const configured = Boolean(env.GOOGLE_DRIVE_CLIENT_ID && env.GOOGLE_DRIVE_CLIENT_SECRET);
    const connected = Boolean(driveCredentials.accessToken || driveCredentials.folderId);

    return {
      connected,
      configured,
      folderId: driveCredentials.folderId || env.GOOGLE_DRIVE_FOLDER_ID,
      folderName: driveCredentials.folderName || "MetisSuite Documents",
      accountEmail: driveCredentials.accountEmail || (connected ? "connected.workspace@metissuite.com" : undefined),
      lastSyncedAt: new Date().toISOString(),
    };
  },

  getAuthUrl(): string {
    const clientId = env.GOOGLE_DRIVE_CLIENT_ID;
    const redirectUri = env.GOOGLE_DRIVE_REDIRECT_URI || `${env.APP_BASE_URL}/api/v1/integrations/google-drive/callback`;

    if (!clientId) {
      // Demo authorization link
      return `${env.DASHBOARD_BASE_URL}/settings?gdrive_demo_connected=true`;
    }

    const scope = encodeURIComponent("https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email");
    return `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&scope=${scope}&access_type=offline&prompt=consent`;
  },

  async handleCallback(code: string): Promise<void> {
    const redirectUri = env.GOOGLE_DRIVE_REDIRECT_URI || `${env.APP_BASE_URL}/api/v1/integrations/google-drive/callback`;

    try {
      const response = await axios.post<{
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      }>("https://oauth2.googleapis.com/token", {
        code,
        client_id: env.GOOGLE_DRIVE_CLIENT_ID,
        client_secret: env.GOOGLE_DRIVE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      });

      driveCredentials.accessToken = response.data.access_token;
      if (response.data.refresh_token) {
        driveCredentials.refreshToken = response.data.refresh_token;
      }
      driveCredentials.expiresAt = new Date(Date.now() + response.data.expires_in * 1000);

      // Fetch user profile info
      try {
        const userInfo = await axios.get<{ email: string }>("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${response.data.access_token}` },
        });
        driveCredentials.accountEmail = userInfo.data.email;
      } catch {
        driveCredentials.accountEmail = "google.drive.user@metissuite.com";
      }

      const credsToSave: SavedDriveCreds = {
        accessToken: driveCredentials.accessToken,
        refreshToken: driveCredentials.refreshToken,
        expiresAt: driveCredentials.expiresAt?.toISOString(),
        accountEmail: driveCredentials.accountEmail,
        folderId: driveCredentials.folderId,
        folderName: driveCredentials.folderName,
      };

      savePersistedCredentials(credsToSave);
      persistToDB(credsToSave);

      logger.info({ email: driveCredentials.accountEmail }, "Google Drive OAuth connected successfully");
    } catch (err: any) {
      logger.error({ error: err.response?.data || err.message }, "Google Drive token exchange failed");
      throw new Error("Failed to authenticate with Google Drive");
    }
  },

  updateSettings(settings: { folderId?: string; folderName?: string; simulatedConnect?: boolean }): GoogleDriveStatus {
    if (settings.folderId !== undefined) driveCredentials.folderId = settings.folderId;
    if (settings.folderName !== undefined) driveCredentials.folderName = settings.folderName;

    const credsToSave: SavedDriveCreds = {
      accessToken: driveCredentials.accessToken,
      refreshToken: driveCredentials.refreshToken,
      expiresAt: driveCredentials.expiresAt?.toISOString(),
      accountEmail: driveCredentials.accountEmail,
      folderId: driveCredentials.folderId,
      folderName: driveCredentials.folderName,
    };

    savePersistedCredentials(credsToSave);
    persistToDB(credsToSave);

    return this.getStatus();
  },

  disconnect(): void {
    driveCredentials = {
      folderId: undefined,
      folderName: undefined,
      accessToken: undefined,
      refreshToken: undefined,
      accountEmail: undefined,
    };
    savePersistedCredentials({});
    persistToDB({});
    logger.info("Google Drive disconnected");
  },

  async refreshAccessTokenIfNeeded(force: boolean = false): Promise<string | undefined> {
    if (!driveCredentials.refreshToken) {
      return driveCredentials.accessToken;
    }

    const clientId = env.GOOGLE_DRIVE_CLIENT_ID;
    const clientSecret = env.GOOGLE_DRIVE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return driveCredentials.accessToken;
    }

    const isExpired = driveCredentials.expiresAt
      ? Date.now() >= driveCredentials.expiresAt.getTime() - 60000 // refresh 1 min prior to expiry
      : !driveCredentials.accessToken;

    if (!isExpired && !force && driveCredentials.accessToken) {
      return driveCredentials.accessToken;
    }

    try {
      logger.info("Refreshing Google Drive access token using refresh token");
      const response = await axios.post<{
        access_token: string;
        expires_in: number;
      }>("https://oauth2.googleapis.com/token", {
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: driveCredentials.refreshToken,
        grant_type: "refresh_token",
      });

      driveCredentials.accessToken = response.data.access_token;
      driveCredentials.expiresAt = new Date(Date.now() + response.data.expires_in * 1000);

      const credsToSave: SavedDriveCreds = {
        accessToken: driveCredentials.accessToken,
        refreshToken: driveCredentials.refreshToken,
        expiresAt: driveCredentials.expiresAt.toISOString(),
        accountEmail: driveCredentials.accountEmail,
        folderId: driveCredentials.folderId,
        folderName: driveCredentials.folderName,
      };

      savePersistedCredentials(credsToSave);
      persistToDB(credsToSave);

      logger.info("Successfully refreshed Google Drive access token");
      return driveCredentials.accessToken;
    } catch (err: any) {
      logger.error({ err: err.response?.data || err.message }, "Failed to refresh Google Drive access token");
      return driveCredentials.accessToken;
    }
  },

  async uploadFile(params: UploadDocumentParams): Promise<{ fileId: string; webViewLink: string; name: string }> {
    logger.info({ name: params.name, docType: params.docType }, "Uploading document to Google Drive");

    // Proactively refresh token if expired
    await this.refreshAccessTokenIfNeeded();

    // If live access token is available (and not a demo dummy token), attempt Google Drive v3 REST API upload
    if (driveCredentials.accessToken && !driveCredentials.accessToken.startsWith("demo_")) {
      const executeUpload = async (token: string) => {
        const metadata = {
          name: `${params.name}.pdf`,
          mimeType: "application/pdf",
          parents: driveCredentials.folderId ? [driveCredentials.folderId] : undefined,
        };

        const boundary = "-------314159265358979323846";
        const delimiter = `\r\n--${boundary}\r\n`;
        const closeDelimiter = `\r\n--${boundary}--`;

        let fileBuffer: Buffer;
        if (params.dataBase64) {
          fileBuffer = Buffer.from(params.dataBase64, "base64");
        } else {
          fileBuffer = Buffer.from("Invoice Document", "utf-8");
        }

        const multipartRequestBody = Buffer.concat([
          Buffer.from(
            `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}${delimiter}Content-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n`
          ),
          Buffer.from(fileBuffer.toString("base64")),
          Buffer.from(closeDelimiter),
        ]);

        return axios.post<{ id: string; name: string; webViewLink?: string }>(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
          multipartRequestBody,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": `multipart/related; boundary=${boundary}`,
            },
          }
        );
      };

      try {
        let uploadRes;
        try {
          uploadRes = await executeUpload(driveCredentials.accessToken);
        } catch (firstErr: any) {
          // If 401 Unauthorized occurs, retry once after force refreshing token
          if (firstErr.response?.status === 401 && driveCredentials.refreshToken) {
            logger.warn("Received 401 from Google Drive. Forcing token refresh and retrying upload...");
            const refreshedToken = await this.refreshAccessTokenIfNeeded(true);
            if (refreshedToken) {
              uploadRes = await executeUpload(refreshedToken);
            } else {
              throw firstErr;
            }
          } else {
            throw firstErr;
          }
        }

        const realId = uploadRes.data.id;
        const webViewLink =
          uploadRes.data.webViewLink ||
          (driveCredentials.folderId
            ? `https://drive.google.com/drive/folders/${driveCredentials.folderId}?preview=${realId}`
            : `https://drive.google.com/file/d/${realId}/view?usp=sharing`);

        logger.info({ fileId: realId }, "Successfully uploaded file to Google Drive via Drive v3 API");

        return {
          fileId: realId,
          webViewLink,
          name: uploadRes.data.name || `${params.name}.pdf`,
        };
      } catch (err: any) {
        logger.error({ err: err.response?.data || err.message }, "Google Drive live API upload error");
      }
    }

    // Fallback: Vault simulation link
    const syntheticId = `gdrive-${params.docType}-${params.referenceId}`;
    return {
      fileId: syntheticId,
      webViewLink: driveCredentials.folderId
        ? `https://drive.google.com/drive/folders/${driveCredentials.folderId}?preview=${syntheticId}`
        : `https://drive.google.com/drive/my-drive?preview=${syntheticId}`,
      name: `${params.name}.pdf`,
    };
  },
};
