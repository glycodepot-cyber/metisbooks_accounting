import React from "react";
import { AlertTriangle, Sparkles, FileText, Download, Building2 } from "lucide-react";
import { validateArtifactForRender } from "../utils/schemaValidatorClient";
import { resolveRegisteredWidget } from "./componentRegistry";
import SafeCodeSandbox from "../sandbox/SafeCodeSandbox";

class ArtifactRenderBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering failure.",
    };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.artifactKey !== this.props.artifactKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-300 mb-1">
            <AlertTriangle size={16} />
            Artifact Renderer Error Boundary Caught an Exception
          </div>
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {this.state.errorMessage}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

const SPAN_CLASS_MAP = {
  4: "lg:col-span-4 col-span-12",
  6: "lg:col-span-6 col-span-12",
  8: "lg:col-span-8 col-span-12",
  12: "col-span-12",
};

const DynamicArtifactRenderer = ({
  artifact,
  currency = "INR",
  orgName = "Lyntell ERP",
  orgBranding = null,
  onQuickPrompt,
  onViewPdf,
  onDownloadPdf,
}) => {
  const validation = validateArtifactForRender(artifact);

  if (!validation.valid || !validation.schema) {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} />
          Schema Validation Failed Before Rendering
        </div>
        <ul className="list-disc pl-5 text-xs text-amber-700 dark:text-amber-400 space-y-1">
          {validation.errors.map((err, i) => (
            <li key={i}>{err}</li>
          ))}
        </ul>
      </div>
    );
  }

  const { schema, codePayload } = validation;
  const artifactKey = `${artifact?.id || "draft"}-v${artifact?.currentVersion || 1}`;
  const isReportDoc = schema.type === "report";
  const logoSrc = orgBranding?.logoDataUrl || orgBranding?.logoUrl || orgBranding?.logo || null;
  const displayOrgName = orgBranding?.name || orgName;
  const fullAddress = [
    orgBranding?.address,
    orgBranding?.location,
    orgBranding?.state,
    orgBranding?.country,
  ]
    .flatMap((p) => String(p || "").split(","))
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((v, idx, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx)
    .join(", ");
  const rawCompId = String(orgBranding?.companyId || "").trim();
  const displayEmail =
    orgBranding?.email || (rawCompId.includes("@") ? rawCompId : "");
  const displayRegId = rawCompId && !rawCompId.includes("@") ? rawCompId : "";
  const refPrefix = orgBranding?.prefix || "LYN";
  const refNo = `${refPrefix}-${schema.title?.toLowerCase().includes("quotat") ? "QTN" : "DOC"}-${String(artifact?.id || 101).padStart(4, "0")}`;

  return (
    <ArtifactRenderBoundary artifactKey={artifactKey}>
      <div className="space-y-4">
        {/* PDF Quick Action Strip for Report / Quotation / Formal Documents */}
        {isReportDoc && (onViewPdf || onDownloadPdf) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/80 dark:bg-indigo-950/40 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-900 dark:text-indigo-200">
              <FileText size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>
                Print-ready A4 PDF includes your company letterhead, GSTIN details, itemized tables & signature block.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {onViewPdf && (
                <button
                  type="button"
                  onClick={onViewPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60"
                >
                  <FileText size={13} />
                  View PDF Preview
                </button>
              )}
              {onDownloadPdf && (
                <button
                  type="button"
                  onClick={onDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs"
                >
                  <Download size={13} />
                  Download PDF
                </button>
              )}
            </div>
          </div>
        )}

        {/* Corporate Letterhead Header for Reports / Quotations */}
        {isReportDoc ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-700/80 pb-4">
              <div className="flex items-center gap-3.5">
                {logoSrc ? (
                  <img
                    src={logoSrc}
                    alt={displayOrgName}
                    className="h-12 w-12 rounded-lg bg-white object-contain p-1 shrink-0"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-base shrink-0">
                    <Building2 size={22} />
                  </div>
                )}
                <div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
                    {displayOrgName}
                  </h2>
                  {fullAddress && (
                    <p className="text-xs text-slate-300 mt-0.5 max-w-xl">{fullAddress}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-indigo-300 font-medium">
                    {orgBranding?.taxId && <span>GSTIN: {orgBranding.taxId}</span>}
                    {displayRegId && <span>Reg ID: {displayRegId}</span>}
                    {displayEmail && <span>Email: {displayEmail}</span>}
                    {orgBranding?.mobile && <span>Tel: {orgBranding.mobile}</span>}
                  </div>
                </div>
              </div>

              <div className="text-left sm:text-right text-xs space-y-0.5">
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-600 text-white">
                  {schema.title?.toLowerCase().includes("quotat")
                    ? "Commercial Quotation"
                    : "Official Document"}
                </div>
                <div className="text-slate-300 font-medium pt-1">Ref: {refNo}</div>
                <div className="text-slate-400">
                  Date: {new Date(artifact?.updatedAt || Date.now()).toLocaleDateString("en-IN")} • v
                  {artifact?.currentVersion || 1}
                </div>
              </div>
            </div>

            <div className="pt-3">
              <h3 className="text-base sm:text-lg font-bold text-white">{schema.title}</h3>
              {schema.summary && (
                <p className="mt-1 text-xs sm:text-sm text-slate-300">{schema.summary}</p>
              )}
            </div>
          </div>
        ) : (
          /* Standard Artifact Header Summary Card */
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-indigo-50/40 dark:from-slate-900 dark:to-indigo-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-indigo-600 text-white">
                  <Sparkles size={11} />
                  {schema.type.replace("_", " ")}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  v{artifact?.currentVersion || 1}
                </span>
                {artifact?.status === "published" && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    Published
                  </span>
                )}
              </div>

              {Array.isArray(schema.moduleTags) && schema.moduleTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {schema.moduleTags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium uppercase bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              {schema.title}
            </h3>
            {schema.summary && (
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {schema.summary}
              </p>
            )}
          </div>
        )}

        {/* Custom Sandboxed React App */}
        {schema.type === "custom_app" && codePayload && (
          <SafeCodeSandbox
            code={codePayload}
            currency={schema.metadata?.currency || currency}
            orgName={displayOrgName}
          />
        )}

        {/* Dynamic Registered Widgets Grid */}
        {schema.widgets.length > 0 && (
          <div className="grid grid-cols-12 gap-4">
            {schema.widgets.map((widget, idx) => {
              const WidgetComponent = resolveRegisteredWidget(widget.widgetType);
              if (!WidgetComponent) return null;
              const spanClass = SPAN_CLASS_MAP[widget.span] || SPAN_CLASS_MAP[12];
              return (
                <div key={widget.id || idx} className={spanClass}>
                  <WidgetComponent
                    widget={widget}
                    currency={schema.metadata?.currency || currency}
                    orgName={displayOrgName}
                    orgBranding={orgBranding}
                    onQuickPrompt={onQuickPrompt}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Formal Signature & Acceptance Footer for Reports / Quotations */}
        {isReportDoc && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between min-h-[110px]">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Client Acceptance & Seal
              </div>
              <div className="pt-8 border-t border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-500">
                Authorized Client Signature, Name & Date
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between min-h-[110px]">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                For {displayOrgName}
              </div>
              <div className="pt-8 border-t border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-500">
                Authorized Signatory & Company Stamp
              </div>
            </div>
          </div>
        )}
      </div>
    </ArtifactRenderBoundary>
  );
};

export default DynamicArtifactRenderer;
