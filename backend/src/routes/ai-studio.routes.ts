import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  streamStudio,
  getConversations,
  createConversation,
  getConversationDetail,
  updateConversation,
  deleteConversation,
  getArtifacts,
  getArtifactById,
  createArtifact,
  updateArtifact,
  restoreArtifactVersion,
  publishArtifact,
  exportArtifactCloud,
  exportArtifactPdf,
  exportArtifactJson,
  deleteArtifact,
  confirmWriteAction,
  rejectWriteAction,
  getUsage,
  queryCatalog,
  queryAsk,
  voiceToText,
  imageProxy,
  getMcpTemplates,
  getMcpConnections,
} from "../controllers/ai-studio.controller.js";

export const aiStudioRouter = Router();

// Stream & Voice & Engine
aiStudioRouter.get("/image-proxy", imageProxy);
aiStudioRouter.use((req, res, next) => {
  if (req.path === "/mcp/oauth/google/callback") return next();
  return requireAuth(req, res, next);
});

aiStudioRouter.post("/stream", streamStudio);
aiStudioRouter.post("/voice-to-text", voiceToText);
aiStudioRouter.get("/query-catalog", queryCatalog);
aiStudioRouter.post("/query-ask", queryAsk);
aiStudioRouter.get("/usage", getUsage);

// Conversations
aiStudioRouter.get("/conversations", getConversations);
aiStudioRouter.post("/conversations", createConversation);
aiStudioRouter.get("/conversations/:id", getConversationDetail);
aiStudioRouter.patch("/conversations/:id", updateConversation);
aiStudioRouter.delete("/conversations/:id", deleteConversation);

// Artifacts
aiStudioRouter.get("/artifacts", getArtifacts);
aiStudioRouter.post("/artifacts", createArtifact);
aiStudioRouter.get("/artifacts/:id", getArtifactById);
aiStudioRouter.put("/artifacts/:id", updateArtifact);
aiStudioRouter.post("/artifacts/:id/restore-version", restoreArtifactVersion);
aiStudioRouter.post("/artifacts/:id/publish", publishArtifact);
aiStudioRouter.post("/artifacts/:id/export-cloud", exportArtifactCloud);
aiStudioRouter.get("/artifacts/:id/export-pdf", exportArtifactPdf);
aiStudioRouter.get("/artifacts/:id/export-json", exportArtifactJson);
aiStudioRouter.delete("/artifacts/:id", deleteArtifact);

// Sensitive Actions
aiStudioRouter.post("/actions/:actionId/confirm", confirmWriteAction);
aiStudioRouter.post("/actions/:actionId/reject", rejectWriteAction);

// MCP Templates & Connections
aiStudioRouter.get("/mcp/templates", getMcpTemplates);
aiStudioRouter.get("/mcp/connections", getMcpConnections);
aiStudioRouter.post("/mcp/connections", (req, res) => res.json({ success: true, connection: { id: "new_conn", ...req.body } }));
aiStudioRouter.patch("/mcp/connections/:id", (req, res) => res.json({ success: true, connection: { id: req.params.id, ...req.body } }));
aiStudioRouter.post("/mcp/connections/:id/connect", (req, res) => res.json({ success: true, connected: true }));
aiStudioRouter.post("/mcp/connections/:id/disconnect", (req, res) => res.json({ success: true, connected: false }));
aiStudioRouter.delete("/mcp/connections/:id", (req, res) => res.json({ success: true, deleted: true }));
aiStudioRouter.post("/mcp/connections/:id/tools/:toolName/execute", (req, res) => res.json({ success: true, result: { executed: true } }));

// Google Drive / MCP OAuth
aiStudioRouter.get("/mcp/oauth/google/auth-url", (req, res) => {
  const clientId = (req.query.clientId as string) || process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
  const redirectUri = (req.query.redirectUri as string) || process.env.GOOGLE_DRIVE_REDIRECT_URI || process.env.GOOGLE_REDIRECT_URI || "https://metissuite.tigrid.in/api/integrations/google/callback";
  const scope = (req.query.scopes as string) || "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
  const url = `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=consent`;
  res.json({ success: true, url, authUrl: url });
});
aiStudioRouter.post("/mcp/oauth/google/exchange-code", (req, res) => {
  res.json({ success: true, connected: true, service: "google-drive" });
});

aiStudioRouter.get("/mcp/oauth/google/callback", (req, res) => {
  const { code, state, error } = req.query;
  const targetOrigin = process.env.DASHBOARD_BASE_URL || "https://metissuite.tigrid.in";
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Google Authorization</title></head>
      <body>
        <h3>Google Authorization Completed</h3>
        <p>Closing window...</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: ${error ? "'LYNTELL_MCP_GOOGLE_AUTH_ERROR'" : "'LYNTELL_MCP_GOOGLE_AUTH_SUCCESS'"},
              code: ${JSON.stringify(code || null)},
              state: ${JSON.stringify(state || null)},
              error: ${JSON.stringify(error || null)}
            }, "*");
          }
          setTimeout(() => window.close(), 1000);
        </script>
      </body>
    </html>
  `);
});
