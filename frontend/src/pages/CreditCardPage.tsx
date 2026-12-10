import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

export function CreditCardPage() {
  const navigate = useNavigate();

  // Card details state
  const [cardHolder, setCardHolder] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [billingZip, setBillingZip] = useState("");
  const [plan, setPlan] = useState<"starter" | "growth" | "enterprise">("growth");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("annual");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Format Card Number (adds spaces every 4 digits)
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, "").slice(0, 16);
    const formatted = rawVal.match(/.{1,4}/g)?.join(" ") || rawVal;
    setCardNumber(formatted);
  };

  // Format Expiry MM/YY
  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let rawVal = e.target.value.replace(/\D/g, "").slice(0, 4);
    if (rawVal.length >= 2) {
      rawVal = rawVal.slice(0, 2) + "/" + rawVal.slice(2);
    }
    setExpiry(rawVal);
  };

  // Format CVV (3-4 digits)
  const handleCvvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, "").slice(0, 4);
    setCvv(rawVal);
  };

  // Detect card brand
  const getCardBrand = () => {
    const cleanNum = cardNumber.replace(/\s/g, "");
    if (cleanNum.startsWith("4")) return "Visa";
    if (/^5[1-5]/.test(cleanNum)) return "Mastercard";
    if (/^3[47]/.test(cleanNum)) return "Amex";
    if (/^6(?:011|5)/.test(cleanNum)) return "Discover";
    return "Card";
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanNumber = cardNumber.replace(/\s/g, "");
    if (!cardHolder.trim()) {
      setErrorMessage("Please enter the name on your card.");
      return;
    }
    if (cleanNumber.length < 15) {
      setErrorMessage("Please enter a valid 15 or 16-digit card number.");
      return;
    }
    if (!expiry || expiry.length < 5) {
      setErrorMessage("Please enter a valid expiration date (MM/YY).");
      return;
    }
    if (cvv.length < 3) {
      setErrorMessage("Please enter a valid security code (CVV/CVC).");
      return;
    }

    setLoading(true);

    // Persist payment verification state safely
    setTimeout(() => {
      const maskedNumber = `•••• •••• •••• ${cleanNumber.slice(-4)}`;
      const billingData = {
        cardHolder,
        maskedNumber,
        cardBrand: getCardBrand(),
        expiry,
        billingAddress,
        billingZip,
        plan,
        billingCycle,
        verifiedAt: new Date().toISOString(),
      };

      localStorage.setItem("df_billing_data", JSON.stringify(billingData));
      localStorage.setItem("df_billing_configured", "true");

      setLoading(false);
      setSaveSuccess(true);

      setTimeout(() => {
        // Continue to Step 4: Provider Selection
        navigate("/provider-selection");
      }, 700);
    }, 600);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8 text-slate-900 selection:bg-secondary selection:text-white">
      <div className="max-w-4xl mx-auto space-y-6">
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
                <p className="text-xs text-slate-500">Step 3 of 5: Payment Method & Subscription Verification</p>
              </div>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-secondary/10 text-secondary border border-secondary/20 rounded-full">
              60% Completed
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
              <span className="text-secondary font-semibold">3. Billing</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-slate-200" />
              <span className="text-slate-400 font-medium">4. Provider</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 rounded-full bg-slate-200" />
              <span className="text-slate-400 font-medium">5. Auth</span>
            </div>
          </div>
        </div>

        {/* Main Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card Form */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-primary px-6 py-4 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold tracking-tight">Billing & Payment Details</h3>
                  <p className="text-slate-300 text-xs mt-0.5">Enter credit card details to activate your practice workspace.</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-white/10 px-2.5 py-1 rounded-lg">
                  <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  <span>256-Bit SSL</span>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-5">
                {errorMessage && (
                  <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{errorMessage}</span>
                  </div>
                )}

                {saveSuccess && (
                  <div className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Payment method saved successfully! Redirecting...</span>
                  </div>
                )}

                {/* Cardholder Name */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cardholder Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Jane Doe"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                  />
                </div>

                {/* Card Number */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Card Number <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      {getCardBrand()}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="4000 1234 5678 9010"
                      value={cardNumber}
                      onChange={handleCardNumberChange}
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs font-mono tracking-wider bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Expiry and CVV Row */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expiration Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="MM/YY"
                      value={expiry}
                      onChange={handleExpiryChange}
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        CVC / CVV <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400">3-4 digits</span>
                    </div>
                    <input
                      type="password"
                      required
                      maxLength={4}
                      placeholder="•••"
                      value={cvv}
                      onChange={handleCvvChange}
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                    />
                  </div>
                </div>

                {/* Billing Address / Postal */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Billing Address (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Street address or suite"
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Postal / ZIP
                    </label>
                    <input
                      type="text"
                      placeholder="ZIP code"
                      value={billingZip}
                      onChange={(e) => setBillingZip(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                    />
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-4 flex items-center justify-between border-t border-slate-200">
                  <Link
                    to="/org-form"
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
                  >
                    ← Back to Org Form
                  </Link>

                  <button
                    type="submit"
                    disabled={loading || saveSuccess}
                    className="px-6 py-2.5 text-xs font-semibold text-white bg-secondary hover:bg-[#219585] rounded-xl shadow-lg shadow-secondary/20 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-white" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span>Verifying Card...</span>
                      </>
                    ) : (
                      <>
                        <span>Save & Continue</span>
                        <span>→</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Interactive Card Preview & Plan Summary */}
          <div className="lg:col-span-5 space-y-5">
            {/* Virtual Card Preview */}
            <div className="w-full aspect-[1.586] rounded-2xl p-6 text-white bg-gradient-to-tr from-slate-900 via-indigo-950 to-slate-800 shadow-xl border border-slate-700/50 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-secondary/20 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute bottom-0 left-0 -ml-10 -mb-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />

              <div className="flex items-center justify-between relative z-10">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-6 bg-amber-400/90 rounded-sm flex items-center justify-center shadow-inner">
                    <div className="w-6 h-4 border border-amber-600/40 rounded-xs grid grid-cols-2 gap-0.5 p-0.5">
                      <div className="border-r border-amber-600/40" />
                      <div />
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-300 tracking-wider">SECURE CHIP</span>
                </div>
                <span className="text-xs font-bold tracking-widest text-slate-200 uppercase">
                  {getCardBrand()}
                </span>
              </div>

              <div className="relative z-10 my-4">
                <p className="font-mono text-base tracking-widest text-white shadow-xs">
                  {cardNumber || "•••• •••• •••• ••••"}
                </p>
              </div>

              <div className="flex items-end justify-between relative z-10 text-xs">
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">Card Holder</p>
                  <p className="font-medium tracking-wide text-white truncate max-w-[150px]">
                    {cardHolder || "YOUR FULL NAME"}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">Expires</p>
                  <p className="font-mono text-white">{expiry || "MM/YY"}</p>
                </div>
              </div>
            </div>

            {/* Plan Tier Selection */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Selected Subscription</h4>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("monthly")}
                    className={`px-2.5 py-1 rounded-md transition ${billingCycle === "monthly" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("annual")}
                    className={`px-2.5 py-1 rounded-md transition ${billingCycle === "annual" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
                  >
                    Annual (Save 20%)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {[
                  {
                    id: "starter" as const,
                    name: "Starter Business",
                    price: billingCycle === "annual" ? "$149" : "$189",
                    desc: "Up to 3 staff & basic CRM pipeline",
                  },
                  {
                    id: "growth" as const,
                    name: "Growth Practice",
                    price: billingCycle === "annual" ? "$299" : "$369",
                    badge: "Most Popular",
                    desc: "AI Copilot, Google Drive vault, VoIP",
                  },
                  {
                    id: "enterprise" as const,
                    name: "Enterprise Multi-Branch",
                    price: billingCycle === "annual" ? "$599" : "$699",
                    desc: "Multi-location sub-accounts & custom AI models",
                  },
                ].map((tier) => (
                  <div
                    key={tier.id}
                    onClick={() => setPlan(tier.id)}
                    className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                      plan === tier.id
                        ? "border-secondary bg-secondary/5 ring-1 ring-secondary/30"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{tier.name}</span>
                        {tier.badge && (
                          <span className="text-[9px] font-semibold bg-secondary/15 text-secondary px-1.5 py-0.5 rounded-full">
                            {tier.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{tier.desc}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-900">{tier.price}</span>
                      <span className="text-[10px] text-slate-400">/mo</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5 text-[11px] text-slate-600">
                <div className="flex items-center justify-between">
                  <span>14-day risk-free trial</span>
                  <span className="font-semibold text-emerald-600">Free ($0.00 today)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Card charge date</span>
                  <span className="font-medium text-slate-700">In 14 days</span>
                </div>
                <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                  Cancel anytime before trial ends with 1-click in practice settings.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export default CreditCardPage;
