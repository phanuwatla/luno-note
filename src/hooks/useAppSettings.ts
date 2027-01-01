import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { isIconPackId, type IconPackId } from "@/lib/iconPackTypes";
import {
  KEYBOARD_LANGUAGE_SYNC_EVENT,
  setFixLanguageSwitchKeyboardEnabled,
} from "@/lib/fixLanguageSystem";
import {
  isShortcutRecordingActive,
  normalizeCustomShortcuts,
  setActiveCustomShortcuts,
  type CustomShortcutsMap,
} from "@/lib/shortcuts";
import { safeSetLocalStorageItem } from "@/lib/storageUtils";
import { getContrastToneFromLuminance } from "@/lib/colorContrast";
import { requestVisualThemeToneHarmony } from "@/lib/visualThemeToneRules";
import { syncStartupAppearanceFromDom } from "@/lib/startupAppearance";
import { buildLunoLogoSvg, LUNO_LOGO_ASPECT_RATIO } from "@/lib/lunoLogoPalette";

export type AppTheme =
  | "emerald"
  | "teal"
  | "cyan"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "lavender"
  | "fuchsia"
  | "rose"
  | "ruby"
  | "crimson"
  | "coral"
  | "orange"
  | "amber"
  | "gold"
  | "lime"
  | "mint"
  | "slate"
  | "custom";
export type ColorScheme = "light" | "dark" | "system";
/**
 * Independent surface/background tone for the active Visual Theme:
 * - `"default"`: keeps the Visual Theme's original palette 100% untouched regardless of Accent Color
 * - `"match-accent"`: automatically harmonizes the Visual Theme with the active Accent Color (including custom)
 * - Preset tone (`"emerald" | ... | "slate"`): explicit surface sub-tone independent of Accent Color
 */
export type AppearanceStyleTone = "default" | "match-accent" | Exclude<AppTheme, "custom">;

export interface AppThemeConfig {
  id: AppTheme;
  color: string;
  label: string;
}

export const APP_THEMES: AppThemeConfig[] = [
  { id: "emerald",  color: "#26A295", label: "Emerald" },
  { id: "teal",     color: "hsl(166 72% 36%)", label: "Teal" },
  { id: "cyan",     color: "hsl(189 94% 43%)", label: "Cyan" },
  { id: "sky",      color: "hsl(199 89% 48%)", label: "Sky Blue" },
  { id: "blue",     color: "hsl(217 91% 53%)", label: "Blue" },
  { id: "indigo",   color: "hsl(239 84% 67%)", label: "Indigo" },
  { id: "violet",   color: "hsl(262 83% 58%)", label: "Violet" },
  { id: "lavender", color: "hsl(255 92% 76%)", label: "Lavender" },
  { id: "fuchsia",  color: "hsl(292 84% 61%)", label: "Fuchsia" },
  { id: "rose",     color: "hsl(347 77% 50%)", label: "Rose" },
  { id: "ruby",     color: "hsl(346 84% 50%)", label: "Ruby" },
  { id: "crimson",  color: "hsl(350 89% 60%)", label: "Crimson" },
  { id: "coral",    color: "hsl(14 90% 63%)", label: "Coral" },
  { id: "orange",   color: "hsl(25 95% 60%)", label: "Orange" },
  { id: "amber",    color: "hsl(38 92% 50%)", label: "Amber" },
  { id: "gold",     color: "hsl(45 93% 47%)", label: "Gold" },
  { id: "lime",     color: "hsl(84 81% 44%)", label: "Lime" },
  { id: "mint",     color: "hsl(158 64% 52%)", label: "Mint" },
  { id: "slate",    color: "hsl(215 16% 40%)", label: "Slate" },
];

export function hexToHsl(hex: string): { h: number; s: number; l: number; hslString: string } {
  let cleanHex = hex.replace("#", "").trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split("").map((c) => c + c).join("");
  }
  if (cleanHex.length !== 6) {
    return { h: 174, s: 62, l: 39, hslString: "174 62% 39%" };
  }
  const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h = Math.round(h * 60);
  }
  const sPct = Math.round(s * 100);
  const lPct = Math.round(l * 100);
  return { h, s: sPct, l: lPct, hslString: `${h} ${sPct}% ${lPct}%` };
}

export function applyCustomAccentCssVars(
  hex: string,
  colorScheme: ColorScheme,
  appearanceStyle?: AppearanceStyle,
  appearanceStyleTone?: AppearanceStyleTone
): void {
  if (typeof document === "undefined") return;
  const resolvedHex = hex || "#26A295";
  const activeStyle =
    appearanceStyle ||
    ((document.documentElement.getAttribute("data-app-style") as AppearanceStyle) || "default");
  const activeStyleTone =
    appearanceStyleTone ||
    ((document.documentElement.getAttribute("data-app-style-tone") as AppearanceStyleTone) || "match-accent");
  if (activeStyleTone === "match-accent") {
    const matchedOpt = APPEARANCE_STYLE_OPTIONS.find((o) => o.id === activeStyle);
    requestVisualThemeToneHarmony({
      appearanceStyle: activeStyle,
      appearanceStyleTone: "match-accent",
      accentTheme: "custom",
      customAccentColor: resolvedHex,
      recommendedTheme: matchedOpt?.recommendedTheme,
    });
  }
  document.documentElement.setAttribute("data-app-theme", "custom");
  document.documentElement.setAttribute("data-custom-accent-color", resolvedHex);
  const logoFilter = getThemeLogoFilter("custom", resolvedHex);
  document.documentElement.style.setProperty("--logo-filter", logoFilter);

  const { h, s, l, hslString } = hexToHsl(resolvedHex);
  const isDark =
    colorScheme === "dark" ||
    (colorScheme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);

  const effS = isDark ? Math.min(s + 5, 100) : s;
  const effL = isDark ? Math.min(Math.max(l, 55), 70) : l;
  const effectiveHsl = isDark ? `${h} ${effS}% ${effL}%` : hslString;
  const contrastFg = getContrastForegroundHsl(h, effS, effL);

  document.documentElement.style.setProperty("--primary", effectiveHsl);
  document.documentElement.style.setProperty("--primary-foreground", contrastFg);
  document.documentElement.style.setProperty("--accent", effectiveHsl);
  document.documentElement.style.setProperty("--accent-foreground", contrastFg);
  document.documentElement.style.setProperty("--ring", effectiveHsl);
  document.documentElement.style.setProperty("--sidebar-primary", effectiveHsl);
  document.documentElement.style.setProperty("--sidebar-primary-foreground", contrastFg);
  document.documentElement.style.setProperty("--sidebar-ring", effectiveHsl);

  const hl = getCustomCodeHighlightVars(resolvedHex, isDark);
  document.documentElement.style.setProperty("--hl-tag", hl.hlTag);
  document.documentElement.style.setProperty("--hl-keyword", hl.hlKeyword);
  document.documentElement.style.setProperty("--hl-attr", hl.hlAttr);
  document.documentElement.style.setProperty("--hl-string", hl.hlString);
  document.documentElement.style.setProperty("--hl-number", hl.hlNumber);
  document.documentElement.style.setProperty("--hl-punct", hl.hlPunct);
}

export function clearCustomAccentCssVars(): void {
  if (typeof document === "undefined") return;
  document.documentElement.removeAttribute("data-custom-accent-color");
  document.documentElement.style.removeProperty("--primary");
  document.documentElement.style.removeProperty("--primary-foreground");
  document.documentElement.style.removeProperty("--accent");
  document.documentElement.style.removeProperty("--accent-foreground");
  document.documentElement.style.removeProperty("--ring");
  document.documentElement.style.removeProperty("--sidebar-primary");
  document.documentElement.style.removeProperty("--sidebar-primary-foreground");
  document.documentElement.style.removeProperty("--sidebar-ring");
  document.documentElement.style.removeProperty("--hl-tag");
  document.documentElement.style.removeProperty("--hl-keyword");
  document.documentElement.style.removeProperty("--hl-attr");
  document.documentElement.style.removeProperty("--hl-string");
  document.documentElement.style.removeProperty("--hl-number");
  document.documentElement.style.removeProperty("--hl-punct");
}

const HEX_COLOR_RE = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

const INTERFACE_TEXT_CSS_VARS = [
  "--foreground",
  "--card-foreground",
  "--popover-foreground",
  "--secondary-foreground",
  "--muted-foreground",
  "--sidebar-foreground",
  "--sidebar-accent-foreground",
] as const;

const themeDefaultForegroundCache = new Map<string, { fg: string; mutedFg: string }>();

function resolveIsDarkColorScheme(colorScheme: ColorScheme): boolean {
  return (
    colorScheme === "dark" ||
    (colorScheme === "system" &&
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches))
  );
}

function getDerivedMutedForegroundHsl(hex: string, isDark: boolean): string {
  const { h, s, l } = hexToHsl(hex);
  const mutedS = Math.round(s * 0.65);
  const mutedL = isDark
    ? l >= 55
      ? Math.max(l - 22, 45)
      : Math.min(l + 18, 65)
    : l <= 45
    ? Math.min(l + 24, 62)
    : Math.max(l - 18, 35);
  return `${h} ${mutedS}% ${mutedL}%`;
}

function getCachedThemeDefaultForeground(
  appearanceStyle: AppearanceStyle,
  isDark: boolean,
  theme?: AppTheme,
  customAccentColor?: string,
  appearanceStyleTone?: AppearanceStyleTone
): { fg: string; mutedFg: string } {
  const effectiveTone = appearanceStyleTone || "match-accent";
  const toneKey =
    effectiveTone === "default"
      ? "default"
      : effectiveTone === "match-accent"
      ? theme === "custom"
        ? `match:custom:${customAccentColor || ""}`
        : `match:${theme || ""}`
      : effectiveTone;
  const key = `${appearanceStyle}:${toneKey}:${isDark ? "dark" : "light"}`;
  const cached = themeDefaultForegroundCache.get(key);
  if (cached) return cached;

  const fallback = isDark
    ? { fg: "220 13% 92%", mutedFg: "215 15% 60%" }
    : { fg: "220 26% 14%", mutedFg: "215 14% 46%" };

  if (
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return fallback;
  }

  const root = document.documentElement;
  const savedInline = new Map<string, string>();
  for (const prop of INTERFACE_TEXT_CSS_VARS) {
    const val = root.style.getPropertyValue(prop);
    if (val) {
      savedInline.set(prop, val);
      root.style.removeProperty(prop);
    }
  }

  const computed = window.getComputedStyle(root);
  const fg = computed.getPropertyValue("--foreground").trim() || fallback.fg;
  const mutedFg = computed.getPropertyValue("--muted-foreground").trim() || fallback.mutedFg;

  for (const [prop, val] of savedInline) {
    root.style.setProperty(prop, val);
  }

  const entry = { fg, mutedFg };
  themeDefaultForegroundCache.set(key, entry);
  return entry;
}

export function clearCustomTextColorCssVars(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.removeAttribute("data-custom-interface-text");
  root.removeAttribute("data-custom-editor-text");
  for (const prop of INTERFACE_TEXT_CSS_VARS) {
    root.style.removeProperty(prop);
  }
  root.style.removeProperty("--editor-foreground");
  root.style.removeProperty("--editor-muted-foreground");
}

export function applyCustomTextColorCssVars(options: {
  interfaceColor?: string;
  editorColor?: string;
  colorScheme: ColorScheme;
  appearanceStyle: AppearanceStyle;
  appearanceStyleTone?: AppearanceStyleTone;
  theme?: AppTheme;
  customAccentColor?: string;
}): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const interfaceHex =
    typeof options.interfaceColor === "string" && HEX_COLOR_RE.test(options.interfaceColor.trim())
      ? options.interfaceColor.trim()
      : "";
  const editorHex =
    typeof options.editorColor === "string" && HEX_COLOR_RE.test(options.editorColor.trim())
      ? options.editorColor.trim()
      : "";

  const isDark = resolveIsDarkColorScheme(options.colorScheme);
  const themeDefaults =
    interfaceHex && !editorHex
      ? getCachedThemeDefaultForeground(
          options.appearanceStyle,
          isDark,
          options.theme,
          options.customAccentColor,
          options.appearanceStyleTone
        )
      : null;

  if (interfaceHex) {
    const { hslString } = hexToHsl(interfaceHex);
    const mutedHsl = getDerivedMutedForegroundHsl(interfaceHex, isDark);
    root.setAttribute("data-custom-interface-text", interfaceHex);
    root.style.setProperty("--foreground", hslString);
    root.style.setProperty("--card-foreground", hslString);
    root.style.setProperty("--popover-foreground", hslString);
    root.style.setProperty("--secondary-foreground", hslString);
    root.style.setProperty("--sidebar-foreground", hslString);
    root.style.setProperty("--sidebar-accent-foreground", hslString);
    root.style.setProperty("--muted-foreground", mutedHsl);
  } else {
    root.removeAttribute("data-custom-interface-text");
    for (const prop of INTERFACE_TEXT_CSS_VARS) {
      root.style.removeProperty(prop);
    }
  }

  if (editorHex) {
    const { hslString } = hexToHsl(editorHex);
    const mutedHsl = getDerivedMutedForegroundHsl(editorHex, isDark);
    root.setAttribute("data-custom-editor-text", editorHex);
    root.style.setProperty("--editor-foreground", hslString);
    root.style.setProperty("--editor-muted-foreground", mutedHsl);
  } else if (themeDefaults) {
    root.removeAttribute("data-custom-editor-text");
    root.style.setProperty("--editor-foreground", themeDefaults.fg);
    root.style.setProperty("--editor-muted-foreground", themeDefaults.mutedFg);
  } else {
    root.removeAttribute("data-custom-editor-text");
    root.style.removeProperty("--editor-foreground");
    root.style.removeProperty("--editor-muted-foreground");
  }
}

