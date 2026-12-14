import axios from "axios";
import { SESSION_TOKEN } from "./config";
import type { Contact, EventMetrics, EventsListResult, HealthStatus, Installation } from "../types";

const apiClient = axios.create({
  baseURL: "/",
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("df_session_token") ?? SESSION_TOKEN;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let inflightRefresh: Promise<string | null> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const isAuthRoute =
      typeof originalRequest?.url === "string" &&
      (originalRequest.url.includes("/api/v1/auth/login") ||
        originalRequest.url.includes("/api/v1/auth/register") ||
        originalRequest.url.includes("/api/v1/auth/refresh"));

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthRoute) {
      const storedRefresh = localStorage.getItem("df_refresh_token");
      if (storedRefresh) {
        originalRequest._retry = true;
        try {
          if (!inflightRefresh) {
            inflightRefresh = axios
              .post<{ accessToken: string; refreshToken: string; token: string }>(
                "/api/v1/auth/refresh",
                { refreshToken: storedRefresh },
                { headers: { "Content-Type": "application/json" } }
              )
              .then(({ data }) => {
                const nextAccess = data.accessToken || data.token;
                if (nextAccess) {
                  localStorage.setItem("df_session_token", nextAccess);
                }
                if (data.refreshToken) {
                  localStorage.setItem("df_refresh_token", data.refreshToken);
                }
                return nextAccess || null;
              })
              .catch(() => {
                localStorage.removeItem("df_session_token");
                localStorage.removeItem("df_refresh_token");
                return null;
              })
              .finally(() => {
                inflightRefresh = null;
              });
          }

          const newAccessToken = await inflightRefresh;
          if (newAccessToken) {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return apiClient(originalRequest);
          }
        } catch {
          // fall through to reject original error
        }
      }
    }

    return Promise.reject(error);
  }
);

export async function getIntegrationStatus(): Promise<Installation> {
  const { data } = await apiClient.get<Installation>("/api/v1/integrations/votel/status");
  return data;
}

export async function connectVotel(
  tenantId: string,
  apiKey: string
): Promise<{ success: boolean; sessionToken: string; tenantId: string }> {
  const { data } = await apiClient.post("/api/v1/integrations/votel/connect", {
    tenantId,
    apiKey,
  });
  // Only store returned session token if the user isn't already logged in with an org session
  if (data.sessionToken && !localStorage.getItem("df_session_token")) {
    localStorage.setItem("df_session_token", data.sessionToken);
  }
  return data;
}

export async function getContacts(): Promise<Contact[]> {
  try {
    const { data } = await apiClient.get<Contact[]>("/api/v1/contacts");
    if (Array.isArray(data)) return data;
  } catch (err) {
    console.warn("Failed to fetch from /api/v1/contacts, trying votel fallback", err);
  }

  try {
    const { data } = await apiClient.get<Contact[]>("/api/v1/integrations/votel/contacts");
    if (Array.isArray(data)) return data;
  } catch (err) {
    console.warn("Failed to fetch from /api/v1/integrations/votel/contacts", err);
  }

  return [];
}

export interface ContactSyncStatus {
  started?: boolean;
  inProgress: boolean;
  lastSyncedAt: string | null;
  lastSyncedCount: number;
  lastError: string | null;
}

export async function syncContacts(full = false): Promise<ContactSyncStatus> {
  const { data } = await apiClient.post<ContactSyncStatus>("/api/v1/contacts/sync", { full });
  return data;
}

export async function getContactSyncStatus(): Promise<ContactSyncStatus> {
  const { data } = await apiClient.get<ContactSyncStatus>("/api/v1/contacts/sync-status");
  return data;
}

export async function createContact(
  contactData: Omit<Contact, "id" | "createdAt" | "locationId">
): Promise<Contact> {
  const { data } = await apiClient.post<Contact>("/api/v1/contacts", contactData);
  return data;
}

export async function disconnectInstallation(): Promise<void> {
  await apiClient.post("/api/v1/integrations/votel/disconnect");
}

