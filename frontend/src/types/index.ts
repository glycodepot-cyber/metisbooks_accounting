export interface Installation {
  tenantId: string;
  status: "active" | "inactive" | "pending" | "error" | "disconnected";
  installedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Contact {
  id?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  source: "Website" | "Referral" | "Walk-in" | "Phone Call" | "Social Media";
  notes?: string;
  createdAt?: string;
}

export interface WebhookEvent {
  id: string;
  eventType: string;
  status: "pending" | "synced" | "failed";
  attempts: number;
  payload: Record<string, unknown>;
  receivedAt: string;
  processedAt?: string | null;
  lastError?: string | null;
  installationId?: string | null;
  syncRunId?: string | null;
}

export interface EventsListResult {
  events: WebhookEvent[];
  total: number;
  limit: number;
  offset: number;
}

export interface EventMetrics {
  counts: Record<string, number>;
  oldestPendingAgeMs: number | null;
}

export interface HealthStatus {
  status: "ok" | "error";
  db?: string;
  message?: string;
}

export interface ApiError {
  message: string;
  code?: string;
  statusCode?: number;
}

export interface AiActionResult {
  type: "contact_created" | "appointment_suggested" | "triage_alert" | "info_retrieved";
  success: boolean;
  data?: Record<string, unknown>;
  message: string;
}

export interface AiChatResponse {
  reply: string;
  intent: string;
  confidence: number;
  actionResult?: AiActionResult;
  suggestedReplies: string[];
  conversationId: string;
}

export interface AiMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  intent?: string;
  actionResult?: AiActionResult;
  suggestedReplies?: string[];
}

export interface AiTriageResult {
  urgency: "EMERGENCY" | "URGENT" | "ROUTINE";
  severityScore: number;
  clinicalSummary: string;
  recommendedAction: string;
  suggestedAppointmentType: string;
  warningNotice: string;
}

export interface AiDraftResult {
  message: string;
  subject?: string;
}

export interface AiStatusResult {
  status: string;
  service: string;
  version: string;
  engine: string;
  capabilities: string[];
  supportedModes: string[];
}
