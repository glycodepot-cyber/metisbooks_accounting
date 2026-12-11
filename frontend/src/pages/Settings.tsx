import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getIntegrationStatus,
  connectVotel,
  disconnectInstallation,
  getGoogleDriveStatus,
  getGoogleDriveAuthUrl,
  updateGoogleDriveSettings,
  disconnectGoogleDrive,
  createVotelSubaccount,
  createContact,
  type GoogleDriveStatus,
} from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";
import { Toast } from "../components/Toast";
import OrgForm from "./OrgForm";
import { Profile } from "./Profile";
import { ClaudeMcpSettings } from "../components/ClaudeMcpSettings";
import { VotelEmailSettings } from "../components/VotelEmailSettings";

type SettingsSection = "brand" | "profile" | "crm" | "forms" | "subaccount" | "drive" | "email-provider" | "ai-connections";

interface ToastState {
  message: string;
  type: "success" | "error";
}

export function Settings() {
  const [activeSection, setActiveSection] = useState<SettingsSection>("brand");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Google Drive Integration State
  const [gdriveFolderName, setGdriveFolderName] = useState("MetisSuite Financial Documents");
  const [gdriveFolderId, setGdriveFolderId] = useState("");
  const [savingGDrive, setSavingGDrive] = useState(false);
  const [connectingGDrive, setConnectingGDrive] = useState(false);

  // Create Subaccount Form State
  const [subForm, setSubForm] = useState({
    businessName: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    website: "",
    address: "",
    suiteRoomNo: "",
    city: "",
    state: "",
    postalCode: "",
    country: "USA",
    timeZone: "America/New_York",
  });
  const [creatingSubaccount, setCreatingSubaccount] = useState(false);
  const [createdSubaccount, setCreatedSubaccount] = useState<{
    id: string;
    businessName: string;
    email: string;
  } | null>(null);

  // Customer Intake Form State (stores to DB & syncs to CRM)
  const [customerForm, setCustomerForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    source: "Website" as "Website" | "Referral" | "Walk-in" | "Phone Call" | "Social Media",
    notes: "",
  });
  const [submittingCustomerForm, setSubmittingCustomerForm] = useState(false);
  const [submittedCustomer, setSubmittedCustomer] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);

  async function handleSubmitCustomerForm(e: React.FormEvent) {
    e.preventDefault();
    if (!customerForm.firstName.trim()) {
      setToast({ message: "Please enter the customer's first name.", type: "error" });
      return;
    }
    if (!customerForm.email.trim() && !customerForm.phone.trim()) {
      setToast({ message: "Please enter at least an email or phone number.", type: "error" });
      return;
    }

    setSubmittingCustomerForm(true);
    setSubmittedCustomer(null);
    try {
      const created = await createContact({
        firstName: customerForm.firstName.trim(),
        lastName: customerForm.lastName.trim(),
        email: customerForm.email.trim(),
        phone: customerForm.phone.trim(),
        source: customerForm.source,
        notes: customerForm.notes.trim(),
      });
      const fullName = `${customerForm.firstName.trim()} ${customerForm.lastName.trim()}`.trim();
      setSubmittedCustomer({
        id: String((created as any)?.id || "saved"),
        name: fullName,
        email: customerForm.email.trim(),
      });
      setToast({
        message: `Customer "${fullName}" saved to database & synced to CRM!`,
        type: "success",
      });
      setCustomerForm({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        source: "Website",
        notes: "",
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to submit customer details.";
      setToast({ message: msg, type: "error" });
    } finally {
      setSubmittingCustomerForm(false);
    }
  }

  async function handleCreateSubaccount(e: React.FormEvent) {
    e.preventDefault();
    if (!subForm.businessName.trim() || !subForm.firstName.trim() || !subForm.lastName.trim() || !subForm.email.trim()) {
      setToast({ message: "Please fill in Business Name, Owner Name, and Email.", type: "error" });
      return;
    }
    setCreatingSubaccount(true);
    setCreatedSubaccount(null);
    try {
      const res = await createVotelSubaccount({
        businessName: subForm.businessName.trim(),
        firstName: subForm.firstName.trim(),
        lastName: subForm.lastName.trim(),
        email: subForm.email.trim(),
        phone: subForm.phone.trim() || undefined,
        website: subForm.website.trim() || undefined,
        address: [subForm.address.trim(), subForm.suiteRoomNo.trim()].filter(Boolean).join(", ") || undefined,
        city: subForm.city.trim() || undefined,
        state: subForm.state.trim() || undefined,
        postalCode: subForm.postalCode.trim() || undefined,
        country: subForm.country.trim() || undefined,
        timeZone: subForm.timeZone.trim() || undefined,
      });
      setCreatedSubaccount(res.subaccount);
      setToast({ message: res.message, type: "success" });
      setSubForm({
        businessName: "",
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        website: "",
        address: "",
        suiteRoomNo: "",
        city: "",
        state: "",
        postalCode: "",
        country: "USA",
        timeZone: "America/New_York",
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create subaccount.";
      setToast({ message: msg, type: "error" });
    } finally {
      setCreatingSubaccount(false);
    }
  }

  const {
    data: integration,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["integrationStatus"],
    queryFn: () => getIntegrationStatus(),
    retry: 1,
  });

  async function handleConnectVotel(e: React.FormEvent) {
    e.preventDefault();
    if (!apiKeyInput.trim()) {
      setToast({ message: "Please provide your CRM API Key.", type: "error" });
      return;
    }

    setConnecting(true);
    try {
      const fallbackTenant = localStorage.getItem("df_location_id") || "";
      await connectVotel(fallbackTenant, apiKeyInput.trim());
      setToast({ message: "Connected to CRM successfully!", type: "success" });
      setApiKeyInput("");
      refetch();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to connect to CRM.";
      setToast({ message, type: "error" });
    } finally {
      setConnecting(false);
    }
  }

  const {
    data: gdriveStatus,
    isLoading: loadingGDrive,
    refetch: refetchGDrive,
  } = useQuery<GoogleDriveStatus>({
    queryKey: ["googleDriveStatus"],
    queryFn: async () => {
      const st = await getGoogleDriveStatus();
      if (st.folderName) setGdriveFolderName(st.folderName);
      if (st.folderId) setGdriveFolderId(st.folderId);
      return st;
    },
    retry: 1,
  });

  // Handle OAuth / Demo return callback in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gdriveConnected = params.get("gdrive_connected");

    if (gdriveConnected === "true") {
      setActiveSection("drive");
      refetchGDrive().then(() => {
        setToast({ message: "Google Drive connected successfully!", type: "success" });
        // Clean up URL query parameters without reloading
        const newUrl = window.location.pathname;
        window.history.replaceState({}, document.title, newUrl);
      });
    }
  }, []);

  async function handleConnectGoogleDrive() {
    setConnectingGDrive(true);
    try {
      const res = await getGoogleDriveAuthUrl();
      if (res.url && res.url.startsWith("http")) {
        window.location.href = res.url;
      } else {
        setToast({ message: "Could not retrieve Google authorization URL. Please check credentials.", type: "error" });
      }
    } catch {
      setToast({ message: "Failed to connect to Google Drive service.", type: "error" });
    } finally {
      setConnectingGDrive(false);
    }
  }

  async function handleSaveGDriveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingGDrive(true);
    try {
      await updateGoogleDriveSettings({
        folderName: gdriveFolderName,
        folderId: gdriveFolderId,
      });
      await refetchGDrive();
      setToast({ message: "Google Drive folder configuration saved.", type: "success" });
    } catch {
      setToast({ message: "Failed to update Google Drive settings.", type: "error" });
    } finally {
      setSavingGDrive(false);
    }
  }

  async function handleDisconnectGDrive() {
    try {
      await disconnectGoogleDrive();
      await refetchGDrive();
      setToast({ message: "Google Drive integration disconnected.", type: "success" });
    } catch {
      setToast({ message: "Error disconnecting Google Drive.", type: "error" });
    }
  }

  async function handleDisconnect() {
    setShowConfirm(false);
    setDisconnecting(true);
    try {
      await disconnectInstallation();
      setToast({ message: "Integration disconnected successfully.", type: "success" });
      refetch();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to disconnect. Please try again.";
      setToast({ message, type: "error" });
    } finally {
      setDisconnecting(false);
    }
  }

  const navItems: { id: SettingsSection; label: string; description: string }[] = [
    { id: "brand", label: "Brand Identity Form", description: "Business info & branding" },
    { id: "profile", label: "Profile", description: "Account & personal details" },
    { id: "crm", label: "CRM connect", description: "CRM & API setup" },
    // { id: "forms", label: "Customer Form", description: "Capture & sync customer details" },
    // { id: "subaccount", label: "Create Subaccount", description: "Provision client subaccount" },
    { id: "drive", label: "Drive Connect", description: "Google Drive cloud sync" },
    { id: "email-provider", label: "Email Provider (Votel)", description: "Send emails via Votel" },
    { id: "ai-connections", label: "AI Connections (Claude MCP)", description: "Remote MCP for Claude" },
  ];

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500 mt-1 text-sm">
          Manage your brand identity, profile, CRM integration, and cloud drive connections
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Settings Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-xl border border-gray-200 shadow-sm p-2.5 space-y-1">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg transition-colors cursor-pointer flex flex-col ${isActive
                    ? "bg-primary text-white shadow-xs"
                    : "text-gray-700 hover:bg-gray-100"
                  }`}
              >
                <span className="text-sm font-semibold">{item.label}</span>
                <span
                  className={`text-[11px] mt-0.5 ${isActive ? "text-white/80" : "text-gray-500"
                    }`}
                >
                  {item.description}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active Section Content on the Side */}
        <div className="flex-1 min-w-0 w-full">
          {activeSection === "brand" && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <OrgForm
                embedded
                onSaved={() =>
                  setToast({
                    message: "Brand identity details saved successfully!",
                    type: "success",
                  })
                }
              />
            </div>
          )}

          {activeSection === "profile" && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <Profile />
            </div>
          )}

          {activeSection === "crm" && (
            <div className="max-w-2xl space-y-6">
              {/* Connection Card */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <div className="flex items-start justify-between mb-6">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      CRM Connection
                    </h2>
                    <p className="text-sm text-gray-500 mt-0.5">
                      API Key integration per business tenant
                    </p>
                  </div>
                  {isLoading && (
                    <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mt-0.5" />
                  )}
                  {!isLoading && !error && integration && (
                    <StatusBadge status={integration.status} />
                  )}
                  {error && <StatusBadge status="error" />}
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                    <p className="text-sm text-red-700 font-medium">
                      Unable to fetch integration status
                    </p>
                    <p className="text-xs text-red-500 mt-1">
                      {error instanceof Error
                        ? error.message
                        : "An error occurred while fetching the integration status."}
                    </p>
                  </div>
                )}

                {/* Active Tenant Information */}
                {!isLoading && !error && integration?.status === "active" && (
                  <div className="mb-5 bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-semibold uppercase text-green-700 tracking-wider">Connected Business Tenant</span>
                        <p className="text-base font-bold text-gray-900 mt-0.5">{integration.tenantId}</p>
                      </div>
                      {integration.installedAt && (
                        <div className="text-right">
                          <span className="text-xs text-gray-500">Connected since</span>
                          <p className="text-xs text-gray-700 font-medium">
                            {new Date(integration.installedAt).toLocaleDateString()}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Connect Form (when not connected or updating) */}
                <form onSubmit={handleConnectVotel} className="space-y-4 mb-6">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      CRM API Key <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      placeholder={integration?.status === "active" ? "CRM is already connected" : "Paste CRM API Key..."}
                      value={apiKeyInput}
                      disabled={integration?.status === "active"}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:ring-blue-500 focus:border-blue-500 font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Validated directly against CRM API and stored encrypted with AES-256-GCM.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={connecting || integration?.status === "active"}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    {connecting
                      ? "Validating & Connecting..."
                      : integration?.status === "active"
                      ? "Connected"
                      : "Save & Connect CRM"}
                  </button>
                </form>

                {/* Action Buttons */}
                <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
                  {!showConfirm && (
                    <button
                      onClick={() => setShowConfirm(true)}
                      disabled={disconnecting || integration?.status !== "active"}
                      className="flex items-center gap-2 px-4 py-2 bg-white text-red-600 border border-red-200 text-sm font-medium rounded-lg hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      {disconnecting ? "Disconnecting..." : "Disconnect"}
                    </button>
                  )}

                  {showConfirm && (
                    <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
                      <p className="text-sm text-red-700 font-medium">Are you sure?</p>
                      <button
                        onClick={handleDisconnect}
                        className="text-sm font-semibold text-red-700 hover:text-red-900 underline"
                      >
                        Yes, disconnect
                      </button>
                      <button
                        onClick={() => setShowConfirm(false)}
                        className="text-sm text-gray-500 hover:text-gray-700 underline ml-1"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {/* API Configuration */}
              {/* <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <h2 className="text-base font-semibold text-gray-900 mb-4">
                  API Configuration
                </h2>
                <dl className="space-y-4">
                  <div>
                    <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                      Backend URL
                    </dt>
                    <dd className="text-sm font-mono text-gray-800 bg-gray-50 border border-gray-200 px-3 py-2 rounded-lg">
                      {import.meta.env.VITE_API_URL ?? window.location.origin}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                      Integration Endpoint
                    </dt>
                    <dd className="text-sm font-mono text-gray-800 bg-gray-50 border border-gray-200 px-3 py-2 rounded-lg">
                      /api/v1/integrations/highlevel/status
                    </dd>
                  </div>
                </dl>
              </div> */}
            </div>
          )}

          {activeSection === "forms" && (
            <div className="max-w-2xl space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <div className="mb-6">
                  <h2 className="text-base font-semibold text-gray-900">
                    Customer Details Form
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Enter customer details below or share the public full-page link on your website. Submissions are stored in your organization database and synced directly to your connected CRM.
                  </p>
                </div>

                {/* Public Shareable Website Link */}
                <div className="mb-5 p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-900">
                      Public Website Form Link (No Login Required)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}/form`;
                          navigator.clipboard?.writeText(url);
                          setToast({ message: "Public form link copied to clipboard!", type: "success" });
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition cursor-pointer"
                      >
                        Copy Link
                      </button>
                      <a
                        href="/form"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
                      >
                        Open Form ↗
                      </a>
                    </div>
                  </div>
                  <div className="text-xs font-mono text-indigo-800 bg-white/90 border border-indigo-200/80 rounded-lg px-3 py-1.5 truncate">
                    {`${window.location.origin}/form`}
                  </div>
                </div>

                {submittedCustomer && (
                  <div className="mb-5 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-1">
                    <p className="font-bold">✓ Customer Saved &amp; Synced</p>
                    <p>
                      <span className="font-semibold">Customer:</span> {submittedCustomer.name}
                      {submittedCustomer.email ? ` (${submittedCustomer.email})` : ""}
                    </p>
                    <p>
                      <span className="font-semibold">Record ID:</span>{" "}
                      <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-200 font-mono">
                        {submittedCustomer.id}
                      </code>
                    </p>
                  </div>
                )}

                <form onSubmit={handleSubmitCustomerForm} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        First Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Sarah"
                        value={customerForm.firstName}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, firstName: e.target.value })
                        }
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Mitchell"
                        value={customerForm.lastName}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, lastName: e.target.value })
                        }
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="customer@company.com"
                        value={customerForm.email}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, email: e.target.value })
                        }
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+1 (555) 123-4567"
                        value={customerForm.phone}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, phone: e.target.value })
                        }
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      Lead Source
                    </label>
                    <select
                      value={customerForm.source}
                      onChange={(e) =>
                        setCustomerForm({
                          ...customerForm,
                          source: e.target.value as typeof customerForm.source,
                        })
                      }
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Website">Website</option>
                      <option value="Referral">Referral</option>
                      <option value="Walk-in">Walk-in</option>
                      <option value="Phone Call">Phone Call</option>
                      <option value="Social Media">Social Media</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      Notes / Details
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Additional customer requirements, address, or enquiry notes..."
                      value={customerForm.notes}
                      onChange={(e) =>
                        setCustomerForm({ ...customerForm, notes: e.target.value })
                      }
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submittingCustomerForm}
                      className="px-5 py-2.5 bg-primary hover:bg-[#141738] text-white text-sm font-semibold rounded-lg shadow-xs transition cursor-pointer disabled:opacity-60"
                    >
                      {submittingCustomerForm ? "Saving & Syncing..." : "Submit & Sync Customer"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeSection === "subaccount" && (
            <div className="max-w-2xl space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <div className="mb-6">
                  <h2 className="text-base font-semibold text-gray-900">
                    Create CRM Subaccount
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Submit client business details to provision a new subaccount. Login credentials will be sent directly to the owner&apos;s email.
                  </p>
                </div>

                {createdSubaccount && (
                  <div className="mb-5 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-1">
                    <p className="font-bold">✓ Subaccount Created Successfully</p>
                    <p>
                      <span className="font-semibold">Business:</span> {createdSubaccount.businessName}
                    </p>
                    <p>
                      <span className="font-semibold">Subaccount ID:</span>{" "}
                      <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-200 font-mono">
                        {createdSubaccount.id}
                      </code>
                    </p>
                    <p>
                      Credentials have been queued for delivery to{" "}
                      <span className="font-semibold">{createdSubaccount.email}</span>.
                    </p>
                  </div>
                )}

                <form onSubmit={handleCreateSubaccount} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      Business / Organization Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. ACME Corporation"
                      value={subForm.businessName}
                      onChange={(e) => setSubForm({ ...subForm, businessName: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Owner First Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="John"
                        value={subForm.firstName}
                        onChange={(e) => setSubForm({ ...subForm, firstName: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Owner Last Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Doe"
                        value={subForm.lastName}
                        onChange={(e) => setSubForm({ ...subForm, lastName: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Owner Email <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="john.doe@acme.com"
                        value={subForm.email}
                        onChange={(e) => setSubForm({ ...subForm, email: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                      <p className="text-[11px] text-gray-500 mt-1">
                        Login credentials will be emailed to this address.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+1 (555) 123-4567"
                        value={subForm.phone}
                        onChange={(e) => setSubForm({ ...subForm, phone: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      Website
                    </label>
                    <input
                      type="url"
                      placeholder="https://acme.com"
                      value={subForm.website}
                      onChange={(e) => setSubForm({ ...subForm, website: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Street Address
                      </label>
                      <input
                        type="text"
                        placeholder="350 Fifth Avenue"
                        value={subForm.address}
                        onChange={(e) => setSubForm({ ...subForm, address: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Suite / Room No.
                      </label>
                      <input
                        type="text"
                        placeholder="Suite 400"
                        value={subForm.suiteRoomNo}
                        onChange={(e) => setSubForm({ ...subForm, suiteRoomNo: e.target.value })}
                        className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      placeholder="New York"
                      value={subForm.city}
                      onChange={(e) => setSubForm({ ...subForm, city: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white"
                    />
                    <input
                      type="text"
                      placeholder="NY"
                      value={subForm.state}
                      onChange={(e) => setSubForm({ ...subForm, state: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white"
                    />
                    <input
                      type="text"
                      placeholder="10118"
                      value={subForm.postalCode}
                      onChange={(e) => setSubForm({ ...subForm, postalCode: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white"
                    />
                    <input
                      type="text"
                      placeholder="USA"
                      value={subForm.country}
                      onChange={(e) => setSubForm({ ...subForm, country: e.target.value })}
                      className="w-full text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                      Time Zone
                    </label>
                    <select
                      value={subForm.timeZone}
                      onChange={(e) => setSubForm({ ...subForm, timeZone: e.target.value })}
                      className="w-full text-sm bg-white border border-gray-300 text-gray-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="America/New_York">GMT-05:00 Eastern Time — America/New_York (EST)</option>
                      <option value="America/Chicago">GMT-06:00 Central Time — America/Chicago (CST)</option>
                      <option value="America/Denver">GMT-07:00 Mountain Time — America/Denver (MST)</option>
                      <option value="America/Los_Angeles">GMT-08:00 Pacific Time — America/Los_Angeles (PST)</option>
                      <option value="America/Anchorage">GMT-09:00 Alaska Time — America/Anchorage (AKST)</option>
                      <option value="Pacific/Honolulu">GMT-10:00 Hawaii Time — Pacific/Honolulu (HST)</option>
                      <option value="UTC">GMT+00:00 Coordinated Universal Time (UTC)</option>
                      <option value="Europe/London">GMT+00:00 London — Europe/London (GMT)</option>
                      <option value="Europe/Berlin">GMT+01:00 Central European — Europe/Berlin (CET)</option>
                      <option value="Asia/Dubai">GMT+04:00 Gulf Standard — Asia/Dubai (GST)</option>
                      <option value="Asia/Kolkata">GMT+05:30 India Standard — Asia/Kolkata (IST)</option>
                      <option value="Asia/Singapore">GMT+08:00 Singapore — Asia/Singapore (SGT)</option>
                      <option value="Asia/Tokyo">GMT+09:00 Japan Standard — Asia/Tokyo (JST)</option>
                      <option value="Australia/Sydney">GMT+10:00 Australian Eastern — Australia/Sydney (AEST)</option>
                    </select>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={creatingSubaccount}
                      className="px-5 py-2.5 bg-primary hover:bg-[#141738] text-white text-sm font-semibold rounded-lg shadow-xs transition cursor-pointer disabled:opacity-60"
                    >
                      {creatingSubaccount ? "Creating Subaccount..." : "Create Subaccount"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeSection === "drive" && (
            <div className="max-w-2xl space-y-6">
              {/* Google Drive Integration Card */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
                <div className="flex items-start justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-xl shadow-2xs">
                      📁
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-gray-900">
                          Google Drive Integration
                        </h2>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                          Cloud Storage
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-0.5">
                        Synchronize and archive PDF Invoices, Quotations, and Purchase Orders directly into your Google Drive folders.
                      </p>
                    </div>
                  </div>

                  {loadingGDrive ? (
                    <div className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  ) : gdriveStatus?.connected ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ● Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                      ○ Not Connected
                    </span>
                  )}
                </div>

                {gdriveStatus?.connected ? (
                  <form onSubmit={handleSaveGDriveSettings} className="space-y-4 pt-2">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Connected Account:</span>
                        <span className="font-semibold text-gray-900 font-mono">
                          {gdriveStatus.accountEmail || "connected.workspace@metissuite.com"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Automatic Sync:</span>
                        <span className="font-semibold text-emerald-600">Enabled (Invoices, Quotations, POs)</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Destination Folder Name
                      </label>
                      <input
                        type="text"
                        value={gdriveFolderName}
                        onChange={(e) => setGdriveFolderName(e.target.value)}
                        placeholder="e.g. MetisSuite Financial Documents"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                        Custom Google Drive Folder ID (Optional)
                      </label>
                      <input
                        type="text"
                        value={gdriveFolderId}
                        onChange={(e) => setGdriveFolderId(e.target.value)}
                        placeholder="Leave blank for automatic root folder"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <p className="text-[11px] text-gray-400 mt-1">
                        Paste the folder ID from your Google Drive URL to store documents in a specific shared team drive.
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                      <button
                        type="submit"
                        disabled={savingGDrive}
                        className="px-4 py-2 bg-primary hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
                      >
                        {savingGDrive ? "Saving..." : "Save Folder Settings"}
                      </button>

                      <button
                        type="button"
                        onClick={handleDisconnectGDrive}
                        className="px-3 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      >
                        Disconnect Google Drive
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4 pt-1">
                    <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <span>⚡</span> Enable Instant Cloud Document Backups
                      </p>
                      <p className="text-amber-800/90 leading-relaxed">
                        Connecting Google Drive automatically synchronizes every generated Invoice, Quotation, and Purchase Order PDF to a dedicated, organized folder in your Google Drive storage.
                      </p>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleConnectGoogleDrive}
                        disabled={connectingGDrive}
                        className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-[#141738] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
                      >
                        <span>📁</span>
                        <span>{connectingGDrive ? "Connecting..." : "Connect Google Drive"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === "email-provider" && (
            <VotelEmailSettings onToast={(t) => setToast(t)} />
          )}

          {activeSection === "ai-connections" && (
            <ClaudeMcpSettings onToast={(t) => setToast(t)} />
          )}
        </div>
      </div>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
