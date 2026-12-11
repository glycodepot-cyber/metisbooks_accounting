import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getEmailProviderStatus,
  saveEmailProviderConfig,
  sendTestProviderEmail,
} from "../lib/api";

interface VotelEmailSettingsProps {
  onToast: (toast: { message: string; type: "success" | "error" }) => void;
}

export function VotelEmailSettings({ onToast }: VotelEmailSettingsProps) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["votel-email-provider"],
    queryFn: getEmailProviderStatus,
    retry: 1,
  });

  const [enabled, setEnabled] = useState(false);
  const [fromName, setFromName] = useState("MetisSuite");
  const [fromEmail, setFromEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [defaultCc, setDefaultCc] = useState("");
  const [defaultBcc, setDefaultBcc] = useState("");
  const [signature, setSignature] = useState("");
  const [saving, setSaving] = useState(false);

  const [testTo, setTestTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    if (data?.config) {
      setEnabled(Boolean(data.config.enabled));
      setFromName(data.config.fromName || "MetisSuite");
      setFromEmail(data.config.fromEmail || "");
      setReplyTo(data.config.replyTo || "");
      setDefaultCc(data.config.defaultCc || "");
      setDefaultBcc(data.config.defaultBcc || "");
      setSignature(data.config.signature || "");
    }
  }, [data]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveEmailProviderConfig({
        enabled,
        fromName,
        fromEmail,
        replyTo,
        defaultCc,
        defaultBcc,
        signature,
      });
      await refetch();
      onToast({ message: "Votel email provider settings saved.", type: "success" });
    } catch (err: any) {
      onToast({
        message: err?.response?.data?.error || err?.message || "Failed to save email settings.",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testTo.trim()) {
      onToast({ message: "Enter a recipient email address to test.", type: "error" });
      return;
    }
    setSendingTest(true);
    try {
      await sendTestProviderEmail(testTo.trim());
      await refetch();
      onToast({ message: `Test email sent to ${testTo.trim()} via Votel!`, type: "success" });
    } catch (err: any) {
      onToast({
        message: err?.response?.data?.error || err?.message || "Failed to send test email.",
        type: "error",
      });
    } finally {
      setSendingTest(false);
    }
  }

  const votelConnected = Boolean(data?.votelConnected);
  const isReady = Boolean(data?.ready);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
              Settings → Integrations → Email Provider
            </p>
            <h2 className="text-lg font-bold text-gray-900 mt-1">Votel Email Provider</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Use your connected Votel account as the outbound email provider for invoices, quotations, and notifications.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
              isReady
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-amber-50 text-amber-700 border border-amber-200"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isReady ? "bg-emerald-500" : "bg-amber-500"}`} />
            {isLoading ? "Checking..." : isReady ? "Active (Votel)" : votelConnected ? "Disabled" : "Votel Not Connected"}
          </span>
        </div>

        {!isLoading && !votelConnected && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
            <strong>Votel CRM API key not connected.</strong> Connect your Votel API key under{" "}
            <strong>Settings → CRM connect</strong> first so MetisSuite can send emails through Votel.
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <label className="flex items-center justify-between p-3.5 bg-gray-50 border border-gray-200 rounded-lg cursor-pointer">
            <div>
              <span className="text-sm font-semibold text-gray-900 block">
                Enable Votel as Email Provider
              </span>
              <span className="text-xs text-gray-500">
                Route outbound emails through your connected Votel workspace.
              </span>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-600 cursor-pointer"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                From Name
              </label>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="MetisSuite Billing"
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                From Email
              </label>
              <input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="billing@yourcompany.com"
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                Reply-To Email (Optional)
              </label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="support@yourcompany.com"
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
                Default CC (Optional)
              </label>
              <input
                type="text"
                value={defaultCc}
                onChange={(e) => setDefaultCc(e.target.value)}
                placeholder="accounts@yourcompany.com"
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
              Default BCC (Optional)
            </label>
            <input
              type="text"
              value={defaultBcc}
              onChange={(e) => setDefaultBcc(e.target.value)}
              placeholder="archive@yourcompany.com"
              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 uppercase tracking-wide mb-1">
              Email Signature (Optional)
            </label>
            <textarea
              rows={3}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder="Best regards,&#10;MetisSuite Accounting Team"
              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-primary hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
            >
              {saving ? "Saving..." : "Save Email Provider Settings"}
            </button>
          </div>
        </form>
      </div>

      {/* Send Test Email */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Send Test Email</h3>
          <p className="text-xs text-gray-500">
            Verify your Votel email delivery by sending a test message.
          </p>
        </div>

        <form onSubmit={handleSendTest} className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="recipient@example.com"
            className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={sendingTest || !votelConnected}
            className="px-4 py-2 bg-primary hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition cursor-pointer shrink-0"
          >
            {sendingTest ? "Sending..." : "Send Test Email"}
          </button>
        </form>

        {data?.config?.lastTestedAt && (
          <p className="text-[11px] text-gray-500">
            Last test: {new Date(data.config.lastTestedAt).toLocaleString()} —{" "}
            <span
              className={
                data.config.lastTestStatus === "success"
                  ? "text-emerald-600 font-semibold"
                  : "text-rose-600 font-semibold"
              }
            >
              {data.config.lastTestStatus}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