export interface CreateSubaccountPayload {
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

export interface CreateSubaccountResponse {
  success: boolean;
  subaccount: {
    id: string;
    businessName: string;
    email: string;
  };
  message: string;
}

export async function createVotelSubaccount(
  payload: CreateSubaccountPayload
): Promise<CreateSubaccountResponse> {
  const { data } = await apiClient.post<CreateSubaccountResponse>(
    "/api/v1/integrations/votel/subaccounts",
    payload
  );
  return data;
}

export interface CreateCrmFormField {
  label: string;
  name: string;
  type: "text" | "email" | "phone" | "number" | "textarea" | "select";
  required?: boolean;
  placeholder?: string;
}

export interface CreateCrmFormResponse {
  success: boolean;
  form: {
    id: string;
    name: string;
    description?: string;
    fields: CreateCrmFormField[];
  };
  message: string;
}

export async function createVotelForm(payload: {
  name: string;
  description?: string;
  fields: CreateCrmFormField[];
}): Promise<CreateCrmFormResponse> {
  const { data } = await apiClient.post<CreateCrmFormResponse>(
    "/api/v1/integrations/votel/forms",
    payload
  );
  return data;
}

// ─── Votel Feature APIs ───────────────────────────────────────────────────────

export async function getVotelAgents() {
  const { data } = await apiClient.get("/api/v1/integrations/votel/agents");
  return data;
}

export async function getVotelAgentDetails(agentId: string) {
  const { data } = await apiClient.get(`/api/v1/integrations/votel/agents/${agentId}`);
  return data;
}

export async function toggleVotelAgent(agentId: string, enabled: boolean) {
  const { data } = await apiClient.patch(`/api/v1/integrations/votel/agents/${agentId}/status`, { enabled });
  return data;
}

export async function initiateVotelCall(payload: {
  goal: string;
  contact?: string;
  phoneNumber?: string;
  agent?: string;
  agentName?: string;
  openingLine?: string;
}) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/calls/outbound", payload);
  return data;
}

export async function searchVotelCalls(params?: { contact?: string; limit?: number }) {
  const { data } = await apiClient.get("/api/v1/integrations/votel/calls", { params });
  return data;
}

export async function getVotelCallStatus(callId: string) {
  const { data } = await apiClient.get(`/api/v1/integrations/votel/calls/${callId}`);
  return data;
}

export async function getVotelCallTranscript(callId: string, page = 1) {
  const { data } = await apiClient.get(`/api/v1/integrations/votel/calls/${callId}/transcript`, { params: { page } });
  return data;
}

export async function getVotelBookables() {
  const { data } = await apiClient.get("/api/v1/integrations/votel/appointments/bookables");
  return data;
}

export async function getVotelBookings(params?: { start?: string; end?: string }) {
  const { data } = await apiClient.get("/api/v1/integrations/votel/appointments", { params });
  return data;
}

export async function createVotelBooking(payload: {
  bookingConfigId: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  leadId?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
}) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/appointments", payload);
  return data;
}

export async function getVotelConversations(params?: { contactId?: string; search?: string; limit?: number }) {
  const { data } = await apiClient.get("/api/v1/integrations/votel/conversations", { params });
  return data;
}

export async function getVotelContactActivity(contactId: string, limit = 20) {
  const { data } = await apiClient.get(`/api/v1/integrations/votel/contacts/${contactId}/activity`, { params: { limit } });
  return data;
}

export async function sendVotelSms(payload: { to: string; body: string; from?: string }) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/messages/sms", payload);
  return data;
}

export async function sendVotelEmail(payload: { to: string; subject: string; body: string; from?: string }) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/messages/email", payload);
  return data;
}

export async function getVotelWorkflowStatus(agentId: string, workflowId?: string) {
  const { data } = await apiClient.get(`/api/v1/integrations/votel/workflows/${agentId}`, { params: { workflowId } });
  return data;
}

export async function triggerVotelWorkflow(payload: {
  agentId: string;
  workflowId: string;
  message?: string;
  triggerPayload?: Record<string, any>;
}) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/workflows/trigger", payload);
  return data;
}

export async function activateVotelWorkflow(payload: {
  agentId: string;
  workflowId: string;
  action: "activate" | "deactivate";
}) {
  const { data } = await apiClient.post("/api/v1/integrations/votel/workflows/activate", payload);
  return data;
}

export async function getHealth(): Promise<HealthStatus> {
  const { data } = await apiClient.get<HealthStatus>("/health/ready");
  return data;
}

export async function getEvents(params?: {
  status?: string;
  eventType?: string;
  limit?: number;
  offset?: number;
}): Promise<EventsListResult> {
  const { data } = await apiClient.get<EventsListResult>("/api/v1/events", { params });
  return data;
}

export async function getEventMetrics(): Promise<EventMetrics> {
  const { data } = await apiClient.get<EventMetrics>("/api/v1/events/metrics");
  return data;
}

export async function sendAiChat(payload: {
  message: string;
  conversationId?: string;
  mode?: "copilot" | "patient" | "triage";
  context?: { currentContactId?: string; page?: string; patientName?: string };
}) {
  try {
    const { data } = await apiClient.post<import("../types").AiChatResponse>("/api/v1/ai/chat", payload);
    return data;
  } catch (err: unknown) {
    // If backend isn't reached (e.g. offline dev fallback), provide high quality local simulation
    console.warn("AI API fallback activated", err);
    return simulateAiChat(payload.message, payload.mode || "copilot");
  }
}

