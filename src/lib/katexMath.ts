import katex from "katex";
import "katex/contrib/mhchem";
import type { TokenizerAndRendererExtension } from "marked";
import { escapeHtml } from "@/lib/htmlUtils";

const KATEX_RENDER_CACHE = new Map<string, string>();
const MAX_KATEX_CACHE_SIZE = 300;

export interface InlineMathMatch {
  raw: string;
  latex: string;
  displayMode: boolean;
}

export interface MarkedKatexOptions {
  /** Also parse LaTeX \(...\) and \[...\] delimiters (useful for LLM outputs in Luno AI). */
  enableLatexBrackets?: boolean;
}

/**
 * Renders raw LaTeX into KaTeX HTML (visual HTML output without duplicate MathML text).
 * Uses `trust: false` and `throwOnError: false` so untrusted or streaming LaTeX stays safe.
 */
export function renderKatexInnerHtml(latex: string, displayMode: boolean = false): string {
  const trimmed = (latex || "").trim();
  if (!trimmed) return "";

  const cacheKey = `${displayMode ? "1" : "0"}:${trimmed}`;
  const cached = KATEX_RENDER_CACHE.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  let rendered = "";
  try {
    rendered = katex.renderToString(trimmed, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
      output: "html",
    });
  } catch {
    rendered = `<span class="katex-error">${escapeHtml(trimmed)}</span>`;
  }

  if (KATEX_RENDER_CACHE.size >= MAX_KATEX_CACHE_SIZE) {
    const oldestKey = KATEX_RENDER_CACHE.keys().next().value;
    if (oldestKey) KATEX_RENDER_CACHE.delete(oldestKey);
  }
  KATEX_RENDER_CACHE.set(cacheKey, rendered);
  return rendered;
}

/**
 * Renders raw LaTeX wrapped in Luno Note's standard math container element.
 * Preserves the original source in `data-latex` for lossless Markdown round-tripping.
 */
export function renderKatexMathHtml(latex: string, displayMode: boolean = false): string {
  const trimmed = (latex || "").trim();
  if (!trimmed) return "";

  const escapedLatex = escapeHtml(trimmed);
  const innerHtml = renderKatexInnerHtml(trimmed, displayMode);

  if (displayMode) {
    return `<div class="luno-math-block" data-type="math-block" data-latex="${escapedLatex}" role="math" aria-label="${escapedLatex}">${innerHtml}</div>`;
  }
  return `<span class="luno-math-inline" data-type="math-inline" data-latex="${escapedLatex}" role="math" aria-label="${escapedLatex}">${innerHtml}</span>`;
}

function isEscapedAt(src: string, index: number): boolean {
  let backslashes = 0;
  let cursor = index - 1;
  while (cursor >= 0 && src[cursor] === "\\") {
    backslashes++;
    cursor--;
  }
  return backslashes % 2 === 1;
}

/**
 * Attempts to match an inline math expression starting at `startIndex` of `src`.
 * Enforces Pandoc/GFM currency-safety rules so prices like `$50-$100` or `$5 and $10` are never misparsed.
 */
export function matchInlineMathAt(
  src: string,
  startIndex: number = 0,
  enableLatexBrackets: boolean = false
): InlineMathMatch | null {
  if (startIndex < 0 || startIndex >= src.length) return null;

  // 1. Inline $$...$$ (single-line display math embedded inside a paragraph or list item)
  if (src.startsWith("$$", startIndex) && !isEscapedAt(src, startIndex)) {
    let j = startIndex + 2;
    while (j < src.length && src[j] !== "\r" && src[j] !== "\n") {
      if (src[j] === "\\" && j + 1 < src.length) {
        j += 2;
        continue;
      }
      if (src.startsWith("$$", j)) {
        const inner = src.slice(startIndex + 2, j);
        if (inner.trim().length > 0) {
          return {
            raw: src.slice(startIndex, j + 2),
            latex: inner.trim(),
            displayMode: true,
          };
        }
        return null;
      }
      j++;
    }
    return null;
  }

  // 2. Inline \(...\) LaTeX bracket syntax (when enabled)
  if (enableLatexBrackets && src.startsWith("\\(", startIndex) && !isEscapedAt(src, startIndex)) {
    let j = startIndex + 2;
    while (j < src.length && src[j] !== "\r" && src[j] !== "\n") {
      if (src.startsWith("\\)", j) && !isEscapedAt(src, j)) {
        const inner = src.slice(startIndex + 2, j);
        if (inner.trim().length > 0) {
          return {
            raw: src.slice(startIndex, j + 2),
            latex: inner.trim(),
            displayMode: false,
          };
        }
        return null;
      }
      j++;
    }
    return null;
  }

  // 3. Inline $...$ (single dollar)
  if (src[startIndex] !== "$" || src[startIndex + 1] === "$" || isEscapedAt(src, startIndex)) {
    return null;
  }

  const firstInner = src[startIndex + 1];
  if (!firstInner || /\s/.test(firstInner) || firstInner === "$") {
    return null;
  }

  let j = startIndex + 1;
  while (j < src.length && src[j] !== "\r" && src[j] !== "\n") {
    if (src[j] === "\\" && j + 1 < src.length) {
      j += 2;
      continue;
    }
    // Never cross into an inline Markdown code span (e.g. "$100 and `$CO_2$`")
    if (src[j] === "`") {
      return null;
    }
    if (src[j] === "$") {
      // Disallow closing into $$
      if (src[j + 1] === "$") return null;
      // Disallow whitespace immediately before closing $
      const prevChar = src[j - 1];
      if (!prevChar || /\s/.test(prevChar)) return null;
      // Disallow ASCII digit immediately after closing $ (prevents currency like $10-$20)
      const nextChar = src[j + 1];
      if (nextChar && /[0-9]/.test(nextChar)) return null;

      const inner = src.slice(startIndex + 1, j);
      if (inner.trim().length === 0) return null;
      return {
        raw: src.slice(startIndex, j + 1),
        latex: inner,
        displayMode: false,
      };
    }
    j++;
  }

  return null;
}

