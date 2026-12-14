import React, { useEffect, useState } from "react";
import {
  getDocumentPublicLinkApi,
  sendDocumentEmailApi,
  type ShareableDocumentType,
} from "../lib/api";

interface SendDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  docType: ShareableDocumentType;
  documentId: string;
  documentNumber: string;
  defaultRecipientEmail?: string;
  defaultRecipientName?: string;
  companyName?: string;
  onSent?: (updatedDocument: any) => void;
}

const LABELS: Record<ShareableDocumentType, string> = {
  invoice: "Invoice",
  quotation: "Quotation",
  "purchase-order": "Purchase Order",
};

export const SendDocumentModal: React.FC<SendDocumentModalProps> = ({
  isOpen,
  onClose,
  docType,
  documentId,
  documentNumber,
  defaultRecipientEmail = "",
  defaultRecipientName = "",
  companyName = "MetisSuite",
  onSent,
}) => {
  const label = LABELS[docType];
  const supportsPublicLink = docType === "quotation" || docType === "purchase-order";
  const [to, setTo] = useState(defaultRecipientEmail);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(`${label} ${documentNumber} from ${companyName}`);
  const [message, setMessage] = useState(
    supportsPublicLink
      ? `Please review ${label} ${documentNumber} using the public link below to accept or reject online.`
      : `Please find attached ${label} ${documentNumber} from ${companyName}.`
  );
  const [publicUrl, setPublicUrl] = useState<string>("");
  const [loadingLink, setLoadingLink] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTo(defaultRecipientEmail || "");
    setCc("");
    setSubject(`${label} ${documentNumber} from ${companyName}`);
    setMessage(
      supportsPublicLink
        ? `Please review ${label} ${documentNumber} using the public link below to accept or reject online.`
        : `Please find attached ${label} ${documentNumber} from ${companyName}.`
    );
    setError(null);
    setSuccessMsg(null);
    setCopied(false);

    if (!supportsPublicLink) {
      setPublicUrl("");
      setLoadingLink(false);
      return;
    }

    let mounted = true;
    setLoadingLink(true);
    getDocumentPublicLinkApi(docType, documentId)
      .then((res) => {
        if (mounted) setPublicUrl(res.publicUrl);
      })
      .catch(() => {
        if (mounted) setPublicUrl("");
      })
      .finally(() => {
        if (mounted) setLoadingLink(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, docType, documentId, documentNumber, defaultRecipientEmail, companyName, label, supportsPublicLink]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!to.trim()) {
      setError("Please enter a recipient email address.");
      return;
    }

    setSending(true);
    try {
      const res = await sendDocumentEmailApi(docType, documentId, {
        to: to.trim(),
        cc: cc.trim() || undefined,
        subject: subject.trim() || undefined,
        message: message.trim() || undefined,
      });
      setPublicUrl(res.publicUrl);
      if (onSent && res.document) {
        onSent(res.document);
      }
      if (res.sent) {
        setSuccessMsg(
          supportsPublicLink
            ? `Email sent to ${to.trim()} with the PDF and public accept/reject link.`
            : `Invoice email sent to ${to.trim()} with the PDF attached.`
        );
      } else {
        setSuccessMsg(
          supportsPublicLink
            ? `Public link generated, but email delivery reported: ${res.error || "provider not configured"}. You can copy and share the public link below.`
            : `Email delivery reported: ${res.error || "provider not configured"}.`
        );
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Send {label} {documentNumber}
            </h3>
            {defaultRecipientName && (
              <p className="text-xs text-slate-500">Recipient: {defaultRecipientName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none px-2"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSend} className="p-6 space-y-4">
          {/* Public Link Box (Quotations & POs only) */}
          {supportsPublicLink ? (
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Public Accept / Reject Link
                </span>
                {publicUrl && (
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Open Preview ↗
                  </a>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={loadingLink ? "Generating public link..." : publicUrl || "Link will be generated on send"}
                  className="flex-1 text-xs bg-white border border-indigo-200 rounded-lg px-2.5 py-2 text-slate-700"
                />
                <button
                  type="button"
                  disabled={!publicUrl}
                  onClick={handleCopyLink}
                  className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {copied ? "Copied!" : "Copy Link"}
                </button>
              </div>
              {docType === "quotation" && (
                <p className="text-[11px] text-indigo-700/80">
                  When the client clicks Accept on this link, they will be prompted for their Shipping &amp; Billing Address.
                </p>
              )}
              <p className="text-[11px] text-slate-600">
                A PDF copy of this {label.toLowerCase()} is automatically attached to the email along with a direct PDF download link.
              </p>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
              The invoice PDF will be automatically attached when you send this email.
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              To Email <span className="text-rose-600">*</span>
            </label>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="client@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              CC (Optional)
            </label>
            <input
              type="text"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="accounts@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Message
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              {successMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send Email"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
