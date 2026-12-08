const express = require("express");
const router = express.Router();
const googleDriveService = require("./service");
const { google } = require("googleapis");
const { Integration } = require("../../models/IntegrationModel");
const Organization = require("../../models/Organization");

const protectedRouter = express.Router();
const publicRouter = express.Router();

// Initiate Connection
protectedRouter.get("/connect", (req, res) => {
  const { id: organizationId } = req.tenant; // Pass org ID to state
  const { type = "GOOGLE_DRIVE" } = req.query;

  const oAuth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI,
  );

  const SCOPES = [
    "https://www.googleapis.com/auth/drive.file",
  ];

  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    state: JSON.stringify({ organizationId, type }),
    prompt: "consent", // Force refresh token
  });

  res.json({ url: authUrl });
});

// Disconnect Google 
protectedRouter.post("/disconnect", async (req, res) => {
  try {
    const { id: organizationId } = req.tenant;
    const { type = "GOOGLE_DRIVE" } = req.body;
    const integration = await Integration.findOne({
      where: {
        organizationId,
        type,
      },
    });

    if (!integration) {
      return res.status(404).json({ message: "Integration not found" });
    }

    await integration.destroy();
    res.json({ success: true, message: "Disconnected successfully" });
  } catch (error) {
    console.error("Google Disconnect Error:", error);
    res.status(500).json({ message: "Failed to disconnect integration" });
  }
});

protectedRouter.post("/create-meeting", async (req, res) => {
  try {
    const { id: organizationId } = req.tenant;
    const { title, description, startdate, enddate } = req.body;

    const integration = await Integration.findOne({
      where: { organizationId, type: "GOOGLE_CALENDAR", isActive: true },
    });

    if (!integration) {
      return res.status(404).json({ message: "Google Calendar integration not found" });
    }

    const hangoutLink = await googleDriveService.createMeeting(integration.id, {
      title,
      description,
      startdate,
      enddate,
    });

    res.json({ success: true, hangoutLink });
  } catch (error) {
    console.error("Create Meeting Error:", error);
    res.status(500).json({ message: "Failed to create meeting", error: error.message });
  }
});

publicRouter.get("/callback", async (req, res) => {
  console.log("🟢 CALLBACK START");

  const { code, state, error } = req.query;
  console.log("QUERY:", req.query);

  if (error) {
    console.log("🔴 GOOGLE ERROR PARAM PRESENT");
    return res.status(400).send(error);
  }

  let tenantId;
  let redirectType = "GOOGLE_DRIVE";

  try {
    console.log("🟢 INSIDE TRY");

    const stateObj = JSON.parse(state);
    const organizationId = stateObj.organizationId;
    const type = stateObj.type || "GOOGLE_DRIVE";
    redirectType = type;

    const organization = await Organization.findByPk(organizationId);
    console.log("ORG FOUND:", !!organization);
    if (organization) {
      console.log("ORG DATA:", JSON.stringify(organization.toJSON(), null, 2));
    }

    // Attempt to resolve tenantId using organizationId field, then name
    tenantId = organization?.organizationId || organization?.name?.toLowerCase();
    console.log("RESOLVED TENANT ID:", tenantId);

    console.log("🟢 BEFORE CONNECT");
    await googleDriveService.connect(code, organizationId, type);
    console.log("🟢 AFTER CONNECT");

    console.log("🟢 REDIRECT SUCCESS");
    return res.redirect(
      `https://metissuite.tigrid.in/integrations?status=success&type=${type}`,
    );
  } catch (err) {
    console.error("❌ Google Callback Error ❌");
    console.error("Message:", err.message);
    console.error("Stack:", err.stack);
    if (err.response) {
      console.error("External Error Response:", JSON.stringify(err.response.data, null, 2));
    }

    if (tenantId) {
      const errorMessage = encodeURIComponent(err.message || "Unknown error");
      return res.redirect(
        `https://metissuite.tigrid.in/integrations?status=error&message=${errorMessage}&type=${redirectType}`,
      );
    }

    res.status(500).send(`Integration failed: ${err.message}`);
  }
});

module.exports = { protectedRouter, publicRouter };
