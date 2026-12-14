import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { getCurrentOrgSession, updateOrganizationApi } from '../lib/api';
import { setOrgLogoUrl } from '../lib/orgLogo';

// Define types for our form data
export interface OrgFormData {
    // General Information
    locationId: string;
    businessLogo: File | null;
    friendlyBusinessName: string;
    legalBusinessName: string;
    businessEmail: string;
    businessPhone: string;
    brandedDomain: string;
    businessWebsite: string;
    businessNiche: string;
    businessCurrency: string;

    // Business Information
    businessType: string;
    businessIndustry: string;
    businessRegIdType: string;
    businessRegNumber: string;
    businessRegions: string;
    streetAddress: string;
    suiteRoomNo: string;
    city: string;
    postalCode: string;
    stateProv: string;
    country: string;
    timeZone: string;
    platformLanguage: string;
    outboundLanguage: string;

    // Authorized Representative
    repFirstName: string;
    repLastName: string;
    repEmail: string;
    jobPosition: string;
    repPhone: string;
}

const TIMEZONE_OPTIONS = [
    { value: 'America/New_York', label: 'GMT-05:00 Eastern Time — America/New_York (EST)' },
    { value: 'America/Chicago', label: 'GMT-06:00 Central Time — America/Chicago (CST)' },
    { value: 'America/Denver', label: 'GMT-07:00 Mountain Time — America/Denver (MST)' },
    { value: 'America/Los_Angeles', label: 'GMT-08:00 Pacific Time — America/Los_Angeles (PST)' },
    { value: 'America/Anchorage', label: 'GMT-09:00 Alaska Time — America/Anchorage (AKST)' },
    { value: 'Pacific/Honolulu', label: 'GMT-10:00 Hawaii Time — Pacific/Honolulu (HST)' },
    { value: 'UTC', label: 'GMT+00:00 Coordinated Universal Time (UTC)' },
    { value: 'Europe/London', label: 'GMT+00:00 London — Europe/London (GMT)' },
    { value: 'Europe/Berlin', label: 'GMT+01:00 Central European — Europe/Berlin (CET)' },
    { value: 'Asia/Dubai', label: 'GMT+04:00 Gulf Standard — Asia/Dubai (GST)' },
    { value: 'Asia/Kolkata', label: 'GMT+05:30 India Standard — Asia/Kolkata (IST)' },
    { value: 'Asia/Singapore', label: 'GMT+08:00 Singapore — Asia/Singapore (SGT)' },
    { value: 'Asia/Tokyo', label: 'GMT+09:00 Japan Standard — Asia/Tokyo (JST)' },
    { value: 'Australia/Sydney', label: 'GMT+10:00 Australian Eastern — Australia/Sydney (AEST)' },
];

const defaultInitialFormData: OrgFormData = {
    locationId: '',
    businessLogo: null,
    friendlyBusinessName: 'ACME Corporation',
    legalBusinessName: 'ACME Corporation LLC',
    businessEmail: '',
    businessPhone: '(212) 555-0199',
    brandedDomain: '',
    businessWebsite: 'https://acme.com',
    businessNiche: 'Business Services',
    businessCurrency: 'USD',
    businessType: '',
    businessIndustry: '',
    businessRegIdType: 'EIN',
    businessRegNumber: '',
    businessRegions: '',
    streetAddress: '350 Fifth Avenue',
    suiteRoomNo: 'Suite 400',
    city: 'New York',
    postalCode: '10118',
    stateProv: 'NY',
    country: 'United States',
    timeZone: 'America/New_York',
    platformLanguage: 'English (United States)',
    outboundLanguage: '',
    repFirstName: '',
    repLastName: '',
    repEmail: '',
    jobPosition: '',
    repPhone: '',
};

interface FieldProps {
    label: string;
    name: keyof OrgFormData;
    type?: string;
    placeholder?: string;
    value?: string;
    onChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
    required?: boolean;
    helpText?: string;
    children?: React.ReactNode;
}

// Standalone field wrapper to preserve React Compiler purity
const FormField: React.FC<FieldProps> = ({
    label,
    name,
    type = 'text',
    placeholder,
    value,
    onChange,
    required = false,
    helpText,
    children,
}) => (
    <div className="mb-4">
        <label htmlFor={name} className="block text-sm font-semibold text-slate-700 mb-1">
            {label} {required && <span className="text-secondary">*</span>}
        </label>
        {children ? (
            children
        ) : (
            <input
                type={type}
                id={name}
                name={name}
                placeholder={placeholder}
                value={value ?? ''}
                onChange={onChange}
                required={required}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary text-sm text-slate-900 transition"
            />
        )}
        {helpText && <p className="mt-1 text-xs text-slate-500">{helpText}</p>}
    </div>
);

