const { google } = require("googleapis");
const { Integration } = require("../../models/IntegrationModel");
const { decrypt, encrypt } = require("../utils/encryption");

const SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/calendar.events",
];

class GoogleClient {
  constructor(integrationId) {
    this.integrationId = integrationId;
    this.oAuth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI,
    );
    this.isInitialized = false;
  }

  async init() {
    const integration = await Integration.findByPk(this.integrationId);
    if (!integration) throw new Error("Integration not found");

    const credentials = decrypt(integration.credentials);

    this.oAuth2Client.setCredentials({
      access_token: credentials.access_token,
      refresh_token: credentials.refresh_token,
      expiry_date: credentials.expiry_date,
    });

    this.isInitialized = true;

    // Listen for token updates
    this.oAuth2Client.on("tokens", async (tokens) => {
      if (tokens.refresh_token) {
        credentials.refresh_token = tokens.refresh_token;
      }
      if (tokens.access_token) {
        credentials.access_token = tokens.access_token;
        credentials.expiry_date = tokens.expiry_date;
      }
      await integration.update({ credentials: encrypt(credentials) });
      console.log("Google Token Updated");
    });
  }

  async getDriveClient() {
    if (!this.isInitialized) await this.init();
    return google.drive({ version: "v3", auth: this.oAuth2Client });
  }

  async getCalendarClient() {
    if (!this.isInitialized) await this.init();
    return google.calendar({ version: "v3", auth: this.oAuth2Client });
  }
}

module.exports = GoogleClient;
