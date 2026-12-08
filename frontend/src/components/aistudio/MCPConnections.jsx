import { useState, useEffect } from "react";
import {
  Network,
  Plus,
  RefreshCw,
  Unplug,
  Trash2,
  Wrench,
  Play,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
  ExternalLink,
  Shield,
  Globe,
  Check,
  MessageSquare,
  BookOpen,
  FolderGit2,
  HardDrive,
  Sparkles,
  Receipt,
  Building,
  Settings2,
} from "lucide-react";
import {
  fetchMCPCatalog,
  fetchMCPConnections,
  createMCPConnection,
  connectAndDiscoverMCP,
  disconnectMCPConnection,
  updateMCPConnection,
  deleteMCPConnection,
  executeMCPTool,
  fetchGoogleOAuthUrl,
  exchangeGoogleOAuthCode,
  fetchSlackOAuthUrl,
  exchangeSlackOAuthCode,
  fetchZohoOAuthUrl,
  exchangeZohoOAuthCode,
  fetchZohoOrganizations,
  selectZohoOrganization,
  connectLyraZohoCRM,
  connectLyraZohoBooks,
  fetchLyraZohoStatus,
  disconnectLyraZoho,
} from "../../services/aiStudioApi";
const showNotification = (msg, type = "info") => {
  if (type === "error") console.error(msg);
  else console.log(msg);
};

