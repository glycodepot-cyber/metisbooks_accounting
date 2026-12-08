const { Integration } = require("../../models/IntegrationModel");
const { encrypt, decrypt } = require("../utils/encryption");
const GoogleClient = require("./client");
const { google } = require("googleapis");

class GoogleDriveService {
  // Connect / OAuth Exchange
  async connect(code, organizationId, type = "GOOGLE_DRIVE") {
    const oAuth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI,
    );

    const { tokens } = await oAuth2Client.getToken(code);

    // Find existing or create
    const existing = await Integration.findOne({
      where: { organizationId, type },
    });

    const credentials = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
      scope: tokens.scope,
    };

    // Preserve refresh token if not returned
    if (existing && !tokens.refresh_token) {
      const oldCreds = decrypt(existing.credentials);
      credentials.refresh_token = oldCreds.refresh_token;
    }

    if (existing) {
      await existing.update({
        credentials: encrypt(credentials),
        isActive: true,
      });
      return existing;
    } else {
      return await Integration.create({
        organizationId,
        type,
        credentials: encrypt(credentials),
        settings: type === "GOOGLE_DRIVE" ? { rootFolderId: null } : {},
      });
    }
  }

  async createMeeting(integrationId, eventDetails) {
    const client = new GoogleClient(integrationId);
    const calendar = await client.getCalendarClient();

    const event = {
      summary: eventDetails.title,
      description: eventDetails.description,
      start: {
        dateTime: new Date(eventDetails.startdate).toISOString(),
      },
      end: {
        dateTime: new Date(eventDetails.enddate).toISOString(),
      },
      conferenceData: {
        createRequest: {
          requestId: `google-meet-${Date.now()}`,
          conferenceSolutionKey: {
            type: "hangoutsMeet",
          },
        },
      },
    };

    const res = await calendar.events.insert({
      calendarId: "primary",
      resource: event,
      conferenceDataVersion: 1,
    });

    return res.data.hangoutLink;
  }

  // Ensure Root 'Lyntell' Folder
  async ensureRootFolder(integrationId) {
    const client = new GoogleClient(integrationId);
    const drive = await client.getDriveClient();
    const integration = await Integration.findByPk(integrationId);

    if (integration.settings.rootFolderId)
      return integration.settings.rootFolderId;

    // Search for existing
    const res = await drive.files.list({
      q: "mimeType='application/vnd.google-apps.folder' and name='Lyntell' and trashed=false",
      fields: "files(id, name)",
    });

    if (res.data.files.length > 0) {
      const folderId = res.data.files[0].id;
      // Update DB
      const settings = integration.settings;
      settings.rootFolderId = folderId;
      await integration.update({ settings });
      return folderId;
    } else {
      // Create new
      const fileMetadata = {
        name: "Lyntell",
        mimeType: "application/vnd.google-apps.folder",
      };
      const file = await drive.files.create({
        resource: fileMetadata,
        fields: "id",
      });
      const folderId = file.data.id;
      // Update DB
      const settings = integration.settings;
      settings.rootFolderId = folderId;
      await integration.update({ settings });
      return folderId;
    }
  }

  // Create Project Folder
  async createProjectFolder(projectId, integrationId, models) {
    const project = await models.Project.findByPk(projectId);
    if (!project) throw new Error("Project not found");

    const rootId = await this.ensureRootFolder(integrationId);
    const client = new GoogleClient(integrationId);
    const drive = await client.getDriveClient();

    // Check if exists
    const query = `mimeType='application/vnd.google-apps.folder' and name='${project.name}' and '${rootId}' in parents and trashed=false`;
    const res = await drive.files.list({
      q: query,
      fields: "files(id, name)",
    });

    if (res.data.files.length > 0) {
      return res.data.files[0].id;
    }

    // Create
    const fileMetadata = {
      name: project.name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootId],
    };
    const file = await drive.files.create({
      resource: fileMetadata,
      fields: "id",
    });

    // Create subfolders: Drawings, Contracts, Reports
    const subfolders = ["Drawings", "Contracts", "Reports", "Photos"];
    for (const sub of subfolders) {
      await drive.files.create({
        resource: {
          name: sub,
          mimeType: "application/vnd.google-apps.folder",
          parents: [file.data.id],
        },
        fields: "id",
      });
    }

    return file.data.id;
  }

  // Upload file buffer to Project subfolder (or Root Lyntell folder) in Google Drive
  async uploadFileToProject({
    projectId,
    integrationId,
    models,
    file,
    documentTypeName = "",
    customFilename = "",
  }) {
    const { Readable } = require("stream");
    const client = new GoogleClient(integrationId);
    const drive = await client.getDriveClient();

    let targetFolderId = null;

    if (projectId) {
      // Ensure project folder and subfolders exist
      const projectFolderId = await this.createProjectFolder(
        projectId,
        integrationId,
        models,
      );

      // Determine appropriate subfolder based on documentTypeName
      const normalizedType = (documentTypeName || "").toLowerCase();
      let subfolderName = "Reports"; // Default fallback subfolder
      if (normalizedType.includes("drawing")) {
        subfolderName = "Drawings";
      } else if (
        normalizedType.includes("contract") ||
        normalizedType.includes("agreement")
      ) {
        subfolderName = "Contracts";
      } else if (
        normalizedType.includes("photo") ||
        normalizedType.includes("image")
      ) {
        subfolderName = "Photos";
      }

      // Find the subfolder inside the project folder
      const subQuery = `mimeType='application/vnd.google-apps.folder' and name='${subfolderName}' and '${projectFolderId}' in parents and trashed=false`;
      const subRes = await drive.files.list({
        q: subQuery,
        fields: "files(id, name)",
      });

      if (subRes.data.files && subRes.data.files.length > 0) {
        targetFolderId = subRes.data.files[0].id;
      } else {
        targetFolderId = projectFolderId;
      }
    } else {
      // General/Office document: upload directly into root 'Lyntell' folder
      targetFolderId = await this.ensureRootFolder(integrationId);
    }

    const filename = customFilename || file.originalname || "document";
    const media = {
      mimeType: file.mimetype || "application/octet-stream",
      body: Readable.from(file.buffer),
    };

    const res = await drive.files.create({
      resource: {
        name: filename,
        parents: targetFolderId ? [targetFolderId] : [],
      },
      media,
      fields: "id, name, webViewLink, webContentLink",
    });

    return res.data;
  }
}

module.exports = new GoogleDriveService();
