import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";

type ProviderId = "votel";

interface ProviderOption {
  id: ProviderId;
  name: string;
  tagline: string;
  badge: string;
  badgeColor: string;
  description: string;
  icon: string;
  features: string[];
}

const PROVIDERS: ProviderOption[] = [

  {
    id: "votel",
    name: "Votel Communications",
    tagline: "Business VoIP Telephony, Automated Calling & SMS",
    badge: "Voice & Telephony Hub",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description:
      "Smart business phone systems, automated follow-up & confirmation calling, 2-way client SMS outreach, and interactive IVR routing.",
    icon: "📞",
    features: [
      "Automated client reminder & follow-up voice calls",
      "Instant 2-way SMS messaging with confirmations",
      "Click-to-dial from records with call recordings",
      "Business DID numbers & reception call routing",
    ],
  },
];

export function ProviderSelection() {
  const navigate = useNavigate();
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>("votel");

  const handleContinue = () => {
    localStorage.setItem("df_selected_provider", selectedProvider);
    navigate(`/provider-auth?provider=${selectedProvider}`);
  };

  const selectedOption = PROVIDERS.find((p) => p.id === selectedProvider)!;

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8 text-slate-900 selection:bg-secondary selection:text-white">
      <div className="max-w-3xl mx-auto space-y-6">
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
                <p className="text-xs text-slate-500">Step 4 of 5: Select Integration Provider</p>
              </div>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-secondary/10 text-secondary border border-secondary/20 rounded-full">
              80% Completed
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
              <span className="text-secondary font-semibold">4. Provider</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-slate-200" />
              <span className="text-slate-400 font-medium">5. Auth</span>
            </div>
          </div>
        </div>

        {/* Main Content Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Select Your Practice Provider
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Choose the primary integration provider you wish to link with MetisSuite.
            </p>
          </div>

          {/* Provider Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PROVIDERS.map((provider) => {
              const isSelected = selectedProvider === provider.id;

              return (
                <div
                  key={provider.id}
                  onClick={() => setSelectedProvider(provider.id)}
                  className={`relative p-5 rounded-xl border-2 transition cursor-pointer flex flex-col justify-between ${isSelected
                      ? "bg-slate-50 border-secondary shadow-sm ring-1 ring-secondary"
                      : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                    }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl p-2 bg-white border border-slate-200 rounded-lg shadow-2xs" role="img" aria-label={provider.name}>
                          {provider.icon}
                        </span>
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            {provider.name}
                          </h3>
                          <p className="text-xs text-slate-500">{provider.tagline}</p>
                        </div>
                      </div>

                      {/* Selection Radio Circle */}
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${isSelected
                            ? "border-secondary bg-secondary"
                            : "border-slate-300 bg-white"
                          }`}
                      >
                        {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </div>

                    <div className="mb-3">
                      <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md border ${provider.badgeColor}`}>
                        {provider.badge}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      {provider.description}
                    </p>
                  </div>

                  {/* Feature Checklist */}
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    {provider.features.map((feature, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                        <svg className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <Link
              to="/credit"
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
            >
              ← Back to Billing & Credit Card
            </Link>

            <button
              type="button"
              onClick={handleContinue}
              className="w-full sm:w-auto px-6 py-2.5 bg-primary hover:bg-[#141738] text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>Continue to Provider Auth ({selectedOption.name.split(" ")[0]})</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProviderSelection;
