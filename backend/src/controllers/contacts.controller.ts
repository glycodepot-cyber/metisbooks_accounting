import type { Request, Response, NextFunction } from "express";
import { contactService } from "../services/contact.service.js";
import { contactCreateSchema } from "../schemas/contact.schema.js";

export async function createContact(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = contactCreateSchema.parse(req.body);
    const tenantId = req.auth!.tenantId;
    const result = await contactService.createEnquiry({ ...body, tenantId });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const limit = req.query.limit ? Number(req.query.limit) : 10000;
    const page = req.query.page ? Number(req.query.page) : 1;
    const sync = req.query.sync === "true";
    const forceFullSync = req.query.full === "true";
    const contacts = await contactService.listContacts(tenantId, { limit, page, sync, forceFullSync });
    res.status(200).json(contacts);
  } catch (err) {
    next(err);
  }
}

export async function syncContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const forceFullSync = req.body?.full === true || req.query.full === "true";
    const started = contactService.triggerBackgroundSync(tenantId, { forceFullSync });
    const status = contactService.getSyncStatus(tenantId);
    res.status(202).json({
      started,
      ...status,
    });
  } catch (err) {
    next(err);
  }
}

export async function getContactSyncStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    res.status(200).json(contactService.getSyncStatus(tenantId));
  } catch (err) {
    next(err);
  }
}
