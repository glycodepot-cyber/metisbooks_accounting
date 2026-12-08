import { Request, Response, NextFunction } from "express";
import { votelService } from "../services/votel.service.js";

export const votelFeaturesController = {
  // ─── Contacts & Leads ─────────────────────────────────────────────────────────

  async listContacts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      const page = req.query.page ? Number(req.query.page) : 1;
      const contacts = await votelService.listContacts(tenantId, { limit, page });
      res.json(contacts);
    } catch (err) {
      next(err);
    }
  },

  // ─── AI Agents ────────────────────────────────────────────────────────────────

  async listAgents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const agents = await votelService.listAgents(tenantId);
      res.json(agents);
    } catch (err) {
      next(err);
    }
  },

  async getAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { agentId } = req.params;
      const agent = await votelService.getAgent(tenantId, agentId as string);
      res.json(agent);
    } catch (err) {
      next(err);
    }
  },

  async toggleAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { agentId } = req.params;
      const { enabled } = req.body;
      const result = await votelService.toggleAgent(tenantId, agentId as string, Boolean(enabled));
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  // ─── AI Calling ───────────────────────────────────────────────────────────────

  async initiateCall(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.initiateOutboundCall(tenantId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getCallStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { callId } = req.params;
      const result = await votelService.getCallStatus(tenantId, callId as string);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async searchCalls(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const contact = typeof req.query.contact === "string" ? req.query.contact : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const result = await votelService.searchCalls(tenantId, { contact, limit });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getCallTranscript(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { callId } = req.params;
      const page = req.query.page ? Number(req.query.page) : 1;
      const result = await votelService.getCallTranscript(tenantId, callId as string, page);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  // ─── Appointments & Scheduling ────────────────────────────────────────────────

  async listBookables(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.listBookables(tenantId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getBookingContext(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.getBookingContext(tenantId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async listBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const start = req.query.start ? String(req.query.start) : new Date().toISOString();
      const end = req.query.end
        ? String(req.query.end)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const result = await votelService.listBookings(tenantId, { start, end });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async createBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.createBooking(tenantId, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  // ─── Conversations & Messaging ────────────────────────────────────────────────

  async listConversations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const contactId = typeof req.query.contactId === "string" ? req.query.contactId : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const result = await votelService.listConversations(tenantId, { contactId, search, limit });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getContactActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { contactId } = req.params;
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const result = await votelService.getContactActivity(tenantId, contactId as string, limit);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async sendSms(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.sendSms(tenantId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async sendEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.sendEmail(tenantId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  // ─── Workflow Automation ──────────────────────────────────────────────────────

  async getWorkflowStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const { agentId } = req.params;
      const workflowId = typeof req.query.workflowId === "string" ? req.query.workflowId : undefined;
      const result = await votelService.getWorkflowStatus(tenantId, agentId as string, workflowId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async triggerWorkflow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.triggerWorkflow(tenantId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async activateWorkflow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.auth!.tenantId;
      const result = await votelService.activateWorkflow(tenantId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};

