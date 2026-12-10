import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getVotelAgents,
  toggleVotelAgent,
  initiateVotelCall,
  searchVotelCalls,
  getVotelBookables,
  getVotelBookings,
  getVotelConversations,
  sendVotelSms,
  sendVotelEmail,
  getVotelWorkflowStatus,
} from "../lib/api";

export function VotelHub() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"agents" | "calling" | "appointments" | "conversations" | "workflows">("agents");

  // Call form state
  const [callGoal, setCallGoal] = useState("");
  const [callPhone, setCallPhone] = useState("");
  const [callContact, setCallContact] = useState("");
  const [callOpeningLine, setCallOpeningLine] = useState("");
  const [callSuccessMsg, setCallSuccessMsg] = useState<string | null>(null);

  // SMS form state
  const [smsTo, setSmsTo] = useState("");
  const [smsBody, setSmsBody] = useState("");
  const [smsSuccessMsg, setSmsSuccessMsg] = useState<string | null>(null);
  const [smsErrorMsg, setSmsErrorMsg] = useState<string | null>(null);

  // Email form state
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailSuccessMsg, setEmailSuccessMsg] = useState<string | null>(null);
  const [emailErrorMsg, setEmailErrorMsg] = useState<string | null>(null);

  // ── Queries ──
  const { data: agents = [], isLoading: loadingAgents } = useQuery({
    queryKey: ["votelAgents"],
    queryFn: getVotelAgents,
    enabled: activeTab === "agents" || activeTab === "workflows",
  });

  const { data: callsData, isLoading: loadingCalls, refetch: refetchCalls } = useQuery({
    queryKey: ["votelCalls"],
    queryFn: () => searchVotelCalls({ limit: 10 }),
    enabled: activeTab === "calling",
  });

  const { data: bookablesData, isLoading: loadingBookables } = useQuery({
    queryKey: ["votelBookables"],
    queryFn: getVotelBookables,
    enabled: activeTab === "appointments",
  });

  const { data: bookingsData, isLoading: loadingBookings } = useQuery({
    queryKey: ["votelBookings"],
    queryFn: () => getVotelBookings(),
    enabled: activeTab === "appointments",
  });

  const { data: conversationsData, isLoading: loadingConversations } = useQuery({
    queryKey: ["votelConversations"],
    queryFn: () => getVotelConversations({ limit: 15 }),
    enabled: activeTab === "conversations",
  });

  // Selected agent for workflow status
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const { data: workflowStatusData, isLoading: loadingWorkflow } = useQuery({
    queryKey: ["votelWorkflowStatus", selectedAgentId],
    queryFn: () => getVotelWorkflowStatus(selectedAgentId),
    enabled: Boolean(selectedAgentId) && activeTab === "workflows",
  });

  // ── Mutations ──
  const toggleAgentMutation = useMutation({
    mutationFn: ({ agentId, enabled }: { agentId: string; enabled: boolean }) =>
      toggleVotelAgent(agentId, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["votelAgents"] });
    },
  });

  const callMutation = useMutation({
    mutationFn: initiateVotelCall,
    onSuccess: (data) => {
      setCallSuccessMsg(data.message || "Outbound call initiated successfully!");
      setCallGoal("");
      setCallPhone("");
      setCallContact("");
      refetchCalls();
      setTimeout(() => setCallSuccessMsg(null), 8000);
    },
  });

  const smsMutation = useMutation({
    mutationFn: sendVotelSms,
    onSuccess: () => {
      setSmsSuccessMsg("SMS dispatched successfully!");
      setSmsErrorMsg(null);
      setSmsTo("");
      setSmsBody("");
      setTimeout(() => setSmsSuccessMsg(null), 6000);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to dispatch SMS";
      setSmsErrorMsg(msg);
      setSmsSuccessMsg(null);
    },
  });

  const emailMutation = useMutation({
    mutationFn: sendVotelEmail,
    onSuccess: () => {
      setEmailSuccessMsg("Email dispatched successfully via CRM!");
      setEmailErrorMsg(null);
      setEmailTo("");
      setEmailSubject("");
      setEmailBody("");
      setTimeout(() => setEmailSuccessMsg(null), 6000);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to dispatch email";
      setEmailErrorMsg(msg);
      setEmailSuccessMsg(null);
    },
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Operations Hub</h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Live Connected
            </span>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Manage your AI agents, voice calling, calendar bookings, unified conversations, and workflow automations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/crm"
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold transition"
          >
            <span>📊 CRM Deal Sync &amp; Stage Mapping</span>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { key: "agents", label: "AI Agents", icon: "🤖" },
          { key: "calling", label: "AI Calling", icon: "📞" },
          { key: "appointments", label: "Appointments", icon: "📅" },
          { key: "conversations", label: "Conversations & SMS", icon: "💬" },
          { key: "workflows", label: "Workflow Automation", icon: "⚡" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab.key
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ─── TAB 1: AI AGENTS ─── */}
      {activeTab === "agents" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Workspace Agents ({agents.length})</h2>
            <span className="text-xs text-slate-500">Real-time status synced with CRM</span>
          </div>

          {loadingAgents ? (
            <div className="flex items-center justify-center p-12 bg-white rounded-xl border border-slate-200">
              <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-sm text-slate-500">Loading AI agents from CRM...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {agents.map((agent: any) => (
                <div
                  key={agent.id}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-indigo-200 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900 text-base">{agent.name}</h3>
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                          agent.enabled
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {agent.enabled ? "Live" : "Draft"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono mt-1">ID: {agent.id.slice(0, 16)}...</p>
                    {agent.description && (
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2">{agent.description}</p>
                    )}
                    {agent.channels?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-3">
                        {agent.channels.map((ch: string) => (
                          <span key={ch} className="px-2 py-0.5 text-[10px] uppercase font-bold rounded bg-slate-100 text-slate-700">
                            {ch}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400">v{agent.version || "1.0"}</span>
                    <button
                      disabled={toggleAgentMutation.isPending}
                      onClick={() => toggleAgentMutation.mutate({ agentId: agent.id, enabled: !agent.enabled })}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        agent.enabled
                          ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                      }`}
                    >
                      {agent.enabled ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: AI CALLING ─── */}
      {activeTab === "calling" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Outbound call form */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <span>📞</span> Initiate Outbound Voice AI Call
            </h2>
            <p className="text-xs text-slate-500">
              The system builds an autonomous telephony agent to dial the recipient and achieve the specified objective.
            </p>

            {callSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {callSuccessMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                callMutation.mutate({
                  goal: callGoal,
                  phoneNumber: callPhone || undefined,
                  contact: callContact || undefined,
                  openingLine: callOpeningLine || undefined,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Call Goal / Instruction <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={callGoal}
                  onChange={(e) => setCallGoal(e.target.value)}
                  placeholder="e.g. Remind client about their upcoming meeting tomorrow at 2 PM and ask if they need to reschedule"
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Phone Number to Dial
                </label>
                <input
                  type="tel"
                  value={callPhone}
                  onChange={(e) => setCallPhone(e.target.value)}
                  placeholder="+1 (555) 123-4567"
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Contact Name / ID
                </label>
                <input
                  type="text"
                  value={callContact}
                  onChange={(e) => setCallContact(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Custom Opening Greeting (Optional)
                </label>
                <input
                  type="text"
                  value={callOpeningLine}
                  onChange={(e) => setCallOpeningLine(e.target.value)}
                  placeholder="Hi John, this is ACME Corp calling from our account management team."
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={callMutation.isPending}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {callMutation.isPending ? "Connecting to Telephony..." : "Start Outbound Call"}
              </button>
            </form>
          </div>

          {/* Call Logs & Transcripts */}
          <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Calls & Activity</h2>
              <button
                onClick={() => refetchCalls()}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Refresh
              </button>
            </div>

            {loadingCalls ? (
              <div className="flex items-center justify-center p-8">
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2" />
                <span className="text-xs text-slate-500">Querying CRM call logs...</span>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs whitespace-pre-wrap text-slate-700 leading-relaxed">
                {callsData?.calls || "No recorded calls found."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 3: APPOINTMENTS ─── */}
      {activeTab === "appointments" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Bookable Services & Calendars</h2>
            <p className="text-xs text-slate-500">Configured booking links synced from CRM scheduling system.</p>

            {loadingBookables ? (
              <div className="flex items-center justify-center p-8">
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2" />
                <span className="text-xs text-slate-500">Loading calendars...</span>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs whitespace-pre-wrap text-slate-700 leading-relaxed">
                {bookablesData?.bookables || "No active bookables."}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Scheduled Appointments</h2>
            <p className="text-xs text-slate-500">Current calendar bookings over the next 30 days.</p>

            {loadingBookings ? (
              <div className="flex items-center justify-center p-8">
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2" />
                <span className="text-xs text-slate-500">Loading bookings...</span>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs whitespace-pre-wrap text-slate-700 leading-relaxed">
                {bookingsData?.bookings || "No scheduled bookings found in this period."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 4: CONVERSATIONS & SMS ─── */}
      {activeTab === "conversations" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Dispatch Column: Email & SMS */}
          <div className="space-y-6">
            {/* Email Sender */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <span>📧</span> Direct Email Dispatch
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Ready (Verified)
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Send an immediate email via CRM connected sender: <code className="text-indigo-600 font-semibold">support@metissuiteai.app</code>
              </p>

              {emailSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  {emailSuccessMsg}
                </div>
              )}

              {emailErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {emailErrorMsg}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  emailMutation.mutate({ to: emailTo, subject: emailSubject, body: emailBody });
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Recipient Email or Contact <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="john.doe@acme.com or Contact Name"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Subject Line <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Consultation Summary & Proposal"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Message Body <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Dear John Doe,\n\nThank you for connecting with us today. Here are the next steps..."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={emailMutation.isPending}
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {emailMutation.isPending ? "Sending Email..." : "Send Email via CRM"}
                </button>
              </form>
            </div>

            {/* SMS Sender */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <span>✉️</span> Direct SMS Dispatch
              </h2>
              <p className="text-xs text-slate-500">Send an instant text message to a client or contact via CRM.</p>

              {smsSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  {smsSuccessMsg}
                </div>
              )}

              {smsErrorMsg && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                  <div className="font-semibold text-amber-800 flex items-center gap-1.5 mb-1">
                    <span>⚠️</span> SMS Dispatch Notice
                  </div>
                  <div>{smsErrorMsg}</div>
                  <div className="mt-2 text-[11px] text-amber-700 bg-amber-100/60 p-2 rounded">
                    <strong>Carrier Requirement:</strong> CRM accounts require an active SMS sender identity and an approved 10DLC Campaign under <em>Settings &gt; Channels</em> or <em>Settings &gt; Phone &gt; SMS</em> on Votel before carrier networks will accept outbound text messages.
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  smsMutation.mutate({ to: smsTo, body: smsBody });
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Recipient (Phone or Contact) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={smsTo}
                    onChange={(e) => setSmsTo(e.target.value)}
                    placeholder="+1 (555) 123-4567 or Contact Name"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Message Body <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={smsBody}
                    onChange={(e) => setSmsBody(e.target.value)}
                    placeholder="Hi John, your account summary and invoice are ready for review."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={smsMutation.isPending}
                  className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {smsMutation.isPending ? "Sending SMS..." : "Send SMS via CRM"}
                </button>
              </form>
            </div>
          </div>

          {/* Conversations feed */}
          <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Unified Inbox & Communication Feed</h2>
            <p className="text-xs text-slate-500">Live conversations across SMS, email, and web chat.</p>

            {loadingConversations ? (
              <div className="flex items-center justify-center p-8">
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2" />
                <span className="text-xs text-slate-500">Fetching conversations...</span>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs whitespace-pre-wrap text-slate-700 leading-relaxed">
                {conversationsData?.conversations || "No active conversations."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 5: WORKFLOW AUTOMATION ─── */}
      {activeTab === "workflows" && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Agent Workflow Automation</h2>
              <p className="text-xs text-slate-500">Inspect and test automation execution pipelines on Votel agents.</p>
            </div>
            <select
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="text-xs p-2 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="">Select an Agent...</option>
              {agents.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.enabled ? "Live" : "Draft"})
                </option>
              ))}
            </select>
          </div>

          {!selectedAgentId ? (
            <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-lg border border-dashed border-slate-300">
              Select an agent from the dropdown above to view its automation workflow triggers and status.
            </div>
          ) : loadingWorkflow ? (
            <div className="flex items-center justify-center p-8">
              <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2" />
              <span className="text-xs text-slate-500">Loading workflow status...</span>
            </div>
          ) : (
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs whitespace-pre-wrap text-slate-700 leading-relaxed">
              {workflowStatusData?.workflowStatus || "No workflow details returned."}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
