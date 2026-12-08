import type { Request, Response, NextFunction } from "express";
import { verifySessionToken } from "../security/session-token.js";
import { AppError } from "./error.middleware.js";
import { env } from "../config/env.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        tenantId: string;
        userId?: string;
        organizationId?: string;
      };
    }
  }
}

// Default fallback test installation — matches connected clinic
const DEV_TENANT_ID = "default-clinic";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const raw = req.headers["authorization"];
  const token = raw?.replace(/^Bearer\s+/i, "");

  if (!token) {
    next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    return;
  }

  const devBypassAllowed =
    env.NODE_ENV !== "production" || env.ALLOW_DEV_AUTH === "true";

  if (devBypassAllowed && (token === "test" || token.startsWith("votel_sess_"))) {
    req.auth = { tenantId: DEV_TENANT_ID };
    next();
    return;
  }

  try {
    req.auth = verifySessionToken(token);
    next();
  } catch {
    next(new AppError(401, "Invalid or expired session token", "UNAUTHORIZED"));
  }
}