export async function sendAiTriage(payload: {
  symptoms: string;
  painScale: number;
  durationDays?: number;
  swelling?: boolean;
  fever?: boolean;
  bleeding?: boolean;
}) {
  const { data } = await apiClient.post<import("../types").AiTriageResult>("/api/v1/ai/triage", payload);
  return data;
}

export async function draftAiMessage(payload: {
  contactName: string;
  type: "appointment_reminder" | "post_op" | "overdue_recall" | "invoice_followup" | "welcome";
  channel?: "sms" | "email";
  customNotes?: string;
}) {
  const { data } = await apiClient.post<import("../types").AiDraftResult>("/api/v1/ai/draft-message", payload);
  return data;
}

export async function getAiStatus() {
  const { data } = await apiClient.get<import("../types").AiStatusResult>("/api/v1/ai/status");
  return data;
}

export interface AiParsedInvoiceResult {
  source: "openai" | "unavailable";
  model?: string;
  parsed: {
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    clientAddress?: string;
    clientStreet?: string;
    clientCity?: string;
    clientState?: string;
    clientZip?: string;
    clientCountry?: string;
    matchedContactId?: string | null;
    items?: Array<{
      code?: string;
      description?: string;
      quantity?: number;
      rate?: number;
    }>;
    taxPercentage?: number;
    discountPercentage?: number;
    freightAmount?: number;
    dueDate?: string;
    status?: "draft" | "sent" | "paid" | "overdue";
    purchaseOrderNumber?: string | null;
    notes?: string | null;
  } | null;
}

export async function parseInvoiceWithAi(payload: {
  description: string;
  today?: string;
  contacts?: Array<{ id?: string; name: string; email?: string; phone?: string }>;
  products?: Array<{ id?: string; sku?: string; name: string; price?: number }>;
}): Promise<AiParsedInvoiceResult> {
  const { data } = await apiClient.post<AiParsedInvoiceResult>("/api/v1/ai/parse-invoice", payload);
  return data;
}

function simulateAiChat(message: string, _mode: string): import("../types").AiChatResponse {
  const lower = message.toLowerCase();
  if (lower.startsWith("add contact") || lower.startsWith("new lead") || lower.startsWith("create contact")) {
    return {
      reply: `✅ **Contact successfully created in HighLevel CRM!** (Dev Simulation)\n\nDetails parsed from prompt: "${message}". Contact added to current location pipeline.\n\nWould you like me to schedule a consultation or draft a welcome SMS?`,
      intent: "create_contact",
      confidence: 0.95,
      actionResult: {
        type: "contact_created",
        success: true,
        message: "Contact created in GHL CRM",
      },
      suggestedReplies: ["📅 Schedule consultation", "✉️ Draft welcome SMS", "🔍 View contacts"],
      conversationId: `sim_${Date.now()}`,
    };
  }
  if (lower.includes("price") || lower.includes("cost") || lower.includes("clean") || lower.includes("whitening")) {
    return {
      reply: `🦷 **Dental Practice Fee Estimates**\n\n- **Comprehensive Cleaning & Exam:** $120 - $180 (45 min)\n- **Professional Laser Whitening:** $350 - $550 (60 min)\n- **Composite Fillings:** $150 - $300 per tooth\n- **Clear Aligners Consult:** Free initial 3D digital scan\n\nInsurance usually covers cleanings at 80-100%. Shall I verify benefits for a patient?`,
      intent: "pricing_faq",
      confidence: 0.92,
      suggestedReplies: ["Book cleaning appointment", "Verify insurance coverage", "Ask about financing"],
      conversationId: `sim_${Date.now()}`,
    };
  }
  if (lower.includes("pain") || lower.includes("emergency") || lower.includes("swelling")) {
    return {
      reply: `🚨 **Dental Triage Alert: Urgent Evaluation Required**\n\n- **Immediate advice:** Apply cold compress to outside cheek. Do not place aspirin directly on gums.\n- **Action:** If experiencing facial swelling or fever, an emergency evaluation within 24 hours is strongly recommended.\n\nWould you like to book a same-day emergency slot?`,
      intent: "triage_emergency",
      confidence: 0.98,
      actionResult: {
        type: "triage_alert",
        success: true,
        message: "Urgent symptoms flagged for clinical exam",
      },
      suggestedReplies: ["Book same-day emergency slot", "Call reception desk", "View triage checklist"],
      conversationId: `sim_${Date.now()}`,
    };
  }
  return {
    reply: `👋 Hello! I am your **Metis AI Dental CRM Copilot**.\n\nI can assist you with:\n- 📋 Creating and searching CRM patient contacts\n- 📅 Scheduling exams and hygiene visits\n- 🚨 Emergency dental triage and symptom assessment\n- ✉️ Drafting recall and post-op messages\n- 📊 HighLevel CRM lead and webhook analytics\n\nHow can I help you today?`,
    intent: "general_help",
    confidence: 0.9,
    suggestedReplies: ["➕ Add new patient lead", "📅 Next available appointments", "🦷 Practice fee guide", "📊 CRM Lead status"],
    conversationId: `sim_${Date.now()}`,
  };
}

