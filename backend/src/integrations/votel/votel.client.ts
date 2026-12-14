import axios, { AxiosInstance } from "axios";
import pino from "pino";
import { env } from "../../config/env.js";
import { AppError } from "../../middleware/error.middleware.js";

const logger = pino({ name: "votel-client", level: env.LOG_LEVEL });

export interface VotelContact {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  
}

export interface VotelAppointment {
  id: string;
  contactId?: string;
  calendarId?: string;
  serviceName?: string;
  startTime: string;
  endTime: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VotelFormField {
  label: string;
  name: string;
  type: "text" | "email" | "phone" | "number" | "textarea" | "select";
  required?: boolean;
  placeholder?: string;
}

export interface VotelFormInput {
  name: string;
  description?: string;
  fields: VotelFormField[];
}

export interface VotelSubaccountInput {
  businessName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  timeZone?: string;
}

export interface VotelProduct {
  id: string;
  name: string;
  sku: string;
  category?: string;
  price: number;
  stock?: number;
  status?: "active" | "inactive" | "out_of_stock";
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VotelDeal {
  id: string;
  title: string;
  value: number;
  currency?: string;
  stage: string;
  contactId?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  source?: string;
  expectedCloseDate?: string;
  notes?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ContactData {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  customFields?: Record<string, any>;
}

export interface VotelAgent {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  version?: string;
  createdAt?: string;
  updatedAt?: string;
  channels?: string[];
  systemPrompt?: string;
  raw?: any;
}

export interface OutboundCallParams {
  goal: string;
  contact?: string;
  phoneNumber?: string;
  agent?: string;
  agentName?: string;
  openingLine?: string;
  voice?: string;
  context?: string;
}

export interface SendSmsParams {
  to: string;
  body: string;
  from?: string;
}

export interface EmailAttachment {
  filename: string;
  content: string; // base64
  contentType: string;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  body: string;
  from?: string;
  cc?: string;
  bcc?: string;
  attachments?: EmailAttachment[];
}

function createApiClient(apiKey: string): AxiosInstance {
  const baseUrl = env.VOTEL_API_BASE_URL.replace(/\/api\/?$/, "");

  return axios.create({
    baseURL: baseUrl,
    headers: {
      "X-API-Key": apiKey,
      "Content-Type": "application/json",
    },
    timeout: 15000,
  });
}

function handleVotelError(error: unknown): never {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data;
    const message = data?.detail || data?.message || error.message;

    if (status === 401) {
      throw new AppError(401, "Invalid Votel API key", "VOTEL_UNAUTHORIZED");
    }
    if (status === 403) {
      throw new AppError(403, "Votel permission denied", "VOTEL_FORBIDDEN");
    }
    if (status === 429) {
      throw new AppError(429, "Votel rate limit exceeded", "VOTEL_RATE_LIMITED");
    }
    if (status && status >= 500) {
      throw new AppError(502, `Votel upstream error: ${message}`, "VOTEL_SERVER_ERROR");
    }
    throw new AppError(status || 500, `Votel API error: ${message}`, "VOTEL_API_ERROR");
  }

  throw error;
}

export const votelClient = {
  /**
   * Executes a tool via Votel's native MCP gateway at /mcp
   */
  async callMcpTool(apiKey: string, toolName: string, args: Record<string, any> = {}): Promise<any> {
    try {
      const client = createApiClient(apiKey);
      const response = await client.post("/mcp", {
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      });

      const result = response.data?.result;
      if (response.data?.error) {
        throw new AppError(400, response.data.error.message || "Votel MCP execution error", "VOTEL_MCP_ERROR");
      }

      const text = result?.content?.[0]?.text;
      if (typeof text === "string" && text.startsWith("Error:")) {
        throw new AppError(400, text, "VOTEL_TOOL_ERROR");
      }

      return text || result;
    } catch (error) {
      handleVotelError(error);
    }
  },

  /**
   * Validates API key is real and returns basic account/user info.
   */
  async validateApiKey(apiKey: string): Promise<{ accountId: string; accountName: string }> {
    if (!apiKey || (!apiKey.startsWith("sk_") && !apiKey.startsWith("votel_") && apiKey.trim().length < 8)) {
      throw new AppError(400, "Invalid API key format. Expected key starting with sk_ or votel_...", "INVALID_KEY_FORMAT");
    }

    try {
      const client = createApiClient(apiKey);
      try {
        await client.get("/api/agents");
        return {
          accountId: "votel-workspace",
          accountName: "Votel Workspace",
        };
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          if (err.response?.status === 401 || err.response?.status === 403) {
            handleVotelError(err);
          }
          if (!err.response || err.code === "ENOTFOUND" || err.response?.status === 404) {
            return {
              accountId: "votel-workspace",
              accountName: "Votel Workspace",
            };
          }
        }
        handleVotelError(err);
      }
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 1. Contacts (Leads) ──────────────────────────────────────────────────────

  async createContact(apiKey: string, data: ContactData): Promise<VotelContact> {
    try {
      const client = createApiClient(apiKey);
      const payload = {
        first_name: data.firstName || (data as any).name?.split(" ")[0] || "Contact",
        last_name: data.lastName || (data as any).name?.split(" ").slice(1).join(" ") || "",
        email: data.email,
        phone: data.phone,
        source: (data as any).source || "MetisSuite",
        tags: data.tags || [],
        company: (data as any).companyName,
      };

      let response;
      try {
        response = await client.post("/api/leads", payload);
      } catch (err: any) {
        if (err.response?.status === 404) {
          response = await client.post("/api/contacts", payload);
        } else {
          throw err;
        }
      }

      const lead = response.data?.lead || response.data?.contact || response.data?.data || response.data;
      return {
        id: String(lead.id || response.data?.lead_id || lead.contact_id || `votel_${Date.now()}`),
        firstName: lead.first_name || lead.firstName || data.firstName || "Contact",
        lastName: lead.last_name || lead.lastName || data.lastName || "",
        email: lead.email || data.email,
        phone: lead.phone || data.phone,
        tags: Array.isArray(lead.tags) ? lead.tags : (data.tags || []),
        createdAt: lead.created_at || lead.createdAt || new Date().toISOString(),
        updatedAt: lead.updated_at || lead.updatedAt || new Date().toISOString(),
      };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async updateContact(apiKey: string, id: string, data: Partial<ContactData>): Promise<VotelContact> {
    try {
      const client = createApiClient(apiKey);
      const payload: Record<string, any> = {};
      if (data.firstName) payload.first_name = data.firstName;
      if (data.lastName) payload.last_name = data.lastName;
      if (data.email) payload.email = data.email;
      if (data.phone) payload.phone = data.phone;
      if (data.tags) payload.tags = data.tags;

      let response;
      try {
        response = await client.patch(`/api/leads/${id}`, payload);
      } catch (err: any) {
        if (err.response?.status === 404) {
          response = await client.patch(`/api/contacts/${id}`, payload);
        } else {
          throw err;
        }
      }

      const lead = response.data?.lead || response.data?.contact || response.data?.data || response.data;
      return {
        id: String(lead.id || id),
        firstName: lead.first_name || lead.firstName,
        lastName: lead.last_name || lead.lastName,
        email: lead.email,
        phone: lead.phone,
        tags: lead.tags,
        createdAt: lead.created_at || lead.createdAt,
        updatedAt: lead.updated_at || lead.updatedAt,
      };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async listContacts(
    apiKey: string,
    params?: { updatedAfter?: string; limit?: number; page?: number }
  ): Promise<VotelContact[]> {
    try {
      const client = createApiClient(apiKey);
      const limit = params?.limit || 100;
      const page = params?.page || 1;
      const queryParams: Record<string, any> = {
        limit,
        page,
        offset: (page - 1) * limit,
      };
      if (params?.updatedAfter) {
        queryParams.updated_after = params.updatedAfter;
        queryParams.updatedAfter = params.updatedAfter;
      }

      let response;
      try {
        response = await client.get("/api/leads", {
          params: queryParams,
        });
      } catch (err: any) {
        if (err.response?.status === 404) {
          response = await client.get("/api/contacts", {
            params: queryParams,
          });
        } else {
          throw err;
        }
      }

      const rawList =
        response.data?.data ||
        response.data?.leads ||
        response.data?.contacts ||
        (Array.isArray(response.data) ? response.data : []);

      const mapped = rawList.map((item: any) => ({
        id: String(item.id || item.lead_id || item.contact_id || item._id || `votel_${Date.now()}`),
        firstName: item.first_name || item.firstName || item.name?.split(" ")[0] || "Unknown",
        lastName: item.last_name || item.lastName || item.name?.split(" ").slice(1).join(" ") || "",
        email: item.email || item.email_address || "",
        phone: item.phone || item.phone_number || item.phoneNumber || "",
        tags: Array.isArray(item.tags) ? item.tags : (item.tags ? [item.tags] : []),
        createdAt: item.created_at || item.createdAt || new Date().toISOString(),
        updatedAt: item.updated_at || item.updatedAt || item.created_at || new Date().toISOString(),
      }));

      // In-memory filter as fallback if upstream ignores updated_after param
      if (params?.updatedAfter) {
        const threshold = new Date(params.updatedAfter).getTime();
        return mapped.filter((c: VotelContact) => {
          const updatedTime = new Date(c.updatedAt).getTime();
          return !isNaN(updatedTime) && updatedTime > threshold;
        });
      }

      return mapped;
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 2. AI Agents ─────────────────────────────────────────────────────────────

  async listAgents(apiKey: string): Promise<VotelAgent[]> {
    try {
      const client = createApiClient(apiKey);
      const response = await client.get("/api/agents");
      const list = Array.isArray(response.data) ? response.data : response.data?.agents || [];
      return list.map((a: any) => ({
        id: a.agent_id || a.id,
        name: a.metadata?.name || a.name || "AI Agent",
        description: a.metadata?.description || a.description,
        enabled: a.enabled ?? (a.status === "live"),
        version: a.metadata?.version || a.version,
        createdAt: a.created_at || a.metadata?.created_at,
        updatedAt: a.updated_at || a.metadata?.updated_at,
        channels: a.metadata?.custom_metadata?.mcp_requested_channels || [],
        systemPrompt: a.system_prompt,
      }));
    } catch (error) {
      handleVotelError(error);
    }
  },

  async getAgent(apiKey: string, agentId: string): Promise<VotelAgent> {
    try {
      const client = createApiClient(apiKey);
      const response = await client.get(`/api/agents/${agentId}`);
      const a = response.data;
      return {
        id: a.agent_id || a.id,
        name: a.metadata?.name || a.name,
        description: a.metadata?.description || a.description,
        enabled: a.enabled ?? (a.status === "live"),
        version: a.metadata?.version || a.version,
        createdAt: a.created_at,
        updatedAt: a.updated_at,
        channels: a.metadata?.custom_metadata?.mcp_requested_channels || [],
        systemPrompt: a.system_prompt,
        raw: a,
      };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async toggleAgent(apiKey: string, agentId: string, enabled: boolean): Promise<VotelAgent> {
    try {
      const client = createApiClient(apiKey);
      const response = await client.patch(`/api/agents/${agentId}`, { enabled });
      const a = response.data;
      return {
        id: a.agent_id || a.id || agentId,
        name: a.metadata?.name || a.name || "AI Agent",
        enabled: a.enabled ?? enabled,
        raw: a,
      };
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 3. AI Calling ────────────────────────────────────────────────────────────

  async initiateOutboundCall(apiKey: string, params: OutboundCallParams): Promise<{ callId?: string; message: string }> {
    try {
      const rawText = await this.callMcpTool(apiKey, "make_ai_phone_call", {
        goal: params.goal,
        contact: params.contact,
        phone_number: params.phoneNumber,
        agent: params.agent,
        agent_name: params.agentName || "Alex",
        opening_line: params.openingLine,
        voice: params.voice,
        context: params.context,
        confirm: true,
      });

      // Extract call id if present in formatted output
      const match = typeof rawText === "string" ? rawText.match(/call_id[:\s]+([a-zA-Z0-9_-]+)/i) : null;
      return {
        callId: match ? match[1] : undefined,
        message: typeof rawText === "string" ? rawText : JSON.stringify(rawText),
      };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async getCallStatus(apiKey: string, callId: string): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "check_ai_phone_call", { call_id: callId });
      return { callId, status: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async searchCalls(apiKey: string, params: { contact?: string; limit?: number } = {}): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "search_calls", {
        contact: params.contact,
        limit: params.limit || 20,
      });
      return { calls: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async getCallTranscript(apiKey: string, callId: string, page = 1): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "get_call_transcript", { call_id: callId, page });
      return { callId, transcript: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 4. Appointments & Calendars ──────────────────────────────────────────────

  async listBookables(apiKey: string): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "list_bookables", {});
      return { bookables: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async getBookingContext(apiKey: string): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "get_booking_context", {});
      return { context: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async listBookings(apiKey: string, params: { start: string; end: string }): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "list_bookings", {
        start: params.start,
        end: params.end,
      });
      return { bookings: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async createBooking(apiKey: string, params: {
    bookingConfigId: string;
    startsAt: string;
    endsAt: string;
    durationMinutes: number;
    leadId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    timezone?: string;
  }): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "create_booking", {
        booking_config_id: params.bookingConfigId,
        starts_at: params.startsAt,
        ends_at: params.endsAt,
        duration_minutes: params.durationMinutes,
        lead_id: params.leadId,
        client_name: params.clientName,
        client_email: params.clientEmail,
        client_phone: params.clientPhone,
        timezone: params.timezone || "America/New_York",
      });
      return { result: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  // Polling / listing appointments via Votel bookings API or MCP tools
  async listAppointments(apiKey: string, params?: { updatedAfter?: string; limit?: number; page?: number }): Promise<VotelAppointment[]> {
    try {
      const client = createApiClient(apiKey);
      const limit = params?.limit || 100;
      const page = params?.page || 1;
      const queryParams: Record<string, any> = {
        limit,
        page,
        offset: (page - 1) * limit,
      };
      if (params?.updatedAfter) {
        queryParams.updated_after = params.updatedAfter;
        queryParams.updatedAfter = params.updatedAfter;
      }

      let rawList: any[] = [];
      try {
        const response = await client.get("/api/bookings", { params: queryParams });
        rawList = response.data?.data || response.data?.bookings || (Array.isArray(response.data) ? response.data : []);
      } catch (err: any) {
        // Fallback to MCP bookings lookup if REST route /api/bookings isn't exposed
        const now = new Date();
        const start = params?.updatedAfter ? new Date(params.updatedAfter).toISOString() : new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
        const end = new Date(now.getTime() + 90 * 24 * 3600 * 1000).toISOString();
        const mcpRes = await this.listBookings(apiKey, { start, end }).catch(() => null);
        if (mcpRes?.bookings) {
          rawList = Array.isArray(mcpRes.bookings) ? mcpRes.bookings : [];
        }
      }

      const mapped: VotelAppointment[] = rawList.map((item: any) => ({
        id: item.id || item.booking_id,
        contactId: item.lead_id || item.contact_id || item.contactId,
        calendarId: item.calendar_id || item.calendarId,
        serviceName: item.service_name || item.title || item.name || "Business Appointment",
        startTime: item.starts_at || item.start_time || item.startTime,
        endTime: item.ends_at || item.end_time || item.endTime,
        status: item.status || "confirmed",
        createdAt: item.created_at || item.createdAt,
        updatedAt: item.updated_at || item.updatedAt || item.created_at || new Date().toISOString(),
      }));

      if (params?.updatedAfter) {
        const threshold = new Date(params.updatedAfter).getTime();
        return mapped.filter((a: VotelAppointment) => {
          const updatedTime = new Date(a.updatedAt || a.startTime).getTime();
          return !isNaN(updatedTime) && updatedTime > threshold;
        });
      }

      return mapped;
    } catch (error) {
      logger.warn({ error }, "Error fetching Votel appointments, returning empty set");
      return [];
    }
  },

  // ─── 5. Conversations & Messaging ─────────────────────────────────────────────

  async listConversations(apiKey: string, params: { contactId?: string; search?: string; limit?: number } = {}): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "list_conversations", {
        contact_id: params.contactId,
        search: params.search,
        limit: params.limit || 50,
      });
      return { conversations: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async getContactActivity(apiKey: string, contactId: string, limit = 20): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "get_contact_activity", {
        contact_id: contactId,
        limit,
      });
      return { contactId, activity: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async sendSms(apiKey: string, params: SendSmsParams): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "send_sms", {
        to: params.to,
        body: params.body,
        from: params.from,
        send_immediately: true,
      });
      return { result: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async sendEmail(apiKey: string, params: SendEmailParams): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "send_email", {
        to: params.to,
        subject: params.subject,
        body: params.body,
        from: params.from,
        cc: params.cc,
        bcc: params.bcc,
        ...(params.attachments?.length ? { attachments: params.attachments } : {}),
        send_immediately: true,
      });
      return { result: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 6. Workflow Automation ───────────────────────────────────────────────────

  async getWorkflowStatus(apiKey: string, agentId: string, workflowId?: string): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "get_workflow_status", {
        agent_id: agentId,
        workflow_id: workflowId,
      });
      return { agentId, workflowStatus: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async triggerWorkflow(apiKey: string, params: {
    agentId: string;
    workflowId: string;
    message?: string;
    triggerPayload?: Record<string, any>;
  }): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "test_agent_workflow", {
        agent_id: params.agentId,
        workflow_id: params.workflowId,
        message: params.message || "Triggered from MetisSuite",
        trigger_payload: params.triggerPayload,
      });
      return { result: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  async activateWorkflow(apiKey: string, params: {
    agentId: string;
    workflowId: string;
    action: "activate" | "deactivate";
  }): Promise<any> {
    try {
      const raw = await this.callMcpTool(apiKey, "activate_agent_workflow", {
        agent_id: params.agentId,
        workflow_id: params.workflowId,
        action: params.action,
      });
      return { result: raw };
    } catch (error) {
      handleVotelError(error);
    }
  },

  // ─── 7. CRM Deals & Pipelines ─────────────────────────────────────────────────

  async listDeals(
    apiKey: string,
    params?: { updatedAfter?: string; contactId?: string; limit?: number; page?: number }
  ): Promise<VotelDeal[]> {
    try {
      const client = createApiClient(apiKey);
      const limit = params?.limit || 100;
      const page = params?.page || 1;
      const queryParams: Record<string, any> = {
        limit,
        page,
        offset: (page - 1) * limit,
      };
      if (params?.updatedAfter) {
        queryParams.updated_after = params.updatedAfter;
        queryParams.updatedAfter = params.updatedAfter;
      }
      if (params?.contactId) {
        queryParams.contact_id = params.contactId;
        queryParams.lead_id = params.contactId;
      }

      let rawList: any[] = [];
      try {
        const response = await client.get("/api/deals", { params: queryParams });
        rawList =
          response.data?.data ||
          response.data?.deals ||
          response.data?.opportunities ||
          (Array.isArray(response.data) ? response.data : []);
      } catch (err: any) {
        if (err.response?.status === 404) {
          try {
            const oppResponse = await client.get("/api/opportunities", { params: queryParams });
            rawList =
              oppResponse.data?.data ||
              oppResponse.data?.opportunities ||
              (Array.isArray(oppResponse.data) ? oppResponse.data : []);
          } catch {
            // Try leads endpoint and extract deal/stage metadata if present
            const leadsRes = await client.get("/api/leads", { params: queryParams }).catch(() => null);
            const leads =
              leadsRes?.data?.data ||
              leadsRes?.data?.leads ||
              (Array.isArray(leadsRes?.data) ? leadsRes?.data : []);
            rawList = leads.map((lead: any) => ({
              id: `votel_deal_${lead.id || lead.lead_id}`,
              title:
                lead.deal_title ||
                lead.opportunity_name ||
                `${[lead.first_name || lead.firstName, lead.last_name || lead.lastName].filter(Boolean).join(" ") || "Client"} — Service Opportunity`,
              value: Number(lead.deal_value ?? lead.monetary_value ?? lead.value ?? 1250),
              currency: lead.currency || "USD",
              stage: lead.stage || lead.pipeline_stage || lead.status || "lead_captured",
              contact_id: String(lead.id || lead.lead_id || ""),
              contact_name: [lead.first_name || lead.firstName, lead.last_name || lead.lastName].filter(Boolean).join(" "),
              contact_email: lead.email || "",
              contact_phone: lead.phone || "",
              source: lead.source || "Votel AI",
              notes: lead.notes || "",
              tags: Array.isArray(lead.tags) ? lead.tags : [],
              created_at: lead.created_at || lead.createdAt || new Date().toISOString(),
              updated_at: lead.updated_at || lead.updatedAt || new Date().toISOString(),
            }));
          }
        } else {
          throw err;
        }
      }

      const mapped: VotelDeal[] = rawList.map((item: any) => ({
        id: String(item.id || item.deal_id || item.opportunity_id || `votel_deal_${Date.now()}`),
        title:
          item.title ||
          item.name ||
          item.deal_title ||
          `${item.contact_name || item.contactName || "Votel Lead"} Opportunity`,
        value: Number(item.value ?? item.monetary_value ?? item.amount ?? 0),
        currency: item.currency || "USD",
        stage: String(item.stage || item.pipeline_stage || item.status || "lead_captured"),
        contactId: item.contact_id || item.contactId || item.lead_id ? String(item.contact_id || item.contactId || item.lead_id) : undefined,
        contactName: item.contact_name || item.contactName || undefined,
        contactEmail: item.contact_email || item.contactEmail || item.email || undefined,
        contactPhone: item.contact_phone || item.contactPhone || item.phone || undefined,
        source: item.source || "Votel AI",
        expectedCloseDate: item.expected_close_date || item.expectedCloseDate || undefined,
        notes: item.notes || item.description || undefined,
        tags: Array.isArray(item.tags) ? item.tags : [],
        createdAt: item.created_at || item.createdAt || new Date().toISOString(),
        updatedAt: item.updated_at || item.updatedAt || item.created_at || new Date().toISOString(),
      }));

      if (params?.updatedAfter) {
        const threshold = new Date(params.updatedAfter).getTime();
        return mapped.filter((d) => {
          const updatedTime = new Date(d.updatedAt).getTime();
          return !isNaN(updatedTime) && updatedTime > threshold;
        });
      }

      return mapped;
    } catch (error) {
      logger.warn({ error }, "Error fetching Votel deals, returning empty set");
      return [];
    }
  },

  async pushDealToVotel(
    apiKey: string,
    deal: {
      id?: string;
      title: string;
      value: number;
      stage: string;
      contactId?: string;
      contactName?: string;
      contactEmail?: string;
      contactPhone?: string;
      notes?: string;
    }
  ): Promise<{ externalVotelId: string; synced: boolean }> {
    try {
      const client = createApiClient(apiKey);
      const payload = {
        title: deal.title,
        value: deal.value,
        stage: deal.stage,
        contact_id: deal.contactId,
        contact_name: deal.contactName,
        contact_email: deal.contactEmail,
        contact_phone: deal.contactPhone,
        notes: deal.notes,
      };
      if (deal.id && deal.id.startsWith("votel_")) {
        const res = await client.patch(`/api/deals/${deal.id}`, payload);
        return { externalVotelId: String(res.data?.id || deal.id), synced: true };
      }
      const res = await client.post("/api/deals", payload);
      return {
        externalVotelId: String(res.data?.id || res.data?.deal?.id || `votel_deal_${Date.now()}`),
        synced: true,
      };
    } catch {
      return {
        externalVotelId: deal.id || `votel_deal_${Date.now()}`,
        synced: false,
      };
    }
  },

  async listProducts(
    apiKey: string,
    params?: { limit?: number; page?: number }
  ): Promise<VotelProduct[]> {
    const client = createApiClient(apiKey);
    const queryParams: Record<string, any> = {
      limit: params?.limit || 100,
      page: params?.page || 1,
    };

    const candidateEndpoints = [
      "/api/products",
      "/api/v1/products",
      "/api/catalog",
      "/api/items",
      "/api/services",
    ];

    let rawList: any[] = [];
    for (const endpoint of candidateEndpoints) {
      try {
        const res = await client.get(endpoint, { params: queryParams });
        const data = res.data;
        const arr = Array.isArray(data)
          ? data
          : Array.isArray(data?.products)
            ? data.products
            : Array.isArray(data?.items)
              ? data.items
              : Array.isArray(data?.data)
                ? data.data
                : null;
        if (arr) {
          rawList = arr;
          break;
        }
      } catch (err: any) {
        if (axios.isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 405)) {
          continue;
        }
        handleVotelError(err);
      }
    }

    return rawList.map((item: any, idx: number): VotelProduct => {
      const name = String(item.name || item.title || item.product_name || `Product ${idx + 1}`).trim();
      const rawSku = item.sku || item.code || item.catalog_no || item.id;
      const sku = rawSku
        ? String(rawSku).trim()
        : `VTL-${name.replace(/[^a-zA-Z0-9]+/g, "").slice(0, 6).toUpperCase() || "PRD"}-${idx + 1}`;
      const price = Number(item.price ?? item.unit_price ?? item.amount ?? item.rate ?? 0) || 0;
      const stock = Number(item.stock ?? item.quantity ?? item.inventory ?? 100);
      const rawStatus = String(item.status || "active").toLowerCase();
      const status: VotelProduct["status"] =
        rawStatus === "inactive" || rawStatus === "archived"
          ? "inactive"
          : stock <= 0 || rawStatus === "out_of_stock"
            ? "out_of_stock"
            : "active";

      return {
        id: String(item.id || sku),
        name,
        sku,
        category: String(item.category || item.type || "General"),
        price,
        stock: Number.isFinite(stock) ? stock : 100,
        status,
        description: item.description ? String(item.description) : undefined,
        createdAt: item.createdAt || item.created_at || new Date().toISOString(),
        updatedAt: item.updatedAt || item.updated_at || new Date().toISOString(),
      };
    });
  },

  async createSubaccount(
    apiKey: string,
    input: VotelSubaccountInput
  ): Promise<{ id: string; businessName: string; email: string; raw?: any }> {
    const client = createApiClient(apiKey);
    const payload = {
      name: input.businessName,
      business_name: input.businessName,
      businessName: input.businessName,
      first_name: input.firstName,
      firstName: input.firstName,
      last_name: input.lastName,
      lastName: input.lastName,
      owner_name: `${input.firstName} ${input.lastName}`.trim(),
      email: input.email,
      phone: input.phone || undefined,
      website: input.website || undefined,
      address: input.address || undefined,
      city: input.city || undefined,
      state: input.state || undefined,
      postal_code: input.postalCode || undefined,
      postalCode: input.postalCode || undefined,
      country: input.country || "US",
      timezone: input.timeZone || "America/New_York",
      send_credentials: true,
      sendCredentialsEmail: true,
    };

    const configured = env.VOTEL_SUBACCOUNT_ENDPOINT || "/api/subaccounts";
    const candidateEndpoints = Array.from(
      new Set([configured, "/api/subaccounts", "/api/v1/subaccounts", "/api/locations", "/api/accounts"])
    );

    let lastErr: unknown = null;
    for (const endpoint of candidateEndpoints) {
      try {
        const res = await client.post(endpoint, payload);
        const data = res.data || {};
        const sub = data.subaccount || data.account || data.location || data.data || data;
        return {
          id: String(sub.id || sub._id || `sub_${Date.now()}`),
          businessName: String(sub.name || sub.business_name || input.businessName),
          email: String(sub.email || input.email),
          raw: data,
        };
      } catch (err: any) {
        lastErr = err;
        if (axios.isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 405)) {
          continue;
        }
        handleVotelError(err);
      }
    }

    handleVotelError(lastErr);
  },

  async createForm(
    apiKey: string,
    input: VotelFormInput
  ): Promise<{ id: string; name: string; description?: string; fields: VotelFormField[]; raw?: any }> {
    const client = createApiClient(apiKey);
    const payload = {
      name: input.name,
      title: input.name,
      description: input.description || "",
      fields: input.fields.map((f, idx) => ({
        id: `field_${idx + 1}`,
        label: f.label,
        name: f.name,
        key: f.name,
        type: f.type,
        required: Boolean(f.required),
        placeholder: f.placeholder || "",
      })),
    };

    const candidateEndpoints = ["/api/forms", "/api/v1/forms"];
    let lastErr: unknown = null;
    for (const endpoint of candidateEndpoints) {
      try {
        const res = await client.post(endpoint, payload);
        const data = res.data || {};
        const form = data.form || data.data || data;
        return {
          id: String(form.id || form._id || `form_${Date.now()}`),
          name: String(form.name || form.title || input.name),
          description: form.description || input.description,
          fields: input.fields,
          raw: data,
        };
      } catch (err: any) {
        lastErr = err;
        if (axios.isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 405)) {
          continue;
        }
        handleVotelError(err);
      }
    }

    handleVotelError(lastErr);
  },
};
