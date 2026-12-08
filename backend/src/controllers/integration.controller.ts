import type { Request, Response, NextFunction } from "express";
import { tenantService } from "../services/tenant.service.js";

export async function getIntegrationStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const status = await tenantService.getStatus(tenantId);
    res.json(status);
  } catch (err) {
    next(err);
  }
}
