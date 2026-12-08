import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";

interface PublicOrgInfo {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
}

export function PublicCustomerForm() {
  const { orgId } = useParams<{ orgId?: string }>();

  const [orgInfo, setOrgInfo] = useState<PublicOrgInfo>({
    id: orgId || "metissuite",
    name: "MetisSuite",
  });
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    source: "Website",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId) return;
    axios
      .get<{ organization: PublicOrgInfo }>(
        `/api/v1/contacts/public/${encodeURIComponent(orgId)}/info`
      )
      .then(({ data }) => {
        if (data?.organization?.name) {
          setOrgInfo(data.organization);
        }
      })
      .catch(() => undefined);
  }, [orgId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.firstName.trim()) {
      setError("Please enter your first name.");
      return;
    }
    if (!form.email.trim() && !form.phone.trim()) {
      setError("Please enter at least an email address or phone number.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = orgId
        ? `/api/v1/contacts/public/${encodeURIComponent(orgId)}`
        : "/api/v1/contacts/public";
      await axios.post(endpoint, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        source: form.source,
        notes: form.notes.trim(),
      });
      setSubmitted(true);
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 selection:bg-secondary selection:text-white">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center mb-3">
            <img
              src="/logo.png"
              alt={orgInfo.name}
              className="h-11 w-auto max-w-[200px] object-contain rounded-xl shadow-xs"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {orgInfo.name}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Please share your details below and our team will reach out shortly.
          </p>
        </div>

        <div className="bg-white shadow-xl shadow-slate-200/60 rounded-2xl border border-slate-200 p-6 sm:p-8">
          {submitted ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto text-2xl font-bold">
                ✓
              </div>
              <h2 className="text-xl font-bold text-slate-900">Thank you!</h2>
              <p className="text-sm text-slate-600 max-w-sm mx-auto">
                Your details have been submitted to{" "}
                <span className="font-semibold text-slate-800">{orgInfo.name}</span>. We&apos;ll be
                in touch soon.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setForm({
                    firstName: "",
                    lastName: "",
                    email: "",
                    phone: "",
                    source: "Website",
                    notes: "",
                  });
                }}
                className="mt-2 px-4 py-2 text-xs font-semibold text-primary bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                Submit Another Response
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    First Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="First name"
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    placeholder="Last name"
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+1 (555) 123-4567"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  How can we help? / Message
                </label>
                <textarea
                  rows={4}
                  placeholder="Tell us about your requirements..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 bg-primary hover:bg-[#141738] text-white text-sm font-semibold rounded-xl shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit Details"}
              </button>
            </form>
          )}
        </div>

        {(orgInfo.website || orgInfo.phone || orgInfo.email) && (
          <p className="text-center text-xs text-slate-400 mt-5">
            {[orgInfo.website, orgInfo.phone, orgInfo.email].filter(Boolean).join(" • ")}
          </p>
        )}
      </div>
    </div>
  );
}

export default PublicCustomerForm;
