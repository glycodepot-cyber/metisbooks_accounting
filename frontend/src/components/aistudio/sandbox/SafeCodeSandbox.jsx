import React, { useMemo } from "react";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import { validateClientSandboxCode } from "../utils/schemaValidatorClient";
import { compileSandboxJsx } from "./jsxCompiler";

const SANDBOX_UTILITY_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0; padding: 16px;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #f8fafc; color: #0f172a; line-height: 1.5;
  }
  button, input, select, textarea { font: inherit; }
  button { cursor: pointer; border: none; }
  input, select, textarea {
    border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px;
    background: #fff; color: #0f172a; outline: none; width: 100%;
  }
  input:focus, select:focus, textarea:focus { border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79,70,229,0.12); }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  /* Utility classes supporting Tailwind conventions */
  .flex { display: flex; } .inline-flex { display: inline-flex; } .grid { display: grid; } .hidden { display: none; } .block { display: block; }
  .flex-col { flex-direction: column; } .flex-row { flex-direction: row; } .flex-wrap { flex-wrap: wrap; } .flex-1 { flex: 1 1 0%; }
  .items-center { align-items: center; } .items-start { align-items: flex-start; } .items-end { align-items: flex-end; }
  .justify-between { justify-content: space-between; } .justify-center { justify-content: center; } .justify-end { justify-content: flex-end; }
  .grid-cols-1 { grid-template-columns: repeat(1, minmax(0, 1fr)); }
  .grid-cols-2, .md\\:grid-cols-2, .sm\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid-cols-3, .md\\:grid-cols-3, .lg\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .grid-cols-4, .md\\:grid-cols-4, .lg\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .gap-1 { gap: 4px; } .gap-2 { gap: 8px; } .gap-3 { gap: 12px; } .gap-4 { gap: 16px; } .gap-6 { gap: 24px; } .gap-8 { gap: 32px; }
  .space-y-2 > * + * { margin-top: 8px; } .space-y-3 > * + * { margin-top: 12px; } .space-y-4 > * + * { margin-top: 16px; } .space-y-6 > * + * { margin-top: 24px; }
  .p-2 { padding: 8px; } .p-3 { padding: 12px; } .p-4 { padding: 16px; } .p-5 { padding: 20px; } .p-6 { padding: 24px; } .p-8 { padding: 32px; }
  .px-2 { padding-left: 8px; padding-right: 8px; } .px-3 { padding-left: 12px; padding-right: 12px; } .px-4 { padding-left: 16px; padding-right: 16px; } .px-6 { padding-left: 24px; padding-right: 24px; }
  .py-1 { padding-top: 4px; padding-bottom: 4px; } .py-1\\.5 { padding-top: 6px; padding-bottom: 6px; } .py-2 { padding-top: 8px; padding-bottom: 8px; } .py-2\\.5 { padding-top: 10px; padding-bottom: 10px; } .py-3 { padding-top: 12px; padding-bottom: 12px; } .py-4 { padding-top: 16px; padding-bottom: 16px; }
  .m-0 { margin: 0; } .mt-1 { margin-top: 4px; } .mt-2 { margin-top: 8px; } .mt-3 { margin-top: 12px; } .mt-4 { margin-top: 16px; } .mt-6 { margin-top: 24px; }
  .mb-1 { margin-bottom: 4px; } .mb-2 { margin-bottom: 8px; } .mb-3 { margin-bottom: 12px; } .mb-4 { margin-bottom: 16px; } .mb-6 { margin-bottom: 24px; }
  .w-full { width: 100%; } .max-w-4xl { max-width: 56rem; margin-left: auto; margin-right: auto; } .max-w-5xl { max-width: 64rem; margin-left: auto; margin-right: auto; } .max-w-6xl { max-width: 72rem; margin-left: auto; margin-right: auto; }
  .min-h-screen { min-height: 420px; } .overflow-x-auto { overflow-x: auto; } .overflow-hidden { overflow: hidden; }
  .rounded { border-radius: 6px; } .rounded-lg { border-radius: 8px; } .rounded-xl { border-radius: 12px; } .rounded-2xl { border-radius: 16px; } .rounded-full { border-radius: 9999px; }
  .border { border: 1px solid #e2e8f0; } .border-b { border-bottom: 1px solid #e2e8f0; } .border-t { border-top: 1px solid #e2e8f0; }
  .border-slate-200, .border-gray-200 { border-color: #e2e8f0; } .border-indigo-200 { border-color: #c7d2fe; } .border-emerald-200 { border-color: #a7f3d0; } .border-amber-200 { border-color: #fde68a; } .border-rose-200, .border-red-200 { border-color: #fecdd3; }
  .shadow-sm { box-shadow: 0 1px 2px rgba(15,23,42,0.05); } .shadow, .shadow-md { box-shadow: 0 4px 12px rgba(15,23,42,0.07); } .shadow-lg { box-shadow: 0 10px 24px rgba(15,23,42,0.09); }
  .bg-white { background-color: #ffffff; } .bg-slate-50, .bg-gray-50 { background-color: #f8fafc; } .bg-slate-100, .bg-gray-100 { background-color: #f1f5f9; } .bg-slate-800 { background-color: #1e293b; } .bg-slate-900, .bg-gray-900 { background-color: #0f172a; }
  .bg-indigo-50, .bg-blue-50 { background-color: #eef2ff; } .bg-indigo-600, .bg-blue-600 { background-color: #4f46e5; } .hover\\:bg-indigo-700:hover, .hover\\:bg-blue-700:hover { background-color: #4338ca; }
  .bg-emerald-50, .bg-green-50 { background-color: #ecfdf5; } .bg-emerald-100, .bg-green-100 { background-color: #d1fae5; } .bg-emerald-600, .bg-green-600 { background-color: #059669; }
  .bg-amber-50, .bg-yellow-50 { background-color: #fffbeb; } .bg-amber-100 { background-color: #fef3c7; } .bg-amber-500 { background-color: #f59e0b; }
  .bg-rose-50, .bg-red-50 { background-color: #fff1f2; } .bg-rose-100, .bg-red-100 { background-color: #ffe4e6; } .bg-rose-600, .bg-red-600 { background-color: #e11d48; }
  .text-white { color: #ffffff; } .text-slate-900, .text-gray-900 { color: #0f172a; } .text-slate-800, .text-gray-800 { color: #1e293b; } .text-slate-700, .text-gray-700 { color: #334155; }
  .text-slate-600, .text-gray-600 { color: #475569; } .text-slate-500, .text-gray-500 { color: #64748b; } .text-slate-400, .text-gray-400 { color: #94a3b8; }
  .text-indigo-600, .text-blue-600 { color: #4f46e5; } .text-indigo-700, .text-blue-700 { color: #4338ca; }
  .text-emerald-600, .text-green-600 { color: #059669; } .text-emerald-700, .text-green-700 { color: #047857; }
  .text-amber-600, .text-yellow-600 { color: #d97706; } .text-amber-700 { color: #b45309; }
  .text-rose-600, .text-red-600 { color: #e11d48; } .text-rose-700, .text-red-700 { color: #be123c; }
  .text-xs { font-size: 0.75rem; } .text-sm { font-size: 0.875rem; } .text-base { font-size: 1rem; } .text-lg { font-size: 1.125rem; } .text-xl { font-size: 1.25rem; } .text-2xl { font-size: 1.5rem; } .text-3xl { font-size: 1.875rem; }
  .font-medium { font-weight: 500; } .font-semibold { font-weight: 600; } .font-bold { font-weight: 700; }
  .uppercase { text-transform: uppercase; } .tracking-wide, .tracking-wider { letter-spacing: 0.05em; }
  .text-center { text-align: center; } .text-right { text-align: right; } .text-left { text-align: left; }
`;

function buildIframeSrcDoc(compiledJs, contextProps) {
  const serializedProps = JSON.stringify(contextProps || {}).replace(/</g, "\\u003c");
  // Prevent accidental `</script>` inside user code from closing the script tag
  const safeCompiledJs = compiledJs.replace(/<\/script>/gi, "<\\/script>");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none';" />
  <style>${SANDBOX_UTILITY_CSS}</style>
</head>
<body>
  <div id="root"></div>
  <script>
  (function() {
    "use strict";
    const rootEl = document.getElementById("root");
    const Fragment = Symbol("Fragment");
    let hooks = [];
    let hookIdx = 0;
    let pendingEffects = [];
    let scheduled = false;

    function createElement(type, props, ...children) {
      const flat = [];
      const pushChild = (c) => {
        if (Array.isArray(c)) c.forEach(pushChild);
        else if (c !== null && c !== undefined && c !== false && c !== true) flat.push(c);
      };
      children.forEach(pushChild);
      return { type, props: { ...(props || {}), children: flat } };
    }

    function useState(initial) {
      const idx = hookIdx++;
      if (!(idx in hooks)) {
        hooks[idx] = typeof initial === "function" ? initial() : initial;
      }
      const setState = (updater) => {
        const next = typeof updater === "function" ? updater(hooks[idx]) : updater;
        if (!Object.is(next, hooks[idx])) {
          hooks[idx] = next;
          scheduleRender();
        }
      };
      return [hooks[idx], setState];
    }

    function useRef(initial) {
      const idx = hookIdx++;
      if (!(idx in hooks)) hooks[idx] = { current: initial };
      return hooks[idx];
    }

    function useMemo(factory, deps) {
      const idx = hookIdx++;
      const prev = hooks[idx];
      if (!prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
        const value = factory();
        hooks[idx] = { value, deps };
        return value;
      }
      return prev.value;
    }

    function useCallback(fn, deps) {
      return useMemo(() => fn, deps);
    }

    function useEffect(effect, deps) {
      const idx = hookIdx++;
      const prev = hooks[idx];
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        pendingEffects.push(() => {
          if (prev && typeof prev.cleanup === "function") prev.cleanup();
          const cleanup = effect();
          hooks[idx] = { deps, cleanup };
        });
      }
    }

    const React = { createElement, Fragment, useState, useRef, useMemo, useCallback, useEffect };
    window.React = React;

    function renderVNode(vnode) {
      if (vnode === null || vnode === undefined || typeof vnode === "boolean") {
        return document.createTextNode("");
      }
      if (typeof vnode === "string" || typeof vnode === "number") {
        return document.createTextNode(String(vnode));
      }
      if (vnode.type === Fragment) {
        const frag = document.createDocumentFragment();
        (vnode.props.children || []).forEach((ch) => frag.appendChild(renderVNode(ch)));
        return frag;
      }
      if (typeof vnode.type === "function") {
        return renderVNode(vnode.type(vnode.props || {}));
      }
      const el = document.createElement(vnode.type);
      const props = vnode.props || {};
      Object.keys(props).forEach((k) => {
        if (k === "children" || k === "key" || k === "ref") return;
        const val = props[k];
        if (k === "className" || k === "class") {
          el.className = val || "";
        } else if (k === "htmlFor") {
          el.setAttribute("for", val);
        } else if (k === "style" && val && typeof val === "object") {
          Object.assign(el.style, val);
        } else if (k.startsWith("on") && typeof val === "function") {
          const evt = k.slice(2).toLowerCase();
          el.addEventListener(evt === "change" && (vnode.type === "input" || vnode.type === "textarea") ? "input" : evt, val);
        } else if (k === "checked") {
          el.checked = Boolean(val);
        } else if (k === "disabled") {
          el.disabled = Boolean(val);
        } else if (k === "value" && val !== undefined && val !== null) {
          el.value = String(val);
          el.setAttribute("value", String(val));
        } else if (val !== false && val !== null && val !== undefined) {
          el.setAttribute(k, String(val));
        }
      });
      if (props.ref && typeof props.ref === "object") {
        props.ref.current = el;
      }
      (props.children || []).forEach((ch) => el.appendChild(renderVNode(ch)));
      return el;
    }

    function showError(err) {
      rootEl.innerHTML = "";
      const box = document.createElement("div");
      box.style.cssText = "padding:16px;border-radius:12px;background:#fff1f2;border:1px solid #fecdd3;color:#be123c;font-size:13px;";
      const heading = document.createElement("strong");
      heading.textContent = "Sandbox Runtime Error: ";
      const msg = document.createElement("span");
      msg.textContent = err && err.message ? err.message : String(err);
      box.appendChild(heading);
      box.appendChild(msg);
      rootEl.appendChild(box);
    }

    let RootComponent = null;
    const initialProps = ${serializedProps};

    function mountRender() {
      scheduled = false;
      if (!RootComponent) return;
      try {
        // Preserve focused input selection across state updates
        const active = document.activeElement;
        let focusIndex = -1;
        let selStart = null;
        let selEnd = null;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")) {
          const allInputs = Array.from(rootEl.querySelectorAll("input, textarea, select"));
          focusIndex = allInputs.indexOf(active);
          try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch(_e) {}
        }

        hookIdx = 0;
        pendingEffects = [];
        const tree = RootComponent(initialProps);
        const dom = renderVNode(tree);
        rootEl.innerHTML = "";
        rootEl.appendChild(dom);

        if (focusIndex >= 0) {
          const nextInputs = Array.from(rootEl.querySelectorAll("input, textarea, select"));
          const target = nextInputs[focusIndex];
          if (target) {
            target.focus();
            try { if (selStart !== null) target.setSelectionRange(selStart, selEnd); } catch(_e) {}
          }
        }

        const effects = pendingEffects.slice();
        pendingEffects = [];
        effects.forEach((fn) => fn());
      } catch (err) {
        showError(err);
      }
    }

    function scheduleRender() {
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(mountRender);
      }
    }

    try {
      const { useState, useEffect, useMemo, useCallback, useRef } = React;
      ${safeCompiledJs}
      RootComponent = typeof App === "function"
        ? App
        : (typeof window.__SandboxExport === "function" ? window.__SandboxExport : null);
      if (!RootComponent) {
        throw new Error("Custom React app must define 'function App(props) { ... }'.");
      }
      mountRender();
    } catch (err) {
      showError(err);
    }
  })();
  </script>
</body>
</html>`;
}

const SafeCodeSandbox = ({ code, currency = "INR", orgName = "Lyntell ERP", height = 520 }) => {
  const sandboxState = useMemo(() => {
    const check = validateClientSandboxCode(code);
    if (!check.valid) {
      return { ok: false, errors: check.errors, srcDoc: "" };
    }
    try {
      const compiled = compileSandboxJsx(code);
      const srcDoc = buildIframeSrcDoc(compiled, { currency, orgName });
      return { ok: true, errors: [], srcDoc };
    } catch (compileErr) {
      return {
        ok: false,
        errors: [`JSX Compile Error: ${compileErr.message}`],
        srcDoc: "",
      };
    }
  }, [code, currency, orgName]);

  if (!sandboxState.ok) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-5">
        <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-semibold text-sm mb-2">
          <AlertTriangle size={16} />
          Sandbox Security & Validation Guardrail Blocked Execution
        </div>
        <ul className="list-disc pl-5 text-xs text-rose-600 dark:text-rose-400 space-y-1">
          {sandboxState.errors.map((err, i) => (
            <li key={i}>{err}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
          <ShieldCheck size={14} />
          <span>Isolated Null-Origin Sandbox</span>
          <span className="text-slate-400 dark:text-slate-500">
            • CSP connect-src &apos;none&apos; • No ERP Cookie/Storage Access
          </span>
        </div>
        <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium">
          React Live Preview
        </span>
      </div>
      <iframe
        title="Lyntell AI Studio Isolated Sandbox"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={sandboxState.srcDoc}
        style={{ width: "100%", height: `${height}px`, border: "none", display: "block" }}
      />
    </div>
  );
};

export default SafeCodeSandbox;

