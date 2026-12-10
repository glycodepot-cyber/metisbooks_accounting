import { Request, Response, NextFunction } from "express";
import { apiKeyService } from "../services/api-key.service.js";
import { verifySessionToken } from "../security/session-token.js";

export const apiKeyController = {
  async connect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tenantId, apiKey } = req.body;

      // If caller is authenticated (e.g. logged-in organization user),
      // bind the CRM installation to their authenticated tenantId/organizationId
      // and preserve their user/org claims in the session token.
      let authContext: { tenantId: string; userId?: string; organizationId?: string } | undefined;
      const rawAuth = req.headers["authorization"];
      const token = rawAuth?.replace(/^Bearer\s+/i, "");
      if (token) {
        try {
          authContext = verifySessionToken(token);
        } catch {
          // Ignore invalid/expired token on public connect endpoint and fall back to body tenantId
        }
      }

      const effectiveTenantId = authContext?.organizationId || authContext?.tenantId || tenantId;
      const result = await apiKeyService.connectClinic(effectiveTenantId, apiKey, authContext);
      res.json({
        success: true,
        sessionToken: result.sessionToken,
        tenantId: result.tenantId,
      });
    } catch (err) {
      next(err);
    }
  },

  async disconnect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      await apiKeyService.disconnectClinic(tenantId);
      res.json({ success: true, message: "Clinic disconnected successfully" });
    } catch (err) {
      next(err);
    }
  },

  async status(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      const status = await apiKeyService.getStatus(tenantId);
      res.json(status);
    } catch (err) {
      next(err);
    }
  },
};

