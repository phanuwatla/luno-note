/**
 * Pure, dependency-free extractor that parses `src/index.css` into a compact,
 * pre-indexed map of color-bearing CSS rules per Visual Theme (`AppearanceStyle`).
 *
 * Used at build/dev/test time by `lunoThemeColorRulesPlugin` so the renderer has
 * zero runtime CSS-parsing overhead and zero `file://` CORS/SecurityError risk
 * when packaged in Electron (`win.loadFile`).
 */

export interface ExtractedCssDecl {
  prop: string;
  value: string;
  important: boolean;
}

export interface ExtractedThemeColorRule {
  mode: "light" | "dark";
  selector: string;
  isRootTokenBlock: boolean;
  decls: ExtractedCssDecl[];
}

export type ThemeColorRulesMap = Record<string, ExtractedThemeColorRule[]>;

/** Theme surface, canvas, and CodeMirror custom properties that harmonize with accent colors. */
export const HARMONIZED_THEME_TOKEN_PROPS = new Set<string>([
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--border",
  "--luno-tab-border",
  "--input",
  "--sidebar-background",
  "--sidebar-foreground",
  "--sidebar-accent",
  "--sidebar-accent-foreground",
  "--sidebar-border",
  "--canvas-dot-color",
  "--canvas-line-color",
  "--canvas-group-bg",
  "--canvas-group-border",
  "--canvas-group-badge-bg",
  "--canvas-group-badge-fg",
  "--canvas-node-fill",
  "--canvas-marquee-fill",
  "--canvas-marquee-stroke",
  "--cm-gutter-bg",
  "--cm-gutter-border",
  "--cm-active-line-bg",
  "--cm-indent-guide",
  "--cm-selection-bg",
]);

/** Standard CSS properties that can carry hardcoded visual-theme colors. */
const COLOR_STYLE_PROPS = new Set<string>([
  "background",
  "background-color",
  "background-image",
  "color",
  "border",
  "border-color",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "box-shadow",
  "outline",
  "outline-color",
]);

