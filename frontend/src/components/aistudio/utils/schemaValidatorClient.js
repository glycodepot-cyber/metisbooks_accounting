export const ALLOWED_ARTIFACT_TYPES = [
  "dashboard",
  "report",
  "form",
  "workflow",
  "chart",
  "table",
  "image",
  "custom_app",
];

export const ALLOWED_WIDGET_TYPES = [
  "kpi_grid",
  "chart",
  "data_table",
  "form",
  "workflow_graph",
  "report_section",
  "callout",
  "checklist",
  "image_gallery",
];

const FORBIDDEN_CODE_PATTERNS = [
  { regex: /\bfetch\s*\(/i, reason: "Direct network fetch() is blocked in sandbox" },
  { regex: /\bXMLHttpRequest\b/i, reason: "XMLHttpRequest is blocked in sandbox" },
  { regex: /\bWebSocket\b/i, reason: "WebSocket is blocked in sandbox" },
  { regex: /\blocalStorage\b/i, reason: "localStorage is blocked in sandbox" },
  { regex: /\bsessionStorage\b/i, reason: "sessionStorage is blocked in sandbox" },
  { regex: /\bindexedDB\b/i, reason: "indexedDB is blocked in sandbox" },
  { regex: /document\s*\.\s*cookie/i, reason: "document.cookie access is blocked in sandbox" },
  { regex: /window\s*\.\s*(parent|top|opener)/i, reason: "Parent frame access is blocked in sandbox" },
  { regex: /\beval\s*\(/i, reason: "eval() is blocked in sandbox" },
  { regex: /\bnew\s+Function\s*\(/i, reason: "Dynamic Function() is blocked in sandbox" },
  { regex: /dangerouslySetInnerHTML/i, reason: "dangerouslySetInnerHTML is blocked in sandbox" },
];

export function validateClientSandboxCode(code) {
  if (!code || typeof code !== "string" || !code.trim()) {
    return { valid: false, errors: ["Sandbox React code is empty."] };
  }
  const errors = [];
  for (const rule of FORBIDDEN_CODE_PATTERNS) {
    if (rule.regex.test(code)) {
      errors.push(rule.reason);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validates any artifact schema before rendering in DynamicArtifactRenderer.
 * Prevents malformed JSON or unregistered widget types from breaking the UI.
 */
export function validateArtifactForRender(artifactRecord) {
  if (!artifactRecord || typeof artifactRecord !== "object") {
    return { valid: false, errors: ["No artifact object provided."], schema: null };
  }

  const schema = artifactRecord.schemaPayload || artifactRecord;
  if (!schema || typeof schema !== "object") {
    return { valid: false, errors: ["Missing schemaPayload object."], schema: null };
  }

  const type = String(artifactRecord.type || schema.type || "").toLowerCase();
  if (!ALLOWED_ARTIFACT_TYPES.includes(type)) {
    return {
      valid: false,
      errors: [`Unsupported artifact type: "${type}".`],
      schema: null,
    };
  }

  const errors = [];
  if (!schema.title && !artifactRecord.title) {
    errors.push("Artifact is missing a title.");
  }

  // Normalize legacy/generated `sections` payloads into registry widgets.
  const widgets = Array.isArray(schema.widgets)
    ? schema.widgets
    : Array.isArray(schema.sections)
      ? schema.sections.map((section, sectionIndex) => {
          if (section?.type === "kpi_grid" || Array.isArray(section?.kpis)) {
            return {
              widgetType: "kpi_grid",
              title: section.title,
              subtitle: section.subtitle,
              metrics: (section.kpis || []).map((kpi, metricIndex) => ({
                id: kpi.id || `kpi_${sectionIndex}_${metricIndex}`,
                label: kpi.label || "Metric",
                value: kpi.value ?? "—",
                change: kpi.change,
                tone: kpi.tone || (kpi.status === "warning" ? "amber" : kpi.status === "success" ? "emerald" : "indigo"),
                helper: kpi.helper,
              })),
            };
          }
          return { ...section, widgetType: section?.widgetType || "report_section" };
        })
      : [];
  for (const w of widgets) {
    const wt = String(w?.widgetType || w?.type || "");
    if (!ALLOWED_WIDGET_TYPES.includes(wt)) {
      errors.push(`Unsupported widgetType "${wt}" in schema.`);
    }
  }

  const code = artifactRecord.codePayload || schema.codePayload || "";
  if (type === "custom_app") {
    const codeValidation = validateClientSandboxCode(code);
    if (!codeValidation.valid) {
      errors.push(...codeValidation.errors);
    }
  } else if (widgets.length === 0) {
    errors.push(`Artifact "${type}" contains 0 renderable widgets.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    schema: {
      ...schema,
      type,
      title: artifactRecord.title || schema.title || "Untitled Asset",
      summary: artifactRecord.description || schema.summary || "",
      widgets,
    },
    codePayload: code,
  };
}

