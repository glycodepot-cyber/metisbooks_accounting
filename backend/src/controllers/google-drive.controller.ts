import type { Request, Response, NextFunction } from "express";
import { googleDriveService } from "../services/google-drive.service.js";
import { env } from "../config/env.js";

export async function getGoogleDriveStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const status = await googleDriveService.getStatus(tenantId);
    res.json(status);
  } catch (err) {
    next(err);
  }
}

export async function startGoogleDriveAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const url = googleDriveService.getAuthUrl(tenantId);
    res.json({ url });
  } catch (err) {
    next(err);
  }
}

export async function handleGoogleDriveCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { code, state } = req.query as { code?: string; state?: string };
    if (code) {
      await googleDriveService.handleCallback(code, state);
    }
    res.redirect(`${env.DASHBOARD_BASE_URL}/settings?gdrive_connected=true`);
  } catch (err) {
    next(err);
  }
}

export async function updateGoogleDriveSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const { folderId, folderName, simulatedConnect } = req.body;
    const status = await googleDriveService.updateSettings(tenantId, {
      folderId,
      folderName,
      simulatedConnect,
    });
    res.json(status);
  } catch (err) {
    next(err);
  }
}

export async function disconnectGoogleDrive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    await googleDriveService.disconnect(tenantId);
    res.json({ disconnected: true });
  } catch (err) {
    next(err);
  }
}

export async function uploadToGoogleDrive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const { name, mimeType, dataBase64, docType, referenceId } = req.body;
    const result = await googleDriveService.uploadFile(tenantId, {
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
