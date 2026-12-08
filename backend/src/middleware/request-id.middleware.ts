import { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const id = (req.headers["x-request-id"] as string) || randomUUID();
  (req as Request & { requestId: string }).requestId = id;
  res.setHeader("x-request-id", id);
  next();
}
