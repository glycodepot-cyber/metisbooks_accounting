import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  getPublicDocumentApi,
  respondToPublicDocumentApi,
  type ShareableDocumentType,
} from "../lib/api";

const DOC_LABELS: Record<ShareableDocumentType, string> = {
  invoice: "Invoice",
  quotation: "Quotation",
  "purchase-order": "Purchase Order",
};

export const PublicDocumentView: React.FC = () => {
  const { docType, token } = useParams<{ docType: string; token: string }>();
  const validType: ShareableDocumentType | null =
    docType === "invoice" || docType === "quotation" || docType === "purchase-order"
      ? docType
      : null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [actionMode, setActionMode] = useState<"accept" | "reject" | null>(null);
  const [billingAddress, setBillingAddress] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!validType || !token) {
      setError("Invalid document link.");
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    getPublicDocumentApi(validType, token)
      .then((res) => {
        if (!mounted) return;
        setDoc(res.document);
        setPdfUrl((res as any).pdfUrl || null);
        if (validType === "quotation") {
          setBillingAddress(res.document.billingAddress || res.document.clientAddress || "");
          setShippingAddress(res.document.shippingAddress || res.document.clientAddress || "");
        }
      })
      .catch((err: any) => {
        if (!mounted) return;
        setError(err?.response?.data?.message || "This document link is invalid or no longer available.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [validType, token]);

  useEffect(() => {
    if (sameAsBilling) {
      setShippingAddress(billingAddress);
    }
  }, [sameAsBilling, billingAddress]);

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validType || !token || !actionMode) return;
    setSubmitError(null);

    if (validType === "quotation" && actionMode === "accept") {
      if (!billingAddress.trim() || !shippingAddress.trim()) {
        setSubmitError("Please provide both Billing Address and Shipping Address to accept this quotation.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await respondToPublicDocumentApi(validType, token, {
        action: actionMode,
        note: note.trim() || undefined,
        billingAddress: validType === "quotation" && actionMode === "accept" ? billingAddress.trim() : undefined,
        shippingAddress: validType === "quotation" && actionMode === "accept" ? shippingAddress.trim() : undefined,
      });
      setDoc(res.document);
      setActionMode(null);
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || "Failed to submit your response. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 max-w-md w-full text-center">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-600 font-medium">Loading document...</p>
        </div>
      </div>
    );
  }

  if (error || !doc || !validType) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-8 max-w-md w-full text-center">
          <h1 className="text-xl font-bold text-slate-900 mb-2">Document Unavailable</h1>
          <p className="text-slate-600 text-sm">{error || "Invalid link."}</p>
        </div>
      </div>
    );
  }

  const label = DOC_LABELS[validType];
  const docNumber = doc.invoiceNumber || doc.quotationNumber || doc.poNumber || doc.id;
  const partyLabel = validType === "purchase-order" ? "Vendor / Supplier" : "Bill To";
  const partyName = validType === "purchase-order" ? doc.vendorName : doc.clientName;
  const partyEmail = validType === "purchase-order" ? doc.vendorEmail : doc.clientEmail;
  const partyPhone = validType === "purchase-order" ? doc.vendorPhone : doc.clientPhone;
  const partyAddress = validType === "purchase-order" ? doc.vendorAddress : doc.clientAddress;
  const secondaryDateLabel =
    validType === "invoice" ? "Due Date" : validType === "quotation" ? "Valid Until" : "Delivery Date";
  const secondaryDateValue =
    validType === "invoice" ? doc.dueDate : validType === "quotation" ? doc.validUntil : doc.deliveryDate;
  const currency = doc.currencyCode || "USD";
  const responseStatus: "accepted" | "rejected" | null = doc.clientResponseStatus || null;
  const items: any[] = Array.isArray(doc.items) ? doc.items : [];

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Status Banner if already responded */}
        {responseStatus && (
          <div
            className={`rounded-2xl p-5 border shadow-sm ${
              responseStatus === "accepted"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                    responseStatus === "accepted"
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {responseStatus === "accepted" ? "Accepted" : "Rejected"}
                </span>
                <span className="font-semibold text-sm">
                  This {label.toLowerCase()} was {responseStatus}
                  {doc.clientRespondedAt
                    ? ` on ${new Date(doc.clientRespondedAt).toLocaleString()}`
                    : ""}
                  .
                </span>
              </div>
            </div>
            {doc.clientResponseNote && (
              <p className="mt-2 text-sm opacity-90">
                <span className="font-semibold">Note:</span> {doc.clientResponseNote}
              </p>
            )}
            {validType === "quotation" && responseStatus === "accepted" && (doc.billingAddress || doc.shippingAddress) && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-emerald-200/70 text-sm">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
                    Confirmed Billing Address
                  </div>
                  <div className="whitespace-pre-line text-emerald-950">{doc.billingAddress}</div>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
                    Confirmed Shipping Address
                  </div>
                  <div className="whitespace-pre-line text-emerald-950">{doc.shippingAddress}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Document Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-900 text-white px-6 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-indigo-300 mb-1">
                {label}
              </div>
              <h1 className="text-2xl font-bold">{docNumber}</h1>
              <p className="text-sm text-slate-300 mt-1">{doc.companyName}</p>
            </div>
            <div className="text-left sm:text-right text-sm text-slate-300 space-y-1">
              <div>
                <span className="text-slate-400">Issue Date:</span>{" "}
                <span className="text-white font-medium">{doc.issueDate}</span>
              </div>
              <div>
                <span className="text-slate-400">{secondaryDateLabel}:</span>{" "}
                <span className="text-white font-medium">{secondaryDateValue}</span>
              </div>
              {pdfUrl && (
                <div className="pt-1">
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                  >
                    Download PDF
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-8">
            {/* From / To */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/70">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  From
                </div>
                <div className="font-semibold text-slate-900">{doc.companyName}</div>
                {doc.companyEmail && <div className="text-sm text-slate-600">{doc.companyEmail}</div>}
                {doc.companyPhone && <div className="text-sm text-slate-600">{doc.companyPhone}</div>}
                {doc.companyAddress && (
                  <div className="text-sm text-slate-600 mt-1 whitespace-pre-line">{doc.companyAddress}</div>
                )}
              </div>

              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/70">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  {partyLabel}
                </div>
                <div className="font-semibold text-slate-900">{partyName}</div>
                {partyEmail && <div className="text-sm text-slate-600">{partyEmail}</div>}
                {partyPhone && <div className="text-sm text-slate-600">{partyPhone}</div>}
                {partyAddress && (
                  <div className="text-sm text-slate-600 mt-1 whitespace-pre-line">{partyAddress}</div>
                )}
              </div>
            </div>

            {/* Line Items */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Item / Description</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Rate</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{item.description}</div>
                        {item.code && <div className="text-xs text-slate-500">{item.code}</div>}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700">{item.quantity}</td>
                      <td className="py-3 px-4 text-right text-slate-700">
                        {currency} {Number(item.rate || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900">
                        {currency} {Number(item.total || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="flex justify-end">
              <div className="w-full sm:w-80 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>
                    {currency} {Number(doc.subtotal || 0).toFixed(2)}
                  </span>
                </div>
                {Number(doc.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount ({doc.discountPercentage || 0}%)</span>
                    <span>
                      -{currency} {Number(doc.discountAmount || 0).toFixed(2)}
                    </span>
                  </div>
                )}
                {Number(doc.taxAmount || 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({doc.taxPercentage || 0}%)</span>
                    <span>
                      {currency} {Number(doc.taxAmount || 0).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                  <span>Total</span>
                  <span>
                    {currency} {Number(doc.total || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Notes & Terms */}
            {(doc.notes || doc.paymentTerms || doc.estimateTerms || doc.deliveryTerms) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
                {doc.notes && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Notes
                    </div>
                    <p className="text-slate-600 whitespace-pre-line">{doc.notes}</p>
                  </div>
                )}
                {(doc.paymentTerms || doc.estimateTerms || doc.deliveryTerms) && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Terms
                    </div>
                    <p className="text-slate-600 whitespace-pre-line">
                      {doc.paymentTerms || doc.estimateTerms || doc.deliveryTerms}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons / Response Form */}
            {!responseStatus && (
              <div className="pt-6 border-t border-slate-200">
                {!actionMode ? (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50 p-5 rounded-xl border border-slate-200">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Respond to this {label}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {validType === "quotation"
                          ? "Accepting will ask for your Shipping and Billing Address."
                          : "Your response will be recorded immediately in the ERP."}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setActionMode("reject")}
                        className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl border border-rose-300 bg-white text-rose-700 font-semibold text-sm hover:bg-rose-50 transition"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionMode("accept")}
                        className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 shadow-sm transition"
                      >
                        Accept {label}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitResponse}
                    className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900">
                        {actionMode === "accept" ? `Accept ${label}` : `Reject ${label}`}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setActionMode(null);
                          setSubmitError(null);
                        }}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>

                    {validType === "quotation" && actionMode === "accept" && (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                            Billing Address <span className="text-rose-600">*</span>
                          </label>
                          <textarea
                            required
                            rows={3}
                            value={billingAddress}
                            onChange={(e) => setBillingAddress(e.target.value)}
                            placeholder="Enter full billing address (Street, City, State, ZIP, Country)"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>

                        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sameAsBilling}
                            onChange={(e) => setSameAsBilling(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          Shipping address is the same as billing address
                        </label>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                            Shipping Address <span className="text-rose-600">*</span>
                          </label>
                          <textarea
                            required
                            rows={3}
                            value={shippingAddress}
                            onChange={(e) => {
                              setSameAsBilling(false);
                              setShippingAddress(e.target.value);
                            }}
                            placeholder="Enter full shipping address (Street, City, State, ZIP, Country)"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Note / Comments (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={
                          actionMode === "reject"
                            ? "Let us know the reason for rejection or requested changes..."
                            : "Any additional instructions or comments..."
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {submitError && (
                      <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                        {submitError}
                      </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setActionMode(null)}
                        className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className={`px-6 py-2 rounded-xl text-white text-sm font-semibold shadow-sm transition disabled:opacity-50 ${
                          actionMode === "accept"
                            ? "bg-emerald-600 hover:bg-emerald-700"
                            : "bg-rose-600 hover:bg-rose-700"
                        }`}
                      >
                        {submitting
                          ? "Submitting..."
                          : actionMode === "accept"
                            ? `Confirm Accept`
                            : `Confirm Reject`}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
