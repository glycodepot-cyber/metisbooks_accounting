import type { Request, Response, NextFunction } from "express";
import { financialSyncService } from "../services/financial-sync.service.js";
import {
  batchFinancialSyncInputSchema,
  financialDocTypeSchema,
  financialDocumentSyncInputSchema,
} from "../schemas/financial-sync.schema.js";

function resolveTenantId(req: Request): string {
  return req.auth?.tenantId || "default-clinic";
}

export async function getFinancialSyncStatus(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json(financialSyncService.getSafetyStatus());
  } catch (err) {
    next(err);
  }
}

export async function listFinancialSyncRecords(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const dealId = typeof req.query.dealId === "string" ? req.query.dealId : undefined;
    const contactId = typeof req.query.contactId === "string" ? req.query.contactId : undefined;
    const documentType =
      typeof req.query.documentType === "string"
        ? financialDocTypeSchema.parse(req.query.documentType)
        : undefined;

    const records = await financialSyncService.listSyncRecords(tenantId, {
      dealId,
      contactId,
      documentType,
    });
    res.status(200).json(records);
  } catch (err) {
    next(err);
  }
}

export async function getDealFinancialRollups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const dealId =
      typeof req.query.dealId === "string"
        ? req.query.dealId
        : typeof req.params.dealId === "string"
          ? req.params.dealId
          : undefined;
    const rollups = await financialSyncService.getDealFinancialRollups(tenantId, dealId);
    res.status(200).json(rollups);
  } catch (err) {
    next(err);
  }
}

export async function listFinancialSyncLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const logs = await financialSyncService.listSyncLogs(tenantId, limit);
    res.status(200).json(logs);
  } catch (err) {
    next(err);
  }
}

export async function syncSingleFinancialDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const doc = financialDocumentSyncInputSchema.parse(req.body);
    const dryRun = req.body?.dryRun !== false;
    const forceResync = Boolean(req.body?.forceResync);
    const result = await financialSyncService.syncDocumentToVotel(tenantId, doc, {
      dryRun,
      forceResync,
    });
    res.status(200).json({
      safetyStatus: financialSyncService.getSafetyStatus(),
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

export async function syncBatchFinancialDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const parsed = batchFinancialSyncInputSchema.parse(req.body);
    const result = await financialSyncService.syncBatchDocuments(tenantId, parsed.documents, {
      dryRun: parsed.dryRun,
      forceResync: parsed.forceResync,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
