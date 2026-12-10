import axios from "axios";
import { SESSION_TOKEN } from "../lib/config";

// Prefix with /api so production reverse proxy (e.g., Nginx) and Vite dev proxies route properly
export const BACKEND_URL = "/api";

export const axiosInstance = axios.create({
  baseURL: BACKEND_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem("df_session_token") ?? SESSION_TOKEN;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function getTenantHeader() {
  const headers = {};
  try {
    const token = localStorage.getItem("df_session_token") ?? SESSION_TOKEN;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const tenantId = localStorage.getItem("df_location_id") || localStorage.getItem("tenantId");
    if (tenantId && tenantId !== "undefined" && tenantId !== "null") {
      headers["x-tenant-id"] = tenantId;
    }
  } catch (_err) {
    // Ignore storage access errors
  }
  return headers;
}

/**
 * Stream a Lyntell AI Studio prompt or follow-up refinement over SSE (`POST /ai/studio/stream`).
 * Shares cookie authentication, x-tenant-id resolution, and 401 refresh-token retry with axiosInstance.
 */
export async function streamStudioTurn(
  payload,
  handlers = {},
  externalSignal = null,
) {
  const executeFetch = () =>
    fetch(`${BACKEND_URL}/ai/studio/stream`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...getTenantHeader(),
      },
      body: JSON.stringify(payload),
      signal: externalSignal,
    });

  let response = await executeFetch();

  // Mirror baseurl.jsx 401 automatic token refresh once
  if (response.status === 401) {
    const refreshRes = await axios.post(
      `${BACKEND_URL}/refresh/refreshtoken`,
      {},
      {
        headers: getTenantHeader(),
        withCredentials: true,
      },
    );
    if (refreshRes.data?.success) {
      response = await executeFetch();
    }
  }

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    try {
      const errJson = await response.json();
      errMsg = errJson.error || errJson.message || errMsg;
    } catch (_e) {
      // Non-JSON error body
    }
    throw new Error(errMsg);
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable in this browser.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const processBlock = (rawBlock) => {
    if (!rawBlock.trim()) return;
    let eventName = "message";
    const dataLines = [];

    for (const line of rawBlock.split("\n")) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (!dataLines.length) return;
    const rawData = dataLines.join("\n");
    let parsed = null;
    try {
      parsed = JSON.parse(rawData);
    } catch (_err) {
      parsed = { raw: rawData };
    }

    switch (eventName) {
      case "session":
        handlers.onSession?.(parsed);
        break;
      case "status":
        handlers.onStatus?.(parsed);
        break;
      case "tool_call":
        handlers.onToolCall?.(parsed);
        break;
      case "tool_result":
        handlers.onToolResult?.(parsed);
        break;
      case "delta":
        handlers.onDelta?.(parsed.text || "");
        break;
      // The DentalFlow stream endpoint uses `chunk` for streamed text.
      case "chunk":
        handlers.onDelta?.(parsed.text || "");
        break;
      case "artifact_building":
        handlers.onArtifactBuilding?.(parsed);
        break;
      case "artifact_ready":
        handlers.onArtifactReady?.(parsed.artifact);
        break;
      // The DentalFlow stream endpoint sends the artifact directly.
      case "artifact":
        handlers.onArtifactReady?.(parsed.artifact || parsed);
        break;
      case "confirmation_required":
        handlers.onConfirmationRequired?.(parsed);
        break;
      case "done":
        handlers.onDone?.(parsed);
        break;
      case "error":
        handlers.onError?.(
          new Error(parsed?.message || parsed?.error || "AI Studio generation error"),
        );
        break;
      default:
        break;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex = buffer.indexOf("\n\n");
    while (sepIndex !== -1) {
      const block = buffer.slice(0, sepIndex);
      buffer = buffer.slice(sepIndex + 2);
      processBlock(block);
      sepIndex = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }
}

// ─── Conversations API ───────────────────────────────────────────────────────

export const fetchStudioConversations = async () => {
  const { data } = await axiosInstance.get("/ai/studio/conversations");
  return data?.data || [];
};

export const createStudioConversation = async (payload = {}) => {
  const { data } = await axiosInstance.post(
    "/ai/studio/conversations",
    payload,
  );
  return data?.data;
};

export const fetchStudioConversationDetail = async (id) => {
  const { data } = await axiosInstance.get(`/ai/studio/conversations/${id}`);
  return data?.data;
};

export const updateStudioConversation = async (id, payload) => {
  const { data } = await axiosInstance.patch(
    `/ai/studio/conversations/${id}`,
    payload,
  );
  return data?.data;
};

export const deleteStudioConversation = async (id) => {
  const { data } = await axiosInstance.delete(`/ai/studio/conversations/${id}`);
  return data?.data;
};

// ─── Artifacts, Versioning, Publish & Cloud Export API ───────────────────────

export const fetchStudioArtifacts = async (params = {}) => {
  const { data } = await axiosInstance.get("/ai/studio/artifacts", { params });
  return data?.data || [];
};

export const fetchStudioArtifactById = async (id) => {
  const { data } = await axiosInstance.get(`/ai/studio/artifacts/${id}`);
  return data?.data;
};

export const createStudioArtifact = async (payload) => {
  const body = { ...payload };
  if (typeof body.codePayload === "string" && body.codePayload) {
    body.codePayloadBase64 = btoa(
      unescape(encodeURIComponent(body.codePayload)),
    );
    delete body.codePayload;
  }
  const { data } = await axiosInstance.post("/ai/studio/artifacts", body);
  return data?.data;
};

export const updateStudioArtifact = async (id, payload) => {
  const body = { ...payload };
  if (typeof body.codePayload === "string") {
    body.codePayloadBase64 = btoa(
      unescape(encodeURIComponent(body.codePayload)),
    );
    delete body.codePayload;
  }
  const { data } = await axiosInstance.put(`/ai/studio/artifacts/${id}`, body);
  return data?.data;
};

export const restoreStudioArtifactVersion = async (id, version) => {
  const { data } = await axiosInstance.post(
    `/ai/studio/artifacts/${id}/restore-version`,
    {
      version,
    },
  );
  return data?.data;
};

export const publishStudioArtifact = async (
  id,
  payload = { status: "published" },
) => {
  const { data } = await axiosInstance.post(
    `/ai/studio/artifacts/${id}/publish`,
    payload,
  );
  return data?.data;
};

export const exportStudioArtifactCloud = async (id) => {
  const { data } = await axiosInstance.post(
    `/ai/studio/artifacts/${id}/export-cloud`,
  );
  return data?.data;
};

export const deleteStudioArtifact = async (id) => {
  const { data } = await axiosInstance.delete(`/ai/studio/artifacts/${id}`);
  return data?.data;
};

// ─── Sensitive Action Confirmation & Usage Metering API ──────────────────────

export const confirmStudioWriteAction = async (actionId) => {
  const { data } = await axiosInstance.post(
    `/ai/studio/actions/${actionId}/confirm`,
  );
  return data?.data;
};

export const rejectStudioWriteAction = async (actionId) => {
  const { data } = await axiosInstance.post(
    `/ai/studio/actions/${actionId}/reject`,
  );
  return data?.data;
};

export const fetchStudioUsage = async () => {
  const { data } = await axiosInstance.get("/ai/studio/usage");
  return data?.data;
};

export const fetchStudioProxiedImageBlob = async (imageUrl) => {
  const response = await axiosInstance.get("/ai/studio/image-proxy", {
    params: { url: imageUrl },
    responseType: "blob",
  });
  return response.data;
};

// ─── Dynamic AI Query Engine API ─────────────────────────────────────────────

export const fetchStudioQueryCatalog = async (moduleFilter = "all") => {
  const { data } = await axiosInstance.get("/ai/studio/query-catalog", {
    params: { module: moduleFilter },
  });
  return data?.data;
};

export const askStudioQueryEngine = async ({
  question,
  module = "auto",
  history = [],
}) => {
  const { data } = await axiosInstance.post("/ai/studio/query-ask", {
    question,
    module,
    history,
  });
  return data?.data;
};

export const transcribeVoiceAudio = async (audioBlob, options = {}) => {
  const formData = new FormData();
  formData.append("audio", audioBlob, "voice_input.webm");
  if (options.model) formData.append("model", options.model);
  if (options.language) formData.append("language", options.language);

  const { data } = await axiosInstance.post(
    "/ai/studio/voice-to-text",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  return data;
};

// ─── Model Context Protocol (MCP) Connections API ────────────────────────────

export const fetchMCPCatalog = async () => {
  const { data } = await axiosInstance.get("/ai/mcp/templates");
  return data?.catalog || [];
};

export const fetchMCPConnections = async () => {
  const { data } = await axiosInstance.get("/ai/mcp/connections");
  return data?.connections || [];
};

export const createMCPConnection = async (payload) => {
  const { data } = await axiosInstance.post("/ai/mcp/connections", payload);
  return data?.connection;
};

export const updateMCPConnection = async (id, payload) => {
  const { data } = await axiosInstance.patch(
    `/ai/mcp/connections/${id}`,
    payload,
  );
  return data?.connection;
};

export const connectAndDiscoverMCP = async (id) => {
  const { data } = await axiosInstance.post(
    `/ai/mcp/connections/${id}/connect`,
  );
  return data;
};

export const disconnectMCPConnection = async (id) => {
  const { data } = await axiosInstance.post(
    `/ai/mcp/connections/${id}/disconnect`,
  );
  return data;
};

export const executeMCPTool = async (id, toolName, args = {}) => {
  const { data } = await axiosInstance.post(
    `/ai/mcp/connections/${id}/tools/${toolName}/execute`,
    { args },
  );
  return data?.result;
};

export const deleteMCPConnection = async (id) => {
  const { data } = await axiosInstance.delete(`/ai/mcp/connections/${id}`);
  return data;
};

export const fetchGoogleOAuthUrl = async ({
  clientId,
  redirectUri,
  scopes,
  connectionId,
} = {}) => {
  const { data } = await axiosInstance.get("/ai/mcp/oauth/google/auth-url", {
    params: { clientId, redirectUri, scopes, connectionId },
  });
  return data;
};

export const exchangeGoogleOAuthCode = async (payload) => {
  const { data } = await axiosInstance.post(
    "/ai/mcp/oauth/google/exchange-code",
    payload,
  );
  return data;
};

export const fetchSlackOAuthUrl = async ({
  clientId,
  redirectUri,
  scopes,
  connectionId,
} = {}) => {
  const { data } = await axiosInstance.get("/ai/mcp/oauth/slack/auth-url", {
    params: { clientId, redirectUri, scopes, connectionId },
  });
  return data;
};

export const exchangeSlackOAuthCode = async (payload) => {
  const { data } = await axiosInstance.post(
    "/ai/mcp/oauth/slack/exchange-code",
    payload,
  );
  return data;
};

export const fetchZohoOAuthUrl = async ({
  clientId,
  redirectUri,
  scopes,
  connectionId,
  serviceType,
  region,
} = {}) => {
  const { data } = await axiosInstance.get("/ai/mcp/oauth/zoho/auth-url", {
    params: {
      clientId,
      redirectUri,
      scopes,
      connectionId,
      serviceType,
      region,
    },
  });
  return data;
};

export const exchangeZohoOAuthCode = async (payload) => {
  const { data } = await axiosInstance.post(
    "/ai/mcp/oauth/zoho/exchange-code",
    payload,
  );
  return data;
};

export const fetchZohoTenantStatus = async () => {
  const { data } = await axiosInstance.get("/integrations/zoho/status");
  return data;
};

export const fetchZohoOrganizations = async () => {
  const { data } = await axiosInstance.get("/integrations/zoho/organizations");
  return data;
};

export const selectZohoOrganization = async (zohoOrgId, zohoOrgName) => {
  const { data } = await axiosInstance.post("/integrations/zoho/select-org", {
    zohoOrgId,
    zohoOrgName,
  });
  return data;
};

export const disconnectZohoIntegration = async (type = "ZOHO_BOOKS") => {
  const { data } = await axiosInstance.post("/integrations/zoho/disconnect", {
    type,
  });
  return data;
};

export const fetchZohoConnectUrl = async (type = "ZOHO_BOOKS") => {
  const { data } = await axiosInstance.get(
    `/integrations/zoho/connect?type=${type}`,
  );
  return data;
};

// Dedicated Lyra Zoho OAuth Direct Connect
export const connectLyraZohoCRM = async () => {
  const { data } = await axiosInstance.get(
    "/lyra/integrations/zoho/crm/connect",
  );
  return data;
};

export const connectLyraZohoBooks = async () => {
  const { data } = await axiosInstance.get(
    "/lyra/integrations/zoho/books/connect",
  );
  return data;
};

export const fetchLyraZohoStatus = async () => {
  const { data } = await axiosInstance.get("/lyra/integrations/zoho/status");
  return data;
};

export const disconnectLyraZoho = async (type = "ZOHO_CRM") => {
  const { data } = await axiosInstance.post(
    "/lyra/integrations/zoho/disconnect",
    { type },
  );
  return data;
};
