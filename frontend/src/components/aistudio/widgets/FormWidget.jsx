import React, { useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";

const FormWidget = ({ widget }) => {
  const fields = Array.isArray(widget?.fields) ? widget.fields : [];

  const buildInitialValues = () => {
    const init = {};
    for (const f of fields) {
      init[f.name] = f.type === "checkbox" ? f.defaultValue === "true" : f.defaultValue || "";
    }
    return init;
  };

  const [values, setValues] = useState(buildInitialValues);
  const [errors, setErrors] = useState({});
  const [submittedPayload, setSubmittedPayload] = useState(null);

  const handleChange = (name, val) => {
    setValues((prev) => ({ ...prev, [name]: val }));
    if (errors[name]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    for (const f of fields) {
      if (f.required) {
        const v = values[f.name];
        if (v === "" || v === null || v === undefined || v === false) {
          nextErrors[f.name] = `${f.label} is required`;
        }
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSubmittedPayload(null);
      return;
    }
    setErrors({});
    setSubmittedPayload({ ...values, _submittedAt: new Date().toISOString() });
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-xs">
      <div className="mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-base font-semibold text-slate-900 dark:text-white">
            {widget.title || "Interactive ERP Form"}
          </h4>
          {widget.targetModule && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 uppercase">
              {widget.targetModule}
            </span>
          )}
        </div>
        {widget.subtitle && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {widget.subtitle}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fields.map((field) => {
            const colClass = field.width === "full" || field.type === "textarea"
              ? "md:col-span-2"
              : "md:col-span-1";

            return (
              <div key={field.name} className={colClass}>
                {field.type !== "checkbox" && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {field.label}
                    {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </label>
                )}

                {field.type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={values[field.name] ?? ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                ) : field.type === "select" ? (
                  <select
                    value={values[field.name] ?? ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    <option value="">Select {field.label}...</option>
                    {(field.options || []).map((opt, idx) => (
                      <option key={idx} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === "checkbox" ? (
                  <label className="inline-flex items-center gap-2.5 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(values[field.name])}
                      onChange={(e) => handleChange(field.name, e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-sm text-slate-700 dark:text-slate-200">
                      {field.label}
                      {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                    </span>
                  </label>
                ) : (
                  <input
                    type={
                      field.type === "currency" || field.type === "number"
                        ? "number"
                        : field.type === "date"
                          ? "date"
                          : field.type === "email"
                            ? "email"
                            : "text"
                    }
                    step={field.type === "currency" ? "0.01" : undefined}
                    value={values[field.name] ?? ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                )}

                {field.helperText && !errors[field.name] && (
                  <p className="mt-1 text-[11px] text-slate-400">{field.helperText}</p>
                )}
                {errors[field.name] && (
                  <p className="mt-1 text-[11px] text-rose-600 font-medium">
                    {errors[field.name]}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setValues(buildInitialValues());
              setErrors({});
              setSubmittedPayload(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw size={13} />
            Reset
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs"
          >
            <CheckCircle2 size={14} />
            {widget.submitLabel || "Validate & Test Form"}
          </button>
        </div>
      </form>

      {submittedPayload && (
        <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
            Form Validation Passed — Captured Payload Preview:
          </div>
          <pre className="text-[11px] text-emerald-900 dark:text-emerald-200 overflow-x-auto">
            {JSON.stringify(submittedPayload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};

export default FormWidget;