export function getContrastForegroundHsl(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toLinear = (v: number) => {
    const ch = v + m;
    return ch <= 0.03928 ? ch / 12.92 : Math.pow((ch + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return getContrastToneFromLuminance(lum) === "light" ? "0 0% 100%" : "222 47% 9%";
}

/**
 * Generates an accessible, harmonized syntax highlighting palette based on any custom accent color.
 */
export function getCustomCodeHighlightVars(hex: string, isDark: boolean): {
  hlTag: string;
  hlKeyword: string;
  hlAttr: string;
  hlString: string;
  hlNumber: string;
  hlPunct: string;
} {
  const { h, s } = hexToHsl(hex);
  const isCoolGreen = h >= 80 && h <= 185;
  const isBlueOrSky = h > 185 && h <= 235;
  const isPurple = h > 235 && h <= 315;

  if (isDark) {
    // Dark mode: vibrant, lively and crisp without neon glare (ไม่จืด และไม่แสบตา)
    // 1. Tag & Keyword: Theme accent with healthy saturation (~70-88%) and comfortable lightness (~64%)
    const kwSat = Math.min(Math.max(s, 68), 88);
    const hlKeyword = `hsl(${h} ${kwSat}% 64%)`;
    const hlTag = hlKeyword;

    // 2. Attribute: Crisp, luminous sky/periwinkle or lavender (stands out cleanly from tag)
    const attrHue = isCoolGreen ? 208 : isBlueOrSky ? 268 : isPurple ? 195 : 214;
    const hlAttr = `hsl(${attrHue} 82% 70%)`;

    // 3. String: Fresh, vibrant mint green (or warm golden honey for green accents so they don't blend)
    const strHue = isCoolGreen ? 38 : 156;
    const strSat = isCoolGreen ? 88 : 72;
    const hlString = `hsl(${strHue} ${strSat}% 67%)`;

    // 4. Number: Bright warm peach/amber (or sky for warm tags)
    const numHue = isCoolGreen ? 22 : isBlueOrSky ? 36 : isPurple ? 38 : (h >= 10 && h <= 45 ? 198 : 36);
    const hlNumber = `hsl(${numHue} 85% 68%)`;

    // 5. Punctuation: Clean, legible light slate
    const hlPunct = `hsl(215 25% 68%)`;

    return { hlTag, hlKeyword, hlAttr, hlString, hlNumber, hlPunct };
  } else {
    // Light mode: WCAG-accessible vibrant syntax tokens (>= 4.5:1 even on muted light cards)
    // 1. Tag & Keyword: luminance-adapted lightness per hue band
    const kwSat = Math.min(Math.max(s, 65), 88);
    const kwLight =
      h >= 40 && h <= 165
        ? 28
        : (h >= 15 && h < 40) || (h > 165 && h <= 198)
        ? 32
        : 40;
    const hlKeyword = `hsl(${h} ${kwSat}% ${kwLight}%)`;
    const hlTag = hlKeyword;

    // 2. Attribute: Crisp royal blue or vivid violet
    const attrHue = isCoolGreen ? 218 : isBlueOrSky ? 268 : isPurple ? 210 : 222;
    const hlAttr = `hsl(${attrHue} 82% 43%)`;

    // 3. String: Rich emerald or warm deep amber for green themes
    const strHue = isCoolGreen ? 32 : 152;
    const strSat = isCoolGreen ? 88 : 76;
    const strLight = isCoolGreen ? 32 : 30;
    const hlString = `hsl(${strHue} ${strSat}% ${strLight}%)`;

    // 4. Number: Crisp burnt orange or deep blue for warm tags
    const numHue = isCoolGreen ? 20 : isBlueOrSky ? 28 : isPurple ? 28 : (h >= 10 && h <= 45 ? 210 : 28);
    const numLight = numHue === 210 ? 38 : 34;
    const hlNumber = `hsl(${numHue} 86% ${numLight}%)`;

    // 5. Punctuation: Clean legible slate
    const hlPunct = `hsl(215 22% 40%)`;

    return { hlTag, hlKeyword, hlAttr, hlString, hlNumber, hlPunct };
  }
}

export function getThemeLogoFilter(theme: AppTheme = "emerald", customAccentColor?: string): string {
  switch (theme) {
    case "teal":
      return "hue-rotate(352deg) saturate(1.1)";
    case "cyan":
      return "hue-rotate(15deg) saturate(1.1)";
    case "sky":
      return "hue-rotate(25deg) saturate(1.15)";
    case "blue":
      return "hue-rotate(43deg) saturate(1.15)";
    case "indigo":
      return "hue-rotate(65deg) saturate(1.2)";
    case "violet":
      return "hue-rotate(88deg) saturate(1.2)";
    case "lavender":
      return "hue-rotate(81deg) saturate(1.1)";
    case "fuchsia":
      return "hue-rotate(118deg) saturate(1.2)";
    case "rose":
      return "hue-rotate(173deg) saturate(1.1)";
    case "ruby":
      return "hue-rotate(172deg) saturate(1.25)";
    case "crimson":
      return "hue-rotate(176deg) saturate(1.3)";
    case "coral":
      return "hue-rotate(200deg) saturate(1.25)";
    case "orange":
      return "hue-rotate(211deg) saturate(1.3)";
    case "amber":
      return "hue-rotate(224deg) saturate(1.3)";
    case "gold":
      return "hue-rotate(231deg) saturate(1.3)";
    case "lime":
      return "hue-rotate(270deg) saturate(1.2)";
    case "mint":
      return "hue-rotate(344deg) saturate(1.15)";
    case "slate":
      return "grayscale(0.85) brightness(1.1)";
    case "custom": {
      if (customAccentColor) {
        const { h, s } = hexToHsl(customAccentColor);
        if (s < 18) {
          return "grayscale(0.85) brightness(1.1)";
        }
        const hueDiff = ((h - 174) % 360 + 360) % 360;
        const sat = Math.max(0.85, Math.min(1.4, s / 65)).toFixed(2);
        return `hue-rotate(${hueDiff}deg) saturate(${sat})`;
      }
      return "none";
    }
    case "emerald":
    default:
      return "none";
  }
}

export const DEFAULT_TOOLBAR_ORDER: string[] = [
  "undo",
  "redo",
  "heading",
  "fontFamily",
  "fontSize",
  "bold",
  "italic",
  "underline",
  "strike",
  "highlight",
  "textColor",
  "align",
  "superscript",
  "subscript",
  "list",
  "toggle",
  "code",
  "blockquote",
  "horizontalRule",
  "footnote",
  "table",
  "link",
  "image",
  "video",
  "qrCode",
  "emoji",
  "sticker",
  "audio",
  "calculator",
  "translator",
  "clock",
  "fixLanguage",
  "aiAssistant",
];

export const DEFAULT_HIDDEN_TOOLBAR_ITEMS: string[] = [
  "superscript",
  "subscript",
  "footnote",
  "qrCode",
  "calculator",
  "translator",
  "clock",
  "fixLanguage",
];

export type ToolbarPresetId = "standard" | "minimal" | "tasks" | "academic" | "technical" | "all";

export interface ToolbarPreset {
  id: ToolbarPresetId;
  nameKey: string;
  order: string[];
  hidden: string[];
}

export const TOOLBAR_PRESETS: ToolbarPreset[] = [
  {
    id: "standard",
    nameKey: "settings.presetStandard",
    order: DEFAULT_TOOLBAR_ORDER,
    hidden: DEFAULT_HIDDEN_TOOLBAR_ITEMS,
  },
  {
    id: "minimal",
    nameKey: "settings.presetMinimal",
    order: [
      "undo",
      "redo",
      "heading",
      "bold",
      "italic",
      "highlight",
      "textColor",
      "list",
      "aiAssistant",
      "fontFamily",
      "fontSize",
      "underline",
      "strike",
      "align",
      "superscript",
      "subscript",
      "toggle",
      "code",
      "blockquote",
      "horizontalRule",
      "footnote",
      "table",
      "link",
      "image",
      "video",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "calculator",
      "translator",
      "clock",
      "fixLanguage",
    ],
    hidden: [
      "fontFamily",
      "fontSize",
      "underline",
      "strike",
      "align",
      "superscript",
      "subscript",
      "toggle",
      "code",
      "blockquote",
      "horizontalRule",
      "footnote",
      "table",
      "link",
      "image",
      "video",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "calculator",
      "translator",
      "clock",
      "fixLanguage",
    ],
  },
  {
    id: "tasks",
    nameKey: "settings.presetTasks",
    order: [
      "undo",
      "redo",
      "heading",
      "bold",
      "highlight",
      "list",
      "toggle",
      "table",
      "horizontalRule",
      "clock",
      "calculator",
      "audio",
      "aiAssistant",
      "fontFamily",
      "fontSize",
      "textColor",
      "align",
      "italic",
      "underline",
      "strike",
      "superscript",
      "subscript",
      "code",
      "blockquote",
      "footnote",
      "link",
      "image",
      "video",
      "qrCode",
      "emoji",
      "sticker",
      "translator",
      "fixLanguage",
    ],
    hidden: [
      "fontFamily",
      "fontSize",
      "textColor",
      "align",
      "italic",
      "underline",
      "strike",
      "superscript",
      "subscript",
      "code",
      "blockquote",
      "footnote",
      "link",
      "image",
      "video",
      "qrCode",
      "emoji",
      "sticker",
      "translator",
      "fixLanguage",
    ],
  },
  {
    id: "academic",
    nameKey: "settings.presetAcademic",
    order: [
      "undo",
      "redo",
      "heading",
      "fontFamily",
      "fontSize",
      "bold",
      "italic",
      "underline",
      "highlight",
      "textColor",
      "align",
      "superscript",
      "subscript",
      "list",
      "blockquote",
      "footnote",
      "table",
      "toggle",
      "link",
      "image",
      "video",
      "translator",
      "aiAssistant",
      "strike",
      "code",
      "horizontalRule",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "calculator",
      "clock",
      "fixLanguage",
    ],
    hidden: [
      "strike",
      "code",
      "horizontalRule",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "video",
      "calculator",
      "clock",
      "fixLanguage",
    ],
  },
  {
    id: "technical",
    nameKey: "settings.presetTechnical",
    order: [
      "undo",
      "redo",
      "heading",
      "code",
      "list",
      "toggle",
      "table",
      "horizontalRule",
      "link",
      "image",
      "video",
      "fixLanguage",
      "aiAssistant",
      "fontFamily",
      "fontSize",
      "textColor",
      "align",
      "bold",
      "italic",
      "underline",
      "strike",
      "highlight",
      "superscript",
      "subscript",
      "blockquote",
      "footnote",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "calculator",
      "translator",
      "clock",
    ],
    hidden: [
      "fontFamily",
      "fontSize",
      "textColor",
      "align",
      "bold",
      "italic",
      "underline",
      "strike",
      "highlight",
      "superscript",
      "subscript",
      "blockquote",
      "footnote",
      "qrCode",
      "emoji",
      "sticker",
      "audio",
      "video",
      "calculator",
      "translator",
      "clock",
    ],
  },
  {
    id: "all",
    nameKey: "settings.presetAll",
    order: DEFAULT_TOOLBAR_ORDER,
    hidden: [],
  },
];

export type BuiltInFontOption =
  | "inter"
  | "system"
  | "serif"
  | "mono"
  | "prompt"
  | "sarabun"
  | "kanit"
  | "mitr"
  | "ibmPlexThai"
  | "notoSansThai"
  | "notoSerifThai"
  | "chakraPetch"
  | "mali"
  | "itim"
  | "sriracha"
  | "chonburi"
  | "anuphan"
  | "jakarta"
  | "spaceGrotesk"
  | "k2d"
  | "trirong"
  | "pridi"
  | "charm"
  | "firaCode"
  | "pixelifySans";

export type FontFamilyOption = BuiltInFontOption | (string & {});

export type AppearanceStyle =
  | "default"
  | "paper"
  | "midnight"
  | "nord"
  | "glass"
  | "cyberpunk"
  | "catppuccin"
  | "neumorphism"
  | "matcha"
  | "blueprint"
  | "sakura"
  | "eink"
  | "solarized"
  | "terminal"
  | "brutalism"
  | "clay"
  | "journal"
  | "editorial"
  | "holo"
  | "pixel"
  | "mecha"
  | "sunset"
  | "watercolor"
  | "aurora"
  | "artdeco"
  | "chalkboard"
  | "terracotta"
  | "tape"
  | "stained"
  | "velvet"
  | "lavalamp"
  | "monoprint"
  | "manga"
  | "tactical"
  | "washi"
  | "engraved"
  | "ruled"
  | "vellum"
  | "kinetic"
  | "honeybee"
  | "milkshake"
  | "citrus"
  | "filetabs"
  | "reef"
  | "arcade"
  | "twotone"
  | "jungle"
  | "honeyglass";

export const VALID_APPEARANCE_STYLES: AppearanceStyle[] = [
  "default",
  "paper",
  "midnight",
  "nord",
  "glass",
  "cyberpunk",
  "catppuccin",
  "neumorphism",
  "matcha",
  "blueprint",
  "sakura",
  "eink",
  "solarized",
  "terminal",
  "brutalism",
  "clay",
  "journal",
  "editorial",
  "holo",
  "pixel",
  "mecha",
  "sunset",
  "watercolor",
  "aurora",
  "artdeco",
  "chalkboard",
  "terracotta",
  "tape",
  "stained",
  "velvet",
  "lavalamp",
  "monoprint",
  "manga",
  "tactical",
  "washi",
  "engraved",
  "ruled",
  "vellum",
  "kinetic",
  "honeybee",
  "milkshake",
  "citrus",
  "filetabs",
  "reef",
  "arcade",
  "twotone",
  "jungle",
  "honeyglass",
];

export interface AppearanceStyleOption {
  id: AppearanceStyle;
  nameKey: string;
  descKey: string;
  lightBg: string;
  darkBg: string;
  lightSidebar: string;
  darkSidebar: string;
  accentPreview: string;
  recommendedTheme: AppTheme;
  recommendedColorScheme?: ColorScheme;
  recommendedFontFamily?: FontFamilyOption;
  recommendedEditorFontFamily?: FontFamilyOption;
}

export const APPEARANCE_STYLE_OPTIONS: AppearanceStyleOption[] = [
  {
    id: "default",
    nameKey: "settings.styleDefault",
    descKey: "settings.styleDefaultDesc",
    lightBg: "#ffffff",
    darkBg: "#16181d",
    lightSidebar: "#f8fafc",
    darkSidebar: "#1b1e24",
    accentPreview: "#26A295",
    recommendedTheme: "emerald",
    recommendedColorScheme: "system",
    recommendedFontFamily: "inter",
    recommendedEditorFontFamily: "inter",
  },
  {
    id: "paper",
    nameKey: "settings.stylePaper",
    descKey: "settings.stylePaperDesc",
    lightBg: "#fbf7ee",
    darkBg: "#1b1613",
    lightSidebar: "#f4ede0",
    darkSidebar: "#16120f",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "light",
    recommendedFontFamily: "serif",
    recommendedEditorFontFamily: "serif",
  },
  {
    id: "midnight",
    nameKey: "settings.styleMidnight",
    descKey: "settings.styleMidnightDesc",
    lightBg: "#ffffff",
    darkBg: "#000000",
    lightSidebar: "#f5f5f5",
    darkSidebar: "#000000",
    accentPreview: "hsl(189 94% 43%)",
    recommendedTheme: "cyan",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "inter",
    recommendedEditorFontFamily: "inter",
  },
  {
    id: "nord",
    nameKey: "settings.styleNord",
    descKey: "settings.styleNordDesc",
    lightBg: "#eceff4",
    darkBg: "#242933",
    lightSidebar: "#e5e9f0",
    darkSidebar: "#1d212a",
    accentPreview: "hsl(217 91% 53%)",
    recommendedTheme: "blue",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "ibmPlexThai",
    recommendedEditorFontFamily: "ibmPlexThai",
  },
  {
    id: "glass",
    nameKey: "settings.styleGlass",
    descKey: "settings.styleGlassDesc",
    lightBg:
      "radial-gradient(circle at 14% 16%, rgba(236, 72, 153, 0.13), transparent 46%), radial-gradient(circle at 86% 24%, rgba(34, 211, 238, 0.19), transparent 48%), radial-gradient(circle at 50% 88%, rgba(168, 85, 247, 0.13), transparent 52%), linear-gradient(135deg, #f8fafc 0%, #f1f6fc 50%, #f9f5fd 100%)",
    darkBg:
      "radial-gradient(circle at 16% 18%, rgba(45, 212, 191, 0.17), transparent 48%), radial-gradient(circle at 84% 22%, rgba(192, 132, 252, 0.16), transparent 50%), radial-gradient(circle at 50% 88%, rgba(56, 189, 248, 0.17), transparent 52%), linear-gradient(135deg, #070b16 0%, #0b1224 52%, #100c1e 100%)",
    lightSidebar: "rgba(255, 255, 255, 0.42)",
    darkSidebar: "rgba(15, 23, 42, 0.42)",
    accentPreview: "hsl(199 89% 48%)",
    recommendedTheme: "sky",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "jakarta",
  },
  {
    id: "cyberpunk",
    nameKey: "settings.styleCyberpunk",
    descKey: "settings.styleCyberpunkDesc",
    lightBg: "linear-gradient(135deg, #fdf4ff 0%, #f5e8ff 55%, #ecfeff 100%)",
    darkBg: "linear-gradient(135deg, #0a0314 0%, #120624 55%, #06020d 100%)",
    lightSidebar: "#fae8ff",
    darkSidebar: "#0d0618",
    accentPreview: "hsl(292 84% 61%)",
    recommendedTheme: "fuchsia",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "chakraPetch",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "catppuccin",
    nameKey: "settings.styleCatppuccin",
    descKey: "settings.styleCatppuccinDesc",
    lightBg: "#eff1f5",
    darkBg: "#1e1e2e",
    lightSidebar: "#e6e9ef",
    darkSidebar: "#181825",
    accentPreview: "hsl(262 83% 58%)",
    recommendedTheme: "violet",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "mitr",
    recommendedEditorFontFamily: "mitr",
  },
  {
    id: "neumorphism",
    nameKey: "settings.styleNeumorphism",
    descKey: "settings.styleNeumorphismDesc",
    lightBg: "#e5e9ef",
    darkBg: "#242831",
    lightSidebar: "#e5e9ef",
    darkSidebar: "#242831",
    accentPreview: "#3b82f6",
    recommendedTheme: "blue",
    recommendedColorScheme: "system",
    recommendedFontFamily: "anuphan",
    recommendedEditorFontFamily: "anuphan",
  },
  {
    id: "matcha",
    nameKey: "settings.styleMatcha",
    descKey: "settings.styleMatchaDesc",
    lightBg: "#f6f8f4",
    darkBg: "#141b16",
    lightSidebar: "#edf2e9",
    darkSidebar: "#101612",
    accentPreview: "#26A295",
    recommendedTheme: "emerald",
    recommendedColorScheme: "light",
    recommendedFontFamily: "sarabun",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "blueprint",
    nameKey: "settings.styleBlueprint",
    descKey: "settings.styleBlueprintDesc",
    lightBg: "#f2f6fc",
    darkBg: "#0b192c",
    lightSidebar: "#e8effa",
    darkSidebar: "#081424",
    accentPreview: "hsl(199 89% 48%)",
    recommendedTheme: "sky",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "k2d",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "sakura",
    nameKey: "settings.styleSakura",
    descKey: "settings.styleSakuraDesc",
    lightBg: "#fff7f9",
    darkBg: "#1d141b",
    lightSidebar: "#fceef2",
    darkSidebar: "#160f15",
    accentPreview: "hsl(347 77% 50%)",
    recommendedTheme: "rose",
    recommendedColorScheme: "light",
    recommendedFontFamily: "mali",
    recommendedEditorFontFamily: "charm",
  },
  {
    id: "eink",
    nameKey: "settings.styleEink",
    descKey: "settings.styleEinkDesc",
    lightBg: "#f8f8f6",
    darkBg: "#161616",
    lightSidebar: "#f0f0ec",
    darkSidebar: "#111111",
    accentPreview: "hsl(215 16% 40%)",
    recommendedTheme: "slate",
    recommendedColorScheme: "light",
    recommendedFontFamily: "pridi",
    recommendedEditorFontFamily: "pridi",
  },
  {
    id: "solarized",
    nameKey: "settings.styleSolarized",
    descKey: "settings.styleSolarizedDesc",
    lightBg: "#fdf6e3",
    darkBg: "#002b36",
    lightSidebar: "#eee8d5",
    darkSidebar: "#00212b",
    accentPreview: "hsl(166 72% 36%)",
    recommendedTheme: "teal",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "anuphan",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "terminal",
    nameKey: "settings.styleTerminal",
    descKey: "settings.styleTerminalDesc",
    lightBg: "#ecebe4",
    darkBg: "#040a06",
    lightSidebar: "#e2e0d6",
    darkSidebar: "#020604",
    accentPreview: "hsl(84 81% 44%)",
    recommendedTheme: "lime",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "firaCode",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "brutalism",
    nameKey: "settings.styleBrutalism",
    descKey: "settings.styleBrutalismDesc",
    lightBg: "#fef9ef",
    darkBg: "#141413",
    lightSidebar: "#fde68a",
    darkSidebar: "#1f1f1d",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "light",
    recommendedFontFamily: "spaceGrotesk",
    recommendedEditorFontFamily: "spaceGrotesk",
  },
  {
    id: "clay",
    nameKey: "settings.styleClay",
    descKey: "settings.styleClayDesc",
    lightBg: "#eef2ff",
    darkBg: "#1e2235",
    lightSidebar: "#e4e9fc",
    darkSidebar: "#181b2b",
    accentPreview: "hsl(239 84% 67%)",
    recommendedTheme: "indigo",
    recommendedColorScheme: "light",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "mitr",
  },
  {
    id: "journal",
    nameKey: "settings.styleJournal",
    descKey: "settings.styleJournalDesc",
    lightBg: "#faf8f3",
    darkBg: "#1c1b18",
    lightSidebar: "#f2efe6",
    darkSidebar: "#161512",
    accentPreview: "hsl(166 72% 36%)",
    recommendedTheme: "teal",
    recommendedColorScheme: "light",
    recommendedFontFamily: "sarabun",
    recommendedEditorFontFamily: "itim",
  },
  {
    id: "editorial",
    nameKey: "settings.styleEditorial",
    descKey: "settings.styleEditorialDesc",
    lightBg: "#f6f4ef",
    darkBg: "#141413",
    lightSidebar: "#ece9e1",
    darkSidebar: "#0f0f0e",
    accentPreview: "hsl(347 77% 50%)",
    recommendedTheme: "rose",
    recommendedColorScheme: "light",
    recommendedFontFamily: "trirong",
    recommendedEditorFontFamily: "trirong",
  },
  {
    id: "holo",
    nameKey: "settings.styleHolo",
    descKey: "settings.styleHoloDesc",
    lightBg: "linear-gradient(135deg, #f4f5f8 0%, #eef2ff 50%, #fdf2f8 100%)",
    darkBg: "linear-gradient(135deg, #0d0f14 0%, #12141c 50%, #140f19 100%)",
    lightSidebar: "#eceef4",
    darkSidebar: "#090b0f",
    accentPreview: "hsl(189 94% 43%)",
    recommendedTheme: "cyan",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "k2d",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "pixel",
    nameKey: "settings.stylePixel",
    descKey: "settings.stylePixelDesc",
    lightBg: "#e4e4e7",
    darkBg: "#17142b",
    lightSidebar: "#d4d4d8",
    darkSidebar: "#120f24",
    accentPreview: "hsl(239 84% 67%)",
    recommendedTheme: "indigo",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "pixelifySans",
    recommendedEditorFontFamily: "pixelifySans",
  },
  {
    id: "mecha",
    nameKey: "settings.styleMecha",
    descKey: "settings.styleMechaDesc",
    lightBg: "#f3f6fb",
    darkBg: "#111520",
    lightSidebar: "#e2eaf6",
    darkSidebar: "#0d111a",
    accentPreview: "hsl(217 91% 53%)",
    recommendedTheme: "blue",
    recommendedColorScheme: "light",
    recommendedFontFamily: "k2d",
    recommendedEditorFontFamily: "ibmPlexThai",
  },
  {
    id: "sunset",
    nameKey: "settings.styleSunset",
    descKey: "settings.styleSunsetDesc",
    lightBg: "linear-gradient(135deg, #fffaf3 0%, #ffedd5 45%, #fce7f3 78%, #f3e8ff 100%)",
    darkBg: "linear-gradient(135deg, #160d18 0%, #241221 48%, #2a141c 100%)",
    lightSidebar: "#fef1e6",
    darkSidebar: "#120a14",
    accentPreview: "hsl(25 95% 60%)",
    recommendedTheme: "orange",
    recommendedColorScheme: "light",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "anuphan",
  },
  {
    id: "watercolor",
    nameKey: "settings.styleWatercolor",
    descKey: "settings.styleWatercolorDesc",
    lightBg:
      "radial-gradient(circle at 12% 14%, rgba(125, 211, 252, 0.28), transparent 46%), radial-gradient(circle at 86% 18%, rgba(253, 186, 116, 0.24), transparent 46%), radial-gradient(circle at 82% 86%, rgba(196, 181, 253, 0.26), transparent 48%), radial-gradient(circle at 18% 86%, rgba(110, 231, 183, 0.24), transparent 48%), #fcfbf9",
    darkBg:
      "radial-gradient(circle at 14% 16%, rgba(56, 189, 248, 0.16), transparent 48%), radial-gradient(circle at 84% 20%, rgba(251, 146, 60, 0.14), transparent 48%), radial-gradient(circle at 80% 84%, rgba(167, 139, 250, 0.18), transparent 50%), radial-gradient(circle at 20% 84%, rgba(52, 211, 153, 0.14), transparent 48%), #13111c",
    lightSidebar: "#f5f4f8",
    darkSidebar: "#100e18",
    accentPreview: "hsl(199 89% 48%)",
    recommendedTheme: "sky",
    recommendedColorScheme: "light",
    recommendedFontFamily: "prompt",
    recommendedEditorFontFamily: "anuphan",
  },
  {
    id: "aurora",
    nameKey: "settings.styleAurora",
    descKey: "settings.styleAuroraDesc",
    lightBg: "linear-gradient(135deg, #f0fdf8 0%, #ecfeff 50%, #f5f3ff 100%)",
    darkBg: "linear-gradient(135deg, #060f14 0%, #081b21 48%, #111329 100%)",
    lightSidebar: "#e4f6f1",
    darkSidebar: "#050c10",
    accentPreview: "hsl(158 64% 52%)",
    recommendedTheme: "mint",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "artdeco",
    nameKey: "settings.styleArtdeco",
    descKey: "settings.styleArtdecoDesc",
    lightBg: "#f8f4eb",
    darkBg: "#0f0e0c",
    lightSidebar: "#efe8d8",
    darkSidebar: "#0a0908",
    accentPreview: "hsl(45 93% 47%)",
    recommendedTheme: "gold",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "chonburi",
    recommendedEditorFontFamily: "trirong",
  },
  {
    id: "chalkboard",
    nameKey: "settings.styleChalkboard",
    descKey: "settings.styleChalkboardDesc",
    lightBg: "#f0f3f0",
    darkBg: "#15221c",
    lightSidebar: "#e4eae5",
    darkSidebar: "#101b16",
    accentPreview: "hsl(158 64% 52%)",
    recommendedTheme: "mint",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "mali",
    recommendedEditorFontFamily: "itim",
  },
  {
    id: "terracotta",
    nameKey: "settings.styleTerracotta",
    descKey: "settings.styleTerracottaDesc",
    lightBg: "#f6ede3",
    darkBg: "#1b1310",
    lightSidebar: "#ece0d3",
    darkSidebar: "#150f0c",
    accentPreview: "hsl(14 90% 63%)",
    recommendedTheme: "coral",
    recommendedColorScheme: "light",
    recommendedFontFamily: "anuphan",
    recommendedEditorFontFamily: "pridi",
  },
  {
    id: "tape",
    nameKey: "settings.styleTape",
    descKey: "settings.styleTapeDesc",
    lightBg: "#ebe6dc",
    darkBg: "#17181c",
    lightSidebar: "#dfd8cc",
    darkSidebar: "#121317",
    accentPreview: "hsl(25 95% 60%)",
    recommendedTheme: "orange",
    recommendedColorScheme: "light",
    recommendedFontFamily: "spaceGrotesk",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "stained",
    nameKey: "settings.styleStained",
    descKey: "settings.styleStainedDesc",
    lightBg:
      "radial-gradient(circle at 14% 16%, rgba(37, 99, 235, 0.14), transparent 44%), radial-gradient(circle at 86% 18%, rgba(225, 29, 72, 0.14), transparent 44%), radial-gradient(circle at 22% 84%, rgba(5, 150, 105, 0.14), transparent 46%), radial-gradient(circle at 84% 84%, rgba(217, 119, 6, 0.14), transparent 46%), #f4f3f7",
    darkBg:
      "radial-gradient(circle at 14% 16%, rgba(37, 99, 235, 0.18), transparent 45%), radial-gradient(circle at 86% 18%, rgba(225, 29, 72, 0.18), transparent 45%), radial-gradient(circle at 22% 84%, rgba(5, 150, 105, 0.17), transparent 46%), radial-gradient(circle at 84% 84%, rgba(217, 119, 6, 0.16), transparent 46%), #100f16",
    lightSidebar: "#eae8f0",
    darkSidebar: "#0c0b11",
    accentPreview: "hsl(346 84% 50%)",
    recommendedTheme: "ruby",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "trirong",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "velvet",
    nameKey: "settings.styleVelvet",
    descKey: "settings.styleVelvetDesc",
    lightBg: "#faf4ee",
    darkBg: "#140e10",
    lightSidebar: "#f2e7de",
    darkSidebar: "#0f0a0c",
    accentPreview: "hsl(350 89% 60%)",
    recommendedTheme: "crimson",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "pridi",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "lavalamp",
    nameKey: "settings.styleLavalamp",
    descKey: "settings.styleLavalampDesc",
    lightBg:
      "radial-gradient(circle at 22% 24%, rgba(249, 115, 22, 0.22), transparent 36%), radial-gradient(circle at 78% 28%, rgba(236, 72, 153, 0.22), transparent 38%), radial-gradient(circle at 48% 82%, rgba(59, 130, 246, 0.20), transparent 40%), #fbf7ff",
    darkBg:
      "radial-gradient(circle at 22% 24%, rgba(249, 115, 22, 0.22), transparent 38%), radial-gradient(circle at 78% 28%, rgba(236, 72, 153, 0.22), transparent 40%), radial-gradient(circle at 48% 82%, rgba(59, 130, 246, 0.20), transparent 42%), #110c1e",
    lightSidebar: "#f3ecf9",
    darkSidebar: "#0d0917",
    accentPreview: "hsl(262 83% 58%)",
    recommendedTheme: "violet",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "prompt",
    recommendedEditorFontFamily: "jakarta",
  },
  {
    id: "monoprint",
    nameKey: "settings.styleMonoprint",
    descKey: "settings.styleMonoprintDesc",
    lightBg: "#f7f4ec",
    darkBg: "#13161f",
    lightSidebar: "#eee9dc",
    darkSidebar: "#0e1118",
    accentPreview: "hsl(217 91% 53%)",
    recommendedTheme: "blue",
    recommendedColorScheme: "light",
    recommendedFontFamily: "spaceGrotesk",
    recommendedEditorFontFamily: "k2d",
  },
  {
    id: "manga",
    nameKey: "settings.styleManga",
    descKey: "settings.styleMangaDesc",
    lightBg: "radial-gradient(rgba(17, 24, 39, 0.08) 1px, transparent 1px), #fafaf9",
    darkBg: "radial-gradient(rgba(244, 63, 94, 0.12) 1px, transparent 1px), #0c0d12",
    lightSidebar: "#f1f0ee",
    darkSidebar: "#08090c",
    accentPreview: "hsl(350 89% 60%)",
    recommendedTheme: "crimson",
    recommendedColorScheme: "light",
    recommendedFontFamily: "spaceGrotesk",
    recommendedEditorFontFamily: "k2d",
  },
  {
    id: "tactical",
    nameKey: "settings.styleTactical",
    descKey: "settings.styleTacticalDesc",
    lightBg:
      "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(15, 23, 42, 0.03) 2px, rgba(15, 23, 42, 0.03) 3px), #eef2f6",
    darkBg:
      "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(56, 189, 248, 0.03) 2px, rgba(56, 189, 248, 0.03) 3px), #090e14",
    lightSidebar: "#e3e9f0",
    darkSidebar: "#060a0f",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "chakraPetch",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "washi",
    nameKey: "settings.styleWashi",
    descKey: "settings.styleWashiDesc",
    lightBg: "#faf7ef",
    darkBg: "#151914",
    lightSidebar: "#f1ece0",
    darkSidebar: "#10140f",
    accentPreview: "hsl(166 72% 36%)",
    recommendedTheme: "teal",
    recommendedColorScheme: "light",
    recommendedFontFamily: "trirong",
    recommendedEditorFontFamily: "pridi",
  },
  {
    id: "engraved",
    nameKey: "settings.styleEngraved",
    descKey: "settings.styleEngravedDesc",
    lightBg: "#f1f5f9",
    darkBg: "#161c26",
    lightSidebar: "#ebf0f7",
    darkSidebar: "#121721",
    accentPreview: "hsl(199 89% 48%)",
    recommendedTheme: "sky",
    recommendedColorScheme: "light",
    recommendedFontFamily: "anuphan",
    recommendedEditorFontFamily: "ibmPlexThai",
  },
  {
    id: "ruled",
    nameKey: "settings.styleRuled",
    descKey: "settings.styleRuledDesc",
    lightBg: "repeating-linear-gradient(180deg, transparent, transparent 23px, rgba(59, 130, 246, 0.14) 23px, rgba(59, 130, 246, 0.14) 24px), #fdfcf8",
    darkBg: "repeating-linear-gradient(180deg, transparent, transparent 23px, rgba(96, 165, 250, 0.11) 23px, rgba(96, 165, 250, 0.11) 24px), #131722",
    lightSidebar: "#e8edf6",
    darkSidebar: "#0e121b",
    accentPreview: "hsl(217 91% 53%)",
    recommendedTheme: "blue",
    recommendedColorScheme: "light",
    recommendedFontFamily: "itim",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "vellum",
    nameKey: "settings.styleVellum",
    descKey: "settings.styleVellumDesc",
    lightBg:
      "linear-gradient(rgba(180, 105, 65, 0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(180, 105, 65, 0.12) 1px, transparent 1px), #f8f5ef",
    darkBg:
      "linear-gradient(rgba(217, 138, 92, 0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(217, 138, 92, 0.12) 1px, transparent 1px), #14110f",
    lightSidebar: "#efe9df",
    darkSidebar: "#100d0b",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "light",
    recommendedFontFamily: "pridi",
    recommendedEditorFontFamily: "anuphan",
  },
  {
    id: "kinetic",
    nameKey: "settings.styleKinetic",
    descKey: "settings.styleKineticDesc",
    lightBg:
      "repeating-radial-gradient(circle at 80% 20%, transparent 0, transparent 22px, rgba(6, 182, 212, 0.09) 22px, rgba(6, 182, 212, 0.09) 23px), #f2f9fc",
    darkBg:
      "repeating-radial-gradient(circle at 80% 20%, transparent 0, transparent 22px, rgba(45, 212, 191, 0.09) 22px, rgba(45, 212, 191, 0.09) 23px), #08101c",
    lightSidebar: "#e6f4f8",
    darkSidebar: "#050b14",
    accentPreview: "hsl(189 94% 43%)",
    recommendedTheme: "cyan",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "honeybee",
    nameKey: "settings.styleHoneybee",
    descKey: "settings.styleHoneybeeDesc",
    lightBg:
      "radial-gradient(circle, rgba(245, 158, 11, 0.14) 1.5px, transparent 2px), #fffbeb",
    darkBg:
      "radial-gradient(circle, rgba(251, 191, 36, 0.12) 1.5px, transparent 2px), #1a130e",
    lightSidebar: "#fef3c7",
    darkSidebar: "#140e0a",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "light",
    recommendedFontFamily: "mali",
    recommendedEditorFontFamily: "itim",
  },
  {
    id: "milkshake",
    nameKey: "settings.styleMilkshake",
    descKey: "settings.styleMilkshakeDesc",
    lightBg:
      "radial-gradient(circle at 20% 25%, rgba(244, 114, 182, 0.25) 1.5px, transparent 2px), radial-gradient(circle at 75% 30%, rgba(52, 211, 153, 0.25) 1.5px, transparent 2px), radial-gradient(circle at 45% 75%, rgba(250, 204, 21, 0.25) 1.5px, transparent 2px), #fff8fa",
    darkBg:
      "radial-gradient(circle at 20% 25%, rgba(244, 114, 182, 0.20) 1.5px, transparent 2px), radial-gradient(circle at 75% 30%, rgba(52, 211, 153, 0.20) 1.5px, transparent 2px), radial-gradient(circle at 45% 75%, rgba(250, 204, 21, 0.20) 1.5px, transparent 2px), #1b1218",
    lightSidebar: "#ffeef4",
    darkSidebar: "#150e13",
    accentPreview: "hsl(347 77% 50%)",
    recommendedTheme: "rose",
    recommendedColorScheme: "light",
    recommendedFontFamily: "mitr",
    recommendedEditorFontFamily: "mali",
  },
  {
    id: "citrus",
    nameKey: "settings.styleCitrus",
    descKey: "settings.styleCitrusDesc",
    lightBg: "linear-gradient(135deg, #f9fee7 0%, #f5f3ff 100%)",
    darkBg: "linear-gradient(135deg, #0d120a 0%, #150e24 100%)",
    lightSidebar: "#effad6",
    darkSidebar: "#0a0e09",
    accentPreview: "hsl(262 83% 58%)",
    recommendedTheme: "violet",
    recommendedColorScheme: "light",
    recommendedFontFamily: "spaceGrotesk",
    recommendedEditorFontFamily: "chakraPetch",
  },
  {
    id: "filetabs",
    nameKey: "settings.styleFiletabs",
    descKey: "settings.styleFiletabsDesc",
    lightBg: "#f7f5ef",
    darkBg: "#151821",
    lightSidebar: "#ece9e0",
    darkSidebar: "#10131b",
    accentPreview: "hsl(199 89% 48%)",
    recommendedTheme: "sky",
    recommendedColorScheme: "light",
    recommendedFontFamily: "anuphan",
    recommendedEditorFontFamily: "ibmPlexThai",
  },
  {
    id: "reef",
    nameKey: "settings.styleReef",
    descKey: "settings.styleReefDesc",
    lightBg:
      "radial-gradient(circle at 18% 22%, rgba(45, 212, 191, 0.16), transparent 44%), radial-gradient(circle at 82% 76%, rgba(251, 113, 133, 0.14), transparent 46%), #eff9fc",
    darkBg:
      "radial-gradient(circle at 18% 22%, rgba(45, 212, 191, 0.16), transparent 44%), radial-gradient(circle at 82% 76%, rgba(251, 113, 133, 0.15), transparent 46%), #08182b",
    lightSidebar: "#e2f5fa",
    darkSidebar: "#061221",
    accentPreview: "hsl(14 90% 63%)",
    recommendedTheme: "coral",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "prompt",
  },
  {
    id: "arcade",
    nameKey: "settings.styleArcade",
    descKey: "settings.styleArcadeDesc",
    lightBg: "#f2f5ff",
    darkBg: "#0a0e24",
    lightSidebar: "#e6ecff",
    darkSidebar: "#070a1b",
    accentPreview: "hsl(292 84% 61%)",
    recommendedTheme: "fuchsia",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "chakraPetch",
    recommendedEditorFontFamily: "firaCode",
  },
  {
    id: "twotone",
    nameKey: "settings.styleTwotone",
    descKey: "settings.styleTwotoneDesc",
    lightBg: "#f9fcf9",
    darkBg: "#101715",
    lightSidebar: "#efeafd",
    darkSidebar: "#1b1629",
    accentPreview: "hsl(262 83% 58%)",
    recommendedTheme: "violet",
    recommendedColorScheme: "light",
    recommendedFontFamily: "k2d",
    recommendedEditorFontFamily: "anuphan",
  },
  {
    id: "jungle",
    nameKey: "settings.styleJungle",
    descKey: "settings.styleJungleDesc",
    lightBg:
      "radial-gradient(circle at 16% 18%, rgba(16, 185, 129, 0.14), transparent 45%), radial-gradient(circle at 84% 80%, rgba(236, 72, 153, 0.12), transparent 45%), #f1fbf5",
    darkBg:
      "radial-gradient(circle at 16% 18%, rgba(16, 185, 129, 0.16), transparent 45%), radial-gradient(circle at 84% 80%, rgba(236, 72, 153, 0.14), transparent 45%), #071c15",
    lightSidebar: "#e3f7eb",
    darkSidebar: "#05140f",
    accentPreview: "#26A295",
    recommendedTheme: "emerald",
    recommendedColorScheme: "dark",
    recommendedFontFamily: "prompt",
    recommendedEditorFontFamily: "sarabun",
  },
  {
    id: "honeyglass",
    nameKey: "settings.styleHoneyglass",
    descKey: "settings.styleHoneyglassDesc",
    lightBg:
      "radial-gradient(circle at 14% 16%, rgba(251, 191, 36, 0.24), transparent 46%), radial-gradient(circle at 86% 24%, rgba(245, 158, 11, 0.18), transparent 48%), radial-gradient(circle at 50% 88%, rgba(253, 186, 116, 0.20), transparent 52%), linear-gradient(135deg, #fffdf7 0%, #fef7e2 50%, #fff4d6 100%)",
    darkBg:
      "radial-gradient(circle at 16% 18%, rgba(245, 158, 11, 0.20), transparent 48%), radial-gradient(circle at 84% 22%, rgba(217, 119, 6, 0.18), transparent 50%), radial-gradient(circle at 50% 88%, rgba(251, 191, 36, 0.14), transparent 52%), linear-gradient(135deg, #120c05 0%, #1d1307 52%, #170e06 100%)",
    lightSidebar: "rgba(255, 250, 235, 0.48)",
    darkSidebar: "rgba(34, 22, 10, 0.48)",
    accentPreview: "hsl(38 92% 50%)",
    recommendedTheme: "amber",
    recommendedColorScheme: "light",
    recommendedFontFamily: "jakarta",
    recommendedEditorFontFamily: "jakarta",
  },
];

export type AppLayout = "default" | "compact";

export interface AppSettings {
  editorFontSize: number;
  sidebarWidth: number;
  confirmBeforeDelete: boolean;
  language: "en" | "th";
  fontFamily: FontFamilyOption;
  editorFontFamily: FontFamilyOption;
  theme: AppTheme;
  appearanceStyle: AppearanceStyle;
  appearanceStyleTone: AppearanceStyleTone;
  colorScheme: ColorScheme;
  autoSave: boolean;
  reopenTabs: boolean;
  appLayout: AppLayout;

  // General Settings
  userName: string;
  onStartup: string;
  checkUpdates: boolean;
  dateFormat: string;
  timeFormat: string;
  startWeekOn: string;
  enableAnimations: boolean;
  confirmBeforeExit: boolean;
  sendUsageData: boolean;

  // Trash & Deletion Settings
  trashRetentionDays: number;
  autoEmptyTrash: boolean;

  defaultExtension: "md" | "txt" | "html" | "canvas";
  newFilePattern: "untitled" | "date" | "daily";
  defaultNoteTemplate:
    | "blank"
    | "daily"
    | "weekly-review"
    | "todo"
    | "meeting"
    | "project"
    | "study"
    | "book-notes"
    | "cornell-notes"
    | "content-planner"
    | "api-doc"
    | "bug"
    | "habit-tracker"
    | "monthly-budget"
    | "travel-itinerary";
  defaultTemplateMd:
    | "blank"
    | "daily"
    | "weekly-review"
    | "todo"
    | "meeting"
    | "project"
    | "study"
    | "book-notes"
    | "cornell-notes"
    | "content-planner"
    | "api-doc"
    | "bug"
    | "habit-tracker"
    | "monthly-budget"
    | "travel-itinerary";
  defaultTemplateTxt:
    | "blank"
    | "notes"
    | "todo"
    | "meeting"
    | "journal"
    | "work-log"
    | "readme"
    | "changelog"
    | "lecture-notes"
    | "server-config"
    | "incident-report"
    | "shopping-list"
    | "recipe-txt"
    | "daily"
    | "project"
    | "study"
    | "bug";
  defaultTemplateHtml:
    | "blank"
    | "basic-website"
    | "landing-page"
    | "portfolio"
    | "blog"
    | "dashboard"
    | "documentation"
    | "link-tree"
    | "invoice"
    | "pricing-table"
    | "event-invite"
    | "restaurant-menu"
    | "faq-page"
    | "meeting"
    | "daily"
    | "project"
    | "todo"
    | "study"
    | "bug";
  defaultTemplateCanvas:
    | "blank"
    | "canvas-mindmap"
    | "canvas-kanban"
    | "canvas-flowchart"
    | "canvas-study"
    | "canvas-decision-tree"
    | "canvas-system-arch"
    | "canvas-user-flow"
    | "canvas-swot"
    | "canvas-retro"
    | "canvas-roadmap"
    | "canvas-er-diagram"
    | "canvas-weekly-planner";
  autoFolderIcons: boolean;
  showFileIcons: boolean;
  showFileExtensions: boolean;
  showFileTypeBadges: boolean;

  // Appearance Settings
  interfaceScale: number;
  iconPack: IconPackId;
  folderIcons?: Record<string, { icon: string; color?: string }>;
  fileIcons?: Record<string, { icon: string; color?: string }>;
  editorWidth: "compact" | "standard" | "full";
  lineHeight: "1.4" | "1.6" | "1.8";
  sidebarDensity: "compact" | "comfortable";
  showGuideLines: boolean;
  tagColorStyle: "multicolor" | "accent";
  accentHeadings: boolean;
  customAccentColor?: string;
  customInterfaceTextColor: string;
  customEditorTextColor: string;
  editorBackgroundEnabled: boolean;
  editorBackgroundImage: string;
  editorBackgroundOpacity: number;
  editorBackgroundBlur: number;
  editorBackgroundFit: "cover" | "contain" | "tile";
  editorBackgroundPosition: "center" | "top" | "bottom";

  // Editor Settings
  showToolbar: boolean;
  showWordCount: boolean;
  autoPairBrackets: boolean;
  showCodeLineNumbers: boolean;
  showCodeIndentGuides: boolean;
  highlightInlineCode: boolean;
  plainTextLineNumbers: boolean;
  plainTextMonospace: boolean;
  spellCheck: boolean;
  wrongLanguageSuggestion: boolean;
  globalFixLanguage: boolean;
  backgroundFixLanguageHelper: boolean;
  fixLanguageSwitchKeyboard: boolean;
  smartTypography: boolean;
  enableSlashCommand: boolean;
  toggleHeading: boolean;
  readingModeLivePreview: boolean;
  toolbarItemsOrder: string[];
  hiddenToolbarItems: string[];

  // AI Assistant Settings
  aiProvider: "gemini" | "ollama";
  autoFallbackToOllama: boolean;
  autoFallbackImageToPollinations: boolean;
  geminiApiKey: string;
  pollinationsApiKey: string;
  aiModel: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  aiLiveContextAwareness: boolean;
  aiAppActionsEnabled: boolean;
  aiConfirmAllActions: boolean;
  aiAgentWorkspacePolicy: "split-only" | "follow-active" | "minimal";
  aiAgentCursorEnabled: boolean;
  aiMemoryNotes: string[];

  // Cloud Storage Settings
  storageMode: "local" | "gdrive";
  googleDriveClientId: string;

  // Custom Keyboard Shortcuts
  customShortcuts: CustomShortcutsMap;
}

const STORAGE_KEY = "notes-app-settings";
export const DEFAULT_SIDEBAR_WIDTH = 264;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 520;

const VALID_THEMES: AppTheme[] = [
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "lavender",
  "fuchsia",
  "rose",
  "ruby",
  "crimson",
  "coral",
  "orange",
  "amber",
  "gold",
  "lime",
  "mint",
  "slate",
  "custom",
];
export const VALID_APPEARANCE_STYLE_TONES: AppearanceStyleTone[] = [
  "default",
  "match-accent",
  ...(VALID_THEMES.filter((t): t is Exclude<AppTheme, "custom"> => t !== "custom")),
];
const VALID_COLOR_SCHEMES: ColorScheme[] = ["light", "dark", "system"];
export const VALID_FONT_FAMILIES: FontFamilyOption[] = [
  "inter",
  "system",
  "serif",
  "mono",
  "prompt",
  "sarabun",
  "kanit",
  "mitr",
  "ibmPlexThai",
  "notoSansThai",
  "notoSerifThai",
  "chakraPetch",
  "mali",
  "itim",
  "sriracha",
  "chonburi",
  "anuphan",
  "jakarta",
  "spaceGrotesk",
  "k2d",
  "trirong",
  "pridi",
  "charm",
  "firaCode",
  "pixelifySans",
];

export const FONT_FAMILY_CSS: Record<FontFamilyOption, string> = {
  inter: "'Inter', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', 'Leelawadee UI', 'Thonburi', sans-serif",
  serif: "'Noto Serif Thai', Georgia, 'Times New Roman', serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  prompt: "'Prompt', 'Inter', sans-serif",
  sarabun: "'Sarabun', 'Inter', sans-serif",
  kanit: "'Kanit', 'Inter', sans-serif",
  mitr: "'Mitr', 'Inter', sans-serif",
  ibmPlexThai: "'IBM Plex Sans Thai', 'Inter', sans-serif",
  notoSansThai: "'Noto Sans Thai', 'Inter', sans-serif",
  notoSerifThai: "'Noto Serif Thai', Georgia, 'Times New Roman', serif",
  chakraPetch: "'Chakra Petch', 'Inter', sans-serif",
  mali: "'Mali', cursive, sans-serif",
  itim: "'Itim', cursive, sans-serif",
  sriracha: "'Sriracha', cursive, sans-serif",
  chonburi: "'Chonburi', cursive, serif",
  anuphan: "'Anuphan', 'Inter', sans-serif",
  jakarta: "'Plus Jakarta Sans', 'Anuphan', sans-serif",
  spaceGrotesk: "'Space Grotesk', 'Anuphan', sans-serif",
  k2d: "'K2D', 'IBM Plex Sans Thai', sans-serif",
  trirong: "'Trirong', 'Noto Serif Thai', Georgia, serif",
  pridi: "'Pridi', 'Noto Serif Thai', Georgia, serif",
  charm: "'Charm', 'Mali', cursive, sans-serif",
  firaCode: "'Fira Code', 'JetBrains Mono', 'IBM Plex Sans Thai', ui-monospace, monospace",
  pixelifySans: "'Pixelify Sans', 'Chakra Petch', sans-serif",
};

export const FONT_OPTIONS: { id: FontFamilyOption; nameKey: string; css: string }[] = [
  { id: "inter", nameKey: "settings.fontInter", css: FONT_FAMILY_CSS.inter },
  { id: "system", nameKey: "settings.fontSystem", css: FONT_FAMILY_CSS.system },
  { id: "serif", nameKey: "settings.fontSerif", css: FONT_FAMILY_CSS.serif },
  { id: "mono", nameKey: "settings.fontMono", css: FONT_FAMILY_CSS.mono },
  { id: "firaCode", nameKey: "settings.fontFiraCode", css: FONT_FAMILY_CSS.firaCode },
  { id: "anuphan", nameKey: "settings.fontAnuphan", css: FONT_FAMILY_CSS.anuphan },
  { id: "jakarta", nameKey: "settings.fontJakarta", css: FONT_FAMILY_CSS.jakarta },
  { id: "spaceGrotesk", nameKey: "settings.fontSpaceGrotesk", css: FONT_FAMILY_CSS.spaceGrotesk },
  { id: "k2d", nameKey: "settings.fontK2d", css: FONT_FAMILY_CSS.k2d },
  { id: "prompt", nameKey: "settings.fontPrompt", css: FONT_FAMILY_CSS.prompt },
  { id: "sarabun", nameKey: "settings.fontSarabun", css: FONT_FAMILY_CSS.sarabun },
  { id: "kanit", nameKey: "settings.fontKanit", css: FONT_FAMILY_CSS.kanit },
  { id: "mitr", nameKey: "settings.fontMitr", css: FONT_FAMILY_CSS.mitr },
  { id: "ibmPlexThai", nameKey: "settings.fontIbmPlexThai", css: FONT_FAMILY_CSS.ibmPlexThai },
  { id: "notoSansThai", nameKey: "settings.fontNotoSansThai", css: FONT_FAMILY_CSS.notoSansThai },
  { id: "notoSerifThai", nameKey: "settings.fontNotoSerifThai", css: FONT_FAMILY_CSS.notoSerifThai },
  { id: "trirong", nameKey: "settings.fontTrirong", css: FONT_FAMILY_CSS.trirong },
  { id: "pridi", nameKey: "settings.fontPridi", css: FONT_FAMILY_CSS.pridi },
  { id: "chakraPetch", nameKey: "settings.fontChakraPetch", css: FONT_FAMILY_CSS.chakraPetch },
  { id: "pixelifySans", nameKey: "settings.fontPixelifySans", css: FONT_FAMILY_CSS.pixelifySans },
  { id: "mali", nameKey: "settings.fontMali", css: FONT_FAMILY_CSS.mali },
  { id: "itim", nameKey: "settings.fontItim", css: FONT_FAMILY_CSS.itim },
  { id: "sriracha", nameKey: "settings.fontSriracha", css: FONT_FAMILY_CSS.sriracha },
  { id: "chonburi", nameKey: "settings.fontChonburi", css: FONT_FAMILY_CSS.chonburi },
  { id: "charm", nameKey: "settings.fontCharm", css: FONT_FAMILY_CSS.charm },
];

function detectSystemLanguage(): "th" | "en" {
  try {
    if (typeof navigator !== "undefined" && navigator.language) {
      const lang = navigator.language.toLowerCase();
      if (lang.startsWith("th")) {
        return "th";
      }
    }
  } catch { /* ignore */ }
  return "en";
}

export const DEFAULT_SETTINGS: AppSettings = {
  editorFontSize: 15,
  sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
  confirmBeforeDelete: true,
  language: detectSystemLanguage(),
  fontFamily: "inter",
  editorFontFamily: "inter",
  theme: "emerald",
  appearanceStyle: "default",
  appearanceStyleTone: "match-accent",
  colorScheme: "system",
  autoSave: true,
  reopenTabs: true,
  appLayout: "default",

  userName: "",
  onStartup: "home",
  checkUpdates: true,
  dateFormat: "YYYY-MM-DD",
  timeFormat: "24h",
  startWeekOn: "monday",
  enableAnimations: true,
  confirmBeforeExit: false,
  sendUsageData: false,

  trashRetentionDays: 30,
  autoEmptyTrash: true,

  defaultExtension: "md",
  newFilePattern: "untitled",
  defaultNoteTemplate: "blank",
  defaultTemplateMd: "blank",
  defaultTemplateTxt: "blank",
  defaultTemplateHtml: "blank",
  defaultTemplateCanvas: "blank",
  autoFolderIcons: true,
  showFileIcons: true,
  showFileExtensions: false,
  showFileTypeBadges: true,

  interfaceScale: 100,
  iconPack: "lucide",
  folderIcons: {},
  fileIcons: {},
  editorWidth: "standard",
  lineHeight: "1.6",
  sidebarDensity: "comfortable",
  showGuideLines: true,
  tagColorStyle: "multicolor",
  accentHeadings: false,
  customAccentColor: "#26A295",
  customInterfaceTextColor: "",
  customEditorTextColor: "",
  editorBackgroundEnabled: false,
  editorBackgroundImage: "",
  editorBackgroundOpacity: 25,
  editorBackgroundBlur: 0,
  editorBackgroundFit: "cover",
  editorBackgroundPosition: "center",

  showToolbar: true,
  showWordCount: true,
  autoPairBrackets: true,
  showCodeLineNumbers: false,
  showCodeIndentGuides: true,
  highlightInlineCode: false,
  plainTextLineNumbers: false,
  plainTextMonospace: false,
  spellCheck: true,
  wrongLanguageSuggestion: true,
  globalFixLanguage: true,
  backgroundFixLanguageHelper: true,
  fixLanguageSwitchKeyboard: true,
  smartTypography: true,
  enableSlashCommand: true,
  toggleHeading: true,
  readingModeLivePreview: false,
  toolbarItemsOrder: DEFAULT_TOOLBAR_ORDER,
  hiddenToolbarItems: DEFAULT_HIDDEN_TOOLBAR_ITEMS,

  aiProvider: "gemini",
  autoFallbackToOllama: true,
  autoFallbackImageToPollinations: true,
  geminiApiKey: "",
  pollinationsApiKey: "",
  aiModel: "auto",
  ollamaBaseUrl: "http://localhost:11434",
  ollamaModel: "auto",
  aiLiveContextAwareness: true,
  aiAppActionsEnabled: true,
  aiConfirmAllActions: false,
  aiAgentWorkspacePolicy: "split-only",
  aiAgentCursorEnabled: true,
  aiMemoryNotes: [],

  storageMode: "local",
  googleDriveClientId: "",

  customShortcuts: {},
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function clampSidebarWidth(value: unknown, maxWidth: number = MAX_SIDEBAR_WIDTH): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return DEFAULT_SIDEBAR_WIDTH;
  }
  const effectiveMax = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(maxWidth)));
  return clamp(Math.round(numeric), MIN_SIDEBAR_WIDTH, effectiveMax);
}