/**
 * Finds the earliest valid inline math start index in `src`, skipping inline code spans (`...`).
 */
export function findNextInlineMathIndex(
  src: string,
  enableLatexBrackets: boolean = false
): number | undefined {
  let i = 0;
  while (i < src.length) {
    // Skip inline code spans so `$...$` inside backticks stays literal
    if (src[i] === "`" && !isEscapedAt(src, i)) {
      let ticks = 0;
      while (i + ticks < src.length && src[i + ticks] === "`") {
        ticks++;
      }
      const closingFence = "`".repeat(ticks);
      const closeIdx = src.indexOf(closingFence, i + ticks);
      if (closeIdx !== -1) {
        i = closeIdx + ticks;
        continue;
      }
      i += ticks;
      continue;
    }

    if (
      src[i] === "$" ||
      (enableLatexBrackets && src[i] === "\\" && src[i + 1] === "(")
    ) {
      const matched = matchInlineMathAt(src, i, enableLatexBrackets);
      if (matched) return i;
      if (src.startsWith("$$", i)) {
        i += 2;
        continue;
      }
    }
    i++;
  }
  return undefined;
}

/**
 * Creates reusable Marked block & inline extensions for KaTeX math (`$$...$$`, `$...$`,
 * and optionally `\[...\]` / `\(...\)`).
 */
export function createMarkedKatexExtensions(
  options?: MarkedKatexOptions
): TokenizerAndRendererExtension[] {
  const enableLatexBrackets = Boolean(options?.enableLatexBrackets);

  const mathBlockExtension: TokenizerAndRendererExtension = {
    name: "lunoMathBlock",
    level: "block",
    start(src: string) {
      const dollarIdx = src.search(/^[ \t]*\$\$/m);
      if (!enableLatexBrackets) {
        return dollarIdx === -1 ? undefined : dollarIdx;
      }
      const bracketIdx = src.search(/^[ \t]*\\\[/m);
      if (dollarIdx === -1) return bracketIdx === -1 ? undefined : bracketIdx;
      if (bracketIdx === -1) return dollarIdx;
      return Math.min(dollarIdx, bracketIdx);
    },
    tokenizer(src: string) {
      // 1. Multi-line $$ ... $$ block
      const multiDollarMatch = src.match(/^[ \t]*\$\$[ \t]*\r?\n([\s\S]+?)\r?\n[ \t]*\$\$[ \t]*(?:\r?\n|$)/);
      if (multiDollarMatch && multiDollarMatch[1].trim().length > 0) {
        return {
          type: "lunoMathBlock",
          raw: multiDollarMatch[0],
          latex: multiDollarMatch[1].trim(),
        };
      }

      // 2. Single-line $$ ... $$ block
      const singleDollarMatch = src.match(/^[ \t]*\$\$([^\r\n]+?)\$\$[ \t]*(?:\r?\n|$)/);
      if (singleDollarMatch && singleDollarMatch[1].trim().length > 0) {
        return {
          type: "lunoMathBlock",
          raw: singleDollarMatch[0],
          latex: singleDollarMatch[1].trim(),
        };
      }

      if (enableLatexBrackets) {
        // 3. Multi-line \[ ... \] block
        const multiBracketMatch = src.match(/^[ \t]*\\\[[ \t]*\r?\n([\s\S]+?)\r?\n[ \t]*\\\][ \t]*(?:\r?\n|$)/);
        if (multiBracketMatch && multiBracketMatch[1].trim().length > 0) {
          return {
            type: "lunoMathBlock",
            raw: multiBracketMatch[0],
            latex: multiBracketMatch[1].trim(),
          };
        }

        // 4. Single-line \[ ... \] block
        const singleBracketMatch = src.match(/^[ \t]*\\\[([^\r\n]+?)\\\][ \t]*(?:\r?\n|$)/);
        if (singleBracketMatch && singleBracketMatch[1].trim().length > 0) {
          return {
            type: "lunoMathBlock",
            raw: singleBracketMatch[0],
            latex: singleBracketMatch[1].trim(),
          };
        }
      }

      return undefined;
    },
    renderer(token) {
      const latex = typeof token.latex === "string" ? token.latex : "";
      return `${renderKatexMathHtml(latex, true)}\n`;
    },
  };

  const mathInlineExtension: TokenizerAndRendererExtension = {
    name: "lunoMathInline",
    level: "inline",
    start(src: string) {
      return findNextInlineMathIndex(src, enableLatexBrackets);
    },
    tokenizer(src: string) {
      const matched = matchInlineMathAt(src, 0, enableLatexBrackets);
      if (!matched) return undefined;
      return {
        type: "lunoMathInline",
        raw: matched.raw,
        latex: matched.latex,
        displayMode: matched.displayMode,
      };
    },
    renderer(token) {
      const latex = typeof token.latex === "string" ? token.latex : "";
      const displayMode = Boolean(token.displayMode);
      return renderKatexMathHtml(latex, displayMode);
    },
  };

  return [mathBlockExtension, mathInlineExtension];
}
