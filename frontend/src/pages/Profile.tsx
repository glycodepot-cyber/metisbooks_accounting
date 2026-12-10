import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";

interface UserProfileData {
  name: string;
  email: string;
  role: string;
  phone: string;
  practiceName: string;
  locationId: string;
  website: string;
  timeZone: string;
  address: string;
  suiteRoomNo?: string;
  city: string;
  stateProv: string;
  country: string;
  niche: string;
  avatarUrl?: string;
}

export function Profile() {
  // Load initial profile data from localStorage (signup, org data, or sensible defaults)
  const [profile, setProfile] = useState<UserProfileData>(() => {
    let initialName = "John Doe";
    let initialEmail = "john.doe@acme.com";
    let initialPractice = "ACME Corporation";
    let initialLocation = "loc_acme_99812";
    let initialPhone = "+1 (212) 555-0199";
    let initialWebsite = "https://acme.com";
    let initialTimezone = "America/New_York";
    let initialAddress = "350 Fifth Avenue";
    let initialSuiteRoomNo = "Suite 400";
    let initialCity = "New York";
    let initialState = "NY";
    let initialCountry = "United States";
    let initialNiche = "Business Services";

    try {
      const signup = localStorage.getItem("df_signup_data");
      if (signup) {
        const s = JSON.parse(signup);
        if (s.adminName) initialName = s.adminName;
        if (s.email) initialEmail = s.email;
        if (s.practiceName) initialPractice = s.practiceName;
        if (s.locationId) initialLocation = s.locationId;
      }

      const org = localStorage.getItem("df_org_data");
      if (org) {
        const o = JSON.parse(org);
        if (o.repFirstName || o.repLastName) {
          initialName = `${o.repFirstName || ""} ${o.repLastName || ""}`.trim() || initialName;
        }
        if (o.repEmail) initialEmail = o.repEmail;
        if (o.friendlyBusinessName) initialPractice = o.friendlyBusinessName;
        if (o.locationId) initialLocation = o.locationId;
        if (o.businessPhone) initialPhone = o.businessPhone;
        if (o.businessWebsite) initialWebsite = o.businessWebsite;
        if (o.timeZone) initialTimezone = o.timeZone;
        if (o.streetAddress) initialAddress = o.streetAddress;
        if (o.suiteRoomNo) initialSuiteRoomNo = o.suiteRoomNo;
        if (o.city) initialCity = o.city;
        if (o.stateProv) initialState = o.stateProv;
        if (o.country) initialCountry = o.country;
        if (o.businessNiche) initialNiche = o.businessNiche;
      }

      const savedCustomProfile = localStorage.getItem("df_user_profile");
      if (savedCustomProfile) {
        return JSON.parse(savedCustomProfile);
      }
    } catch {
      // Ignore parse errors and fallback
    }

    return {
      name: initialName,
      email: initialEmail,
      role: "Administrator & Operations Director",
      phone: initialPhone,
      practiceName: initialPractice,
      locationId: initialLocation,
      website: initialWebsite,
      timeZone: initialTimezone,
      address: initialAddress,
      suiteRoomNo: initialSuiteRoomNo,
      city: initialCity,
      stateProv: initialState,
      country: initialCountry,
      niche: initialNiche,
    };
  });

  const [activeTab, setActiveTab] = useState<"general" | "security" | "billing">("general");
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<UserProfileData>(profile);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Security Form State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Billing Details Read from storage
  const [billingInfo] = useState(() => {
    try {
      const b = localStorage.getItem("df_billing_data");
      if (b) return JSON.parse(b);
    } catch { }
    return {
      cardBrand: "Visa",
      maskedNumber: "•••• •••• •••• 4242",
      expiry: "12/28",
      plan: "Growth ",
      billingCycle: "Annual",
    };
  });

  // Sync formData when profile changes
  useEffect(() => {
    setFormData(profile);
  }, [profile]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfile(formData);
    localStorage.setItem("df_user_profile", JSON.stringify(formData));
    setIsEditing(false);
    showToast("Profile details updated successfully.");
  };

  const handlePasswordUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      showToast("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("New passwords do not match.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    showToast("Password updated successfully.");
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Profile Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm overflow-hidden relative">
        <div className="absolute top-0 right-0 h-28 w-96 bg-gradient-to-l from-indigo-500/10 via-secondary/10 to-transparent pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-secondary to-indigo-600 text-white flex items-center justify-center text-2xl font-bold shadow-md shadow-secondary/20">
                {profile.name
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 border-2 border-white rounded-full" title="Active" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{profile.name}</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary/10 text-secondary border border-secondary/20">
                  Verified Admin
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">{profile.role}</p>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600">
                <span className="flex items-center gap-1">
                  <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  {profile.practiceName}
                </span>
                <span className="text-slate-300">•</span>
                <span className="flex items-center gap-1">
                  <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  {profile.email}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="flex-1 sm:flex-none px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded-xl hover:bg-slate-100 transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              <span>{isEditing ? "Cancel Editing" : "Edit Profile"}</span>
            </button>
            <Link
              to="/settings"
              className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#15193f] rounded-xl transition cursor-pointer shadow-sm flex items-center gap-1.5"
            >
              <span> Settings</span>
              <span>→</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Profile Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-6 text-xs font-medium text-slate-500">
        <button
          type="button"
          onClick={() => setActiveTab("general")}
          className={`pb-3 border-b-2 font-semibold transition cursor-pointer ${activeTab === "general"
              ? "border-secondary text-secondary"
              : "border-transparent hover:text-slate-700"
            }`}
        >
          General Information
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("security")}
          className={`pb-3 border-b-2 font-semibold transition cursor-pointer ${activeTab === "security"
              ? "border-secondary text-secondary"
              : "border-transparent hover:text-slate-700"
            }`}
        >
          Security & Password
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("billing")}
          className={`pb-3 border-b-2 font-semibold transition cursor-pointer ${activeTab === "billing"
              ? "border-secondary text-secondary"
              : "border-transparent hover:text-slate-700"
            }`}
        >
          Billing & Subscription
        </button>
      </div>

      {/* Tab 1: General Info */}
      {activeTab === "general" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Personal &  Details</h3>
                <p className="text-xs text-slate-500 mt-0.5">Manage your personal credentials and business jurisdiction.</p>
              </div>
              {isEditing && (
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-secondary hover:bg-[#219585] rounded-xl shadow-sm transition cursor-pointer"
                >
                  Save Changes
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  name="name"
                  disabled={!isEditing}
                  value={isEditing ? formData.name : profile.name}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Email Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  name="email"
                  disabled={!isEditing}
                  value={isEditing ? formData.email : profile.email}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Phone Number */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  name="phone"
                  disabled={!isEditing}
                  value={isEditing ? formData.phone : profile.phone}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Job Title / Role */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role / Position</label>
                <input
                  type="text"
                  name="role"
                  disabled={!isEditing}
                  value={isEditing ? formData.role : profile.role}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/*  Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Organization Name</label>
                <input
                  type="text"
                  name="practiceName"
                  disabled={!isEditing}
                  value={isEditing ? formData.practiceName : profile.practiceName}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Location ID */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Location ID / Workspace SID
                </label>
                <input
                  type="text"
                  name="locationId"
                  disabled={!isEditing}
                  value={isEditing ? formData.locationId : profile.locationId}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Business Website */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
                <input
                  type="url"
                  name="website"
                  placeholder="https://acme.com"
                  disabled={!isEditing}
                  value={isEditing ? formData.website : profile.website}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Time Zone */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Time Zone</label>
                <select
                  name="timeZone"
                  value={isEditing ? formData.timeZone : profile.timeZone}
                  onChange={(e) => {
                    const nextTz = e.target.value;
                    if (isEditing) {
                      setFormData((prev) => ({ ...prev, timeZone: nextTz }));
                    } else {
                      const updated = { ...profile, timeZone: nextTz };
                      setProfile(updated);
                      setFormData(updated);
                      localStorage.setItem("df_user_profile", JSON.stringify(updated));
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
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

              {/* Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Business Street Address</label>
                <input
                  type="text"
                  name="address"
                  placeholder="350 Fifth Avenue"
                  disabled={!isEditing}
                  value={isEditing ? formData.address : profile.address}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              {/* Suite / Room No. */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Suite / Room No.</label>
                <input
                  type="text"
                  name="suiteRoomNo"
                  placeholder="Suite 400"
                  disabled={!isEditing}
                  value={isEditing ? (formData.suiteRoomNo || "") : (profile.suiteRoomNo || "")}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 disabled:bg-slate-100/70 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>
            </div>

            {isEditing && (
              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormData(profile);
                    setIsEditing(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-secondary hover:bg-[#219585] rounded-xl shadow-sm transition"
                >
                  Save Profile Changes
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Tab 2: Security */}
      {activeTab === "security" && (
        <div className="space-y-6">
          {/* Change Password Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Change Account Password</h3>
            <p className="text-xs text-slate-500 mb-5">Ensure your account uses a strong and unique password.</p>

            <form onSubmit={handlePasswordUpdate} className="max-w-md space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-primary hover:bg-[#15193f] rounded-xl transition cursor-pointer shadow-sm"
              >
                Update Password
              </button>
            </form>
          </div>

          {/* Two-Factor Authentication Card */}
         
        </div>
      )}

      {/* Tab 3: Billing & Subscription */}
      {activeTab === "billing" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Current Subscription & Payment</h3>
              <p className="text-xs text-slate-500 mt-0.5">Manage your active tier, card on file, and invoices.</p>
            </div>
            <Link
              to="/credit"
              className="px-4 py-2 text-xs font-semibold text-white bg-secondary hover:bg-[#219585] rounded-xl shadow-sm transition"
            >
              Update Payment Method
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Plan Tier Card */}
            <div className="p-4 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-white">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full">
                  Current Plan
                </span>
                <span className="text-xs font-semibold text-slate-600">{billingInfo.billingCycle} billing</span>
              </div>
              <h4 className="text-base font-bold text-slate-900 mt-2">{billingInfo.plan}</h4>
              <p className="text-xs text-slate-500 mt-1">
                Includes full AI Copilot, Google Drive vault, and automated VoIP integration.
              </p>
              <div className="mt-4 pt-3 border-t border-indigo-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold text-emerald-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Active (In Trial)
                </span>
              </div>
            </div>

            {/* Saved Credit Card Card */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Card on File</span>
                <div className="flex items-center gap-3 mt-2">
                  <div className="w-10 h-7 rounded bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center tracking-wider">
                    {billingInfo.cardBrand || "CARD"}
                  </div>
                  <div>
                    <p className="text-xs font-mono font-medium text-slate-800">{billingInfo.maskedNumber}</p>
                    <p className="text-[11px] text-slate-500">Expires {billingInfo.expiry}</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
                <span>Encrypted with Stripe SSL</span>
                <Link to="/credit" className="text-secondary font-semibold hover:underline">
                  Change Card
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;
