import { apiKeyService } from "./api-key.service.js";
import { votelClient, VotelAgent, OutboundCallParams, SendSmsParams, SendEmailParams } from "../integrations/votel/votel.client.js";
import pino from "pino";
import { env } from "../config/env.js";

const logger = pino({ name: "votel-feature-service", level: env.LOG_LEVEL });

export const votelService = {
  // ─── 0. Contacts & Leads ───────────────────────────────────────────────────────
  async listContacts(tenantId: string, params?: { updatedAfter?: string; limit?: number; page?: number }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId }, "Fetching Votel contacts/leads");
    return votelClient.listContacts(apiKey, params);
  },

  // ─── 1. AI Agents ─────────────────────────────────────────────────────────────

  async listAgents(tenantId: string): Promise<VotelAgent[]> {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId }, "Fetching Votel AI agents");
    return votelClient.listAgents(apiKey);
  },

  async getAgent(tenantId: string, agentId: string): Promise<VotelAgent> {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, agentId }, "Fetching Votel AI agent details");
    return votelClient.getAgent(apiKey, agentId);
  },

  async toggleAgent(tenantId: string, agentId: string, enabled: boolean): Promise<VotelAgent> {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, agentId, enabled }, "Toggling Votel AI agent status");
    return votelClient.toggleAgent(apiKey, agentId, enabled);
  },

  // ─── 2. AI Calling ────────────────────────────────────────────────────────────

  async initiateOutboundCall(tenantId: string, params: OutboundCallParams) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, contact: params.contact, phone: params.phoneNumber }, "Initiating AI outbound call via Votel");
    return votelClient.initiateOutboundCall(apiKey, params);
  },

  async getCallStatus(tenantId: string, callId: string) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, callId }, "Checking Votel call status");
    return votelClient.getCallStatus(apiKey, callId);
  },

  async searchCalls(tenantId: string, params: { contact?: string; limit?: number }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, contact: params.contact }, "Searching Votel call logs");
    return votelClient.searchCalls(apiKey, params);
  },

  async getCallTranscript(tenantId: string, callId: string, page = 1) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, callId, page }, "Fetching Votel call transcript");
    return votelClient.getCallTranscript(apiKey, callId, page);
  },

  // ─── 3. Appointments & Scheduling ─────────────────────────────────────────────

  async listBookables(tenantId: string) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId }, "Fetching Votel bookable calendars/services");
    return votelClient.listBookables(apiKey);
  },

  async getBookingContext(tenantId: string) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId }, "Fetching Votel booking context & timezone");
    return votelClient.getBookingContext(apiKey);
  },

  async listBookings(tenantId: string, params: { start: string; end: string }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, start: params.start, end: params.end }, "Listing Votel bookings");
    return votelClient.listBookings(apiKey, params);
  },

  async createBooking(tenantId: string, params: {
    bookingConfigId: string;
    startsAt: string;
    endsAt: string;
    durationMinutes: number;
    leadId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    timezone?: string;
  }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, bookingConfigId: params.bookingConfigId, startsAt: params.startsAt }, "Creating Votel booking");
    return votelClient.createBooking(apiKey, params);
  },

  // ─── 4. Conversations & Messaging ─────────────────────────────────────────────

  async listConversations(tenantId: string, params: { contactId?: string; search?: string; limit?: number }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, contactId: params.contactId }, "Fetching Votel conversations");
    return votelClient.listConversations(apiKey, params);
  },

  async getContactActivity(tenantId: string, contactId: string, limit = 20) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, contactId }, "Fetching Votel contact activity timeline");
    return votelClient.getContactActivity(apiKey, contactId, limit);
  },

  async sendSms(tenantId: string, params: SendSmsParams) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, to: params.to }, "Sending SMS via Votel");
    return votelClient.sendSms(apiKey, params);
  },

  async sendEmail(tenantId: string, params: SendEmailParams) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, to: params.to, subject: params.subject }, "Sending email via Votel");
    return votelClient.sendEmail(apiKey, params);
  },

  // ─── 5. Workflow Automation ───────────────────────────────────────────────────

  async getWorkflowStatus(tenantId: string, agentId: string, workflowId?: string) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, agentId, workflowId }, "Fetching Votel agent workflow status");
    return votelClient.getWorkflowStatus(apiKey, agentId, workflowId);
  },

  async triggerWorkflow(tenantId: string, params: {
    agentId: string;
    workflowId: string;
    message?: string;
    triggerPayload?: Record<string, any>;
  }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, agentId: params.agentId, workflowId: params.workflowId }, "Triggering Votel agent workflow execution");
    return votelClient.triggerWorkflow(apiKey, params);
  },

  async activateWorkflow(tenantId: string, params: {
    agentId: string;
    workflowId: string;
    action: "activate" | "deactivate";
  }) {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    logger.info({ tenantId, agentId: params.agentId, workflowId: params.workflowId, action: params.action }, "Toggling Votel workflow activation");
    return votelClient.activateWorkflow(apiKey, params);
  },
};

