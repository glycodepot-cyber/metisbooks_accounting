import type { Request, Response, NextFunction } from "express";
import { aiService } from "../services/ai.service.js";
import { aiChatSchema, aiTriageSchema, aiDraftSchema, aiParseInvoiceSchema } from "../schemas/ai.schema.js";

export async function chat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = aiChatSchema.parse(req.body);
    const tenantId = req.auth?.organizationId || req.auth?.tenantId || "default-clinic";
    const result = await aiService.processChatMessage(input, tenantId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function triage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = aiTriageSchema.parse(req.body);
    const result = await aiService.triageSymptoms(input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function draftMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = aiDraftSchema.parse(req.body);
    const result = await aiService.draftMessage(input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function parseInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = aiParseInvoiceSchema.parse(req.body);
    const result = await aiService.parseInvoiceDescription(input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getStatus(_req: Request, res: Response): Promise<void> {
  res.status(200).json({
    status: "online",
    service: "Metis Dental AI CRM Layer",
    version: "2.4.0",
    engine: "Metis Cognitive Dental Engine + GHL Tools",
    capabilities: [
      "Natural language CRM contact creation",
      "Dental procedure & pricing knowledge retrieval",
      "Smart clinical emergency triage grading",
      "Automated patient SMS/Email drafter",
      "Appointment intent detection & slot reservation",
      "Location-aware HighLevel context binding",
    ],
    supportedModes: ["copilot", "patient", "triage"],
  });
}
