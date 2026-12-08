import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { chat, triage, draftMessage, parseInvoice, getStatus } from "../controllers/ai.controller.js";

export const aiRouter = Router();

aiRouter.get("/status", getStatus);
aiRouter.post("/chat", requireAuth, chat);
aiRouter.post("/triage", triage);
aiRouter.post("/draft-message", requireAuth, draftMessage);
aiRouter.post("/parse-invoice", parseInvoice);