const getMergedInitialData = (): OrgFormData => {
    try {
        const rawOrg = localStorage.getItem('df_org_data');
        if (rawOrg) {
            const saved = JSON.parse(rawOrg);
            return {
                ...defaultInitialFormData,
                ...saved,
                businessLogo: null,
            };
        }
        const rawSignup = localStorage.getItem('df_signup_data');
        if (rawSignup) {
            const s = JSON.parse(rawSignup);
            const nameParts = (s.adminName || '').trim().split(' ');
            return {
                ...defaultInitialFormData,
                friendlyBusinessName: s.practiceName || defaultInitialFormData.friendlyBusinessName,
                locationId: s.locationId || defaultInitialFormData.locationId,
                businessEmail: s.email || defaultInitialFormData.businessEmail,
                businessPhone: s.phone || defaultInitialFormData.businessPhone,
                businessNiche: s.specialty || defaultInitialFormData.businessNiche,
                repFirstName: nameParts[0] || defaultInitialFormData.repFirstName,
                repLastName: nameParts.slice(1).join(' ') || defaultInitialFormData.repLastName,
                repEmail: s.email || defaultInitialFormData.repEmail,
                repPhone: s.phone || defaultInitialFormData.repPhone,
            };
        }
    } catch {
        // Fallback to default
    }
    return defaultInitialFormData;
};

interface OrgFormProps {
    embedded?: boolean;
    onSaved?: () => void;
}

const getInitialLogoPreview = (): string | null => {
    try {
        const rawOrg = localStorage.getItem('df_org_data');
        if (rawOrg) {
            const saved = JSON.parse(rawOrg);
            if (typeof saved?.logoUrl === 'string' && saved.logoUrl.trim()) {
                return saved.logoUrl;
            }
        }
    } catch {
        // ignore
    }
    return null;
};

