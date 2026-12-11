import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getClaudeMcpStatus, revokeClaudeMcpAccess } from "../lib/api";

interface ClaudeMcpSettingsProps {
  onToast: (toast: { message: string; type: "success" | "error" }) => void;
}

export function ClaudeMcpSettings({ onToast }: ClaudeMcpSettingsProps) {
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["claude-mcp-status"],
    queryFn: getClaudeMcpStatus,
    retry: 1,
  });

  const mcpUrl = data?.mcpServerUrl || "https://api.metissuiteai.app/mcp";
  const connections = data?.connections || [];
  const auditLogs = data?.recentAuditLogs || [];
  const isConnected = Boolean(data?.connected);

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(mcpUrl);
      setCopied(true);
      onToast({ message: "MCP Server URL copied to clipboard.", type: "success" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast({ message: "Could not copy URL automatically.", type: "error" });
    }
  }

  async function handleRevokeSingle(tokenId: string) {
    setRevokingId(tokenId);
    try {
      await revokeClaudeMcpAccess(tokenId);
      await refetch();
      onToast({ message: "Claude MCP connection revoked.", type: "success" });
    } catch {
      onToast({ message: "Failed to revoke connection.", type: "error" });
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeAll() {
    setRevokingAll(true);
    try {
      await revokeClaudeMcpAccess();
      await refetch();
      onToast({ message: "All Claude MCP connections revoked.", type: "success" });
    } catch {
      onToast({ message: "Failed to revoke all connections.", type: "error" });
    } finally {
      setRevokingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header Card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
              Settings → Integrations → AI Connections → Claude MCP
            </p>
            <h2 className="text-lg font-bold text-gray-900 mt-1">Claude Remote MCP Server</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Connect your MetisSuite ERP organization to your personal Claude account using OAuth 2.0 and Streamable HTTP MCP.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
              isConnected
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-gray-100 text-gray-600 border border-gray-200"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isConnected ? "bg-emerald-500" : "bg-gray-400"}`} />
            {isLoading ? "Checking..." : isConnected ? "Connected" : "Not Connected"}
          </span>
        </div>

        {/* MCP Server URL */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wide">
            MCP Server URL
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={mcpUrl}
              className="flex-1 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-sm font-mono text-gray-800"
            />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="px-4 py-2 bg-primary hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition cursor-pointer shrink-0"
            >
              {copied ? "Copied!" : "Copy URL"}
            </button>
          </div>
          <p className="text-[11px] text-gray-400">
            OAuth 2.0 discovery &amp; PKCE are configured automatically at this endpoint. No API keys required.
          </p>
        </div>

        {/* Connection Instructions */}
        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
          <h3 className="text-xs font-bold text-blue-950 uppercase tracking-wide">
            How to add MetisSuite as a Custom Connector in Claude
          </h3>
          <ol className="list-decimal list-inside text-xs text-blue-900 space-y-1.5 leading-relaxed">
            <li>Open <strong>Claude</strong> (claude.ai or Claude Desktop) and go to <strong>Settings → Connectors</strong>.</li>
            <li>Click <strong>Add custom connector</strong> and give it a name (e.g. <em>MetisSuite ERP</em>).</li>
            <li>Paste the <strong>MCP Server URL</strong> above (<code className="bg-white/80 px-1.5 py-0.5 rounded font-mono text-[11px]">{mcpUrl}</code>).</li>
            <li>Click <strong>Connect</strong> — Claude will redirect you to MetisSuite to sign in and authorize access for your organization.</li>
            <li>Once authorized, ask Claude about your projects, budgets, inventory, delayed tasks, or draft reports &amp; purchase orders.</li>
          </ol>
        </div>
      </div>

      {/* Active Connections */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900">Authorized Connections</h3>
            <p className="text-xs text-gray-500">
              Active OAuth sessions authorized to access your MetisSuite organization via Claude.
            </p>
          </div>
          {connections.length > 0 && (
            <button
              type="button"
              onClick={handleRevokeAll}
              disabled={revokingAll}
              className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition cursor-pointer"
            >
              {revokingAll ? "Revoking..." : "Revoke All Access"}
            </button>
          )}
        </div>

        {connections.length === 0 ? (
          <div className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-lg p-5 text-center">
            No active Claude MCP connections yet. Follow the instructions above to connect your Claude account.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
            {connections.map((conn) => (
              <div
                key={conn.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white hover:bg-gray-50/50"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-gray-900">{conn.clientName}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
                      {conn.scopes.join(", ")}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600">
                    Authorized user: <strong>{conn.userName || conn.userEmail || conn.userId}</strong>
                    {conn.userEmail ? ` (${conn.userEmail})` : ""}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Connected: {new Date(conn.connectedAt).toLocaleString()} · Last activity:{" "}
                    {conn.lastActivityAt ? new Date(conn.lastActivityAt).toLocaleString() : "No tool calls yet"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeSingle(conn.id)}
                  disabled={revokingId === conn.id}
                  className="px-3 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 rounded-lg transition cursor-pointer self-start sm:self-center"
                >
                  {revokingId === conn.id ? "Revoking..." : "Revoke Access"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent MCP Audit Activity */}
      {auditLogs.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-3">
          <h3 className="text-sm font-bold text-gray-900">Recent MCP Activity</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Action / Tool</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 text-gray-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono text-gray-800">
                      {log.toolName || log.action}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          log.status === "success"
                            ? "bg-emerald-50 text-emerald-700"
                            : log.status === "denied"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2 text-gray-500">
                      {log.latencyMs != null ? `${log.latencyMs}ms` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
