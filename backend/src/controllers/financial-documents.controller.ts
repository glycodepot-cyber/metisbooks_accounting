import type { Request, Response, NextFunction } from "express";
import { financialDocumentsService } from "../services/financial-documents.service.js";
import {
  invoiceCreateSchema,
  invoiceUpdateSchema,
  purchaseOrderCreateSchema,
  purchaseOrderUpdateSchema,
  quotationCreateSchema,
  quotationUpdateSchema,
} from "../schemas/financial-documents.schema.js";

function resolveTenantId(req: Request): string {
  return req.auth?.tenantId || "default-clinic";
}

// ─── Invoices ─────────────────────────────────────────────────────────────────

export async function listInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const list = await financialDocumentsService.listInvoices(tenantId);
    res.status(200).json(list);
  } catch (err) {
    next(err);
  }
}

export async function createInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = invoiceCreateSchema.parse(req.body);
    const created = await financialDocumentsService.createInvoice(tenantId, body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = invoiceUpdateSchema.parse(req.body);
    const updated = await financialDocumentsService.updateInvoice(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await financialDocumentsService.deleteInvoice(tenantId, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

// ─── Quotations ───────────────────────────────────────────────────────────────

export async function listQuotations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const list = await financialDocumentsService.listQuotations(tenantId);
    res.status(200).json(list);
  } catch (err) {
    next(err);
  }
}

export async function createQuotation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = quotationCreateSchema.parse(req.body);
    const created = await financialDocumentsService.createQuotation(tenantId, body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateQuotation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = quotationUpdateSchema.parse(req.body);
    const updated = await financialDocumentsService.updateQuotation(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteQuotation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await financialDocumentsService.deleteQuotation(tenantId, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

// ─── Purchase Orders ──────────────────────────────────────────────────────────

export async function listPurchaseOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const list = await financialDocumentsService.listPurchaseOrders(tenantId);
    res.status(200).json(list);
  } catch (err) {
    next(err);
  }
}

export async function createPurchaseOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = purchaseOrderCreateSchema.parse(req.body);
    const created = await financialDocumentsService.createPurchaseOrder(tenantId, body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updatePurchaseOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = purchaseOrderUpdateSchema.parse(req.body);
    const updated = await financialDocumentsService.updatePurchaseOrder(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deletePurchaseOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await financialDocumentsService.deletePurchaseOrder(tenantId, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