const OrgForm: React.FC<OrgFormProps> = ({ embedded = false, onSaved }) => {
    const navigate = useNavigate();
    const [formData, setFormData] = useState<OrgFormData>(getMergedInitialData);
    const [logoPreview, setLogoPreview] = useState<string | null>(getInitialLogoPreview);
    const [logoError, setLogoError] = useState<string | null>(null);

    useEffect(() => {
        let mounted = true;
        getCurrentOrgSession()
            .then((session) => {
                if (!mounted || !session?.organization) return;
                const org: any = session.organization;
                const user: any = session.user;
                const nameParts = (user?.fullName || '').trim().split(' ');
                setFormData((prev) => ({
                    ...prev,
                    locationId: org.id || prev.locationId,
                    friendlyBusinessName: org.name || prev.friendlyBusinessName,
                    legalBusinessName: org.legalName || prev.legalBusinessName,
                    businessEmail: org.email || prev.businessEmail,
                    businessPhone: org.phone || prev.businessPhone,
                    businessWebsite: org.website || prev.businessWebsite,
                    businessNiche: org.niche || prev.businessNiche,
                    businessCurrency: org.currency || prev.businessCurrency,
                    streetAddress: org.streetAddress || prev.streetAddress,
                    city: org.city || prev.city,
                    stateProv: org.stateProv || prev.stateProv,
                    postalCode: org.postalCode || prev.postalCode,
                    country: org.country || prev.country,
                    timeZone: org.timeZone || prev.timeZone,
                    repFirstName: nameParts[0] || prev.repFirstName,
                    repLastName: nameParts.slice(1).join(' ') || prev.repLastName,
                    repEmail: user?.email || prev.repEmail,
                    repPhone: user?.phone || prev.repPhone,
                }));
                if (org.logoUrl) {
                    setLogoPreview(org.logoUrl);
                }
            })
            .catch(() => {
                // Keep localStorage values if unauthenticated or offline
            });
        return () => {
            mounted = false;
        };
    }, []);

    // Generic change handler for text inputs and selects
    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    // Handler for logo file upload
    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setLogoError(null);
        const file = e.target.files?.[0] || null;

        if (file) {
            if (file.size > 2.5 * 1024 * 1024) {
                setLogoError('File size exceeds 2.5 MB limit.');
                setFormData((prev) => ({ ...prev, businessLogo: null }));
                setLogoPreview(null);
                return;
            }
            if (!file.type.startsWith('image/')) {
                setLogoError('Please upload an image file.');
                setFormData((prev) => ({ ...prev, businessLogo: null }));
                setLogoPreview(null);
                return;
            }

            setFormData((prev) => ({ ...prev, businessLogo: file }));
            const reader = new FileReader();
            reader.onloadend = () => {
                const rawDataUrl = reader.result as string;
                // Resize/compress logo so payload stays well under nginx's 1MB body limit
                if (file.type === 'image/svg+xml' || rawDataUrl.length < 400_000) {
                    setLogoPreview(rawDataUrl);
                    return;
                }
                const img = new Image();
                img.onload = () => {
                    const maxW = 600;
                    const maxH = 300;
                    const scale = Math.min(1, maxW / img.width, maxH / img.height);
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        setLogoPreview(rawDataUrl);
                        return;
                    }
                    ctx.drawImage(img, 0, 0, w, h);
                    let compressed = canvas.toDataURL('image/png');
                    if (compressed.length > 500_000) {
                        compressed = canvas.toDataURL('image/jpeg', 0.85);
                    }
                    setLogoPreview(compressed);
                };
                img.onerror = () => setLogoPreview(rawDataUrl);
                img.src = rawDataUrl;
            };
            reader.readAsDataURL(file);
        } else {
            setFormData((prev) => ({ ...prev, businessLogo: null }));
            setLogoPreview(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        // Sync to Organization table in backend DB
        let savedLogoUrl: string | null = logoPreview || null;
        try {
            const updatedOrg: any = await updateOrganizationApi({
                name: formData.friendlyBusinessName || undefined,
                legalName: formData.legalBusinessName || undefined,
                email: formData.businessEmail || undefined,
                phone: formData.businessPhone || undefined,
                website: formData.businessWebsite || undefined,
                niche: formData.businessNiche || undefined,
                currency: formData.businessCurrency || undefined,
                streetAddress: [formData.streetAddress, formData.suiteRoomNo].filter(Boolean).join(', ') || undefined,
                city: formData.city || undefined,
                stateProv: formData.stateProv || undefined,
                postalCode: formData.postalCode || undefined,
                country: formData.country || undefined,
                timeZone: formData.timeZone || undefined,
                logoUrl: logoPreview,
            } as any);
            if (updatedOrg?.logoUrl !== undefined) {
                savedLogoUrl = updatedOrg.logoUrl;
                setLogoPreview(updatedOrg.logoUrl);
                setOrgLogoUrl(updatedOrg.logoUrl);
            }
        } catch {
            // Keep local save if backend is offline or unauthenticated
        }
        // Persist organization data locally
        localStorage.setItem('df_org_data', JSON.stringify({
            ...formData,
            businessLogo: savedLogoUrl ? 'uploaded' : null,
            logoUrl: savedLogoUrl,
        }));
        if (embedded) {
            onSaved?.();
            return;
        }
        // Progress to Step 3: Credit Card & Billing
        navigate('/credit');
    };

    return (
        <div className={embedded ? "text-slate-900" : "min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8 text-slate-900"}>
            <div className={embedded ? "space-y-6" : "max-w-4xl mx-auto space-y-6"}>
                {/* Onboarding Progress Stepper Header (standalone onboarding only) */}
                {!embedded && (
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
                                <p className="text-xs text-slate-500">Step 2 of 5: Organization & Legal Profile</p>
                            </div>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 bg-secondary/10 text-secondary border border-secondary/20 rounded-full">
                            40% Completed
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
                            <span className="text-secondary font-semibold">2. Org Form</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="h-1.5 rounded-full bg-slate-200" />
                            <span className="text-slate-400 font-medium">3. Billing</span>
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
                )}

                {/* Form Card */}
                <form onSubmit={handleSubmit} className={embedded ? "bg-white text-slate-900 overflow-hidden" : "bg-white text-slate-900 shadow-sm rounded-2xl overflow-hidden border border-slate-200"}>
                    {/* Header */}
                    <div className="bg-primary px-8 py-5 text-white">
                        <div className="flex items-center justify-between">
                            <div>
                                <h1 className="text-xl font-bold tracking-tight">Organization Information</h1>
                                <p className="text-slate-300 text-xs mt-0.5">
                                    Configure your business entity, operational jurisdiction, and representative details.
                                </p>
                            </div>
                            <span className="hidden sm:inline-block px-2.5 py-0.5 bg-secondary/20 text-secondary border border-secondary/30 rounded-md text-xs font-semibold">
                                Step 2 of 4
                            </span>
                        </div>
                    </div>

                    <div className="p-8 space-y-8">
                        {/* ========== General Information ========== */}
                        <section>
                            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-4 flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-secondary" /> General Information
                            </h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                                <FormField
                                    label="Location ID"
                                    name="locationId"
                                    placeholder="Enter Location ID"
                                    value={formData.locationId}
                                    onChange={handleChange}
                                    helpText="Associated sub-account ID from your provider"
                                />

                                {/* Business Logo */}
                                <div className="mb-4">
                                    <label htmlFor="businessLogo" className="block text-sm font-semibold text-slate-700 mb-1">
                                        Business Logo
                                    </label>
                                    <div className="flex items-center space-x-3">
                                        <div className="flex-shrink-0">
                                            {logoPreview ? (
                                                <img
                                                    src={logoPreview}
                                                    alt="Logo preview"
                                                    className="h-[100px] w-[180px] object-contain border border-slate-200 rounded-lg bg-slate-50 p-1"
                                                />
                                            ) : (
                                                <div className="h-[100px] w-[180px] border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center text-slate-400 text-xs text-center p-2">
                                                    Upload logo (350×180px)
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <input
                                                type="file"
                                                id="businessLogo"
                                                name="businessLogo"
                                                accept="image/*"
                                                onChange={handleLogoChange}
                                                className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-secondary/10 file:text-secondary hover:file:bg-secondary/20 cursor-pointer"
                                            />
                                            <p className="mt-1 text-[11px] text-slate-400">
                                                Proposed size: 350px × 180px. Max 2.5 MB.
                                            </p>
                                            {logoError && <p className="mt-1 text-xs text-red-500">{logoError}</p>}
                                        </div>
                                    </div>
                                </div>

                                <FormField
                                    label="Friendly Business Name"
                                    name="friendlyBusinessName"
                                    placeholder="e.g., ACME Corporation"
                                    value={formData.friendlyBusinessName}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Legal Business Name"
                                    name="legalBusinessName"
                                    placeholder="e.g., ACME Holdings LLC"
                                    value={formData.legalBusinessName}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Email"
                                    name="businessEmail"
                                    type="email"
                                    placeholder="contact@acme.com"
                                    value={formData.businessEmail}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Business Phone"
                                    name="businessPhone"
                                    type="tel"
                                    placeholder="+1 (212) 555-0199"
                                    value={formData.businessPhone}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Branded Domain"
                                    name="brandedDomain"
                                    placeholder="portal.acme.com"
                                    value={formData.brandedDomain}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Website"
                                    name="businessWebsite"
                                    type="url"
                                    placeholder="https://acme.com"
                                    value={formData.businessWebsite}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Niche / Specialty"
                                    name="businessNiche"
                                    placeholder="e.g., Consulting, Operations, B2B Services"
                                    value={formData.businessNiche}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Currency"
                                    name="businessCurrency"
                                    value={formData.businessCurrency}
                                    onChange={handleChange}
                                >
                                    <select
                                        id="businessCurrency"
                                        name="businessCurrency"
                                        value={formData.businessCurrency}
                                        onChange={handleChange}
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary text-sm text-slate-900"
                                    >
                                        <option value="">Select Currency</option>
                                        <option value="USD">USD ($)</option>
                                        <option value="INR">INR (₹)</option>
                                        <option value="EUR">EUR (€)</option>
                                        <option value="GBP">GBP (£)</option>
                                        <option value="CAD">CAD ($)</option>
                                        <option value="AUD">AUD ($)</option>
                                    </select>
                                </FormField>
                            </div>
                        </section>

                        {/* ========== Business Information ========== */}
                        <section>
                            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-4 flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-secondary" /> Business & Registration Details
                            </h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                                <FormField
                                    label="Business Type"
                                    name="businessType"
                                    value={formData.businessType}
                                    onChange={handleChange}
                                >
                                    <select
                                        id="businessType"
                                        name="businessType"
                                        value={formData.businessType}
                                        onChange={handleChange}
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary text-sm text-slate-900"
                                    >
                                        <option value="">Select Business Type</option>
                                        <option value="Sole Proprietorship">Sole Proprietorship</option>
                                        <option value="Partnership">Partnership</option>
                                        <option value="Limited Liability Company (LLC)">Limited Liability Company (LLC)</option>
                                        <option value="Corporation">Corporation</option>
                                        <option value="Private Limited">Private Limited</option>
                                    </select>
                                </FormField>

                                <FormField
                                    label="Business Industry"
                                    name="businessIndustry"
                                    placeholder="e.g., Professional Services, Technology, Retail"
                                    value={formData.businessIndustry}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Registration ID Type"
                                    name="businessRegIdType"
                                    placeholder="e.g., EIN, DUNS, Tax ID"
                                    value={formData.businessRegIdType}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Business Registration Number"
                                    name="businessRegNumber"
                                    placeholder="e.g., 12-3456789"
                                    value={formData.businessRegNumber}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Street Address"
                                    name="streetAddress"
                                    placeholder="e.g., 350 Fifth Avenue"
                                    value={formData.streetAddress}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Suite / Room No."
                                    name="suiteRoomNo"
                                    placeholder="e.g., Suite 400, Room 12B"
                                    value={formData.suiteRoomNo}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="City"
                                    name="city"
                                    placeholder="e.g., New York"
                                    value={formData.city}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Postal / Zip Code"
                                    name="postalCode"
                                    placeholder="e.g., 10118"
                                    value={formData.postalCode}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="State / Province / Region"
                                    name="stateProv"
                                    placeholder="e.g., NY"
                                    value={formData.stateProv}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Country"
                                    name="country"
                                    placeholder="e.g., United States"
                                    value={formData.country}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Time Zone"
                                    name="timeZone"
                                    value={formData.timeZone}
                                    onChange={handleChange}
                                >
                                    <select
                                        id="timeZone"
                                        name="timeZone"
                                        value={formData.timeZone}
                                        onChange={handleChange}
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary text-sm text-slate-900"
                                    >
                                        {TIMEZONE_OPTIONS.map((tz) => (
                                            <option key={tz.value} value={tz.value}>
                                                {tz.label}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>

                                <FormField
                                    label="Platform Language"
                                    name="platformLanguage"
                                    placeholder="English (US)"
                                    value={formData.platformLanguage}
                                    onChange={handleChange}
                                />
                            </div>
                        </section>

                        {/* ========== Authorized Representative ========== */}
                        <section>
                            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-4 flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-secondary" /> Authorized Representative
                            </h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                                <FormField
                                    label="First Name"
                                    name="repFirstName"
                                    placeholder="John"
                                    value={formData.repFirstName}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Last Name"
                                    name="repLastName"
                                    placeholder="Doe"
                                    value={formData.repLastName}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Representative Email"
                                    name="repEmail"
                                    type="email"
                                    placeholder="john.doe@acme.com"
                                    value={formData.repEmail}
                                    onChange={handleChange}
                                    required
                                />

                                <FormField
                                    label="Job Position"
                                    name="jobPosition"
                                    placeholder="e.g., Managing Director, Operations Lead"
                                    value={formData.jobPosition}
                                    onChange={handleChange}
                                />

                                <FormField
                                    label="Phone Number (With Country Code)"
                                    name="repPhone"
                                    type="tel"
                                    placeholder="+1 (212) 555-0199"
                                    value={formData.repPhone}
                                    onChange={handleChange}
                                />
                            </div>
                        </section>
                    </div>

                    {/* Footer Actions */}
                    <div className={`px-8 py-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center ${embedded ? "justify-end" : "justify-between"} gap-4`}>
                        {!embedded && (
                            <Link
                                to="/signup"
                                className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
                            >
                                ← Back to Sign Up
                            </Link>
                        )}

                        <div className="flex items-center space-x-3 w-full sm:w-auto">
                            <button
                                type="button"
                                onClick={() => setFormData(defaultInitialFormData)}
                                className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                            >
                                Reset Defaults
                            </button>
                            <button
                                type="submit"
                                className="flex-1 sm:flex-none px-6 py-2.5 text-xs font-semibold text-white bg-secondary hover:bg-[#219585] rounded-xl shadow-lg shadow-secondary/20 transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                {embedded ? (
                                    <span>Save Brand Identity</span>
                                ) : (
                                    <>
                                        <span>Continue to Billing & Card Verification</span>
                                        <span>→</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default OrgForm;