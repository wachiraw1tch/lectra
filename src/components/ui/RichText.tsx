import { Fragment, type ReactNode } from "react";

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
};

const LATEX_SYMBOLS: [RegExp, string][] = [
  [/\\leftrightarrow\b/g, "↔"],
  [/\\rightarrow\b|\\to\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\infty\b/g, "∞"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "δ"],
  [/\\Delta\b/g, "Δ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\sigma\b/g, "σ"],
  [/\\Sigma\b/g, "Σ"],
  [/\\Omega\b/g, "Ω"],
  [/\\Theta\b/g, "Θ"],
];

function toSubscript(raw: string): string {
  const chars = [...raw];
  if (chars.every((c) => c in SUBSCRIPT_MAP)) {
    return chars.map((c) => SUBSCRIPT_MAP[c]).join("");
  }
  return raw;
}

function toSuperscript(raw: string): string {
  const chars = [...raw];
  if (chars.every((c) => c in SUPERSCRIPT_MAP)) {
    return chars.map((c) => SUPERSCRIPT_MAP[c]).join("");
  }
  return `^${raw}`;
}

function convertLatexInner(inner: string): string {
  let s = inner.trim();
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^}]*)\}/g, "$1");
  s = s.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1 / $2)");
  for (const [re, sym] of LATEX_SYMBOLS) {
    s = s.replace(re, sym);
  }
  s = s.replace(/([A-Za-z0-9)])_\{([^}]+)\}/g, (_, base: string, sub: string) => `${base}${toSubscript(sub)}`);
  s = s.replace(/([A-Za-z0-9)])_([0-9a-zA-Z])/g, (_, base: string, sub: string) => `${base}${toSubscript(sub)}`);
  s = s.replace(/([A-Za-z0-9)])\^\{([^}]+)\}/g, (_, base: string, sup: string) => `${base}${toSuperscript(sup)}`);
  s = s.replace(/([A-Za-z0-9)])\^([0-9a-zA-Z+-])/g, (_, base: string, sup: string) => `${base}${toSuperscript(sup)}`);
  s = s.replace(/[{}]/g, "");
  return s;
}

/**
 * Strips redundant leading bullet characters (e.g. "- ", "• ", "* ", "- • ")
 * so UI list items never render double markers like "• -".
 */
export function stripLeadingBullet(text: string): string {
  return text.replace(/^\s*(?:[-•*–—]\s+)+/, "").trim();
}

/**
 * Cleans inline LaTeX wrappers (`$P_1$`, `$$...$$`, `\rightarrow`) and standalone
 * math subscript tokens (`P_0`, `P_1`, `T_i`) into crisp readable Unicode (`P₀`, `P₁`, `Tᵢ`)
 * while leaving currency (`$100`) and snake_case identifiers (`ready_queue`) untouched.
 */
export function cleanMathText(text: string): string {
  if (!text) return text;
  let out = text.replace(/\$\$([^$]+)\$\$/g, (_, inner: string) => convertLatexInner(inner));
  out = out.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (full, inner: string) => {
    if (/^\d[\d,.]*(\s+[a-zA-Z]{2,})/.test(inner)) return full;
    if (/^\d[\d,.]*$/.test(inner)) return full;
    return convertLatexInner(inner);
  });
  out = out.replace(
    /\b([A-Za-z])_(?:\{([0-9a-zA-Z]+)\}|([0-9]+|[ijkmn]))\b/g,
    (_, base: string, braced: string | undefined, single: string | undefined) =>
      `${base}${toSubscript(braced ?? single ?? "")}`,
  );
  return out;
}

const INLINE_CODE_CLASS =
  "study-code mx-0.5 inline-block max-w-full rounded-md [overflow-wrap:anywhere] border border-[var(--code-border)] bg-[var(--code-bg)] px-2 py-0.5 font-mono font-normal text-[var(--code-text)] shadow-[var(--code-shadow)]";