const BARE_HSL_TRIPLET_RE = /^\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%$/;
const RAW_COLOR_VALUE_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(\s*-?\d/i;

/**
 * Longhand/side properties reset by the `border` or `border-color` shorthands.
 * Whenever a rule emits a color-bearing `border` / `border-color` declaration, any
 * subsequent companion declaration (e.g. `border-top: 3px solid transparent !important`
 * on tri-color themes or `border-bottom-color: transparent !important` on active tabs)
 * MUST be preserved in source order so the shorthand does not clobber it in the cascade.
 */
const BORDER_SHORTHAND_COMPANION_PROPS = new Set<string>([
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-color",
  "border-style",
  "border-width",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-image",
]);

/** Longhand properties reset by the `background` shorthand. */
const BACKGROUND_SHORTHAND_COMPANION_PROPS = new Set<string>([
  "background-color",
  "background-image",
  "background-origin",
  "background-clip",
  "background-size",
  "background-position",
  "background-repeat",
  "background-attachment",
  "background-blend-mode",
]);

function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

function splitTopLevelSelectors(selectorText: string): string[] {
  const parts: string[] = [];
  let current = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: string | null = null;

  for (let i = 0; i < selectorText.length; i++) {
    const ch = selectorText[i];
    if (quote) {
      current += ch;
      if (ch === quote && selectorText[i - 1] !== "\\") {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;

    if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = normalizeWhitespace(current);
      if (trimmed) parts.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = normalizeWhitespace(current);
  if (tail) parts.push(tail);
  return parts;
}

function isDarkSelector(selector: string): boolean {
  // Ignore `:not(.dark)` — only match selectors that genuinely target `.dark`.
  const withoutNotDark = selector.replace(/:not\(\s*\.dark\s*\)/g, "");
  return /(?:^|[\s>+~])\.dark(?=$|[:.\s>+~[])/.test(withoutNotDark);
}

function parseColorDecls(body: string): ExtractedCssDecl[] {
  const decls: ExtractedCssDecl[] = [];
  const rawDecls = body.split(";");
  let hasEmittedBorderShorthand = false;
  let hasEmittedBackgroundShorthand = false;

  for (const raw of rawDecls) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;

    const prop = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const isTokenProp = HARMONIZED_THEME_TOKEN_PROPS.has(prop);
    const isStyleProp = COLOR_STYLE_PROPS.has(prop);
    const isShorthandCompanion =
      (hasEmittedBorderShorthand && BORDER_SHORTHAND_COMPANION_PROPS.has(prop)) ||
      (hasEmittedBackgroundShorthand && BACKGROUND_SHORTHAND_COMPANION_PROPS.has(prop));
    if (!isTokenProp && !isStyleProp && !isShorthandCompanion) continue;

    let value = normalizeWhitespace(trimmed.slice(colonIdx + 1));
    if (!value) continue;

    let important = false;
    if (/\s*!important$/i.test(value)) {
      important = true;
      value = value.replace(/\s*!important$/i, "").trim();
    }

    const hasRawColor =
      (isTokenProp && BARE_HSL_TRIPLET_RE.test(value)) ||
      ((isTokenProp || isStyleProp) && RAW_COLOR_VALUE_RE.test(value));
    if (!hasRawColor && !isShorthandCompanion) continue;

    decls.push({ prop, value, important });

    if (hasRawColor) {
      if (prop === "border" || prop === "border-color") {
        hasEmittedBorderShorthand = true;
      } else if (prop === "background") {
        hasEmittedBackgroundShorthand = true;
      }
    }
  }

  return decls;
}

function pushRule(map: ThemeColorRulesMap, styleId: string, rule: ExtractedThemeColorRule): void {
  if (!map[styleId]) {
    map[styleId] = [];
  }
  map[styleId].push(rule);
}

/**
 * Extracts all visual-theme color rules from `src/index.css`:
 * - `default`: `:root` inside `@layer base` (light) and `.dark` (dark)
 * - all 47 named visual themes: every rule targeting `[data-app-style='<id>']`
 */
export function extractThemeColorRulesFromCss(cssText: string): ThemeColorRulesMap {
  const map: ThemeColorRulesMap = {};
  const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, "");

  // 1. Extract base `:root` (light) and `.dark` (dark) tokens for `default` visual theme
  const layerBaseMatch = cleaned.match(/@layer\s+base\s*\{[\s\S]*?:root\s*\{([^}]+)\}/);
  if (layerBaseMatch) {
    const decls = parseColorDecls(layerBaseMatch[1]);
    if (decls.length > 0) {
      pushRule(map, "default", {
        mode: "light",
        selector: ":root[data-app-style='default']:not(.dark)",
        isRootTokenBlock: true,
        decls,
      });
    }
  }

  const darkBaseMatch = cleaned.match(/(?:^|\n)\s*\.dark\s*\{([^}]+)\}/);
  if (darkBaseMatch) {
    const decls = parseColorDecls(darkBaseMatch[1]);
    if (decls.length > 0) {
      pushRule(map, "default", {
        mode: "dark",
        selector: ".dark:root[data-app-style='default']",
        isRootTokenBlock: true,
        decls,
      });
    }
  }

  // 2. Extract all `[data-app-style='<id>']` rules in original source order
  const ruleRe = /([^{}@]+data-app-style[^{}@]*)\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = ruleRe.exec(cleaned)) !== null) {
    const selectorRaw = match[1];
    const body = match[2];
    const decls = parseColorDecls(body);
    if (decls.length === 0) continue;

    const selectors = splitTopLevelSelectors(selectorRaw);
    const lightByStyle = new Map<string, string[]>();
    const darkByStyle = new Map<string, string[]>();

    for (const sel of selectors) {
      const styleMatch = sel.match(/data-app-style=['"]?([a-z0-9_-]+)['"]?/i);
      if (!styleMatch) continue;
      const styleId = styleMatch[1];
      if (isDarkSelector(sel)) {
        const list = darkByStyle.get(styleId) ?? [];
        list.push(sel);
        darkByStyle.set(styleId, list);
      } else {
        const list = lightByStyle.get(styleId) ?? [];
        list.push(sel);
        lightByStyle.set(styleId, list);
      }
    }

    for (const [styleId, lightSels] of lightByStyle.entries()) {
      const joined = lightSels.join(", ");
      const isRootTokenBlock =
        lightSels.length === 1 &&
        /^:root\[data-app-style=['"]?[a-z0-9_-]+['"]?\]$/i.test(lightSels[0]);
      pushRule(map, styleId, {
        mode: "light",
        selector: joined,
        isRootTokenBlock,
        decls,
      });
    }

    for (const [styleId, darkSels] of darkByStyle.entries()) {
      const joined = darkSels.join(", ");
      const isRootTokenBlock =
        darkSels.length === 1 &&
        /^\.dark:root\[data-app-style=['"]?[a-z0-9_-]+['"]?\]$/i.test(darkSels[0]);
      pushRule(map, styleId, {
        mode: "dark",
        selector: joined,
        isRootTokenBlock,
        decls,
      });
    }
  }

  return map;
}
