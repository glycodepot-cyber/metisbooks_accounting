/**
 * Self-contained, deterministic JSX-to-React.createElement compiler for isolated sandbox execution.
 * Operates purely on strings with balanced brace/quote scanning so no eval or external CDN is needed.
 */

function stripModuleSyntax(source) {
  let code = String(source || "");
  // Remove ES module import lines if model accidentally included them
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, "");
  code = code.replace(/^\s*import\s+['"][^'"]+['"]\s*;?\s*$/gm, "");
  // Convert `export default function App` -> `function App`
  code = code.replace(/\bexport\s+default\s+function\s+/g, "function ");
  // Convert `export default App;` -> ``
  code = code.replace(/^\s*export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/gm, "window.__SandboxExport = $1;");
  code = code.replace(/\bexport\s+(const|let|var|function)\s+/g, "$1 ");
  return code;
}

function isIdentStart(ch) {
  return /[A-Za-z_$]/.test(ch || "");
}

function isTagStartAt(src, pos) {
  if (src[pos] !== "<") return false;
  const next = src[pos + 1];
  if (next === ">") return true; // Fragment <>
  if (!isIdentStart(next)) return false;

  // Heuristic: check previous non-whitespace token to distinguish JSX `<div` from `a < b`
  let p = pos - 1;
  while (p >= 0 && /\s/.test(src[p])) p -= 1;
  if (p < 0) return true;
  const prev = src[p];
  // After value-ending characters like identifier/number/) or ], `<` is comparison `x < y` unless keyword `return`
  if (/[0-9)\]]/.test(prev)) return false;
  if (/[A-Za-z0-9_$]/.test(prev)) {
    let kwStart = p;
    while (kwStart > 0 && /[A-Za-z0-9_$]/.test(src[kwStart - 1])) kwStart -= 1;
    const word = src.slice(kwStart, p + 1);
    return ["return", "case", "throw", "else", "yield", "await", "typeof", "void"].includes(word);
  }
  return true;
}

function readBalancedBraces(src, openPos) {
  let depth = 0;
  let i = openPos;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      i = skipString(src, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(openPos + 1, i), end: i + 1 };
      }
    }
    i += 1;
  }
  throw new Error("Unclosed '{' in JSX expression.");
}

function skipString(src, start) {
  const quote = src[start];
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (quote === "`" && src[i] === "$" && src[i + 1] === "{") {
      const expr = readBalancedBraces(src, i + 1);
      i = expr.end;
      continue;
    }
    if (src[i] === quote) return i + 1;
    i += 1;
  }
  return src.length;
}

function parseJsxElement(src, startPos) {
  let i = startPos + 1; // skip '<'

  // Fragment <>...</>
  if (src[i] === ">") {
    i += 1;
    const childrenInfo = parseJsxChildren(src, i, "");
    return {
      code: `React.createElement(React.Fragment, null${childrenInfo.args.length ? ", " + childrenInfo.args.join(", ") : ""})`,
      end: childrenInfo.end,
    };
  }

  // Read tag name (e.g. div, MyCard, Icons.Check)
  let tagName = "";
  while (i < src.length && /[A-Za-z0-9_$.-]/.test(src[i])) {
    tagName += src[i];
    i += 1;
  }

  const tagExpr = /^[a-z]/.test(tagName) && !tagName.includes(".")
    ? JSON.stringify(tagName)
    : tagName;

  // Parse attributes until `>` or `/>`
  const propEntries = [];
  const spreads = [];

  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i += 1;
    if (src[i] === "/" && src[i + 1] === ">") {
      i += 2;
      const propsCode = buildPropsObject(propEntries, spreads);
      return {
        code: `React.createElement(${tagExpr}, ${propsCode})`,
        end: i,
      };
    }
    if (src[i] === ">") {
      i += 1;
      break;
    }
    if (src[i] === "{") {
      const brace = readBalancedBraces(src, i);
      const trimmed = brace.content.trim();
      if (trimmed.startsWith("...")) {
        spreads.push(transformJsExpression(trimmed.slice(3)));
      }
      i = brace.end;
      continue;
    }

    // Read attribute name
    let attrName = "";
    while (i < src.length && /[A-Za-z0-9_:-]/.test(src[i])) {
      attrName += src[i];
      i += 1;
    }
    if (!attrName) {
      i += 1;
      continue;
    }

    while (i < src.length && /\s/.test(src[i])) i += 1;
    if (src[i] !== "=") {
      propEntries.push(`${JSON.stringify(attrName)}: true`);
      continue;
    }
    i += 1; // skip '='
    while (i < src.length && /\s/.test(src[i])) i += 1;

    if (src[i] === "'" || src[i] === '"') {
      const strEnd = skipString(src, i);
      const rawLiteral = src.slice(i + 1, strEnd - 1);
      propEntries.push(`${JSON.stringify(attrName)}: ${JSON.stringify(rawLiteral)}`);
      i = strEnd;
    } else if (src[i] === "{") {
      const brace = readBalancedBraces(src, i);
      propEntries.push(
        `${JSON.stringify(attrName)}: (${transformJsExpression(brace.content)})`,
      );
      i = brace.end;
    }
  }

  const childrenInfo = parseJsxChildren(src, i, tagName);
  const propsCode = buildPropsObject(propEntries, spreads);
  return {
    code: `React.createElement(${tagExpr}, ${propsCode}${childrenInfo.args.length ? ", " + childrenInfo.args.join(", ") : ""})`,
    end: childrenInfo.end,
  };
}