function renderCodePillsAndMath(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(cleanMathText(text.slice(last, m.index)));
    out.push(
      <code key={`${keyPrefix}-c-${i++}`} className={INLINE_CODE_CLASS}>
        {m[1]}
      </code>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(cleanMathText(text.slice(last)));
  return out;
}

/** Inline: **bold** (including nested `code` pills), *italic* (including nested `code`), `code`, and clean math/subscripts. No HTML injection. */
function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*(?:`[^`]+`|[^*]|\*(?!\*))+\*\*|\*[^*\s](?:`[^`]+`|[^*])*\*(?!\*))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(cleanMathText(text.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith("`")) {
      out.push(
        <code key={`c-${i++}`} className={INLINE_CODE_CLASS}>
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (tok.startsWith("**")) {
      const idx = i++;
      out.push(
        <strong key={`b-${idx}`} className="font-semibold text-[var(--text-primary)]">
          {renderCodePillsAndMath(tok.slice(2, -2), `b-${idx}`)}
        </strong>,
      );
    } else {
      const idx = i++;
      out.push(
        <em key={`i-${idx}`} className="italic text-[var(--text-secondary)]">
          {renderCodePillsAndMath(tok.slice(1, -1), `i-${idx}`)}
        </em>,
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(cleanMathText(text.slice(last)));
  return out;
}

type Block =
  | { kind: "heading"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: { num: string; text: string }[] }
  | { kind: "code"; lang?: string; code: string };

function parseBlocks(src: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let ulItems: string[] | null = null;
  let olItems: { num: string; text: string }[] | null = null;
  let codeLines: string[] | null = null;
  let codeLang: string | undefined;

  const flushPara = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join("\n") });
    para = [];
  };
  const flushUl = () => {
    if (ulItems) blocks.push({ kind: "ul", items: ulItems });
    ulItems = null;
  };
  const flushOl = () => {
    if (olItems) blocks.push({ kind: "ol", items: olItems });
    olItems = null;
  };
  const flushCode = () => {
    if (codeLines !== null) {
      blocks.push({ kind: "code", lang: codeLang, code: codeLines.join("\n") });
    }
    codeLines = null;
    codeLang = undefined;
  };

  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const trimmed = raw.trim();
    if (trimmed.startsWith("```")) {
      if (codeLines !== null) {
        flushCode();
      } else {
        flushPara();
        flushUl();
        flushOl();
        codeLang = trimmed.slice(3).trim() || undefined;
        codeLines = [];
      }
      continue;
    }
    if (codeLines !== null) {
      codeLines.push(raw);
      continue;
    }

    if (trimmed === "") {
      flushPara();
      flushUl();
      flushOl();
      continue;
    }

    // Strip/render Markdown headings (#, ##, ###, ...) cleanly as bold section labels.
    const heading = /^#{1,6}\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushPara();
      flushUl();
      flushOl();
      const headingText = heading[1].replace(/\s+#+$/, "").trim();
      if (headingText) {
        blocks.push({ kind: "heading", text: headingText });
      }
      continue;
    }

    // Ignore bare Markdown horizontal rules (---, ***)
    if (/^(?:[-*_]){3,}$/.test(trimmed)) {
      flushPara();
      flushUl();
      flushOl();
      continue;
    }

    // Numbered list item: 1. ..., 2) ...
    const ordered = /^(\d+)[.)]\s+(.*)$/.exec(trimmed);
    if (ordered) {
      flushPara();
      flushUl();
      const cleaned = ordered[2].trim();
      if (cleaned) (olItems ??= []).push({ num: ordered[1], text: cleaned });
      continue;
    }

    // Unordered bullet item: - ..., * ..., • ...
    const bullet = /^[-*•–—]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flushPara();
      flushOl();
      const cleaned = stripLeadingBullet(bullet[1]);
      if (cleaned) (ulItems ??= []).push(cleaned);
      continue;
    }

    flushUl();
    flushOl();
    para.push(trimmed);
  }
  flushCode();
  flushPara();
  flushUl();
  flushOl();
  return blocks;
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className={`study-prose space-y-3.5 text-[var(--text-primary)] ${className}`}>
      {blocks.map((b, i) =>
        b.kind === "heading" ? (
          <p key={i} className="pt-1 font-semibold text-[var(--text-primary)]">
            {renderInline(b.text)}
          </p>
        ) : b.kind === "p" ? (
          <p key={i} className="whitespace-pre-line">
            {renderInline(b.text)}
          </p>
        ) : b.kind === "code" ? (
          <pre
            key={i}
            className="study-code overflow-x-auto rounded-xl border border-[var(--codeblock-border)] bg-[var(--codeblock-bg)] px-4 py-3.5 font-mono text-[var(--codeblock-text)]"
          >
            <code>{b.code}</code>
          </pre>
        ) : b.kind === "ol" ? (
          <ol key={i} className="space-y-2">
            {b.items.map((it, k) => (
              <li key={k} className="flex items-start gap-2.5">
                <span
                  className="mt-[0.15em] min-w-[1.25rem] shrink-0 font-mono text-[0.88em] font-semibold"
                  style={{ color: "var(--accent-ink)" }}
                >
                  {it.num}.
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-line">
                  <Fragment>{renderInline(it.text)}</Fragment>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <ul key={i} className="space-y-2.5">
            {b.items.map((it, k) => (
              <li key={k} className="flex gap-3">
                <span
                  className="mt-[0.72em] h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--accent)", opacity: 0.78 }}
                />
                <span className="min-w-0 flex-1 whitespace-pre-line">
                  <Fragment>{renderInline(it)}</Fragment>
                </span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

export function InlineRich({ text }: { text: string }) {
  return <>{renderInline(text)}</>;
}
