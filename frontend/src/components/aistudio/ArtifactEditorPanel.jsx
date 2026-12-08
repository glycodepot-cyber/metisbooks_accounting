import React, { useState, useEffect } from "react";
import { Save, Code2, Sliders, CheckCircle2, AlertCircle } from "lucide-react";
import { validateArtifactForRender } from "./utils/schemaValidatorClient";

const ArtifactEditorPanel = ({ artifact, onSaveEdit, isSaving }) => {
  const [editorMode, setEditorMode] = useState(
    artifact?.type === "custom_app" ? "code" : "visual",
  );
  const [title, setTitle] = useState(artifact?.title || "");
  const [summary, setSummary] = useState(
    artifact?.description || artifact?.schemaPayload?.summary || "",
  );
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(artifact?.schemaPayload || {}, null, 2),
  );
  const [codeText, setCodeText] = useState(artifact?.codePayload || "");
  const [changeNote, setChangeNote] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    setTitle(artifact?.title || "");
    setSummary(artifact?.description || artifact?.schemaPayload?.summary || "");
    setJsonText(JSON.stringify(artifact?.schemaPayload || {}, null, 2));
    setCodeText(artifact?.codePayload || "");
    setValidationError("");
  }, [artifact?.id, artifact?.currentVersion]);

  const handleWidgetTitleChange = (idx, nextWidgetTitle) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (Array.isArray(parsed.widgets) && parsed.widgets[idx]) {
        parsed.widgets[idx].title = nextWidgetTitle;
        setJsonText(JSON.stringify(parsed, null, 2));
      }
    } catch (_err) {
      // Ignore if raw JSON currently invalid
    }
  };

  const handleMetricValueChange = (wIdx, mIdx, field, val) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (parsed.widgets?.[wIdx]?.metrics?.[mIdx]) {
        parsed.widgets[wIdx].metrics[mIdx][field] = val;
        setJsonText(JSON.stringify(parsed, null, 2));
      }
    } catch (_err) {
      // Ignore
    }
  };

  const handleImageFieldChange = (wIdx, imgIdx, field, val) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (parsed.widgets?.[wIdx]?.images?.[imgIdx]) {
        parsed.widgets[wIdx].images[imgIdx][field] = val;
        setJsonText(JSON.stringify(parsed, null, 2));
      }
    } catch (_err) {
      // Ignore
    }
  };

  const handleApplyAndSave = () => {
    setValidationError("");
    let parsedSchema;
    try {
      parsedSchema = JSON.parse(jsonText);
    } catch (parseErr) {
      setValidationError(`Invalid JSON syntax: ${parseErr.message}`);
      return;
    }

    parsedSchema.title = title.trim() || parsedSchema.title || "Untitled Asset";
    parsedSchema.summary = summary;

    const previewCheck = validateArtifactForRender({
      type: parsedSchema.type || artifact?.type,
      title: parsedSchema.title,
      description: summary,
      schemaPayload: parsedSchema,
      codePayload: codeText,
    });

    if (!previewCheck.valid) {
      setValidationError(previewCheck.errors.join("; "));
      return;
    }

    onSaveEdit({
      title: parsedSchema.title,
      summary,
      schemaPayload: parsedSchema,
      codePayload: codeText,
      changeSummary: changeNote.trim() || undefined,
    });
    setChangeNote("");
  };

  let parsedWidgets = [];
  try {
    const p = JSON.parse(jsonText);
    parsedWidgets = Array.isArray(p.widgets) ? p.widgets : [];
  } catch (_e) {
    parsedWidgets = [];
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setEditorMode("visual")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              editorMode === "visual"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Sliders size={13} />
            Visual Properties
          </button>
          <button
            type="button"
            onClick={() => setEditorMode("schema")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              editorMode === "schema"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Code2 size={13} />
            JSON Schema
          </button>
          {(artifact?.type === "custom_app" || codeText) && (
            <button
              type="button"
              onClick={() => setEditorMode("code")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
                editorMode === "code"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              <Code2 size={13} />
              Sandbox JSX Code
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleApplyAndSave}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs"
        >
          <Save size={13} />
          {isSaving ? "Saving Version..." : `Save as v${(artifact?.currentVersion || 1) + 1}`}
        </button>
      </div>

      {validationError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {editorMode === "visual" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Artifact Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Version Change Note (optional)
              </label>
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="e.g., Adjusted Q4 budget KPI targets"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Executive Summary / Description
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {parsedWidgets.map((w, wIdx) => (
            <div
              key={w.id || wIdx}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                  Widget #{wIdx + 1}: {w.widgetType}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Section Heading
                </label>
                <input
                  type="text"
                  value={w.title || ""}
                  onChange={(e) => handleWidgetTitleChange(wIdx, e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {w.widgetType === "kpi_grid" && Array.isArray(w.metrics) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {w.metrics.map((m, mIdx) => (
                    <div
                      key={m.id || mIdx}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 grid grid-cols-2 gap-2"
                    >
                      <input
                        type="text"
                        value={m.label || ""}
                        onChange={(e) =>
                          handleMetricValueChange(wIdx, mIdx, "label", e.target.value)
                        }
                        placeholder="Label"
                        className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={m.value ?? ""}
                        onChange={(e) =>
                          handleMetricValueChange(wIdx, mIdx, "value", e.target.value)
                        }
                        placeholder="Value"
                        className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                  ))}
                </div>
              )}

              {w.widgetType === "image_gallery" && Array.isArray(w.images) && (
                <div className="space-y-2.5">
                  {w.images.map((img, imgIdx) => (
                    <div
                      key={img.id || imgIdx}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2"
                    >
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                          Image Caption
                        </label>
                        <input
                          type="text"
                          value={img.caption || ""}
                          onChange={(e) =>
                            handleImageFieldChange(wIdx, imgIdx, "caption", e.target.value)
                          }
                          placeholder="Artwork Caption"
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                          Co-Brand Badge Text (optional)
                        </label>
                        <input
                          type="text"
                          value={img.badgeText || ""}
                          onChange={(e) =>
                            handleImageFieldChange(wIdx, imgIdx, "badgeText", e.target.value)
                          }
                          placeholder="e.g., Noah Builder × Lyntell AI"
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editorMode === "schema" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Structured JSON Schema (Validated against Lyntell Widget Registry)</span>
            <span className="inline-flex items-center gap-1 text-emerald-600">
              <CheckCircle2 size={12} /> Strict Validator Active
            </span>
          </div>
          <textarea
            rows={20}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            spellCheck={false}
            className="w-full font-mono text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300 p-4 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      )}

      {editorMode === "code" && (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            Isolated Sandbox Component (`function App(&#123; currency, orgName &#125;) &#123; ... &#125;`)
          </div>
          <textarea
            rows={20}
            value={codeText}
            onChange={(e) => setCodeText(e.target.value)}
            spellCheck={false}
            className="w-full font-mono text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-sky-300 p-4 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      )}
    </div>
  );
};

export default ArtifactEditorPanel;