export function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const defaultLang = detectSystemLanguage();
  const language = raw?.language === "th" || raw?.language === "en" ? raw.language : defaultLang;
  const fontFamily: FontFamilyOption =
    raw?.fontFamily && (VALID_FONT_FAMILIES.includes(raw.fontFamily as any) || typeof raw.fontFamily === "string")
      ? (raw.fontFamily as FontFamilyOption)
      : "inter";

  const editorFontFamily: FontFamilyOption =
    raw?.editorFontFamily && (VALID_FONT_FAMILIES.includes(raw.editorFontFamily as any) || typeof raw.editorFontFamily === "string")
      ? (raw.editorFontFamily as FontFamilyOption)
      : fontFamily;

  const theme: AppTheme = raw?.theme && VALID_THEMES.includes(raw.theme as AppTheme) ? (raw.theme as AppTheme) : "emerald";
  const normalizedRawStyle = (raw?.appearanceStyle as string) === "liquidGlass" ? "glass" : raw?.appearanceStyle;
  const appearanceStyle: AppearanceStyle =
    normalizedRawStyle && VALID_APPEARANCE_STYLES.includes(normalizedRawStyle as AppearanceStyle)
      ? (normalizedRawStyle as AppearanceStyle)
      : "default";
  const appearanceStyleTone: AppearanceStyleTone =
    raw?.appearanceStyleTone && VALID_APPEARANCE_STYLE_TONES.includes(raw.appearanceStyleTone as AppearanceStyleTone)
      ? (raw.appearanceStyleTone as AppearanceStyleTone)
      : "match-accent";
  const colorScheme: ColorScheme = raw?.colorScheme && VALID_COLOR_SCHEMES.includes(raw.colorScheme as ColorScheme) ? (raw.colorScheme as ColorScheme) : "system";
  const confirmBeforeDelete = raw?.confirmBeforeDelete !== false;

  const defaultExtension =
    raw?.defaultExtension === "txt" || raw?.defaultExtension === "html" || raw?.defaultExtension === "canvas"
      ? raw.defaultExtension
      : "md";
  const newFilePattern = raw?.newFilePattern === "date" || raw?.newFilePattern === "daily" ? raw.newFilePattern : "untitled";
  const validMdTemplates = [
    "blank",
    "daily",
    "weekly-review",
    "todo",
    "meeting",
    "project",
    "study",
    "book-notes",
    "cornell-notes",
    "content-planner",
    "api-doc",
    "bug",
    "habit-tracker",
    "monthly-budget",
    "travel-itinerary",
  ];
  const validTxtTemplates = [
    "blank",
    "notes",
    "todo",
    "meeting",
    "journal",
    "work-log",
    "readme",
    "changelog",
    "lecture-notes",
    "server-config",
    "incident-report",
    "shopping-list",
    "recipe-txt",
    "daily",
    "project",
    "study",
    "bug",
  ];
  const validHtmlTemplates = [
    "blank",
    "basic-website",
    "landing-page",
    "portfolio",
    "blog",
    "dashboard",
    "documentation",
    "link-tree",
    "invoice",
    "pricing-table",
    "event-invite",
    "restaurant-menu",
    "faq-page",
    "meeting",
    "daily",
    "project",
    "todo",
    "study",
    "bug",
  ];
  const validCanvasTemplates = [
    "blank",
    "canvas-mindmap",
    "canvas-kanban",
    "canvas-flowchart",
    "canvas-study",
    "canvas-decision-tree",
    "canvas-system-arch",
    "canvas-user-flow",
    "canvas-swot",
    "canvas-retro",
    "canvas-roadmap",
    "canvas-er-diagram",
    "canvas-weekly-planner",
  ];
  const defaultTemplateMd = validMdTemplates.includes(raw?.defaultTemplateMd as any)
    ? (raw.defaultTemplateMd as any)
    : (validMdTemplates.includes(raw?.defaultNoteTemplate as any)
      ? (raw.defaultNoteTemplate as any)
      : "blank");
  const defaultTemplateTxt = validTxtTemplates.includes(raw?.defaultTemplateTxt as any)
    ? (raw.defaultTemplateTxt as any)
    : "blank";
  const defaultTemplateHtml = validHtmlTemplates.includes(raw?.defaultTemplateHtml as any)
    ? (raw.defaultTemplateHtml as any)
    : "blank";
  const defaultTemplateCanvas = validCanvasTemplates.includes(raw?.defaultTemplateCanvas as any)
    ? (raw.defaultTemplateCanvas as any)
    : "blank";
  const defaultNoteTemplate = defaultTemplateMd;

  const interfaceScale = [80, 90, 100, 110, 125, 150].includes(Number(raw?.interfaceScale)) ? Number(raw?.interfaceScale) : 100;
  const appLayout: AppLayout = raw?.appLayout === "compact" ? "compact" : "default";
  const editorWidth = raw?.editorWidth === "compact" || raw?.editorWidth === "full" ? raw.editorWidth : "standard";
  const lineHeight = raw?.lineHeight === "1.4" || raw?.lineHeight === "1.8" ? raw.lineHeight : "1.6";
  const sidebarDensity = raw?.sidebarDensity === "compact" ? "compact" : "comfortable";
  const showGuideLines = raw?.showGuideLines !== false;
  const tagColorStyle = raw?.tagColorStyle === "accent" ? "accent" : "multicolor";
  const accentHeadings = raw?.accentHeadings === true;

  const showToolbar = raw?.showToolbar !== false;
  const showFileIcons = raw?.showFileIcons !== false;
  const showFileExtensions = raw?.showFileExtensions === true;
  const showFileTypeBadges = raw?.showFileTypeBadges !== false;
  const showWordCount = raw?.showWordCount !== false;
  const autoPairBrackets = raw?.autoPairBrackets !== false;
  const showCodeLineNumbers = raw?.showCodeLineNumbers === true;
  const showCodeIndentGuides = raw?.showCodeIndentGuides !== false;
  const highlightInlineCode = raw?.highlightInlineCode === true;
  const plainTextLineNumbers = raw?.plainTextLineNumbers === true;
  const plainTextMonospace = raw?.plainTextMonospace === true;

  const mapLegacyToolId = (id: string) => {
    if (/^h[1-6]$/.test(id)) return "heading";
    if (id === "bulletList" || id === "orderedList" || id === "taskList") return "list";
    if (id === "codeBlock") return "code";
    return id;
  };

  let toolbarItemsOrder: string[];
  if (Array.isArray(raw?.toolbarItemsOrder) && raw.toolbarItemsOrder.length > 0) {
    const mappedRaw = raw.toolbarItemsOrder.map(mapLegacyToolId);
    const validRaw = Array.from(new Set(mappedRaw.filter((id) => DEFAULT_TOOLBAR_ORDER.includes(id))));
    const existing = new Set(validRaw);
    toolbarItemsOrder = [...validRaw];
    for (const defaultItem of DEFAULT_TOOLBAR_ORDER) {
      if (!existing.has(defaultItem)) {
        const defaultIdx = DEFAULT_TOOLBAR_ORDER.indexOf(defaultItem);
        let inserted = false;
        for (let i = defaultIdx - 1; i >= 0; i--) {
          const prevItem = DEFAULT_TOOLBAR_ORDER[i];
          const currPos = toolbarItemsOrder.indexOf(prevItem);
          if (currPos !== -1) {
            toolbarItemsOrder.splice(currPos + 1, 0, defaultItem);
            inserted = true;
            break;
          }
        }
        if (!inserted) {
          toolbarItemsOrder.push(defaultItem);
        }
      }
    }
  } else {
    toolbarItemsOrder = DEFAULT_TOOLBAR_ORDER;
  }

  const rawHidden = Array.isArray(raw?.hiddenToolbarItems)
    ? Array.from(
        new Set(
          raw.hiddenToolbarItems
            .map(mapLegacyToolId)
            .filter((id) => DEFAULT_TOOLBAR_ORDER.includes(id) && id !== "undo" && id !== "redo")
        )
      )
    : null;

  let hiddenToolbarItems: string[];
  if (rawHidden) {
    hiddenToolbarItems = [...rawHidden];
    // If heading was derived from legacy hidden items, only keep heading hidden if h1 AND h2 were both explicitly hidden
    const rawHiddenSet = new Set(raw.hiddenToolbarItems);
    if (!rawHiddenSet.has("h1") && !rawHiddenSet.has("heading")) {
      hiddenToolbarItems = hiddenToolbarItems.filter((id) => id !== "heading");
    }
    const rawOrderSet = new Set(Array.isArray(raw?.toolbarItemsOrder) ? raw.toolbarItemsOrder : []);
    if (
      (rawHiddenSet.has("bulletList") || rawHiddenSet.has("orderedList") || rawHiddenSet.has("taskList")) &&
      (!rawHiddenSet.has("bulletList") || !rawHiddenSet.has("orderedList") || !rawHiddenSet.has("taskList")) &&
      !rawHiddenSet.has("list")
    ) {
      hiddenToolbarItems = hiddenToolbarItems.filter((id) => id !== "list");
    }
    if (
      (rawHiddenSet.has("code") || rawHiddenSet.has("codeBlock")) &&
      (!rawHiddenSet.has("code") || !rawHiddenSet.has("codeBlock")) &&
      !rawHiddenSet.has("code")
    ) {
      hiddenToolbarItems = hiddenToolbarItems.filter((id) => id !== "code");
    }
    if (!rawOrderSet.has("superscript") && !hiddenToolbarItems.includes("superscript")) {
      hiddenToolbarItems.push("superscript");
    }
    if (!rawOrderSet.has("subscript") && !hiddenToolbarItems.includes("subscript")) {
      hiddenToolbarItems.push("subscript");
    }
    if (!rawOrderSet.has("qrCode") && !hiddenToolbarItems.includes("qrCode")) {
      hiddenToolbarItems.push("qrCode");
    }
  } else {
    hiddenToolbarItems = DEFAULT_HIDDEN_TOOLBAR_ITEMS;
  }

  const aiProvider: "gemini" | "ollama" = raw?.aiProvider === "ollama" ? "ollama" : "gemini";
  const autoFallbackToOllama = raw?.autoFallbackToOllama !== false;
  const autoFallbackImageToPollinations = raw?.autoFallbackImageToPollinations !== false;
  const geminiApiKey = typeof raw?.geminiApiKey === "string" ? raw.geminiApiKey.trim() : "";
  const pollinationsApiKey = typeof raw?.pollinationsApiKey === "string" ? raw.pollinationsApiKey.trim() : "";
  const ollamaBaseUrl =
    typeof raw?.ollamaBaseUrl === "string" && raw.ollamaBaseUrl.trim()
      ? raw.ollamaBaseUrl.trim()
      : DEFAULT_SETTINGS.ollamaBaseUrl;
  const ollamaModel =
    typeof raw?.ollamaModel === "string" && raw.ollamaModel.trim()
      ? raw.ollamaModel.trim()
      : DEFAULT_SETTINGS.ollamaModel;
  const aiLiveContextAwareness = raw?.aiLiveContextAwareness !== false;
  const aiAppActionsEnabled = raw?.aiAppActionsEnabled !== false;
  const aiConfirmAllActions = raw?.aiConfirmAllActions === true;
  const aiAgentWorkspacePolicy: "split-only" | "follow-active" | "minimal" =
    raw?.aiAgentWorkspacePolicy === "follow-active" || raw?.aiAgentWorkspacePolicy === "minimal"
      ? raw.aiAgentWorkspacePolicy
      : "split-only";
  const aiAgentCursorEnabled = raw?.aiAgentCursorEnabled !== false;
  const aiMemoryNotes = Array.isArray(raw?.aiMemoryNotes)
    ? Array.from(
        new Set(
          raw.aiMemoryNotes
            .filter((item): item is string => typeof item === "string")
            .map((item) => {
              let clean = "";
              for (let i = 0; i < item.length; i += 1) {
                const code = item.charCodeAt(i);
                clean += code <= 0x1f || code === 0x7f ? " " : item[i];
              }
              return clean.replace(/\s+/g, " ").trim().slice(0, 160);
            })
            .filter(Boolean)
        )
      ).slice(0, 20)
    : [];
  const storageMode = raw?.storageMode === "gdrive" ? "gdrive" : "local";
  const googleDriveClientId = typeof raw?.googleDriveClientId === "string" ? raw.googleDriveClientId.trim() : "";

  const iconPack: IconPackId = isIconPackId(raw?.iconPack)
    ? raw.iconPack
    : "lucide";
  const folderIcons = typeof raw?.folderIcons === "object" && raw?.folderIcons !== null ? raw.folderIcons : {};
  const fileIcons = typeof raw?.fileIcons === "object" && raw?.fileIcons !== null ? raw.fileIcons : {};
  const customAccentColor =
    typeof raw?.customAccentColor === "string" && /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(raw.customAccentColor.trim())
      ? raw.customAccentColor.trim()
      : "#26A295";
  const customInterfaceTextColor =
    typeof raw?.customInterfaceTextColor === "string" && HEX_COLOR_RE.test(raw.customInterfaceTextColor.trim())
      ? raw.customInterfaceTextColor.trim()
      : "";
  const customEditorTextColor =
    typeof raw?.customEditorTextColor === "string" && HEX_COLOR_RE.test(raw.customEditorTextColor.trim())
      ? raw.customEditorTextColor.trim()
      : "";
  const editorBackgroundEnabled = raw?.editorBackgroundEnabled === true;
  const editorBackgroundImage =
    typeof raw?.editorBackgroundImage === "string" ? raw.editorBackgroundImage.trim().slice(0, 200) : "";
  const editorBackgroundOpacity = clamp(
    Number.isFinite(Number(raw?.editorBackgroundOpacity))
      ? Math.round(Number(raw?.editorBackgroundOpacity))
      : DEFAULT_SETTINGS.editorBackgroundOpacity,
    5,
    100
  );
  const editorBackgroundBlur = clamp(
    Number.isFinite(Number(raw?.editorBackgroundBlur))
      ? Math.round(Number(raw?.editorBackgroundBlur))
      : DEFAULT_SETTINGS.editorBackgroundBlur,
    0,
    24
  );
  const editorBackgroundFit: "cover" | "contain" | "tile" =
    raw?.editorBackgroundFit === "contain" || raw?.editorBackgroundFit === "tile"
      ? raw.editorBackgroundFit
      : "cover";
  const editorBackgroundPosition: "center" | "top" | "bottom" =
    raw?.editorBackgroundPosition === "top" || raw?.editorBackgroundPosition === "bottom"
      ? raw.editorBackgroundPosition
      : "center";

  return {
    editorFontSize: clamp(Number(raw?.editorFontSize ?? DEFAULT_SETTINGS.editorFontSize), 13, 22),
    sidebarWidth: clampSidebarWidth(raw?.sidebarWidth),
    confirmBeforeDelete,
    language,
    fontFamily,
    editorFontFamily,
    theme,
    appearanceStyle,
    appearanceStyleTone,
    colorScheme,
    autoSave: typeof raw?.autoSave === "boolean" ? raw.autoSave : DEFAULT_SETTINGS.autoSave,
    reopenTabs: typeof raw?.reopenTabs === "boolean" ? raw.reopenTabs : DEFAULT_SETTINGS.reopenTabs,

    userName: typeof raw?.userName === "string" ? raw.userName : "",
    onStartup:
      appLayout === "compact" && (raw?.onStartup === "home" || !raw?.onStartup)
        ? "lastNote"
        : raw?.onStartup === "lastNote" || raw?.onStartup === "blank"
        ? raw.onStartup
        : "home",
    checkUpdates: raw?.checkUpdates !== false,
    dateFormat: raw?.dateFormat === "DD/MM/YYYY" || raw?.dateFormat === "MM/DD/YYYY" ? raw.dateFormat : "YYYY-MM-DD",
    timeFormat: raw?.timeFormat === "12h" ? "12h" : "24h",
    startWeekOn: raw?.startWeekOn === "sunday" ? "sunday" : "monday",
    enableAnimations: raw?.enableAnimations !== false,
    confirmBeforeExit: raw?.confirmBeforeExit === true,
    sendUsageData: raw?.sendUsageData === true,

    trashRetentionDays: typeof raw?.trashRetentionDays === "number" ? raw.trashRetentionDays : DEFAULT_SETTINGS.trashRetentionDays,
    autoEmptyTrash: raw?.autoEmptyTrash !== false,

    defaultExtension,
    newFilePattern,
    defaultNoteTemplate,
    defaultTemplateMd,
    defaultTemplateTxt,
    defaultTemplateHtml,
    defaultTemplateCanvas,
    autoFolderIcons: raw?.autoFolderIcons !== false,
    showFileIcons,
    showFileExtensions,
    showFileTypeBadges,

    interfaceScale,
    appLayout,
    iconPack,
    folderIcons,
    fileIcons,
    editorWidth,
    lineHeight,
    sidebarDensity,
    showGuideLines,
    tagColorStyle,
    accentHeadings,
    customAccentColor,
    customInterfaceTextColor,
    customEditorTextColor,
    editorBackgroundEnabled,
    editorBackgroundImage,
    editorBackgroundOpacity,
    editorBackgroundBlur,
    editorBackgroundFit,
    editorBackgroundPosition,

    showToolbar,
    showWordCount,
    autoPairBrackets,
    showCodeLineNumbers,
    showCodeIndentGuides,
    highlightInlineCode,
    plainTextLineNumbers,
    plainTextMonospace,
    spellCheck: raw?.spellCheck !== undefined ? Boolean(raw.spellCheck) : DEFAULT_SETTINGS.spellCheck,
    wrongLanguageSuggestion: raw?.wrongLanguageSuggestion !== undefined ? Boolean(raw.wrongLanguageSuggestion) : DEFAULT_SETTINGS.wrongLanguageSuggestion,
    globalFixLanguage: raw?.globalFixLanguage !== undefined ? Boolean(raw.globalFixLanguage) : DEFAULT_SETTINGS.globalFixLanguage,
    backgroundFixLanguageHelper: raw?.backgroundFixLanguageHelper !== undefined ? Boolean(raw.backgroundFixLanguageHelper) : DEFAULT_SETTINGS.backgroundFixLanguageHelper,
    fixLanguageSwitchKeyboard: raw?.fixLanguageSwitchKeyboard !== undefined ? Boolean(raw.fixLanguageSwitchKeyboard) : DEFAULT_SETTINGS.fixLanguageSwitchKeyboard,
    smartTypography: raw?.smartTypography !== undefined ? Boolean(raw.smartTypography) : DEFAULT_SETTINGS.smartTypography,
    enableSlashCommand: raw?.enableSlashCommand !== undefined ? Boolean(raw.enableSlashCommand) : DEFAULT_SETTINGS.enableSlashCommand,
    toggleHeading: raw?.toggleHeading !== undefined ? Boolean(raw.toggleHeading) : ((raw as any)?.foldHeading !== undefined ? Boolean((raw as any).foldHeading) : DEFAULT_SETTINGS.toggleHeading),
    readingModeLivePreview: raw?.readingModeLivePreview !== undefined ? Boolean(raw.readingModeLivePreview) : ((raw as any)?.livePreviewInReadingMode !== undefined ? Boolean((raw as any).livePreviewInReadingMode) : DEFAULT_SETTINGS.readingModeLivePreview),
    toolbarItemsOrder,
    hiddenToolbarItems,
    aiProvider,
    autoFallbackToOllama,
    autoFallbackImageToPollinations,
    geminiApiKey,
    pollinationsApiKey,
    aiModel: typeof raw?.aiModel === "string" && raw.aiModel.trim() ? raw.aiModel.trim() : DEFAULT_SETTINGS.aiModel,
    ollamaBaseUrl,
    ollamaModel,
    aiLiveContextAwareness,
    aiAppActionsEnabled,
    aiConfirmAllActions,
    aiAgentWorkspacePolicy,
    aiAgentCursorEnabled,
    aiMemoryNotes,
    storageMode,
    googleDriveClientId,
    customShortcuts: normalizeCustomShortcuts(raw?.customShortcuts),
  };
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: AppSettings) {
  safeSetLocalStorageItem(STORAGE_KEY, JSON.stringify(settings), { critical: true });
}