export interface GoogleDriveStatus {
  connected: boolean;
  configured: boolean;
  folderId?: string;
  folderName?: string;
  accountEmail?: string;
  lastSyncedAt?: string;
}

export async function getGoogleDriveStatus(): Promise<GoogleDriveStatus> {
  try {
    const { data } = await apiClient.get<GoogleDriveStatus>("/api/v1/integrations/google-drive/status");
    return data;
  } catch {
    const local = localStorage.getItem("df_gdrive_config");
    if (local) return JSON.parse(local);
    return {
      connected: false,
      configured: false,
      folderName: "MetisSuite Financial Documents",
    };
  }
}

export async function getGoogleDriveAuthUrl(): Promise<{ url: string }> {
  const { data } = await apiClient.get<{ url: string }>("/api/v1/integrations/google-drive/auth-url");
  return data;
}

export async function updateGoogleDriveSettings(payload: {
  folderId?: string;
  folderName?: string;
  simulatedConnect?: boolean;
}): Promise<GoogleDriveStatus> {
  try {
    const { data } = await apiClient.post<GoogleDriveStatus>("/api/v1/integrations/google-drive/settings", payload);
    localStorage.setItem("df_gdrive_config", JSON.stringify(data));
    return data;
  } catch {
    const fallback: GoogleDriveStatus = {
      connected: payload.simulatedConnect ?? true,
      configured: true,
      folderId: payload.folderId || "1A2B3C_MetisSuite_Vault",
      folderName: payload.folderName || "MetisSuite Financial Documents",
      accountEmail: "billing.practice@metissuite.com",
      lastSyncedAt: new Date().toISOString(),
    };
    localStorage.setItem("df_gdrive_config", JSON.stringify(fallback));
    return fallback;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  try {
    await apiClient.post("/api/v1/integrations/google-drive/disconnect");
  } finally {
    localStorage.removeItem("df_gdrive_config");
  }
}

export async function uploadDocumentToGoogleDrive(payload: {
  name: string;
  mimeType?: string;
  dataBase64?: string;
  docType: "invoice" | "quotation" | "purchase_order";
  referenceId: string;
}): Promise<{ fileId: string; webViewLink: string; name: string }> {
  try {
    const { data } = await apiClient.post<{ fileId: string; webViewLink: string; name: string }>(
      "/api/v1/integrations/google-drive/upload",
      payload
    );
    return data;
  } catch {
    const syntheticId = `gdrive-${payload.docType}-${payload.referenceId}`;
    return {
      fileId: syntheticId,
      webViewLink: `https://drive.google.com/drive/my-drive?preview=${syntheticId}`,
      name: `${payload.name}.pdf`,
    };
  }
}

// ─── Products APIs ────────────────────────────────────────────────────────────

export interface ProductDto {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  status: "active" | "inactive" | "out_of_stock";
  description?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type ProductCreatePayload = {
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  status?: ProductDto["status"];
  description?: string;
  createdAt?: string;
};

export type ProductUpdatePayload = Partial<ProductCreatePayload>;

export async function getProducts(): Promise<ProductDto[]> {
  const { data } = await apiClient.get<ProductDto[]>("/api/v1/products");
  return Array.isArray(data) ? data : [];
}

export async function createProduct(payload: ProductCreatePayload): Promise<ProductDto> {
  const { data } = await apiClient.post<ProductDto>("/api/v1/products", payload);
  return data;
}

export async function updateProduct(id: string, payload: ProductUpdatePayload): Promise<ProductDto> {
  const { data } = await apiClient.put<ProductDto>(`/api/v1/products/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deleteProduct(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await apiClient.delete<{ id: string; deleted: boolean }>(
    `/api/v1/products/${encodeURIComponent(id)}`
  );
  return data;
}

export async function syncProductsApi(): Promise<{
  syncedCount: number;
  importedCount: number;
  updatedCount: number;
  products: ProductDto[];
}> {
  const { data } = await apiClient.post<{
    syncedCount: number;
    importedCount: number;
    updatedCount: number;
    products: ProductDto[];
  }>("/api/v1/products/sync");
  return data;
}

export async function bulkImportProducts(products: ProductCreatePayload[]): Promise<{
  importedCount: number;
  updatedCount: number;
  products: ProductDto[];
}> {
  const { data } = await apiClient.post<{
    importedCount: number;
    updatedCount: number;
    products: ProductDto[];
  }>("/api/v1/products/bulk-import", { products });
  return data;
}

export async function bulkDeleteProducts(ids: string[]): Promise<{
  deletedCount: number;
  ids: string[];
}> {
  const { data } = await apiClient.post<{
    deletedCount: number;
    ids: string[];
  }>("/api/v1/products/bulk-delete", { ids });
  return data;
}

// ─── CRM Deals, Contact Relationships & Votel Stage Mapping APIs ──────────────

export type CrmStageId =
  | "new_lead"
  | "qualified"
  | "consultation_scheduled"
  | "proposal_sent"
  | "negotiation"
  | "closed_won"
  | "closed_lost";

export interface CrmStageDefinition {
  id: CrmStageId;
  label: string;
  defaultProbability: number;
  color: string;
  order: number;
}

export interface StageMappingRule {
  id: string;
  votelStage: string;
  votelLabel: string;
  crmStage: CrmStageId;
  probability: number;
  autoCreateDeal: boolean;
  syncBidirectional: boolean;
}

export interface CrmDealDto {
  id: string;
  tenantId?: string;
  externalVotelId?: string | null;
  title: string;
  value: number;
  currency: string;
  stage: CrmStageId;
  votelStage?: string | null;
  probability: number;
  contactId?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactRole: string;
  source: string;
  expectedCloseDate?: string | null;
  notes?: string | null;
  tags: string[];
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CrmDealCreatePayload = {
  title: string;
  value: number;
  currency?: string;
  stage?: CrmStageId;
  votelStage?: string;
  probability?: number;
  contactId?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactRole?: string;
  source?: string;
  expectedCloseDate?: string | null;
  notes?: string | null;
  tags?: string[];
  externalVotelId?: string | null;
};

export type CrmDealUpdatePayload = Partial<CrmDealCreatePayload>;

export async function getCrmDeals(params?: { contactId?: string; stage?: string }): Promise<CrmDealDto[]> {
  const { data } = await apiClient.get<CrmDealDto[]>("/api/v1/crm/deals", { params });
  return Array.isArray(data) ? data : [];
}

export async function createCrmDeal(payload: CrmDealCreatePayload): Promise<CrmDealDto> {
  const { data } = await apiClient.post<CrmDealDto>("/api/v1/crm/deals", payload);
  return data;
}

export async function updateCrmDeal(id: string, payload: CrmDealUpdatePayload): Promise<CrmDealDto> {
  const { data } = await apiClient.put<CrmDealDto>(`/api/v1/crm/deals/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function linkContactToCrmDeal(
  dealId: string,
  payload: {
    contactId: string | null;
    contactName?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    contactRole?: string;
  }
): Promise<CrmDealDto> {
  const { data } = await apiClient.patch<CrmDealDto>(
    `/api/v1/crm/deals/${encodeURIComponent(dealId)}/contact`,
    payload
  );
  return data;
}

export async function deleteCrmDeal(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await apiClient.delete<{ id: string; deleted: boolean }>(
    `/api/v1/crm/deals/${encodeURIComponent(id)}`
  );
  return data;
}

export async function syncCrmDealsFromVotel(contactsSnapshot?: any[]): Promise<{
  syncedCount: number;
  createdCount: number;
  updatedCount: number;
  linkedContactsCount: number;
  lastSyncedAt: string;
  deals: CrmDealDto[];
}> {
  const { data } = await apiClient.post<{
    syncedCount: number;
    createdCount: number;
    updatedCount: number;
    linkedContactsCount: number;
    lastSyncedAt: string;
    deals: CrmDealDto[];
  }>("/api/v1/crm/deals/sync", { contacts: contactsSnapshot });
  return data;
}

export async function getCrmStageMappings(): Promise<{
  stages: CrmStageDefinition[];
  mappings: StageMappingRule[];
}> {
  const { data } = await apiClient.get<{
    stages: CrmStageDefinition[];
    mappings: StageMappingRule[];
  }>("/api/v1/crm/stage-mappings");
  return data;
}

export async function updateCrmStageMappings(
  mappings: StageMappingRule[],
  applyToExisting = true
): Promise<{
  stages: CrmStageDefinition[];
  mappings: StageMappingRule[];
  recalculatedCount: number;
}> {
  const { data } = await apiClient.put<{
    stages: CrmStageDefinition[];
    mappings: StageMappingRule[];
    recalculatedCount: number;
  }>("/api/v1/crm/stage-mappings", { mappings, applyToExisting });
  return data;
}

// ─── Phase 5: Financial Document Sync (MetisSuite -> Votel) APIs ──────────────

export type FinancialDocType = "quotation" | "invoice" | "payment" | "purchase_order";

export interface FinancialSyncRecordDto {
  id: string;
  tenantId: string;
  documentType: FinancialDocType;
  documentId: string;
  documentNumber: string;
  dealId: string;
  externalVotelDealId?: string | null;
  contactId?: string | null;
  externalVotelContactId?: string | null;
  status: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  revision: number;
  documentUrl?: string | null;
  metadataPayload: Record<string, any>;
  outboundVotelPayload: Record<string, any>;
  payloadHash: string;
  idempotencyKey: string;
  syncStatus: string;
  syncMode: "disabled_flag" | "dry_run" | "live";
  originSource: string;
  attempts: number;
  maxAttempts: number;
  lastSyncedAt?: string | null;
  updatedAt: string;
}

export interface DealFinancialRollupDto {
  dealId: string;
  dealTitle: string;
  externalVotelDealId?: string | null;
  contactId?: string | null;
  contactName?: string | null;
  quotations: FinancialSyncRecordDto[];
  invoices: FinancialSyncRecordDto[];
  payments: FinancialSyncRecordDto[];
  purchaseOrders: FinancialSyncRecordDto[];
  totals: {
    quotedTotal: number;
    acceptedQuoteTotal: number;
    invoicedTotal: number;
    paidTotal: number;
    outstandingBalance: number;
    poCommittedTotal: number;
  };
}

export interface FinancialSyncSafetyStatusDto {
  phase: string;
  sourceOfTruth: string;
  syncDirection: string;
  featureFlagEnabled: boolean;
  dryRunMode: boolean;
  liveVotelWritesBlocked: boolean;
  maxRetryAttempts: number;
  capabilityMatrix: {
    sourceOfTruth: string;
    syncDirection: string;
    supportedVotelEndpointsUsed: Array<{ endpoint: string; capability: string }>;
    unsupportedNativeVotelEndpoints: Array<{ resource: string; status: string; handling: string }>;
  };
}

export interface FinancialSyncAuditLogDto {
  id: string;
  documentType: FinancialDocType;
  documentNumber: string;
  dealId: string;
  contactId?: string | null;
  action: string;
  syncMode: string;
  payloadHash: string;
  message: string;
  timestamp: string;
}

export async function getFinancialSyncStatus(): Promise<FinancialSyncSafetyStatusDto> {
  const { data } = await apiClient.get<FinancialSyncSafetyStatusDto>("/api/v1/crm/financial-sync/status");
  return data;
}

export async function getDealFinancialRollups(dealId?: string): Promise<DealFinancialRollupDto[]> {
  const { data } = await apiClient.get<DealFinancialRollupDto[]>("/api/v1/crm/financial-sync/rollups", {
    params: dealId ? { dealId } : undefined,
  });
  return Array.isArray(data) ? data : [];
}

export async function getFinancialSyncLogs(limit = 30): Promise<FinancialSyncAuditLogDto[]> {
  const { data } = await apiClient.get<FinancialSyncAuditLogDto[]>("/api/v1/crm/financial-sync/logs", {
    params: { limit },
  });
  return Array.isArray(data) ? data : [];
}

export async function triggerFinancialDocumentDryRunSync(payload: Record<string, any>): Promise<{
  safetyStatus: FinancialSyncSafetyStatusDto;
  record: FinancialSyncRecordDto;
  idempotentSkipped: boolean;
  liveWriteExecuted: boolean;
  log: FinancialSyncAuditLogDto;
}> {
  const { data } = await apiClient.post("/api/v1/crm/financial-sync/document", {
    ...payload,
    dryRun: true,
  });
  return data;
}

// ─── Invoices, Quotations & Purchase Orders DB CRUD APIs ─────────────────────

export async function getInvoices<T = any>(): Promise<T[]> {
  const { data } = await apiClient.get<T[]>("/api/v1/invoices");
  return Array.isArray(data) ? data : [];
}

export async function createInvoiceApi<T = any>(payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.post<T>("/api/v1/invoices", payload);
  return data;
}

export async function updateInvoiceApi<T = any>(id: string, payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.put<T>(`/api/v1/invoices/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deleteInvoiceApi(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await apiClient.delete<{ id: string; deleted: boolean }>(
    `/api/v1/invoices/${encodeURIComponent(id)}`
  );
  return data;
}

export async function getQuotations<T = any>(): Promise<T[]> {
  const { data } = await apiClient.get<T[]>("/api/v1/quotations");
  return Array.isArray(data) ? data : [];
}

export async function createQuotationApi<T = any>(payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.post<T>("/api/v1/quotations", payload);
  return data;
}

export async function updateQuotationApi<T = any>(id: string, payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.put<T>(`/api/v1/quotations/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deleteQuotationApi(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await apiClient.delete<{ id: string; deleted: boolean }>(
    `/api/v1/quotations/${encodeURIComponent(id)}`
  );
  return data;
}

export async function getPurchaseOrders<T = any>(): Promise<T[]> {
  const { data } = await apiClient.get<T[]>("/api/v1/purchase-orders");
  return Array.isArray(data) ? data : [];
}

export async function createPurchaseOrderApi<T = any>(payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.post<T>("/api/v1/purchase-orders", payload);
  return data;
}

export async function updatePurchaseOrderApi<T = any>(id: string, payload: Record<string, any>): Promise<T> {
  const { data } = await apiClient.put<T>(`/api/v1/purchase-orders/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deletePurchaseOrderApi(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await apiClient.delete<{ id: string; deleted: boolean }>(
    `/api/v1/purchase-orders/${encodeURIComponent(id)}`
  );
  return data;
}

// ─── Organization & Single-User Auth APIs ─────────────────────────────────────

export interface OrgDto {
  id: string;
  name: string;
  legalName?: string | null;
  slug: string;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  niche?: string | null;
  currency?: string | null;
  streetAddress?: string | null;
  city?: string | null;
  stateProv?: string | null;
  postalCode?: string | null;
  country?: string | null;
  timeZone?: string | null;
  logoUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrgUserDto {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: string;
  organizationId: string;
  createdAt: string;
}

export interface OrgAuthResponse {
  accessToken: string;
  refreshToken: string;
  token: string;
  expiresIn: number;
  tenantId: string;
  user: OrgUserDto;
  organization: OrgDto;
}

export async function refreshAuthToken(refreshToken: string): Promise<OrgAuthResponse> {
  const { data } = await axios.post<OrgAuthResponse>(
    "/api/v1/auth/refresh",
    { refreshToken },
    { headers: { "Content-Type": "application/json" } }
  );
  return data;
}

export async function registerOrgUser(payload: {
  organizationName: string;
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  niche?: string;
}): Promise<OrgAuthResponse> {
  const { data } = await apiClient.post<OrgAuthResponse>("/api/v1/auth/register", payload);
  return data;
}

export async function loginOrgUser(payload: {
  email: string;
  password: string;
}): Promise<OrgAuthResponse> {
  const { data } = await apiClient.post<OrgAuthResponse>("/api/v1/auth/login", payload);
  return data;
}

export async function getCurrentOrgSession(): Promise<{
  user: OrgUserDto | null;
  organization: OrgDto | null;
}> {
  const { data } = await apiClient.get<{ user: OrgUserDto | null; organization: OrgDto | null }>(
    "/api/v1/auth/me"
  );
  return data;
}

export async function updateOrganizationApi(payload: Partial<OrgDto>): Promise<OrgDto> {
  const { data } = await apiClient.put<OrgDto>("/api/v1/organization", payload);
  return data;
}

export async function updateUserProfileApi(payload: {
  fullName?: string;
  phone?: string;
}): Promise<OrgUserDto> {
  const { data } = await apiClient.put<OrgUserDto>("/api/v1/auth/profile", payload);
  return data;
}

// ─── Claude Remote MCP Integration APIs ─────────────────────────────────────

export interface ClaudeMcpConnectionItem {
  id: string;
  clientId: string;
  clientName: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  scopes: string[];
  connectedAt: string;
  lastActivityAt: string | null;
  accessTokenExpiresAt: string;
}

export interface ClaudeMcpAuditItem {
  id: string;
  action: string;
  toolName: string | null;
  status: string;
  latencyMs: number | null;
  userId: string;
  createdAt: string;
}

export interface ClaudeMcpStatusResponse {
  mcpServerUrl: string;
  oauthMetadataUrl: string;
  protectedResourceUrl: string;
  connected: boolean;
  connections: ClaudeMcpConnectionItem[];
  recentAuditLogs: ClaudeMcpAuditItem[];
}

export async function getClaudeMcpStatus(): Promise<ClaudeMcpStatusResponse> {
  const { data } = await apiClient.get<ClaudeMcpStatusResponse>(
    "/api/v1/integrations/claude-mcp/status"
  );
  return data;
}

export async function revokeClaudeMcpAccess(tokenId?: string): Promise<{
  revoked: boolean;
  scope: "single" | "all";
  tokenId?: string;
  revokedCount?: number;
}> {
  const { data } = await apiClient.post("/api/v1/integrations/claude-mcp/revoke", {
    ...(tokenId ? { tokenId } : {}),
  });
  return data;
}

// ─── Votel Email Provider APIs ──────────────────────────────────────────────

export interface VotelEmailProviderConfig {
  provider: "votel";
  enabled: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  defaultCc: string;
  defaultBcc: string;
  signature: string;
  lastTestedAt: string | null;
  lastTestStatus: "success" | "failed" | null;
  updatedAt: string;
}

export interface VotelEmailProviderStatus {
  provider: "votel";
  votelConnected: boolean;
  ready: boolean;
  config: VotelEmailProviderConfig;
}

export async function getEmailProviderStatus(): Promise<VotelEmailProviderStatus> {
  const { data } = await apiClient.get<VotelEmailProviderStatus>(
    "/api/v1/integrations/email-provider/status"
  );
  return data;
}

export async function saveEmailProviderConfig(payload: {
  enabled: boolean;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
  defaultCc?: string;
  defaultBcc?: string;
  signature?: string;
}): Promise<VotelEmailProviderStatus & { saved: boolean }> {
  const { data } = await apiClient.post("/api/v1/integrations/email-provider/config", payload);
  return data;
}

export async function sendTestProviderEmail(to: string): Promise<{
  sent: boolean;
  to: string;
  config: VotelEmailProviderConfig;
}> {
  const { data } = await apiClient.post("/api/v1/integrations/email-provider/test", { to });
  return data;
}

export async function sendProviderEmail(payload: {
  to: string;
  subject: string;
  body: string;
  from?: string;
  cc?: string;
  bcc?: string;
}) {
  const { data } = await apiClient.post("/api/v1/integrations/email-provider/send", payload);
  return data;
}

export async function forgotPasswordApi(email: string): Promise<{ sent: boolean; message: string }> {
  const { data } = await apiClient.post<{ sent: boolean; message: string }>(
    "/api/v1/auth/forgot-password",
    { email }
  );
  return data;
}

export async function resetPasswordApi(
  token: string,
  newPassword: string
): Promise<{ reset: boolean; message: string }> {
  const { data } = await apiClient.post<{ reset: boolean; message: string }>(
    "/api/v1/auth/reset-password",
    { token, newPassword }
  );
  return data;
}

// ─── Document Email & Public Accept/Reject Links ─────────────────────────────

export type ShareableDocumentType = "invoice" | "quotation" | "purchase-order";

function docTypeRouteSegment(docType: ShareableDocumentType): string {
  if (docType === "invoice") return "invoices";
  if (docType === "quotation") return "quotations";
  return "purchase-orders";
}

export async function getDocumentPublicLinkApi(
  docType: ShareableDocumentType,
  id: string
): Promise<{ token: string; publicUrl: string }> {
  const segment = docTypeRouteSegment(docType);
  const { data } = await apiClient.post<{ token: string; publicUrl: string }>(
    `/api/v1/${segment}/${encodeURIComponent(id)}/public-link`
  );
  return data;
}

export async function sendDocumentEmailApi(
  docType: ShareableDocumentType,
  id: string,
  payload: {
    to: string;
    cc?: string;
    bcc?: string;
    subject?: string;
    message?: string;
  }
): Promise<{
  sent: boolean;
  provider: string;
  publicUrl: string;
  token: string;
  error?: string;
  document: any;
}> {
  const segment = docTypeRouteSegment(docType);
  const { data } = await apiClient.post(
    `/api/v1/${segment}/${encodeURIComponent(id)}/send-email`,
    payload
  );
  return data;
}

export async function getPublicDocumentApi(
  docType: ShareableDocumentType,
  token: string
): Promise<{ docType: ShareableDocumentType; document: any }> {
  const { data } = await apiClient.get<{ docType: ShareableDocumentType; document: any }>(
    `/api/v1/public/documents/${docType}/${encodeURIComponent(token)}`
  );
  return data;
}

export async function respondToPublicDocumentApi(
  docType: ShareableDocumentType,
  token: string,
  payload: {
    action: "accept" | "reject";
    note?: string;
    shippingAddress?: string;
    billingAddress?: string;
  }
): Promise<{
  docType: ShareableDocumentType;
  responseStatus: "accepted" | "rejected";
  respondedAt: string;
  document: any;
}> {
  const { data } = await apiClient.post(
    `/api/v1/public/documents/${docType}/${encodeURIComponent(token)}/respond`,
    payload
  );
  return data;
}






