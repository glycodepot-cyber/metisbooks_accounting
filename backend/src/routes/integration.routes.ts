import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getIntegrationStatus } from "../controllers/integration.controller.js";
import {
  getGoogleDriveStatus,
  startGoogleDriveAuth,
  handleGoogleDriveCallback,
  updateGoogleDriveSettings,
  disconnectGoogleDrive,
  uploadToGoogleDrive,
} from "../controllers/google-drive.controller.js";

export const integrationRouter = Router();

integrationRouter.get("/votel/legacy-status", requireAuth, getIntegrationStatus);

// Google Drive Integration Routes
integrationRouter.get("/google-drive/status", getGoogleDriveStatus);
integrationRouter.get("/google-drive/auth-url", startGoogleDriveAuth);
integrationRouter.get("/google-drive/callback", handleGoogleDriveCallback);
integrationRouter.post("/google-drive/settings", updateGoogleDriveSettings);
integrationRouter.post("/google-drive/disconnect", disconnectGoogleDrive);
integrationRouter.post("/google-drive/upload", uploadToGoogleDrive);

// Alias routes for Google Workspace integration (/integrations/google/*)
integrationRouter.get("/google/status", getGoogleDriveStatus);
integrationRouter.get("/google/connect", startGoogleDriveAuth);
integrationRouter.get("/google/callback", handleGoogleDriveCallback);
integrationRouter.post("/google/disconnect", disconnectGoogleDrive);
integrationRouter.post("/google/upload", uploadToGoogleDrive);