/**
 * Strips user-level / machine-level preferences (like userName) before writing
 * workspace configuration, ensuring workspace portability and preserving individual user profile.
 */
export function sanitizeWorkspaceSettingsPayload(settings: Partial<AppSettings>): Record<string, any> {
  const payload = { ...settings };
  delete (payload as any).userName;
  delete (payload as any).geminiApiKey;
  delete (payload as any).pollinationsApiKey;
  delete (payload as any).googleDriveClientId;
  delete (payload as any).ollamaBaseUrl;
  delete (payload as any).aiMemoryNotes;
  return payload;
}

/**
 * Normalizes settings read from a workspace .luno/settings.json file,
 * strictly guaranteeing userName is excluded and never overwrites global user preferences.
 */
export function parseWorkspaceSettings(jsonString: string): Partial<AppSettings> | null {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== "object") return null;
    delete parsed.userName;
    delete parsed.geminiApiKey;
    delete parsed.pollinationsApiKey;
    delete parsed.googleDriveClientId;
    delete parsed.ollamaBaseUrl;
    delete parsed.aiMemoryNotes;
    const normalized = normalizeSettings(parsed);
    delete (normalized as Partial<AppSettings>).userName;
    delete (normalized as Partial<AppSettings>).geminiApiKey;
    delete (normalized as Partial<AppSettings>).pollinationsApiKey;
    delete (normalized as Partial<AppSettings>).googleDriveClientId;
    delete (normalized as Partial<AppSettings>).ollamaBaseUrl;
    delete (normalized as Partial<AppSettings>).aiMemoryNotes;
    return normalized;
  } catch {
    return null;
  }
}