function buildPropsObject(propEntries, spreads) {
  if (propEntries.length === 0 && spreads.length === 0) return "null";
  if (spreads.length === 0) return `{ ${propEntries.join(", ")} }`;
  const parts = [...spreads.map((s) => `(${s})`), `{ ${propEntries.join(", ")} }`];
  return `Object.assign({}, ${parts.join(", ")})`;
}

function cleanJsxText(raw) {
  const lines = raw.split(/\r?\n/);
  if (lines.length === 1) return lines[0];
  const cleaned = lines
    .map((line, idx) => {
      let l = line;
      if (idx > 0) l = l.replace(/^\s+/, "");
      if (idx < lines.length - 1) l = l.replace(/\s+$/, "");
      return l;
    })
    .filter((l) => l.length > 0);
  return cleaned.join(" ");
}

function parseJsxChildren(src, startPos, closingTagName) {
  const args = [];
  let i = startPos;
  let textStart = i;

  const flushText = (endIdx) => {
    if (endIdx <= textStart) return;
    const text = cleanJsxText(src.slice(textStart, endIdx));
    if (text) {
      args.push(JSON.stringify(text));
    }
  };

  while (i < src.length) {
    // Check closing tag `</tagName>` or `</>`
    if (src[i] === "<" && src[i + 1] === "/") {
      flushText(i);
      i += 2;
      while (i < src.length && src[i] !== ">") i += 1;
      i += 1; // skip '>'
      return { args, end: i };
    }

    // Nested JSX child
    if (src[i] === "<" && (src[i + 1] === ">" || isIdentStart(src[i + 1]))) {
      flushText(i);
      const childEl = parseJsxElement(src, i);
      args.push(childEl.code);
      i = childEl.end;
      textStart = i;
      continue;
    }

    // `{expression}` child
    if (src[i] === "{") {
      flushText(i);
      const brace = readBalancedBraces(src, i);
      const inner = brace.content.trim();
      // Ignore pure JSX comments `{/* ... */}`
      const withoutBlockComments = inner.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (withoutBlockComments) {
        args.push(`(${transformJsExpression(brace.content)})`);
      }
      i = brace.end;
      textStart = i;
      continue;
    }

    i += 1;
  }

  flushText(i);
  return { args, end: i };
}

export function transformJsExpression(source) {
  let out = "";
  let i = 0;
  const src = String(source || "");

  while (i < src.length) {
    const ch = src[i];

    // Comments
    if (ch === "/" && src[i + 1] === "/") {
      const start = i;
      while (i < src.length && src[i] !== "\n") i += 1;
      out += src.slice(start, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const start = i;
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
      i += 2;
      out += src.slice(start, i);
      continue;
    }

    // Strings & template literals
    if (ch === "'" || ch === '"' || ch === "`") {
      const end = skipString(src, i);
      out += src.slice(i, end);
      i = end;
      continue;
    }

    // JSX element start
    if (isTagStartAt(src, i)) {
      const el = parseJsxElement(src, i);
      out += el.code;
      i = el.end;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

export function compileSandboxJsx(rawSource) {
  const cleaned = stripModuleSyntax(rawSource);
  return transformJsExpression(cleaned);
}

