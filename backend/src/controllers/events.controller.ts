import type { Request, Response, NextFunction } from "express";
import { eventsService } from "../services/events.service.js";
import { AppError } from "../middleware/error.middleware.js";

export async function listEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const status = typeof req.query["status"] === "string" ? req.query["status"] : undefined;
    const eventType = typeof req.query["eventType"] === "string" ? req.query["eventType"] : undefined;
    const limit = req.query["limit"] !== undefined ? Number(req.query["limit"]) : 25;
    const offset = req.query["offset"] !== undefined ? Number(req.query["offset"]) : 0;

    const result = await eventsService.listEvents({ tenantId, status, eventType, limit, offset });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const { id } = req.params;
    const event = await eventsService.getEventById(id as string, tenantId);
    if (!event) {
      next(new AppError(404, "Event not found", "NOT_FOUND"));
      return;
    }
    res.json(event);
  } catch (err) {
    next(err);
  }
}

export async function getMetrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantId = req.auth!.tenantId;
    const metrics = await eventsService.getMetrics(tenantId);
    res.json(metrics);
  } catch (err) {
    next(err);
  }
}
