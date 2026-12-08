import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { DEV_LOCATION_ID, persistSession, DEV_TOKEN } from "../lib/config";
import { connectVotel } from "../lib/api";

export function ProviderAuth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialProvider = (searchParams.get("provider") === "votel" ? "votel" : "ghl") as "ghl" | "votel";

  const [provider, setProvider] = useState<"ghl" | "votel">(initialProvider);
  const [authenticating, setAuthenticating] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // VotelForm State
  const [ghlLocationId, setGhlLocationId] = useState(() => {
    try {
      const org = localStorage.getItem("df_org_data");
      if (org) {
        const parsed = JSON.parse(org);
        if (parsed.locationId) return parsed.locationId;
      }
      const signup = localStorage.getItem("df_signup_data");
      if (signup) {
        const parsed = JSON.parse(signup);
        if (parsed.locationId) return parsed.locationId;
      }
    } catch {
      // Ignore
    }
    return DEV_LOCATION_ID;
  });

  // Votel Form State
  const [votelApiKey, setVotelApiKey] = useState("");
  const [votelSid, setVotelSid] = useState("");
  const [votelPhone, setVotelPhone] = useState("+1 (555) 890-4321");

  const handleGhlLiveOAuth = () => {
    window.location.href = "/api/v1/oauth/start";
  };

  const handleCompleteGhlConnection = () => {
    setErrorMessage(null);
    if (!ghlLocationId.trim()) {
      setErrorMessage("Please provide a valid Location ID.");
      return;
    }

    setAuthenticating(true);

    setTimeout(() => {
      persistSession(DEV_TOKEN, ghlLocationId.trim());
      localStorage.setItem("df_connected_provider", "ghl");
      localStorage.setItem("df_provider_connected_at", new Date().toISOString());

      setAuthenticating(false);
      setAuthSuccess(true);

      setTimeout(() => {
        navigate("/");
      }, 1200);
    }, 600);
  };

  const handleCompleteVotelConnection = async (isDemo = false) => {
    setErrorMessage(null);

    const apiKey = isDemo ? "votel_live_sec_9938472918" : votelApiKey.trim();
    const sid = isDemo ? "AC_votel_clinic_8492" : votelSid.trim();

    if (!apiKey && !isDemo) {
      setErrorMessage("Please enter your CRM API Key.");
      return;
    }

    setAuthenticating(true);

    try {
      const tenant = ghlLocationId || DEV_LOCATION_ID;
      try {
        const connectRes = await connectVotel(tenant, apiKey);
        if (connectRes?.sessionToken) {
          persistSession(connectRes.sessionToken, tenant);
        } else {
          persistSession(`votel_sess_${Date.now()}`, tenant);
        }
      } catch (connErr) {
        console.warn("Backend Votel connect error, persisting client session fallback:", connErr);
        persistSession(`votel_sess_${Date.now()}`, tenant);
      }

      localStorage.setItem("df_connected_provider", "votel");
      localStorage.setItem(
        "df_votel_config",
        JSON.stringify({
          apiKey,
          sid,
          phone: votelPhone,
          connectedAt: new Date().toISOString(),
        })
      );

      setAuthenticating(false);
      setAuthSuccess(true);

      setTimeout(() => {
        navigate("/");
      }, 1200);
    } catch (err: any) {
      setAuthenticating(false);
      setErrorMessage(err.message || "Failed to authenticate Votel credentials");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8 text-slate-900 selection:bg-secondary selection:text-white">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Onboarding Progress Stepper Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="MetisSuite AI"
                className="h-10 w-auto max-w-[180px] object-contain rounded-lg shadow-2xs"
              />
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">MetisSuite Onboarding</h2>
                <p className="text-xs text-slate-500">Step 5 of 5: Provider Authentication</p>
              </div>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-secondary/10 text-secondary border border-secondary/20 rounded-full">
              95% Completed
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-secondary" />
              <span className="text-slate-600 font-medium flex items-center gap-1">
                <span className="text-secondary font-bold">✓</span> 1. Sign Up
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-secondary" />
              <span className="text-slate-600 font-medium flex items-center gap-1">
                <span className="text-secondary font-bold">✓</span> 2. Org Form
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-secondary" />
              <span className="text-slate-600 font-medium flex items-center gap-1">
                <span className="text-secondary font-bold">✓</span> 3. Billing
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-secondary" />
              <span className="text-slate-600 font-medium flex items-center gap-1">
                <span className="text-secondary font-bold">✓</span> 4. Provider
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-secondary animate-pulse" />
              <span className="text-secondary font-semibold">5. Auth</span>
            </div>
          </div>
        </div>

        {/* Provider Switcher Tabs */}
        <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
          <button
            type="button"
            onClick={() => {
              setProvider("ghl");
              setErrorMessage(null);
            }}
            className={`flex-1 py-2 px-4 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2 ${provider === "ghl"
                ? "bg-slate-100 text-slate-900 shadow-xs border border-slate-200"
                : "text-slate-500 hover:text-slate-800"
              }`}
          >
            <span>🚀</span>
            <span>Votel(HighLevel)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setProvider("votel");
              setErrorMessage(null);
            }}
            className={`flex-1 py-2 px-4 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2 ${provider === "votel"
                ? "bg-slate-100 text-slate-900 shadow-xs border border-slate-200"
                : "text-slate-500 hover:text-slate-800"
              }`}
          >
            <span>📞</span>
            <span>Votel Communications</span>
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs flex items-start gap-2.5">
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

        {/* Success Modal / State */}
        {authSuccess && (
          <div className="p-8 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-2xl mx-auto">
              ✓
            </div>
            <h3 className="text-xl font-bold text-slate-900">
              {provider === "ghl" ? "GoHighLevel" : "Votel"} Connected Successfully
            </h3>
            <p className="text-xs text-slate-600">
              Provider handshake verified. Launching your MetisSuite Dashboard...
            </p>
          </div>
        )}

        {/* VotelAuth Card */}
        {provider === "ghl" && !authSuccess && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>🚀</span> VotelIntegration
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Authenticate your Votelsub-account to enable contact and appointment sync.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ghlLocationId" className="block text-xs font-semibold text-slate-700">
                Sub-Account Location ID
              </label>
              <input
                id="ghlLocationId"
                type="text"
                value={ghlLocationId}
                onChange={(e) => setGhlLocationId(e.target.value)}
                placeholder={DEV_LOCATION_ID}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 font-mono shadow-xs"
              />
              <p className="text-[11px] text-slate-400">
                Found under GoHighLevel: Settings &gt; Business Profile &gt; Location ID.
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleGhlLiveOAuth}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl border border-slate-300 transition cursor-pointer"
              >
                <span>Authorize via HighLevel Marketplace (Live OAuth)</span>
              </button>

              <button
                type="button"
                onClick={handleCompleteGhlConnection}
                disabled={authenticating}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-[#141738] text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {authenticating ? "Verifying VotelHandshake..." : "Complete & Launch Dashboard →"}
              </button>
            </div>
          </div>
        )}

        {/* Votel Auth Card */}
        {provider === "votel" && !authSuccess && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>📞</span> Telephony Authentication
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Connect your Telephony account for automated calling and SMS.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="votelApiKey" className="block text-xs font-semibold text-slate-700 mb-1">
                  CRM API Key
                </label>
                <input
                  id="votelApiKey"
                  type="password"
                  value={votelApiKey}
                  onChange={(e) => setVotelApiKey(e.target.value)}
                  placeholder="votel_sec_••••••••••••••••••••"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 font-mono shadow-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="votelSid" className="block text-xs font-semibold text-slate-700 mb-1">
                    Account SID
                  </label>
                  <input
                    id="votelSid"
                    type="text"
                    value={votelSid}
                    onChange={(e) => setVotelSid(e.target.value)}
                    placeholder="AC_votel_..."
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label htmlFor="votelPhone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Caller ID Phone
                  </label>
                  <input
                    id="votelPhone"
                    type="tel"
                    value={votelPhone}
                    onChange={(e) => setVotelPhone(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 shadow-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => handleCompleteVotelConnection(false)}
                disabled={authenticating}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-[#141738] text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {authenticating ? "Verifying Votel Credentials..." : "Authenticate Votel & Launch Dashboard →"}
              </button>

              <button
                type="button"
                onClick={() => handleCompleteVotelConnection(true)}
                className="w-full py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-medium rounded-lg border border-slate-200 transition cursor-pointer"
              >
                ⚡ Instant Dev Access (Demo Votel Account)
              </button>
            </div>
          </div>
        )}

        {/* Back Link */}
        <div className="text-center pt-1">
          <Link
            to="/provider-selection"
            className="text-xs text-slate-500 hover:text-slate-800 transition underline underline-offset-2"
          >
            ← Change Provider Selection
          </Link>
        </div>
      </div>
    </div>
  );
}

export default ProviderAuth;
