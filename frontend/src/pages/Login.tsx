import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEV_LOCATION_ID, persistSession } from "../lib/config";
import { loginOrgUser, forgotPasswordApi } from "../lib/api";

const CURRENT_YEAR = new Date().getFullYear();

export function Login() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotMessage(null);
    if (!forgotEmail.trim()) {
      setForgotError("Please enter your account email address.");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await forgotPasswordApi(forgotEmail.trim());
      setForgotMessage(res.message || "If an account exists, a password reset link has been sent.");
    } catch (err: any) {
      setForgotError(err?.response?.data?.error?.message || "Failed to send reset email. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleStandardLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setErrorMessage("Please enter your work email or Location ID.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your account password.");
      return;
    }

    setLoading(true);

    if (trimmedId.includes("@")) {
      loginOrgUser({ email: trimmedId, password })
        .then((res) => {
          persistSession(res.accessToken || res.token, res.organization.id, res.refreshToken);
          localStorage.setItem(
            "df_signup_data",
            JSON.stringify({
              practiceName: res.organization.name,
              locationId: res.organization.id,
              organizationId: res.organization.id,
              userId: res.user.id,
              adminName: res.user.fullName,
              email: res.user.email,
            })
          );
          localStorage.setItem(
            "df_org_data",
            JSON.stringify({
              locationId: res.organization.id,
              friendlyBusinessName: res.organization.name,
              legalBusinessName: res.organization.legalName || "",
              businessEmail: res.organization.email || res.user.email,
              businessPhone: res.organization.phone || "",
              businessWebsite: res.organization.website || "",
              businessNiche: res.organization.niche || "",
              businessCurrency: res.organization.currency || "USD",
              streetAddress: res.organization.streetAddress || "",
              city: res.organization.city || "",
              stateProv: res.organization.stateProv || "",
              postalCode: res.organization.postalCode || "",
              country: res.organization.country || "USA",
              timeZone: res.organization.timeZone || "",
            })
          );
          if (!rememberMe) {
            sessionStorage.setItem("df_temp_session", "true");
          }
          setLoading(false);
          navigate("/");
        })
        .catch((err: any) => {
          if (err?.response?.status === 401) {
            setErrorMessage(
              err?.response?.data?.error?.message || "Invalid email or password."
            );
            setLoading(false);
            return;
          }
          // Offline / dev fallback
          const sessionToken = `session_${btoa(trimmedId)}_${Date.now()}`;
          persistSession(sessionToken, DEV_LOCATION_ID);
          if (!rememberMe) {
            sessionStorage.setItem("df_temp_session", "true");
          }
          setLoading(false);
          navigate("/");
        });
      return;
    }

    setTimeout(() => {
      const isLocationFormat = /^[a-zA-Z0-9_-]{10,40}$/.test(trimmedId) && !trimmedId.includes("@");
      const locationId = isLocationFormat ? trimmedId : DEV_LOCATION_ID;
      const sessionToken = `session_${btoa(trimmedId)}_${Date.now()}`;

      persistSession(sessionToken, locationId);
      if (!rememberMe) {
        sessionStorage.setItem("df_temp_session", "true");
      }
      setLoading(false);
      navigate("/");
    }, 500);
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 selection:bg-secondary selection:text-white">
      {/* ===== Grid Pattern Background ===== */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        {/* Base grid */}
        <div
          className="absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(24, 37, 69, 0.10) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(24, 37, 69, 0.10) 1px, transparent 1px)
            `,
            backgroundSize: "44px 44px",
          }}
        />
        {/* Secondary accent grid (offset, larger, tinted) */}
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(0, 193, 160, 0.18) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(0, 193, 160, 0.18) 1px, transparent 1px)
            `,
            backgroundSize: "176px 176px",
          }}
        />
        {/* Radial mask to fade grid at edges / center focus */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 50% 45%, rgba(248,250,252,0) 0%, rgba(248,250,252,0.65) 55%, rgba(248,250,252,0.95) 100%)",
          }}
        />
        {/* Soft brand glow blobs */}
        <div className="absolute -top-32 -left-24 h-72 w-72 rounded-full bg-secondary/10 blur-3xl" />
        <div className="absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="relative sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Brand Logo */}
        <div className="inline-flex items-center justify-center mb-4">
          <img
            src="/logo.png"
            alt="MetisSuite AI"
            className="h-12 w-auto max-w-[240px] object-contain rounded-xl shadow-md shadow-primary/20"
          />
        </div>

        <h1 className="text-2xl font-extrabold text-primary tracking-tight">Sign in to your account</h1>
        <p className="text-sm text-slate-500 mt-1">Welcome back. Enter your credentials to access your dashboard.</p>
      </div>

      <div className="relative mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white/95 backdrop-blur-sm py-8 px-6 sm:px-10 shadow-xl shadow-primary/5 rounded-2xl border border-slate-200">
          {/* Error Alert */}
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs flex items-start gap-2.5">
              <svg className="w-4 h-4 shrink-0 mt-0.5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="flex-1 font-medium">{errorMessage}</div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-400 hover:text-red-600 text-sm font-bold"
              >
                ×
              </button>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleStandardLogin} className="space-y-4">
            <div>
              <label htmlFor="identifier" className="block text-xs font-semibold text-primary mb-1">
                Email or Location ID
              </label>
              <input
                id="identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@metissuite.com or Location ID"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-primary placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary transition shadow-xs"
                disabled={loading}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="password" className="block text-xs font-semibold text-primary">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs text-secondary hover:text-[#00a88c] font-medium transition cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-sm text-primary placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary transition shadow-xs"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-secondary cursor-pointer transition"
                >
                  {showPassword ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-secondary focus:ring-secondary/40 accent-secondary"
                />
                Remember this device
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-primary hover:bg-[#0f1a35] text-white text-sm font-semibold rounded-xl shadow-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          {/* Quick Demo Login */}
          {/* <div className="mt-6 pt-5 border-t border-slate-100">
            <button
              type="button"
              onClick={handleDemoLogin}
              className="w-full py-2 px-3 bg-slate-50 hover:bg-secondary/10 text-slate-600 hover:text-secondary text-xs font-medium rounded-lg border border-slate-200 hover:border-secondary/30 transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span className="text-secondary font-bold">⚡</span>
              <span>Quick Demo Access ({DEV_LOCATION_ID.slice(0, 8)}...)</span>
            </button>
          </div> */}
        </div>

        {/* Bottom Link */}
        {/* <p className="text-center text-xs text-slate-500 mt-6">
          Don't have an account?{" "}
          <Link to="/signup" className="text-secondary hover:text-[#00a88c] font-semibold underline underline-offset-2">
            Sign up
          </Link>
        </p> */}

        <p className="text-center text-[11px] text-slate-400 mt-4">
          © {CURRENT_YEAR} MetisSuite. All rights reserved.
        </p>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 text-primary shadow-xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary text-lg">
                🔑
              </div>
              <div>
                <h3 className="text-base font-bold text-primary">Forgot Password</h3>
                <p className="text-xs text-slate-500">We&apos;ll email you a reset link</p>
              </div>
            </div>

            {forgotMessage ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
                {forgotMessage}
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Email
                  </label>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-primary focus:outline-none focus:ring-2 focus:ring-secondary"
                  />
                </div>
                {forgotError && (
                  <p className="text-xs text-rose-600">{forgotError}</p>
                )}
                <div className="pt-1 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotModal(false);
                      setForgotError(null);
                      setForgotMessage(null);
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-4 py-2 bg-primary hover:bg-[#0f1a35] text-white rounded-lg text-xs font-semibold cursor-pointer transition disabled:opacity-60"
                  >
                    {forgotLoading ? "Sending..." : "Send Reset Link"}
                  </button>
                </div>
              </form>
            )}

            {forgotMessage && (
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(false);
                    setForgotMessage(null);
                    setForgotEmail("");
                  }}
                  className="px-4 py-2 bg-primary hover:bg-[#0f1a35] text-white rounded-lg text-xs font-semibold cursor-pointer transition"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Login;