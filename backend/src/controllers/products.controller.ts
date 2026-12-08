import type { Request, Response, NextFunction } from "express";
import { productService } from "../services/product.service.js";
import {
  productBulkDeleteSchema,
  productBulkImportSchema,
  productCreateSchema,
  productUpdateSchema,
} from "../schemas/product.schema.js";

function resolveTenantId(req: Request): string {
  return req.auth?.tenantId || "default-clinic";
}

export async function listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const products = await productService.listProducts(tenantId);
    res.status(200).json(products);
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const product = await productService.getProductById(tenantId, String(req.params.id));
    res.status(200).json(product);
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = productCreateSchema.parse(req.body);
    const created = await productService.createProduct(tenantId, body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const body = productUpdateSchema.parse(req.body);
    const updated = await productService.updateProduct(tenantId, String(req.params.id), body);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await productService.deleteProduct(tenantId, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function bulkImportProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const payload = Array.isArray(req.body) ? { products: req.body } : req.body;
    const { products } = productBulkImportSchema.parse(payload);
    const result = await productService.bulkImportProducts(tenantId, products);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const { ids } = productBulkDeleteSchema.parse(req.body);
    const result = await productService.bulkDeleteProducts(tenantId, ids);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function syncProductsFromVotel(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = resolveTenantId(req);
    const result = await productService.syncProductsFromVotel(tenantId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