const MCPConnections = () => {
  const [connections, setConnections] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState({});

  const originUrl = typeof window !== "undefined" ? window.location.origin : "";
  const defaultGoogleRedirect = `${originUrl}/api/ai/mcp/oauth/google/callback`;
  const defaultSlackRedirect = `${originUrl}/api/ai/mcp/oauth/slack/callback`;
  const defaultZohoRedirect = "https://metissuite.tigrid.in/api/ai/mcp/oauth/zoho/callback";

  // Add Server Form State
  const [formData, setFormData] = useState({
    name: "",
    serverUrl: "",
    transport: "streamable-http",
    authType: "none",
    token: "",
    headerName: "X-API-Key",
    apiKey: "",
    username: "",
    password: "",
    // OAuth 2.0 fields
    oauthProvider: "google", // "google" | "slack" | "zoho"
    oauthClientId: "",
    oauthClientSecret: "",
    oauthRedirectUri: defaultGoogleRedirect,
    oauthScopes: "",
    zohoRegion: "in", // "in" | "com" | "eu" | "au"
  });

  // Re-authorization target connection
  const [reauthorizingConn, setReauthorizingConn] = useState(null);

  // OAuth Authorization in progress / completion state
  const [oauthAuthorized, setOauthAuthorized] = useState(false);
  const [oauthTokens, setOauthTokens] = useState(null);
  const [authorizingOAuth, setAuthorizingOAuth] = useState(false);

  // Drawer / Inspection State
  const [selectedConn, setSelectedConn] = useState(null);
  const [isToolDrawerOpen, setIsToolDrawerOpen] = useState(false);
  const [testTool, setTestTool] = useState(null);
  const [testArgs, setTestArgs] = useState("{}");
  const [testResult, setTestResult] = useState(null);
  const [executingTool, setExecutingTool] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Zoho Org Picker Modal State
  const [zohoModalOpen, setZohoModalOpen] = useState(false);
  const [zohoOrgs, setZohoOrgs] = useState([]);
  const [selectedZohoOrgId, setSelectedZohoOrgId] = useState("");
  const [zohoOrgsLoading, setZohoOrgsLoading] = useState(false);
  const [zohoSavingOrg, setZohoSavingOrg] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [connList, catalogList] = await Promise.all([
        fetchMCPConnections(),
        fetchMCPCatalog().catch(() => []),
      ]);
      setConnections(connList || []);
      setCatalog(catalogList || []);
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to load MCP connections",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Listen for OAuth popup messages (Google, Slack, Zoho)
  useEffect(() => {
    const handleAuthMessage = async (event) => {
      if (
        event.data?.type === "LYNTELL_MCP_OAUTH_SUCCESS" ||
        event.data?.type === "LYNTELL_MCP_GOOGLE_AUTH_SUCCESS"
      ) {
        const { code, provider = formData.oauthProvider, status, toolsCount } = event.data;

        // For Zoho, the backend callback directly completes exchange and MCP discovery
        if (provider === "zoho") {
          setAuthorizingOAuth(false);
          setOauthAuthorized(true);
          showNotification(
            `Zoho MCP connected successfully! (${toolsCount || 0} tools discovered)`,
            "success"
          );
          if (reauthorizingConn) {
            setReauthorizingConn(null);
          }
          loadData();
          return;
        }

        if (code) {
          try {
            setAuthorizingOAuth(true);
            let tokenRes;
            if (provider === "slack") {
              tokenRes = await exchangeSlackOAuthCode({
                code,
                clientId: formData.oauthClientId || undefined,
                clientSecret: formData.oauthClientSecret || undefined,
                redirectUri: formData.oauthRedirectUri || defaultSlackRedirect,
              });
            } else {
              tokenRes = await exchangeGoogleOAuthCode({
                code,
                clientId: formData.oauthClientId || undefined,
                clientSecret: formData.oauthClientSecret || undefined,
                redirectUri: formData.oauthRedirectUri || defaultGoogleRedirect,
              });
            }

            if (tokenRes.success && tokenRes.credentials) {
              setOauthTokens(tokenRes.credentials);
              setOauthAuthorized(true);
              const label =
                provider === "slack"
                  ? "Slack Workspace"
                  : "Google Account";
              showNotification(`${label} authorized successfully!`, "success");
              if (reauthorizingConn) {
                setReauthorizingConn(null);
                loadData();
              }
            }
          } catch (exchangeErr) {
            showNotification(
              exchangeErr.response?.data?.message || "Failed to exchange authorization code",
              "error"
            );
          } finally {
            setAuthorizingOAuth(false);
          }
        }
      } else if (
        event.data?.type === "LYNTELL_MCP_OAUTH_ERROR" ||
        event.data?.type === "LYNTELL_MCP_GOOGLE_AUTH_ERROR"
      ) {
        showNotification(`OAuth Error: ${event.data.error}`, "error");
        setAuthorizingOAuth(false);
      }
    };

    window.addEventListener("message", handleAuthMessage);
    return () => window.removeEventListener("message", handleAuthMessage);
  }, [
    formData.oauthProvider,
    formData.oauthClientId,
    formData.oauthClientSecret,
    formData.oauthRedirectUri,
    defaultGoogleRedirect,
    defaultSlackRedirect,
    defaultZohoRedirect,
  ]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "oauthProvider") {
        setOauthAuthorized(false);
        setOauthTokens(null);
        if (value === "slack") {
          updated.oauthRedirectUri = defaultSlackRedirect;
        } else if (value === "zoho") {
          updated.oauthRedirectUri = defaultZohoRedirect;
        } else if (value === "google") {
          updated.oauthRedirectUri = defaultGoogleRedirect;
        }
      }
      return updated;
    });
  };

  const selectPreconfiguredTemplate = async (tpl) => {
    // 1-Click Connect for Zoho CRM or Zoho Books via Popup
    if (tpl.id === "zoho-crm" || tpl.id === "zoho-books") {
      try {
        const isCRM = tpl.id === "zoho-crm";
        const res = await fetchZohoOAuthUrl({
          serviceType: isCRM ? "crm" : "books",
          region: "in",
          redirectUri: defaultZohoRedirect,
        });
        if (res?.authUrl) {
          const width = 600;
          const height = 700;
          const left = window.screen.width / 2 - width / 2;
          const top = window.screen.height / 2 - height / 2;
          window.open(
            res.authUrl,
            "ZohoMCPAuthorization",
            `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,status=no`
          );
          return;
        }
      } catch (err) {
        showNotification(err.response?.data?.message || `Failed to initiate ${tpl.name} authorization`, "error");
        return;
      }
    }

    let redirect = defaultGoogleRedirect;
    if (tpl.provider === "slack") redirect = defaultSlackRedirect;
    if (tpl.provider === "zoho") redirect = defaultZohoRedirect;

    setFormData({
      name: tpl.name,
      serverUrl: tpl.defaultServerUrl,
      transport: tpl.transport || "streamable-http",
      authType: tpl.authType || "none",
      token: "",
      headerName: "X-API-Key",
      apiKey: "",
      username: "",
      password: "",
      oauthProvider: tpl.provider || "google",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthRedirectUri: redirect,
      oauthScopes: tpl.recommendedScopes ? tpl.recommendedScopes.join(",") : "",
      zohoRegion: "in",
    });
    setOauthAuthorized(false);
    setOauthTokens(null);
    setIsAddModalOpen(true);
  };

  const handleAuthorizeOAuth = async () => {
    try {
      setAuthorizingOAuth(true);
      let res;
      if (formData.oauthProvider === "slack") {
        res = await fetchSlackOAuthUrl({
          clientId: formData.oauthClientId || undefined,
          redirectUri: formData.oauthRedirectUri || defaultSlackRedirect,
        });
      } else if (formData.oauthProvider === "zoho") {
        res = await fetchZohoOAuthUrl({
          clientId: formData.oauthClientId || undefined,
          redirectUri: formData.oauthRedirectUri || defaultZohoRedirect,
          scopes: formData.oauthScopes || undefined,
          region: formData.zohoRegion || "in",
        });
      } else {
        res = await fetchGoogleOAuthUrl({
          clientId: formData.oauthClientId || undefined,
          redirectUri: formData.oauthRedirectUri || defaultGoogleRedirect,
        });
      }

      if (res.authUrl) {
        const width = 600;
        const height = 700;
        const left = window.screen.width / 2 - width / 2;
        const top = window.screen.height / 2 - height / 2;
        window.open(
          res.authUrl,
          `${formData.oauthProvider}Authorization`,
          `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,status=no`
        );
      }
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to initiate authorization",
        "error"
      );
      setAuthorizingOAuth(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.serverUrl.trim()) {
      showNotification("Please provide connection name and endpoint URL", "warning");
      return;
    }

    if (formData.authType === "oauth2" && !oauthAuthorized && !oauthTokens) {
      const providerLabel =
        formData.oauthProvider === "slack"
          ? "Slack"
          : formData.oauthProvider === "zoho"
            ? "Zoho"
            : "Google";
      showNotification(
        `Please authorize your ${providerLabel} account before saving`,
        "warning"
      );
      return;
    }

    try {
      let credentialsObj = null;
      if (formData.authType === "bearer" && formData.token) {
        credentialsObj = { token: formData.token };
      } else if (formData.authType === "apiKey" && formData.apiKey) {
        credentialsObj = {
          apiKey: formData.apiKey,
          headerName: formData.headerName || "X-API-Key",
        };
      } else if (formData.authType === "basic") {
        credentialsObj = {
          username: formData.username,
          password: formData.password,
        };
      } else if (formData.authType === "oauth2") {
        credentialsObj = oauthTokens || {
          provider: formData.oauthProvider,
          clientId: formData.oauthClientId,
          clientSecret: formData.oauthClientSecret,
          redirectUri: formData.oauthRedirectUri,
        };
      }

      const newConn = await createMCPConnection({
        name: formData.name.trim(),
        serverUrl: formData.serverUrl.trim(),
        transport: formData.transport || "streamable-http",
        authType: formData.authType || "none",
        credentials: credentialsObj,
      });

      showNotification("MCP Connection registered successfully", "success");
      setIsAddModalOpen(false);
      setFormData({
        name: "",
        serverUrl: "",
        transport: "streamable-http",
        authType: "none",
        token: "",
        headerName: "X-API-Key",
        apiKey: "",
        username: "",
        password: "",
        oauthProvider: "google",
        oauthClientId: "",
        oauthClientSecret: "",
        oauthRedirectUri: defaultGoogleRedirect,
      });
      setOauthAuthorized(false);
      setOauthTokens(null);
      loadData();

      if (newConn?.id) {
        handleConnect(newConn);
      }
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to create MCP connection",
        "error"
      );
    }
  };

  const handleConnect = async (record) => {
    setActionLoading((prev) => ({ ...prev, [record.id]: true }));
    try {
      const res = await connectAndDiscoverMCP(record.id);
      showNotification(res.message || "Connected & discovered tools!", "success");
      loadData();
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Connection to MCP server failed",
        "error"
      );
      loadData();
    } finally {
      setActionLoading((prev) => ({ ...prev, [record.id]: false }));
    }
  };

  const handleDisconnect = async (record) => {
    setActionLoading((prev) => ({ ...prev, [record.id]: true }));
    try {
      await disconnectMCPConnection(record.id);
      showNotification(`Disconnected from ${record.name}`, "info");
      loadData();
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to disconnect",
        "error"
      );
    } finally {
      setActionLoading((prev) => ({ ...prev, [record.id]: false }));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMCPConnection(deleteTarget.id);
      showNotification("Connection removed", "success");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to delete connection",
        "error"
      );
    }
  };

  const handleToggleEnable = async (record) => {
    try {
      const newEnabled = !record.enabled;
      await updateMCPConnection(record.id, { enabled: newEnabled });
      showNotification(
        `Connection ${newEnabled ? "enabled" : "disabled"}`,
        "success"
      );
      loadData();
    } catch (err) {
      showNotification("Failed to update status", "error");
    }
  };

  const openToolDrawer = (record) => {
    setSelectedConn(record);
    setTestTool(null);
    setTestResult(null);
    setIsToolDrawerOpen(true);
  };

  const handleExecuteTool = async () => {
    if (!selectedConn || !testTool) return;
    setExecutingTool(true);
    setTestResult(null);
    try {
      let parsed = {};
      try {
        parsed = JSON.parse(testArgs || "{}");
      } catch (_jsonErr) {
        showNotification("Invalid JSON arguments format", "error");
        setExecutingTool(false);
        return;
      }
      const res = await executeMCPTool(selectedConn.id, testTool.name, parsed);
      setTestResult(res);
      showNotification("Tool executed successfully", "success");
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message;
      setTestResult({ error: errMsg });
      showNotification("Tool execution failed", "error");
    } finally {
      setExecutingTool(false);
    }
  };

  const handleOpenZohoOrgModal = async () => {
    setZohoModalOpen(true);
    setZohoOrgsLoading(true);
    try {
      const res = await fetchZohoOrganizations();
      setZohoOrgs(res.organizations || []);
      setSelectedZohoOrgId(res.selectedOrgId || "");
    } catch (err) {
      showNotification(
        err.response?.data?.error || "Failed to load Zoho organizations",
        "error"
      );
    } finally {
      setZohoOrgsLoading(false);
    }
  };

  const handleSaveZohoOrg = async () => {
    if (!selectedZohoOrgId) {
      showNotification("Please select a Zoho Books organization", "warning");
      return;
    }
    const chosen = zohoOrgs.find((o) => String(o.organization_id) === String(selectedZohoOrgId));
    setZohoSavingOrg(true);
    try {
      await selectZohoOrganization(selectedZohoOrgId, chosen?.name || "");
      showNotification("Zoho Books organization configured for Lyra", "success");
      setZohoModalOpen(false);
      loadData();
    } catch (err) {
      showNotification(
        err.response?.data?.error || "Failed to save Zoho organization",
        "error"
      );
    } finally {
      setZohoSavingOrg(false);
    }
  };

  const renderTemplateIcon = (iconName) => {
    switch (iconName) {
      case "google-drive":
        return <HardDrive size={22} className="text-emerald-600" />;
      case "slack":
        return <MessageSquare size={22} className="text-purple-600" />;
      case "zoho":
        return <Receipt size={22} className="text-red-500" />;
      case "standards":
        return <BookOpen size={22} className="text-amber-600" />;
      case "github":
        return <FolderGit2 size={22} className="text-gray-800 dark:text-gray-200" />;
      default:
        return <Network size={22} className="text-blue-600" />;
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Network size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
              Model Context Protocol (MCP) Connections
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Connect external MCP servers (Google Drive, Slack, Zoho Books & CRM, Construction Standards) with OAuth 2.0 or token auth.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/60 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormData({
                name: "",
                serverUrl: "",
                transport: "streamable-http",
                authType: "none",
                token: "",
                headerName: "X-API-Key",
                apiKey: "",
                username: "",
                password: "",
                oauthProvider: "google",
                oauthClientId: "",
                oauthClientSecret: "",
                oauthRedirectUri: defaultGoogleRedirect,
              });
              setOauthAuthorized(false);
              setOauthTokens(null);
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={14} />
            <span>Custom Server</span>
          </button>
        </div>
      </div>

      {/* ─── SECTION: PRE-CONFIGURED MCP CATALOG ───────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-blue-600" />
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Pre-Configured MCP Integrations
            </h3>
          </div>
          <span className="text-xs text-gray-400">1-click select & authorize</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {catalog.map((tpl) => {
            const isInstalled = connections.some(
              (c) => c.name?.toLowerCase() === tpl.name?.toLowerCase()
            );

            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-blue-500/50 hover:shadow-xs transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-10 w-10 rounded-xl bg-gray-50 dark:bg-gray-700 flex items-center justify-center">
                      {renderTemplateIcon(tpl.icon)}
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                      {tpl.category}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                    {tpl.name}
                  </h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>

                  <ul className="mt-3 space-y-1">
                    {tpl.features?.map((f, idx) => (
                      <li
                        key={idx}
                        className="flex items-center gap-1.5 text-[10px] text-gray-600 dark:text-gray-400"
                      >
                        <Check size={11} className="text-emerald-500 shrink-0" />
                        <span className="truncate">{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
                  {isInstalled ? (
                    <span className="inline-flex w-full items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700/60 text-xs font-semibold text-gray-500 dark:text-gray-400">
                      <CheckCircle2 size={12} className="text-emerald-500" />
                      Configured
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => selectPreconfiguredTemplate(tpl)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Configure & Connect</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── SECTION: ACTIVE / CONFIGURED CONNECTIONS ──────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Network size={16} className="text-blue-600" />
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Your Organization's MCP Servers ({connections.length})
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-xs">
          {loading && connections.length === 0 ? (
            <div className="p-12 text-center">
              <Loader2 size={24} className="animate-spin text-blue-600 mx-auto mb-2" />
              <p className="text-xs text-gray-500">Loading MCP connections...</p>
            </div>
          ) : connections.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 mx-auto flex items-center justify-center">
                <Network size={24} />
              </div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                No Active MCP Servers
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                Pick a pre-configured service above (Google Drive, Slack, Zoho, Construction Standards) or connect your private server.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Server & Name</th>
                    <th className="px-4 py-3">Auth Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Discovered Tools</th>
                    <th className="px-4 py-3">Enabled</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {connections.map((conn) => {
                    const isConn = conn.status === "connected";
                    const isErr = conn.status === "error";
                    const toolCount = Array.isArray(conn.tools) ? conn.tools.length : 0;
                    const isLoadingAction = actionLoading[conn.id];

                    return (
                      <tr
                        key={conn.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-gray-700/30 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <Network size={14} className="text-blue-500 shrink-0" />
                            <span className="font-semibold text-gray-900 dark:text-white text-sm">
                              {conn.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5 font-mono truncate max-w-md">
                            {conn.serverUrl}
                          </p>
                          {(conn.zohoOrgName || conn.zohoOrgId) && (
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                              <Building size={11} className="shrink-0" />
                              <span>Zoho Org: {conn.zohoOrgName || conn.zohoOrgId}</span>
                            </div>
                          )}
                          {conn.zohoUserEmail && (
                            <div className="mt-0.5 text-[10px] text-gray-500 dark:text-gray-400 font-mono">
                              Auth User: {conn.zohoUserEmail}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide ${conn.authType === "oauth2"
                                ? "bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800"
                                : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                              }`}
                          >
                            {conn.authType === "oauth2" ? "OAuth 2.0" : conn.authType}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            {isConn ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 size={11} />
                                CONNECTED
                              </span>
                            ) : conn.status === "authorized" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                                <CheckCircle2 size={11} />
                                AUTHORIZED
                              </span>
                            ) : isErr ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800"
                                title={conn.lastError || "Connection error"}
                              >
                                <XCircle size={11} />
                                {conn.lastError && conn.lastError.includes("expired")
                                  ? "EXPIRED"
                                  : "ERROR"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                                DISCONNECTED
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => openToolDrawer(conn)}
                            disabled={toolCount === 0}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <Wrench size={12} className="text-blue-500" />
                            <span>{toolCount} Tools</span>
                          </button>
                        </td>

                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleEnable(conn)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${conn.enabled ? "bg-blue-600" : "bg-gray-300 dark:bg-gray-600"
                              }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${conn.enabled ? "translate-x-4" : "translate-x-0"
                                }`}
                            />
                          </button>
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Reauthorize button for OAuth connections */}
                            {conn.authType === "oauth2" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReauthorizingConn(conn);
                                  setFormData((prev) => ({
                                    ...prev,
                                    name: conn.name,
                                    serverUrl: conn.serverUrl,
                                    authType: "oauth2",
                                    oauthProvider: conn.serviceType?.includes("zoho") || conn.name?.toLowerCase().includes("zoho") ? "zoho" : "google",
                                    oauthRedirectUri: defaultZohoRedirect,
                                    oauthScopes: conn.name?.toLowerCase().includes("crm")
                                      ? "ZohoCRM.modules.all,ZohoCRM.settings.all,ZohoMCP.tool.execute"
                                      : "ZohoBooks.fullaccess.all,ZohoMCP.tool.execute",
                                  }));
                                  setIsAddModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-xs font-semibold transition-colors cursor-pointer"
                                title="Re-authorize Zoho Account"
                              >
                                <RefreshCw size={12} />
                                <span>Reauthorize</span>
                              </button>
                            )}

                            {conn.name?.toLowerCase().includes("zoho") && (
                              <button
                                type="button"
                                onClick={handleOpenZohoOrgModal}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-xs font-semibold transition-colors cursor-pointer"
                                title="Select Zoho Books Organization"
                              >
                                <Settings2 size={12} />
                                <span>Org</span>
                              </button>
                            )}

                            {isConn ? (
                              <button
                                type="button"
                                onClick={() => handleDisconnect(conn)}
                                disabled={isLoadingAction}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {isLoadingAction ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Unplug size={12} />
                                )}
                                <span>Disconnect</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleConnect(conn)}
                                disabled={isLoadingAction}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {isLoadingAction ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <RefreshCw size={12} />
                                )}
                                <span>Connect & Discover</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(conn)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Delete MCP Connection"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add MCP Server Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <Network size={18} className="text-blue-600" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  Configure MCP Server
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-xl flex items-start gap-2.5">
                <Globe size={16} className="text-blue-600 shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
                  Connect any Streamable HTTP or SSE MCP server. For Google Drive, Slack, or Zoho Books/CRM, select <strong>OAuth 2.0</strong> to authorize access.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Connection Name *
                </label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="e.g. Zoho Books MCP, Google Drive MCP, or Slack Team MCP"
                  value={formData.name}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Server Endpoint URL *
                </label>
                <input
                  type="url"
                  name="serverUrl"
                  required
                  placeholder="https://mcp.yourserver.com/sse or http://10.0.1.50:8000/mcp"
                  value={formData.serverUrl}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Transport
                  </label>
                  <select
                    name="transport"
                    value={formData.transport}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden focus:border-blue-500"
                  >
                    <option value="streamable-http">Streamable HTTP</option>
                    <option value="sse">Server-Sent Events (SSE)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Authentication
                  </label>
                  <select
                    name="authType"
                    value={formData.authType}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-medium"
                  >
                    <option value="none">None (Public / Mesh)</option>
                    <option value="bearer">Bearer Token</option>
                    <option value="apiKey">API Key Header</option>
                    <option value="basic">Basic Auth</option>
                    <option value="oauth2">OAuth 2.0 (Google, Slack, Zoho)</option>
                  </select>
                </div>
              </div>

              {/* Dynamic Auth fields */}
              {formData.authType === "bearer" && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Bearer Token
                  </label>
                  <input
                    type="password"
                    name="token"
                    placeholder="eyJhbGciOi..."
                    value={formData.token}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden focus:border-blue-500"
                  />
                </div>
              )}

              {formData.authType === "apiKey" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Header Name
                    </label>
                    <input
                      type="text"
                      name="headerName"
                      value={formData.headerName}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      API Key
                    </label>
                    <input
                      type="password"
                      name="apiKey"
                      placeholder="Secret key"
                      value={formData.apiKey}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {formData.authType === "basic" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      name="username"
                      value={formData.username}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* OAuth 2.0 Multi-Provider Flow */}
              {formData.authType === "oauth2" && (
                <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/50 dark:bg-purple-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield size={16} className="text-purple-600" />
                      <span className="text-xs font-bold text-gray-900 dark:text-white">
                        OAuth 2.0 Provider
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleInputChange({ target: { name: "oauthProvider", value: "google" } })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${formData.oauthProvider === "google"
                            ? "bg-purple-600 text-white shadow-xs"
                            : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                          }`}
                      >
                        Google Drive
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleInputChange({ target: { name: "oauthProvider", value: "slack" } })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${formData.oauthProvider === "slack"
                            ? "bg-purple-600 text-white shadow-xs"
                            : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                          }`}
                      >
                        Slack
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleInputChange({ target: { name: "oauthProvider", value: "zoho" } })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${formData.oauthProvider === "zoho"
                            ? "bg-purple-600 text-white shadow-xs"
                            : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                          }`}
                      >
                        Zoho
                      </button>
                    </div>
                  </div>

                  {formData.oauthProvider === "zoho" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Zoho Data Center / Region
                        </label>
                        <select
                          name="zohoRegion"
                          value={formData.zohoRegion || "in"}
                          onChange={handleInputChange}
                          className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                        >
                          <option value="in">India (.in - accounts.zoho.in)</option>
                          <option value="com">US / Global (.com - accounts.zoho.com)</option>
                          <option value="eu">Europe (.eu - accounts.zoho.eu)</option>
                          <option value="au">Australia (.au - accounts.zoho.com.au)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Zoho OAuth Scopes
                        </label>
                        <input
                          type="text"
                          name="oauthScopes"
                          value={formData.oauthScopes}
                          onChange={handleInputChange}
                          placeholder="e.g. ZohoBooks.fullaccess.all,ZohoMCP.tool.execute"
                          className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden font-mono"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      {formData.oauthProvider === "slack"
                        ? "Slack App Client ID"
                        : formData.oauthProvider === "zoho"
                          ? "Zoho Client ID"
                          : "Google OAuth Client ID"}
                    </label>
                    <input
                      type="text"
                      name="oauthClientId"
                      placeholder={
                        formData.oauthProvider === "slack"
                          ? "e.g. 10330345113254.10330369509142 (or leave empty for server default)"
                          : formData.oauthProvider === "zoho"
                            ? "e.g. 1000.RLGJDF46ZXB7CM2JHBRTGB9ILFU49Z (or leave empty for server default)"
                            : "e.g. 123456789-abc.apps.googleusercontent.com (or leave empty for server default)"
                      }
                      value={formData.oauthClientId}
                      onChange={handleInputChange}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      {formData.oauthProvider === "slack"
                        ? "Slack App Client Secret"
                        : formData.oauthProvider === "zoho"
                          ? "Zoho Client Secret"
                          : "Google OAuth Client Secret"}
                    </label>
                    <input
                      type="password"
                      name="oauthClientSecret"
                      placeholder="Secret key (or leave empty to use server default)"
                      value={formData.oauthClientSecret}
                      onChange={handleInputChange}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Redirect URI
                    </label>
                    <input
                      type="text"
                      name="oauthRedirectUri"
                      value={formData.oauthRedirectUri}
                      onChange={handleInputChange}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-400 font-mono"
                    />
                    <p className="text-[10px] text-gray-400 mt-1">
                      Add this exact Redirect URL in your {formData.oauthProvider === "slack" ? "Slack API App > OAuth" : formData.oauthProvider === "zoho" ? "Zoho API Console" : "Google Cloud Console"}.
                    </p>
                  </div>

                  <div className="pt-2">
                    {oauthAuthorized ? (
                      <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                        <Check size={14} className="text-emerald-600" />
                        <span>
                          {formData.oauthProvider === "slack"
                            ? "Slack Workspace"
                            : formData.oauthProvider === "zoho"
                              ? "Zoho Account"
                              : "Google Account"}{" "}
                          Authorized!
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAuthorizeOAuth}
                        disabled={authorizingOAuth}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-xs font-bold text-white shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {authorizingOAuth ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : formData.oauthProvider === "slack" ? (
                          <MessageSquare size={14} />
                        ) : formData.oauthProvider === "zoho" ? (
                          <Receipt size={14} />
                        ) : (
                          <ExternalLink size={14} />
                        )}
                        <span>
                          Authorize{" "}
                          {formData.oauthProvider === "slack"
                            ? "Slack Workspace"
                            : formData.oauthProvider === "zoho"
                              ? "Zoho Account"
                              : "Google Account"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                >
                  Save & Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xl w-full max-w-sm p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="h-9 w-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center shrink-0">
                <Trash2 size={18} />
              </div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                Delete Connection?
              </h3>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Are you sure you want to remove <strong>{deleteTarget.name}</strong>? Lyra will no longer be able to call its discovered tools.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discovered Tools Drawer */}
      {isToolDrawerOpen && selectedConn && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs">
          <div className="w-full max-w-xl bg-white dark:bg-gray-800 h-full shadow-2xl flex flex-col border-l border-gray-200 dark:border-gray-700 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <Wrench size={16} className="text-blue-600" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  Tools Discovered: {selectedConn.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsToolDrawerOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedConn.tools?.length || 0} tool(s) registered and ready for execution:
              </p>

              {selectedConn.tools?.map((tool) => (
                <div
                  key={tool.name}
                  className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/40 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                        {tool.name}
                      </span>
                      <p className="text-xs text-gray-700 dark:text-gray-300 mt-1.5">
                        {tool.description || "No description provided."}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setTestTool(tool);
                        setTestArgs(
                          JSON.stringify(
                            tool.inputSchema?.properties
                              ? Object.keys(tool.inputSchema.properties).reduce(
                                (acc, k) => ({ ...acc, [k]: "" }),
                                {}
                              )
                              : {},
                            null,
                            2
                          )
                        );
                        setTestResult(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <Play size={10} />
                      <span>Test</span>
                    </button>
                  </div>

                  {tool.inputSchema && (
                    <details className="text-[11px] text-gray-500">
                      <summary className="cursor-pointer font-semibold text-gray-600 dark:text-gray-400">
                        View Input Schema
                      </summary>
                      <pre className="mt-1 p-2.5 bg-gray-100 dark:bg-gray-900 rounded-lg overflow-x-auto font-mono text-[11px]">
                        {JSON.stringify(tool.inputSchema, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ))}

              {/* Interactive Tool Test Playground */}
              {testTool && (
                <div className="p-4 rounded-xl border-2 border-blue-500 bg-white dark:bg-gray-900 space-y-3 mt-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      Live Execute: {testTool.name}
                    </span>
                    <button
                      type="button"
                      onClick={handleExecuteTool}
                      disabled={executingTool}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {executingTool ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Play size={12} />
                      )}
                      <span>Run Tool</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Arguments (JSON format)
                    </label>
                    <textarea
                      rows={4}
                      value={testArgs}
                      onChange={(e) => setTestArgs(e.target.value)}
                      className="w-full p-2.5 font-mono text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-hidden"
                    />
                  </div>

                  {testResult && (
                    <div>
                      <span className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                        Result
                      </span>
                      <pre className="p-2.5 bg-gray-900 text-gray-200 text-[11px] font-mono rounded-lg overflow-x-auto max-h-48">
                        {JSON.stringify(testResult, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Zoho Books Organization Picker Modal */}
      {zohoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xl max-w-md w-full overflow-hidden">
            <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/40 flex items-center justify-center">
                  <Receipt size={18} className="text-red-500" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    Select Zoho Books Organization
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Choose which Zoho organization Lyra queries for live invoices & bills.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setZohoModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {zohoOrgsLoading ? (
                <div className="py-8 text-center space-y-2">
                  <Loader2 size={24} className="animate-spin text-blue-600 mx-auto" />
                  <p className="text-xs text-gray-500">Fetching accessible organizations from Zoho...</p>
                </div>
              ) : zohoOrgs.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-500">
                  No Zoho Books organizations found for this authorized account.
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {zohoOrgs.map((org) => {
                    const isSelected = String(selectedZohoOrgId) === String(org.organization_id);
                    return (
                      <label
                        key={org.organization_id}
                        onClick={() => setSelectedZohoOrgId(String(org.organization_id))}
                        className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold"
                            : "border-gray-200 dark:border-gray-700 hover:border-gray-300 text-gray-700 dark:text-gray-300"
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="font-medium text-gray-900 dark:text-white">
                            {org.name}
                          </div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400">
                            Org ID: {org.organization_id} • Currency: {org.currency_code}
                          </div>
                        </div>
                        {isSelected && (
                          <CheckCircle2 size={16} className="text-blue-600 shrink-0" />
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-900/50 border-t border-gray-100 dark:border-gray-700 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setZohoModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={zohoSavingOrg || !selectedZohoOrgId}
                onClick={handleSaveZohoOrg}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {zohoSavingOrg && <Loader2 size={13} className="animate-spin" />}
                <span>Save Organization</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MCPConnections;
