import type { Request, Response, NextFunction } from "express";
import { googleDriveService } from "../services/google-drive.service.js";
import { env } from "../config/env.js";

export async function getGoogleDriveStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = googleDriveService.getStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
}

export async function startGoogleDriveAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const url = googleDriveService.getAuthUrl();
    res.json({ url });
  } catch (err) {
    next(err);
  }
}

export async function handleGoogleDriveCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { code } = req.query as { code?: string };
    if (code) {
      await googleDriveService.handleCallback(code);
    }
    res.redirect(`${env.DASHBOARD_BASE_URL}/settings?gdrive_connected=true`);
  } catch (err) {
    next(err);
  }
}

export async function updateGoogleDriveSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { folderId, folderName, simulatedConnect } = req.body;
    const status = googleDriveService.updateSettings({ folderId, folderName, simulatedConnect });
    res.json(status);
  } catch (err) {
    next(err);
  }
}

export async function disconnectGoogleDrive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    googleDriveService.disconnect();
    res.json({ disconnected: true });
  } catch (err) {
    next(err);
  }
}

export async function uploadToGoogleDrive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, mimeType, dataBase64, docType, referenceId } = req.body;
    const result = await googleDriveService.uploadFile({
      name: name || "Document",
      mimeType: mimeType || "application/pdf",
      dataBase64: dataBase64 || "",
      docType: docType || "invoice",
      referenceId: referenceId || String(Date.now()),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
