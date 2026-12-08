import type { Request, Response, NextFunction } from "express";
import { crmService } from "../services/crm.service.js";
import {
  crmContactLinkSchema,
  crmDealCreateSchema,
  crmDealUpdateSchema,
  stageMappingUpdateSchema,
} from "../schemas/crm.schema.js";

function resolveTenantId(req: Request): string {
  return req.auth?.tenantId || "default-clinic";
}

export async function listCrmDeals(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const contactId = typeof req.query.contactId === "string" ? req.query.contactId : undefined;
    const stage = typeof req.query.stage === "string" ? req.query.stage : undefined;
    const deals = await crmService.listDeals(tenantId, { contactId, stage });
    res.status(200).json(deals);
  } catch (err) {
    next(err);
  }
}

export async function createCrmDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = crmDealCreateSchema.parse(req.body);
    const created = await crmService.createDeal(tenantId, body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateCrmDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = crmDealUpdateSchema.parse(req.body);
    const updated = await crmService.updateDeal(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function linkContactToCrmDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = crmContactLinkSchema.parse(req.body);
    const updated = await crmService.linkContactToDeal(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteCrmDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await crmService.deleteDeal(tenantId, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function syncCrmDealsFromVotel(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const contactsSnapshot = Array.isArray(req.body?.contacts) ? req.body.contacts : undefined;
    const result = await crmService.syncDealsFromVotel(tenantId, { contactsSnapshot });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getCrmStageMappings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await crmService.getStageMappings(tenantId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateCrmStageMappings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const payload = Array.isArray(req.body) ? { mappings: req.body } : req.body;
    const { mappings } = stageMappingUpdateSchema.parse(payload);
    const applyToExisting = req.body?.applyToExisting !== false;
    const result = await crmService.saveStageMappings(tenantId, mappings, applyToExisting);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getContactDeals(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const contactId = String(req.params.contactId);
    const deals = await crmService.listDeals(tenantId, { contactId });
    res.status(200).json(deals);
  } catch (err) {
    next(err);
  }
}