export async function saveWorkspaceSettings(rootDirHandle: FileSystemDirectoryHandle | null, settings: AppSettings) {
  const electronAPI = window.electronAPI;
  const workspaceSettings = sanitizeWorkspaceSettingsPayload(settings);

  if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/settings.json`;
        await electronAPI.writeFileContent({ fullPath, content: JSON.stringify(workspaceSettings, null, 2) });
        return;
      }
    } catch (err) {
      console.warn("Failed to write .luno/settings.json in Electron", err);
    }
  }

  if (!rootDirHandle) return;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: true });
    const fileHandle = await metaDir.getFileHandle("settings.json", { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(workspaceSettings, null, 2));
    await writable.close();
  } catch (err) {
    console.warn("Failed to write .luno/settings.json", err);
  }
}

export async function loadWorkspaceSettings(rootDirHandle: FileSystemDirectoryHandle | null): Promise<Partial<AppSettings> | null> {
  const electronAPI = window.electronAPI;
  if (electronAPI?.getSavedWorkspace && electronAPI?.readFileContent) {
    try {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = `${saved.folderPath}/.luno/settings.json`;
        const content = await electronAPI.readFileContent(fullPath);
        if (content) {
          return parseWorkspaceSettings(content);
        }
      }
    } catch (err) {
      console.warn("Failed to read .luno/settings.json in Electron", err);
    }
  }

  if (!rootDirHandle) return null;

  try {
    const metaDir = await rootDirHandle.getDirectoryHandle(".luno", { create: false });
    const fileHandle = await metaDir.getFileHandle("settings.json", { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    return parseWorkspaceSettings(text);
  } catch {
    return null;
  }
}

interface AppSettingsContextValue {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  setFolderIcon: (folderPath: string, icon: string, color?: string) => void;
  removeFolderIcon: (folderPath: string) => void;
  moveFolderIcons: (oldFolderPath: string, newFolderPath: string) => void;
  copyFolderIcons: (sourceFolderPath: string, targetFolderPath: string) => void;
  removeFolderIconsTree: (folderPath: string) => void;
  setFileIcon: (filePath: string, icon: string, color?: string) => void;
  removeFileIcon: (filePath: string) => void;
  applyAppearanceStyle: (styleId: AppearanceStyle) => void;
  resetSettings: () => void;
}

export interface KeyboardLanguageContextValue {
  keyboardLanguage: "th" | "en";
  setKeyboardLanguage: (lang: "th" | "en") => void;
  toggleKeyboardLanguage: () => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue | undefined>(undefined);
const IconPackContext = createContext<IconPackId>("lucide");
const KeyboardLanguageContext = createContext<KeyboardLanguageContextValue | undefined>(undefined);

function KeyboardLanguageProvider({ children }: { children: ReactNode }) {
  const [keyboardLanguage, setKeyboardLanguageState] = useState<"th" | "en">(() => {
    return detectSystemLanguage() === "th" ? "th" : "en";
  });

  const setKeyboardLanguage = useCallback((lang: "th" | "en") => {
    setKeyboardLanguageState(lang);
  }, []);

  const toggleKeyboardLanguage = useCallback(() => {
    setKeyboardLanguageState((prev) => (prev === "th" ? "en" : "th"));
  }, []);

  useEffect(() => {
    let isDisposed = false;
    let lastToggleTime = 0;
    let nativeEventSeq = 0;
    const electronAPI = window.electronAPI;
    const isWindowsPlatform =
      typeof navigator !== "undefined" &&
      /Windows|Win32|Win64/i.test(`${navigator.userAgent || ""} ${navigator.platform || ""}`);
    const hasNativeWinTracking = Boolean(
      isWindowsPlatform &&
        electronAPI?.onNativeKeyboardLanguageChanged &&
        electronAPI?.getNativeKeyboardLanguage,
    );

    const triggerToggle = () => {
      const now = Date.now();
      if (now - lastToggleTime < 200) return;
      lastToggleTime = now;
      setKeyboardLanguageState((prev) => (prev === "th" ? "en" : "th"));
    };

    const handleSwitchKey = (e: KeyboardEvent) => {
      if (e.repeat) return;

      // On Windows Electron, native WM_INPUTLANGCHANGE + LunoFixLang.exe provide
      // authoritative OS layout tracking; blind JS toggling on Backquote/Meta would
      // double-toggle on `~` switches and falsely flip on Markdown backticks.
      if (!hasNativeWinTracking) {
        // 1. ตัวหนอน (Grave Accent / Backquote / ~ / ` / KeyCode 192 / Windows IME toggle)
        if (
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          (e.code === "Backquote" ||
            e.key === "`" ||
            e.key === "~" ||
            e.keyCode === 192 ||
            (e as unknown as { which?: number }).which === 192 ||
            (e.code === "Backquote" && (e.key === "Process" || e.key === "Unidentified" || e.key === "Dead")))
        ) {
          if (e.type === "keyup" && e.key !== "Process" && e.key !== "Unidentified" && e.key !== "Dead") {
            return;
          }
          triggerToggle();
          return;
        }

        // 2. Win + Spacebar
        if (
          (e.metaKey || e.code === "OSLeft" || e.code === "OSRight" || e.key === "Meta") &&
          (e.code === "Space" || e.key === " " || e.keyCode === 32)
        ) {
          triggerToggle();
          return;
        }
      }

      // 3. Real-time key character detection (idempotent single-key fallback)
      if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key && e.key.length === 1) {
        if (/[\u0E00-\u0E7F]/.test(e.key)) {
          setKeyboardLanguageState("th");
        } else if (/[A-Za-z]/.test(e.key)) {
          setKeyboardLanguageState("en");
        }
      }
    };

    const handleInputChar = (e: Event) => {
      const inputEvent = e as InputEvent;
      if (
        inputEvent.inputType === "insertFromPaste" ||
        inputEvent.inputType === "insertFromDrop" ||
        inputEvent.inputType === "insertReplacementText"
      ) {
        return;
      }
      const data = inputEvent.data;
      if (data && data.length === 1) {
        if (/[\u0E00-\u0E7F]/.test(data)) {
          setKeyboardLanguageState("th");
        } else if (/[A-Za-z`~]/.test(data)) {
          setKeyboardLanguageState("en");
        }
      }
    };

    window.addEventListener("keydown", handleSwitchKey, true);
    window.addEventListener("keyup", handleSwitchKey, true);
    window.addEventListener("beforeinput", handleInputChar, true);
    window.addEventListener("input", handleInputChar, true);

    const syncFromNative = () => {
      if (!electronAPI?.getNativeKeyboardLanguage) return;
      const reqSeq = nativeEventSeq;
      Promise.resolve(electronAPI.getNativeKeyboardLanguage())
        .then((lang: string) => {
          if (isDisposed || nativeEventSeq > reqSeq) return;
          if (lang === "th" || lang === "en") {
            setKeyboardLanguageState(lang);
          }
        })
        .catch(() => {
          // Ignore transient IPC query failure
        });
    };

    let unsubNative: (() => void) | undefined;
    if (electronAPI?.onNativeKeyboardLanguageChanged) {
      unsubNative = electronAPI.onNativeKeyboardLanguageChanged((lang: string) => {
        if (isDisposed) return;
        if (lang === "th" || lang === "en") {
          nativeEventSeq += 1;
          setKeyboardLanguageState(lang);
        }
      });
    }
    syncFromNative();

    const handleFocus = () => {
      syncFromNative();
    };

    const handleSyncKeyboardLanguage = (event: Event) => {
      const lang = (event as CustomEvent<{ lang?: string }>).detail?.lang;
      if (lang === "th" || lang === "en") {
        nativeEventSeq += 1;
        setKeyboardLanguageState(lang);
      }
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener(KEYBOARD_LANGUAGE_SYNC_EVENT, handleSyncKeyboardLanguage);

    return () => {
      isDisposed = true;
      window.removeEventListener("keydown", handleSwitchKey, true);
      window.removeEventListener("keyup", handleSwitchKey, true);
      window.removeEventListener("beforeinput", handleInputChar, true);
      window.removeEventListener("input", handleInputChar, true);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(KEYBOARD_LANGUAGE_SYNC_EVENT, handleSyncKeyboardLanguage);
      if (typeof unsubNative === "function") {
        unsubNative();
      }
    };
  }, []);

  const kbValue = useMemo(
    () => ({
      keyboardLanguage,
      setKeyboardLanguage,
      toggleKeyboardLanguage,
    }),
    [keyboardLanguage, setKeyboardLanguage, toggleKeyboardLanguage],
  );

  return createElement(KeyboardLanguageContext.Provider, { value: kbValue }, children);
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const updateSetting = useCallback(<K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => {
      const next = normalizeSettings({ ...prev, [key]: value });
      saveSettings(next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = normalizeSettings({ ...prev, ...partial });
      saveSettings(next);
      return next;
    });
  }, []);

  const setFolderIcon = useCallback((folderPath: string, icon: string, color?: string) => {
    setSettings((prev) => {
      const current = prev.folderIcons || {};
      const nextIcons = { ...current, [folderPath]: { icon, color } };
      const next = normalizeSettings({ ...prev, folderIcons: nextIcons });
      saveSettings(next);
      return next;
    });
  }, []);

  const removeFolderIcon = useCallback((folderPath: string) => {
    setSettings((prev) => {
      const current = { ...(prev.folderIcons || {}) };
      delete current[folderPath];
      const next = normalizeSettings({ ...prev, folderIcons: current });
      saveSettings(next);
      return next;
    });
  }, []);

  const moveFolderIcons = useCallback((oldFolderPath: string, newFolderPath: string) => {
    if (!oldFolderPath || !newFolderPath || oldFolderPath === newFolderPath) return;
    setSettings((prev) => {
      const currentFolderIcons = { ...(prev.folderIcons || {}) };
      const currentFileIcons = { ...(prev.fileIcons || {}) };
      let changed = false;

      // Update folder icons for this folder and all nested subfolders
      const nextFolderIcons: Record<string, { icon: string; color?: string }> = {};
      for (const [path, val] of Object.entries(currentFolderIcons)) {
        if (path === oldFolderPath) {
          nextFolderIcons[newFolderPath] = val;
          changed = true;
        } else if (path.startsWith(`${oldFolderPath}/`)) {
          const suffix = path.slice(oldFolderPath.length);
          nextFolderIcons[`${newFolderPath}${suffix}`] = val;
          changed = true;
        } else {
          nextFolderIcons[path] = val;
        }
      }

      // Update file icons inside the moved folder
      const nextFileIcons: Record<string, { icon: string; color?: string }> = {};
      for (const [path, val] of Object.entries(currentFileIcons)) {
        if (path.startsWith(`${oldFolderPath}/`)) {
          const suffix = path.slice(oldFolderPath.length);
          nextFileIcons[`${newFolderPath}${suffix}`] = val;
          changed = true;
        } else {
          nextFileIcons[path] = val;
        }
      }

      if (!changed) return prev;

      const next = normalizeSettings({
        ...prev,
        folderIcons: nextFolderIcons,
        fileIcons: nextFileIcons,
      });
      saveSettings(next);
      return next;
    });
  }, []);

  const copyFolderIcons = useCallback((sourceFolderPath: string, targetFolderPath: string) => {
    if (!sourceFolderPath || !targetFolderPath || sourceFolderPath === targetFolderPath) return;
    setSettings((prev) => {
      const currentFolderIcons = { ...(prev.folderIcons || {}) };
      const currentFileIcons = { ...(prev.fileIcons || {}) };
      let changed = false;

      // Copy folder icons for this folder and all nested subfolders
      for (const [path, val] of Object.entries(prev.folderIcons || {})) {
        if (path === sourceFolderPath) {
          currentFolderIcons[targetFolderPath] = { ...val };
          changed = true;
        } else if (path.startsWith(`${sourceFolderPath}/`)) {
          const suffix = path.slice(sourceFolderPath.length);
          currentFolderIcons[`${targetFolderPath}${suffix}`] = { ...val };
          changed = true;
        }
      }

      // Copy file icons inside the duplicated folder
      for (const [path, val] of Object.entries(prev.fileIcons || {})) {
        if (path.startsWith(`${sourceFolderPath}/`)) {
          const suffix = path.slice(sourceFolderPath.length);
          currentFileIcons[`${targetFolderPath}${suffix}`] = { ...val };
          changed = true;
        }
      }

      if (!changed) return prev;

      const next = normalizeSettings({
        ...prev,
        folderIcons: currentFolderIcons,
        fileIcons: currentFileIcons,
      });
      saveSettings(next);
      return next;
    });
  }, []);

  const removeFolderIconsTree = useCallback((folderPath: string) => {
    if (!folderPath) return;
    setSettings((prev) => {
      const currentFolderIcons = { ...(prev.folderIcons || {}) };
      const currentFileIcons = { ...(prev.fileIcons || {}) };
      let changed = false;

      for (const path of Object.keys(currentFolderIcons)) {
        if (path === folderPath || path.startsWith(`${folderPath}/`)) {
          delete currentFolderIcons[path];
          changed = true;
        }
      }

      for (const path of Object.keys(currentFileIcons)) {
        if (path.startsWith(`${folderPath}/`)) {
          delete currentFileIcons[path];
          changed = true;
        }
      }

      if (!changed) return prev;

      const next = normalizeSettings({
        ...prev,
        folderIcons: currentFolderIcons,
        fileIcons: currentFileIcons,
      });
      saveSettings(next);
      return next;
    });
  }, []);

  const setFileIcon = useCallback((filePath: string, icon: string, color?: string) => {
    setSettings((prev) => {
      const current = prev.fileIcons || {};
      const nextIcons = { ...current, [filePath]: { icon, color } };
      const next = normalizeSettings({ ...prev, fileIcons: nextIcons });
      saveSettings(next);
      return next;
    });
  }, []);

  const removeFileIcon = useCallback((filePath: string) => {
    setSettings((prev) => {
      const current = { ...(prev.fileIcons || {}) };
      delete current[filePath];
      const next = normalizeSettings({ ...prev, fileIcons: current });
      saveSettings(next);
      return next;
    });
  }, []);

  const applyAppearanceStyle = useCallback((styleId: AppearanceStyle) => {
    const opt = APPEARANCE_STYLE_OPTIONS.find((o) => o.id === styleId);
    if (!opt) {
      updateSetting("appearanceStyle", styleId);
      return;
    }
    const update: Partial<AppSettings> = {
      appearanceStyle: styleId,
      appearanceStyleTone: "match-accent",
      theme: opt.recommendedTheme,
      customInterfaceTextColor: "",
      customEditorTextColor: "",
    };
    if (opt.recommendedColorScheme) {
      update.colorScheme = opt.recommendedColorScheme;
    }
    if (opt.recommendedFontFamily) {
      update.fontFamily = opt.recommendedFontFamily;
      update.editorFontFamily = opt.recommendedEditorFontFamily || opt.recommendedFontFamily;
    }
    updateSettings(update);
  }, [updateSetting, updateSettings]);

  const resetSettings = useCallback(() => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...DEFAULT_SETTINGS,
        folderIcons: prev.folderIcons || {},
        fileIcons: prev.fileIcons || {},
        geminiApiKey: prev.geminiApiKey || "",
        pollinationsApiKey: prev.pollinationsApiKey || "",
        googleDriveClientId: prev.googleDriveClientId || "",
        userName: prev.userName || "",
      };
      saveSettings(next);
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    const activeStyle = settings.appearanceStyle || "default";
    const activeStyleTone = settings.appearanceStyleTone || "match-accent";
    const matchedStyleOpt = APPEARANCE_STYLE_OPTIONS.find((o) => o.id === activeStyle);
    const syncBootAppearance = () => {
      syncStartupAppearanceFromDom({
        colorScheme: settings.colorScheme,
        isDark: resolveIsDarkColorScheme(settings.colorScheme),
        appearanceStyle: activeStyle,
        theme: settings.theme,
        fontFamily: settings.fontFamily,
        animationsEnabled: settings.enableAnimations !== false,
      });
    };

    requestVisualThemeToneHarmony({
      appearanceStyle: activeStyle,
      appearanceStyleTone: activeStyleTone,
      accentTheme: settings.theme,
      customAccentColor: settings.customAccentColor,
      recommendedTheme: matchedStyleOpt?.recommendedTheme,
      onApplied: () => {
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(syncBootAppearance);
        } else {
          syncBootAppearance();
        }
      },
    });
    document.documentElement.setAttribute("data-app-theme", settings.theme);
    document.documentElement.setAttribute("data-app-style", activeStyle);
    document.documentElement.setAttribute("data-app-style-tone", activeStyleTone);
    document.documentElement.setAttribute("data-app-font", settings.fontFamily);
    document.documentElement.setAttribute("data-editor-font", settings.editorFontFamily || settings.fontFamily);
    document.documentElement.setAttribute("lang", settings.language || "en");

    const logoFilter = getThemeLogoFilter(settings.theme, settings.customAccentColor);
    document.documentElement.style.setProperty("--logo-filter", logoFilter);

    const applyCustomThemeVars = () => {
      if (settings.theme === "custom") {
        applyCustomAccentCssVars(
          settings.customAccentColor || "#26A295",
          settings.colorScheme,
          activeStyle,
          activeStyleTone
        );
      } else {
        clearCustomAccentCssVars();
      }
    };

    applyCustomThemeVars();

    let rafId: number | null = null;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(syncBootAppearance);
    } else {
      syncBootAppearance();
    }

    if (settings.colorScheme === "system" && typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handleMqChange = () => {
        if (settings.theme === "custom") {
          applyCustomThemeVars();
        }
        if (typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(syncBootAppearance);
        } else {
          syncBootAppearance();
        }
      };
      mq.addEventListener("change", handleMqChange);
      return () => {
        if (rafId !== null && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(rafId);
        }
        mq.removeEventListener("change", handleMqChange);
      };
    }

    return () => {
      if (rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    settings.theme,
    settings.customAccentColor,
    settings.appearanceStyle,
    settings.appearanceStyleTone,
    settings.fontFamily,
    settings.editorFontFamily,
    settings.colorScheme,
    settings.language,
    settings.enableAnimations,
  ]);

  // Dynamically update document favicon with tailored theme-adaptive SVG palette (debounced so rapid color changes stay smooth)
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      try {
        const link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
        if (!link) return;
        const svgMarkup = buildLunoLogoSvg(settings.theme, settings.customAccentColor);
        const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          try {
            const size = 64;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;
            ctx.clearRect(0, 0, size, size);
            const pad = 2;
            const avail = size - pad * 2;
            const aspect = LUNO_LOGO_ASPECT_RATIO;
            const drawH = avail;
            const drawW = drawH * aspect;
            const dx = (size - drawW) / 2;
            const dy = (size - drawH) / 2;
            ctx.drawImage(img, dx, dy, drawW, drawH);
            if (typeof canvas.toDataURL === "function") {
              link.href = canvas.toDataURL("image/png");
            }
          } catch {
            // ignore canvas environment issues (e.g. headless/jsdom)
          }
        };
        img.src = svgDataUrl;
      } catch { /* ignore */ }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [settings.theme, settings.customAccentColor]);

  useEffect(() => {
    const scale = settings.interfaceScale || 100;
    const factor = scale / 100;
    const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
    if (electronAPI?.setZoomFactor) {
      electronAPI.setZoomFactor(factor);
      (document.documentElement.style as any).zoom = "";
    } else {
      if (scale === 100) {
        (document.documentElement.style as any).zoom = "";
      } else {
        (document.documentElement.style as any).zoom = `${scale}%`;
      }
    }
  }, [settings.interfaceScale]);

  // Global shortcut to reset or adjust UI scale (Ctrl+0 / Ctrl+Plus / Ctrl+Minus)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isShortcutRecordingActive()) return;
      // Check for Ctrl or Meta (Cmd on Mac)
      if (!e.ctrlKey && !e.metaKey) return;

      // Ctrl + 0: Reset scale to 100%
      if (e.key === "0" || e.code === "Digit0" || e.code === "Numpad0") {
        e.preventDefault();
        const electronAPI = (window as unknown as { electronAPI?: Record<string, any> }).electronAPI;
        if (electronAPI?.resetZoom) {
          electronAPI.resetZoom();
        }
        (document.documentElement.style as any).zoom = "";
        updateSetting("interfaceScale", 100);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [updateSetting]);

  useEffect(() => {
    const handleModelDowngraded = (event: Event) => {
      const detail = (event as CustomEvent<{ fromModel?: string; toModel?: string }>).detail;
      const fromModel = detail?.fromModel?.trim();
      const toModel = detail?.toModel?.trim();
      if (!fromModel || !toModel || fromModel === toModel) return;

      setSettings((prev) => {
        if (prev.aiModel !== fromModel) return prev;
        const next = normalizeSettings({ ...prev, aiModel: toModel });
        saveSettings(next);
        return next;
      });
    };

    window.addEventListener("luno_gemini_model_downgraded", handleModelDowngraded);
    return () => window.removeEventListener("luno_gemini_model_downgraded", handleModelDowngraded);
  }, []);

  useLayoutEffect(() => {
    const apply = (dark: boolean) => {
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    };
    if (settings.colorScheme === "dark") {
      apply(true);
    } else if (settings.colorScheme === "light") {
      apply(false);
    } else {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      apply(mq.matches);
      const handler = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [settings.colorScheme]);

  useLayoutEffect(() => {
    const syncCustomTextColors = () => {
      applyCustomTextColorCssVars({
        interfaceColor: settings.customInterfaceTextColor,
        editorColor: settings.customEditorTextColor,
        colorScheme: settings.colorScheme,
        appearanceStyle: settings.appearanceStyle || "default",
        appearanceStyleTone: settings.appearanceStyleTone || "match-accent",
        theme: settings.theme,
        customAccentColor: settings.customAccentColor,
      });
      syncStartupAppearanceFromDom({
        colorScheme: settings.colorScheme,
        isDark: resolveIsDarkColorScheme(settings.colorScheme),
        appearanceStyle: settings.appearanceStyle || "default",
        theme: settings.theme,
        fontFamily: settings.fontFamily,
        animationsEnabled: settings.enableAnimations !== false,
      });
    };

    syncCustomTextColors();

    if (
      (settings.customInterfaceTextColor || settings.customEditorTextColor) &&
      settings.colorScheme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia
    ) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handleMqChange = () => syncCustomTextColors();
      mq.addEventListener("change", handleMqChange);
      return () => mq.removeEventListener("change", handleMqChange);
    }
  }, [
    settings.customInterfaceTextColor,
    settings.customEditorTextColor,
    settings.colorScheme,
    settings.appearanceStyle,
    settings.appearanceStyleTone,
    settings.theme,
    settings.customAccentColor,
  ]);

  useEffect(() => {
    const hasEditorBg = Boolean(settings.editorBackgroundEnabled && settings.editorBackgroundImage);
    if (hasEditorBg) {
      document.documentElement.setAttribute("data-editor-bg", "true");
    } else {
      document.documentElement.removeAttribute("data-editor-bg");
    }
  }, [settings.editorBackgroundEnabled, settings.editorBackgroundImage]);

  useEffect(() => {
    const isAnim = settings.enableAnimations !== false;
    document.documentElement.setAttribute("data-animations", isAnim ? "true" : "false");
    if (!isAnim) {
      document.documentElement.classList.add("reduce-motion");
    } else {
      document.documentElement.classList.remove("reduce-motion");
    }
  }, [settings.enableAnimations]);

  useEffect(() => {
    setFixLanguageSwitchKeyboardEnabled(settings.fixLanguageSwitchKeyboard !== false);
  }, [settings.fixLanguageSwitchKeyboard]);

  useEffect(() => {
    setActiveCustomShortcuts(settings.customShortcuts);
  }, [settings.customShortcuts]);

  const value = useMemo(
    () => ({
      settings,
      updateSetting,
      updateSettings,
      setFolderIcon,
      removeFolderIcon,
      moveFolderIcons,
      copyFolderIcons,
      removeFolderIconsTree,
      setFileIcon,
      removeFileIcon,
      applyAppearanceStyle,
      resetSettings,
    }),
    [settings, updateSetting, updateSettings, setFolderIcon, removeFolderIcon, moveFolderIcons, copyFolderIcons, removeFolderIconsTree, setFileIcon, removeFileIcon, applyAppearanceStyle, resetSettings],
  );

  return createElement(
    AppSettingsContext.Provider,
    { value },
    createElement(
      IconPackContext.Provider,
      { value: settings.iconPack },
      createElement(
        KeyboardLanguageProvider,
        null,
        createElement(
          MotionConfig,
          {
            reducedMotion: settings.enableAnimations !== false ? "never" : "always",
            transition: settings.enableAnimations === false ? { duration: 0 } : undefined,
          },
          children
        )
      )
    )
  );
}

/**
 * Dedicated isolated icon-pack context hook (LN-PERF-02 / LN-ICON-01).
 * Subscribes components strictly to `settings.iconPack` without re-rendering on unrelated setting updates.
 * Safely falls back to `"lucide"` when rendered outside `<AppSettingsProvider>`.
 */
export function useIconPack(): IconPackId {
  return useContext(IconPackContext);
}

export function useKeyboardLanguage(): KeyboardLanguageContextValue {
  const context = useContext(KeyboardLanguageContext);
  if (!context) {
    return {
      keyboardLanguage: detectSystemLanguage() === "th" ? "th" : "en",
      setKeyboardLanguage: () => {},
      toggleKeyboardLanguage: () => {},
    };
  }
  return context;
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (!context) {
    throw new Error("useAppSettings must be used within AppSettingsProvider");
  }

  return context;
}

export function useAppSettingsSafe() {
  return useContext(AppSettingsContext);
}

import { type CustomFont, loadCustomFonts, saveCustomFont, renameCustomFont, deleteCustomFont, getFontDisplayFileSize, formatFontFileSize } from "@/lib/customFontStore";
export { type CustomFont, loadCustomFonts, saveCustomFont, renameCustomFont, deleteCustomFont, getFontDisplayFileSize, formatFontFileSize };

export function useCustomFonts() {
  const [customFonts, setCustomFonts] = useState<import("@/lib/customFontStore").CustomFont[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const fonts = await loadCustomFonts();
      setCustomFonts(fonts);
    } catch (e) {
      console.warn("Failed to load custom fonts:", e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const handleChanged = () => refresh();
    window.addEventListener("luno:custom-fonts-changed", handleChanged);
    return () => window.removeEventListener("luno:custom-fonts-changed", handleChanged);
  }, [refresh]);

  return { customFonts, isLoading, refresh };
}

import {
  EDITOR_BACKGROUND_CHANGED_EVENT,
  getCachedEditorBackground,
  loadEditorBackgroundImage,
  type EditorBackgroundMeta,
} from "@/lib/editorBackgroundStore";

export function useEditorBackground(imageToken?: string) {
  const cached = getCachedEditorBackground();
  const [imageUrl, setImageUrl] = useState<string | null>(() => (imageToken ? cached.url : null));
  const [meta, setMeta] = useState<EditorBackgroundMeta | null>(() => (imageToken ? cached.meta : null));
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(imageToken) && !cached.url);

  const refresh = useCallback(async (forceReload = false) => {
    try {
      const loaded = await loadEditorBackgroundImage(forceReload);
      setImageUrl(loaded.url);
      setMeta(loaded.meta);
    } catch {
      setImageUrl(null);
      setMeta(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!imageToken) {
      setImageUrl(null);
      setMeta(null);
      setIsLoading(false);
      return;
    }
    void refresh(false);
  }, [imageToken, refresh]);

  useEffect(() => {
    const handleChanged = () => {
      if (!imageToken) {
        setImageUrl(null);
        setMeta(null);
        setIsLoading(false);
        return;
      }
      const latest = getCachedEditorBackground();
      if (latest.isLoaded) {
        setImageUrl(latest.url);
        setMeta(latest.meta);
        setIsLoading(false);
      } else {
        void refresh(false);
      }
    };
    window.addEventListener(EDITOR_BACKGROUND_CHANGED_EVENT, handleChanged);
    return () => window.removeEventListener(EDITOR_BACKGROUND_CHANGED_EVENT, handleChanged);
  }, [imageToken, refresh]);

  return {
    imageUrl: imageToken ? imageUrl : null,
    meta: imageToken ? meta : null,
    isLoading: imageToken ? isLoading : false,
    refresh,
  };
}
