import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getIntegrationStatus } from "../controllers/integration.controller.js";
import { emailProviderService } from "../services/email-provider.service.js";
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

// Google Drive Integration Routes (strictly tenant-isolated via requireAuth; callback verifies signed state)
integrationRouter.get("/google-drive/status", requireAuth, getGoogleDriveStatus);
integrationRouter.get("/google-drive/auth-url", requireAuth, startGoogleDriveAuth);
integrationRouter.get("/google-drive/callback", handleGoogleDriveCallback);
integrationRouter.post("/google-drive/settings", requireAuth, updateGoogleDriveSettings);
integrationRouter.post("/google-drive/disconnect", requireAuth, disconnectGoogleDrive);
integrationRouter.post("/google-drive/upload", requireAuth, uploadToGoogleDrive);

// Alias routes for Google Workspace integration (/integrations/google/*)
integrationRouter.get("/google/status", requireAuth, getGoogleDriveStatus);
integrationRouter.get("/google/connect", requireAuth, startGoogleDriveAuth);
integrationRouter.get("/google/callback", handleGoogleDriveCallback);
integrationRouter.post("/google/disconnect", requireAuth, disconnectGoogleDrive);
integrationRouter.post("/google/upload", requireAuth, uploadToGoogleDrive);

// Votel Email Provider Setup Routes
integrationRouter.get("/email-provider/status", requireAuth, async (req, res, next) => {
  try {
    const status = await emailProviderService.getStatus(req.auth!.tenantId);
    res.json(status);
  } catch (err) {
    next(err);
  }
});

integrationRouter.post("/email-provider/config", requireAuth, async (req, res, next) => {
  try {
    const result = await emailProviderService.saveConfig(req.auth!.tenantId, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

integrationRouter.post("/email-provider/test", requireAuth, async (req, res, next) => {
  try {
    const result = await emailProviderService.sendTestEmail(req.auth!.tenantId, req.body?.to);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

integrationRouter.post("/email-provider/send", requireAuth, async (req, res, next) => {
  try {
    const result = await emailProviderService.sendEmail(req.auth!.tenantId, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

