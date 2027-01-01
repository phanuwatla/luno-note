import { THEME_COLOR_RULES } from "virtual:luno-theme-color-rules";
import type { ExtractedCssDecl, ExtractedThemeColorRule } from "@/lib/themeColorRulesExtractor";
import {
  clampNumber,
  hexToRgb,
  hslToRgb,
  rgbToHex,
  rgbToHsl,
  type HslColor,
} from "@/lib/colorUtils";
import { getContrastRatio, getRelativeLuminance } from "@/lib/colorContrast";
import type { AppTheme, AppearanceStyle, AppearanceStyleTone } from "@/hooks/useAppSettings";
import {
  THEME_HARMONY_STYLE_ELEMENT_ID,
  NEUTRAL_THEMES_WITHOUT_TONE,
  supportsVisualThemeTone,
  clearVisualThemeAccentHarmony,
  registerVisualThemeToneHarmony,
  applyHarmonyCssToDom,
  buildVisualThemeHarmonyCacheKey,
  saveCachedVisualThemeHarmony,
} from "@/lib/visualThemeToneRules";

export {
  THEME_HARMONY_STYLE_ELEMENT_ID,
  NEUTRAL_THEMES_WITHOUT_TONE,
  supportsVisualThemeTone,
  clearVisualThemeAccentHarmony,
};

type PresetAccentTheme = Exclude<AppTheme, "custom">;

export interface VisualThemeHarmonyProfile {
  recommendedTheme: PresetAccentTheme;
  strategy: "rotate" | "unify" | "tint-neutral";
  lightAnchorHue: number;
  darkAnchorHue: number;
  /** Optional chassis hue band for "unify" strategy (neutral paper/slate body paired with bold trim). */
  lightChassisHue?: number;
  darkChassisHue?: number;
  chassisBandMaxSatLight?: number;
  chassisBandMaxSatDark?: number;
  chassisMaxSatLight?: number;
  chassisMaxSatDark?: number;
  /** Optional subtle tint saturation for "tint-neutral" strategy (midnight, eink). */
  neutralSurfaceSatLight?: number;
  neutralSurfaceSatDark?: number;
  neutralBorderSatLight?: number;
  neutralBorderSatDark?: number;
}

export type TriColorThemeId = "mecha" | "filetabs" | "tape";

export interface TriColorSet {
  /** `[stripe1, stripe2, stripe3]` for Light mode horizontal tri-color top bar. */
  light: readonly [string, string, string];
  /** `[stripe1, stripe2, stripe3]` for Dark mode horizontal tri-color top bar. */
  dark: readonly [string, string, string];
}

/**
 * Canonical Light & Dark HSL coordinates matching `src/index.css` (`:root[data-app-theme='...']`).
 */
export const PRESET_ACCENT_HSL: Record<PresetAccentTheme, { light: HslColor; dark: HslColor }> = {
  emerald:  { light: { h: 174, s: 62, l: 39 }, dark: { h: 174, s: 62, l: 44 } },
  teal:     { light: { h: 166, s: 72, l: 36 }, dark: { h: 166, s: 72, l: 44 } },
  cyan:     { light: { h: 189, s: 94, l: 43 }, dark: { h: 189, s: 94, l: 52 } },
  sky:      { light: { h: 199, s: 89, l: 48 }, dark: { h: 199, s: 89, l: 60 } },
  blue:     { light: { h: 217, s: 91, l: 53 }, dark: { h: 217, s: 91, l: 65 } },
  indigo:   { light: { h: 239, s: 84, l: 67 }, dark: { h: 239, s: 84, l: 72 } },
  violet:   { light: { h: 262, s: 83, l: 58 }, dark: { h: 262, s: 83, l: 68 } },
  lavender: { light: { h: 255, s: 92, l: 76 }, dark: { h: 255, s: 92, l: 80 } },
  fuchsia:  { light: { h: 292, s: 84, l: 61 }, dark: { h: 292, s: 84, l: 70 } },
  rose:     { light: { h: 347, s: 77, l: 50 }, dark: { h: 347, s: 77, l: 60 } },
  ruby:     { light: { h: 346, s: 84, l: 50 }, dark: { h: 346, s: 84, l: 60 } },
  crimson:  { light: { h: 350, s: 89, l: 60 }, dark: { h: 350, s: 89, l: 65 } },
  coral:    { light: { h: 14,  s: 90, l: 63 }, dark: { h: 14,  s: 90, l: 68 } },
  orange:   { light: { h: 25,  s: 95, l: 60 }, dark: { h: 25,  s: 95, l: 65 } },
  amber:    { light: { h: 38,  s: 92, l: 50 }, dark: { h: 38,  s: 92, l: 58 } },
  gold:     { light: { h: 45,  s: 93, l: 47 }, dark: { h: 45,  s: 93, l: 54 } },
  lime:     { light: { h: 84,  s: 81, l: 44 }, dark: { h: 84,  s: 81, l: 54 } },
  mint:     { light: { h: 158, s: 64, l: 52 }, dark: { h: 158, s: 64, l: 58 } },
  slate:    { light: { h: 215, s: 16, l: 40 }, dark: { h: 215, s: 16, l: 55 } },
};

/**
 * Per-theme harmonization profiles for all 48 Visual Themes.
 *
 * - Whenever `theme === profile.recommendedTheme`, harmonization is completely bypassed so each
 *   theme's signature default palette remains 100% pixel-identical to `src/index.css`.
 * - For all other preset accents and custom hex accents, each theme's surfaces, borders, glows,
 *   patterns, canvas guides, and CodeMirror gutters harmonize smoothly while preserving its
 *   unique aesthetic identity, lightness hierarchy, and WCAG contrast.
 */
export const VISUAL_THEME_HARMONY_PROFILES: Record<AppearanceStyle, VisualThemeHarmonyProfile> = {
  default:     { recommendedTheme: "emerald", strategy: "rotate", lightAnchorHue: 218, darkAnchorHue: 222 },
  paper:       { recommendedTheme: "amber",   strategy: "rotate", lightAnchorHue: 40,  darkAnchorHue: 28  },
  midnight: {
    recommendedTheme: "cyan",
    strategy: "tint-neutral",
    lightAnchorHue: 189,
    darkAnchorHue: 189,
    neutralSurfaceSatLight: 10,
    neutralSurfaceSatDark: 18,
    neutralBorderSatLight: 16,
    neutralBorderSatDark: 26,
  },
  nord:        { recommendedTheme: "blue",    strategy: "rotate", lightAnchorHue: 218, darkAnchorHue: 220 },
  glass:       { recommendedTheme: "sky",     strategy: "rotate", lightAnchorHue: 212, darkAnchorHue: 220 },
  cyberpunk:   { recommendedTheme: "fuchsia", strategy: "rotate", lightAnchorHue: 290, darkAnchorHue: 276 },
  catppuccin:  { recommendedTheme: "violet",  strategy: "rotate", lightAnchorHue: 228, darkAnchorHue: 238 },
  neumorphism: { recommendedTheme: "blue",    strategy: "rotate", lightAnchorHue: 216, darkAnchorHue: 222 },
  matcha:      { recommendedTheme: "emerald", strategy: "rotate", lightAnchorHue: 92,  darkAnchorHue: 135 },
  blueprint:   { recommendedTheme: "sky",     strategy: "rotate", lightAnchorHue: 215, darkAnchorHue: 215 },
  sakura:      { recommendedTheme: "rose",    strategy: "rotate", lightAnchorHue: 344, darkAnchorHue: 316 },
  eink: {
    recommendedTheme: "slate",
    strategy: "tint-neutral",
    lightAnchorHue: 60,
    darkAnchorHue: 60,
    neutralSurfaceSatLight: 12,
    neutralSurfaceSatDark: 10,
    neutralBorderSatLight: 14,
    neutralBorderSatDark: 14,
  },
  solarized:   { recommendedTheme: "teal",    strategy: "rotate", lightAnchorHue: 44,  darkAnchorHue: 192 },
  terminal:    { recommendedTheme: "lime",    strategy: "rotate", lightAnchorHue: 48,  darkAnchorHue: 138 },
  brutalism:   { recommendedTheme: "amber",   strategy: "rotate", lightAnchorHue: 45,  darkAnchorHue: 48  },
  clay:        { recommendedTheme: "indigo",  strategy: "rotate", lightAnchorHue: 226, darkAnchorHue: 229 },
  journal:     { recommendedTheme: "teal",    strategy: "rotate", lightAnchorHue: 42,  darkAnchorHue: 44  },
  editorial:   { recommendedTheme: "rose",    strategy: "rotate", lightAnchorHue: 43,  darkAnchorHue: 60  },
  holo:        { recommendedTheme: "cyan",    strategy: "rotate", lightAnchorHue: 195, darkAnchorHue: 195 },
  pixel:       { recommendedTheme: "indigo",  strategy: "rotate", lightAnchorHue: 240, darkAnchorHue: 248 },
  mecha:       { recommendedTheme: "blue",    strategy: "rotate", lightAnchorHue: 218, darkAnchorHue: 222 },
  sunset:      { recommendedTheme: "orange",  strategy: "rotate", lightAnchorHue: 26,  darkAnchorHue: 288 },
  watercolor:  { recommendedTheme: "sky",     strategy: "rotate", lightAnchorHue: 255, darkAnchorHue: 251 },
  aurora:      { recommendedTheme: "mint",    strategy: "rotate", lightAnchorHue: 168, darkAnchorHue: 194 },
  artdeco:     { recommendedTheme: "gold",    strategy: "rotate", lightAnchorHue: 41,  darkAnchorHue: 40  },
  chalkboard:  { recommendedTheme: "mint",    strategy: "rotate", lightAnchorHue: 140, darkAnchorHue: 150 },
  terracotta:  { recommendedTheme: "coral",   strategy: "rotate", lightAnchorHue: 26,  darkAnchorHue: 17  },
  tape: {
    recommendedTheme: "orange",
    strategy: "unify",
    lightAnchorHue: 25,
    darkAnchorHue: 25,
    lightChassisHue: 40,
    darkChassisHue: 225,
    chassisBandMaxSatLight: 30,
    chassisBandMaxSatDark: 22,
    chassisMaxSatLight: 22,
    chassisMaxSatDark: 16,
  },
  stained:     { recommendedTheme: "ruby",    strategy: "rotate", lightAnchorHue: 254, darkAnchorHue: 254 },
  velvet: {
    recommendedTheme: "crimson",
    strategy: "unify",
    lightAnchorHue: 345,
    darkAnchorHue: 342,
    lightChassisHue: 30,
    chassisBandMaxSatLight: 62,
    chassisMaxSatLight: 26,
  },
  lavalamp:    { recommendedTheme: "violet",  strategy: "rotate", lightAnchorHue: 268, darkAnchorHue: 260 },
  monoprint: {
    recommendedTheme: "blue",
    strategy: "unify",
    lightAnchorHue: 220,
    darkAnchorHue: 222,
    lightChassisHue: 44,
    chassisBandMaxSatLight: 54,
    chassisMaxSatLight: 22,
  },
  manga: {
    recommendedTheme: "crimson",
    strategy: "unify",
    lightAnchorHue: 350,
    darkAnchorHue: 350,
    lightChassisHue: 40,
    darkChassisHue: 226,
    chassisBandMaxSatLight: 24,
    chassisBandMaxSatDark: 26,
    chassisMaxSatLight: 14,
    chassisMaxSatDark: 18,
  },
  tactical: {
    recommendedTheme: "amber",
    strategy: "unify",
    lightAnchorHue: 38,
    darkAnchorHue: 38,
    lightChassisHue: 212,
    darkChassisHue: 214,
    chassisBandMaxSatLight: 42,
    chassisBandMaxSatDark: 48,
    chassisMaxSatLight: 24,
    chassisMaxSatDark: 32,
  },
  washi: {
    recommendedTheme: "teal",
    strategy: "unify",
    lightAnchorHue: 110,
    darkAnchorHue: 108,
    lightChassisHue: 44,
    chassisBandMaxSatLight: 56,
    chassisMaxSatLight: 24,
  },
  engraved:    { recommendedTheme: "sky",     strategy: "rotate", lightAnchorHue: 214, darkAnchorHue: 220 },
  ruled: {
    recommendedTheme: "blue",
    strategy: "unify",
    lightAnchorHue: 218,
    darkAnchorHue: 222,
    lightChassisHue: 45,
    chassisBandMaxSatLight: 54,
    chassisMaxSatLight: 20,
  },
  vellum:      { recommendedTheme: "amber",   strategy: "rotate", lightAnchorHue: 34,  darkAnchorHue: 24  },
  kinetic:     { recommendedTheme: "cyan",    strategy: "rotate", lightAnchorHue: 194, darkAnchorHue: 204 },
  honeybee:    { recommendedTheme: "amber",   strategy: "rotate", lightAnchorHue: 44,  darkAnchorHue: 28  },
  milkshake:   { recommendedTheme: "rose",    strategy: "rotate", lightAnchorHue: 340, darkAnchorHue: 326 },
  citrus:      { recommendedTheme: "violet",  strategy: "rotate", lightAnchorHue: 78,  darkAnchorHue: 256 },
  filetabs: {
    recommendedTheme: "sky",
    strategy: "unify",
    lightAnchorHue: 204,
    darkAnchorHue: 220,
    lightChassisHue: 44,
    chassisBandMaxSatLight: 44,
    chassisMaxSatLight: 22,
  },
  reef:        { recommendedTheme: "coral",   strategy: "rotate", lightAnchorHue: 194, darkAnchorHue: 210 },
  arcade:      { recommendedTheme: "fuchsia", strategy: "rotate", lightAnchorHue: 226, darkAnchorHue: 230 },
  twotone:     { recommendedTheme: "violet",  strategy: "rotate", lightAnchorHue: 258, darkAnchorHue: 258 },
  jungle:      { recommendedTheme: "emerald", strategy: "rotate", lightAnchorHue: 150, darkAnchorHue: 160 },
  honeyglass:  { recommendedTheme: "amber",   strategy: "rotate", lightAnchorHue: 42,  darkAnchorHue: 30  },
};

/**
 * Curated tri-color stripe palettes for Visual Themes featuring 3-band top trim bars
 * (`mecha` Tri-Color Armor, `filetabs` Index Folder, and `tape` Analog Cassette).
 *
 * Instead of blindly rotating a fixed 3-color triad (which can produce clashing pairs),
 * each preset accent maps to a hand-tuned, theme-authentic Light & Dark trio where
 * Stripe 1 anchors the selected accent color and Stripes 2–3 provide deliberate contrast.
 * Each theme's native `recommendedTheme` remains bypassed so default palettes stay untouched.
 */
export const TRICOLOR_THEME_PRESETS: Record<TriColorThemeId, Record<PresetAccentTheme, TriColorSet>> = {
  mecha: {
    emerald:  { light: ["#1f9d90", "#2563eb", "#eab308"], dark: ["#2dd4bf", "#60a5fa", "#facc15"] },
    teal:     { light: ["#0f766e", "#0369a1", "#f59e0b"], dark: ["#14b8a6", "#38bdf8", "#fbbf24"] },
    cyan:     { light: ["#0891b2", "#2563eb", "#f97316"], dark: ["#22d3ee", "#60a5fa", "#fb923c"] },
    sky:      { light: ["#0284c7", "#4f46e5", "#f59e0b"], dark: ["#38bdf8", "#818cf8", "#fbbf24"] },
    blue:     { light: ["#2563eb", "#dc2626", "#eab308"], dark: ["#3b82f6", "#ef4444", "#facc15"] },
    indigo:   { light: ["#4f46e5", "#0284c7", "#ec4899"], dark: ["#818cf8", "#38bdf8", "#f472b6"] },
    violet:   { light: ["#7c3aed", "#10b981", "#f59e0b"], dark: ["#a78bfa", "#34d399", "#fbbf24"] },
    lavender: { light: ["#8b5cf6", "#38bdf8", "#f472b6"], dark: ["#c4b5fd", "#7dd3fc", "#f9a8d4"] },
    fuchsia:  { light: ["#c026d3", "#4f46e5", "#06b6d4"], dark: ["#e879f9", "#818cf8", "#22d3ee"] },
    rose:     { light: ["#e11d48", "#334155", "#eab308"], dark: ["#fb7185", "#94a3b8", "#facc15"] },
    ruby:     { light: ["#be123c", "#ea580c", "#eab308"], dark: ["#f43f5e", "#fb923c", "#facc15"] },
    crimson:  { light: ["#dc2626", "#1e293b", "#f59e0b"], dark: ["#f87171", "#64748b", "#fbbf24"] },
    coral:    { light: ["#e8563c", "#be123c", "#0284c7"], dark: ["#fb7156", "#fb7185", "#38bdf8"] },
    orange:   { light: ["#ea580c", "#334155", "#0d9488"], dark: ["#fb923c", "#94a3b8", "#2dd4bf"] },
    amber:    { light: ["#d97706", "#dc2626", "#1d4ed8"], dark: ["#fbbf24", "#f87171", "#60a5fa"] },
    gold:     { light: ["#ca8a04", "#991b1b", "#334155"], dark: ["#facc15", "#ef4444", "#94a3b8"] },
    lime:     { light: ["#65a30d", "#0f766e", "#f59e0b"], dark: ["#a3e635", "#2dd4bf", "#fbbf24"] },
    mint:     { light: ["#059669", "#0284c7", "#6366f1"], dark: ["#34d399", "#38bdf8", "#818cf8"] },
    slate:    { light: ["#475569", "#1e293b", "#dc2626"], dark: ["#94a3b8", "#e2e8f0", "#f87171"] },
  },
  filetabs: {
    emerald:  { light: ["#1f9d90", "#f59e0b", "#fb7185"], dark: ["#2dd4bf", "#fbbf24", "#fda4af"] },
    teal:     { light: ["#0d9488", "#ea580c", "#eab308"], dark: ["#2dd4bf", "#fb923c", "#facc15"] },
    cyan:     { light: ["#06b6d4", "#6366f1", "#f59e0b"], dark: ["#22d3ee", "#818cf8", "#fbbf24"] },
    sky:      { light: ["#0ea5e9", "#f59e0b", "#f97316"], dark: ["#38bdf8", "#fbbf24", "#fb923c"] },
    blue:     { light: ["#2563eb", "#14b8a6", "#f59e0b"], dark: ["#60a5fa", "#2dd4bf", "#fbbf24"] },
    indigo:   { light: ["#4f46e5", "#0ea5e9", "#f43f5e"], dark: ["#818cf8", "#38bdf8", "#fb7185"] },
    violet:   { light: ["#7c3aed", "#ec4899", "#f59e0b"], dark: ["#a78bfa", "#f472b6", "#fbbf24"] },
    lavender: { light: ["#8b5cf6", "#38bdf8", "#f472b6"], dark: ["#c4b5fd", "#7dd3fc", "#f9a8d4"] },
    fuchsia:  { light: ["#c026d3", "#8b5cf6", "#0ea5e9"], dark: ["#e879f9", "#a78bfa", "#38bdf8"] },
    rose:     { light: ["#e11d48", "#f59e0b", "#0d9488"], dark: ["#fb7185", "#fbbf24", "#2dd4bf"] },
    ruby:     { light: ["#be123c", "#d97706", "#0284c7"], dark: ["#f43f5e", "#fbbf24", "#38bdf8"] },
    crimson:  { light: ["#dc2626", "#f97316", "#eab308"], dark: ["#f87171", "#fb923c", "#facc15"] },
    coral:    { light: ["#e8563c", "#f59e0b", "#14b8a6"], dark: ["#fb7156", "#fbbf24", "#2dd4bf"] },
    orange:   { light: ["#ea580c", "#eab308", "#0ea5e9"], dark: ["#fb923c", "#facc15", "#38bdf8"] },
    amber:    { light: ["#d97706", "#ea580c", "#0d9488"], dark: ["#fbbf24", "#fb923c", "#2dd4bf"] },
    gold:     { light: ["#ca8a04", "#0284c7", "#e11d48"], dark: ["#facc15", "#38bdf8", "#fb7185"] },
    lime:     { light: ["#65a30d", "#0ea5e9", "#f59e0b"], dark: ["#a3e635", "#38bdf8", "#fbbf24"] },
    mint:     { light: ["#10b981", "#0ea5e9", "#f59e0b"], dark: ["#34d399", "#38bdf8", "#fbbf24"] },
    slate:    { light: ["#475569", "#94a3b8", "#d97706"], dark: ["#94a3b8", "#cbd5e1", "#fbbf24"] },
  },
  tape: {
    emerald:  { light: ["#1f9d90", "#f97316", "#eab308"], dark: ["#2dd4bf", "#fb923c", "#facc15"] },
    teal:     { light: ["#0d9488", "#ea580c", "#f59e0b"], dark: ["#2dd4bf", "#fb923c", "#fbbf24"] },
    cyan:     { light: ["#0891b2", "#ec4899", "#eab308"], dark: ["#22d3ee", "#f472b6", "#facc15"] },
    sky:      { light: ["#0284c7", "#f97316", "#eab308"], dark: ["#38bdf8", "#fb923c", "#facc15"] },
    blue:     { light: ["#2563eb", "#06b6d4", "#f97316"], dark: ["#60a5fa", "#22d3ee", "#fb923c"] },
    indigo:   { light: ["#4f46e5", "#14b8a6", "#f59e0b"], dark: ["#818cf8", "#2dd4bf", "#fbbf24"] },
    violet:   { light: ["#7c3aed", "#06b6d4", "#f43f5e"], dark: ["#a78bfa", "#22d3ee", "#fb7185"] },
    lavender: { light: ["#8b5cf6", "#2dd4bf", "#fbbf24"], dark: ["#c4b5fd", "#5eead4", "#fde047"] },
    fuchsia:  { light: ["#c026d3", "#0891b2", "#eab308"], dark: ["#e879f9", "#22d3ee", "#facc15"] },
    rose:     { light: ["#e11d48", "#0d9488", "#f59e0b"], dark: ["#fb7185", "#2dd4bf", "#fbbf24"] },
    ruby:     { light: ["#be123c", "#ea580c", "#eab308"], dark: ["#f43f5e", "#fb923c", "#facc15"] },
    crimson:  { light: ["#dc2626", "#f59e0b", "#14b8a6"], dark: ["#f87171", "#fbbf24", "#2dd4bf"] },
    coral:    { light: ["#e8563c", "#14b8a6", "#eab308"], dark: ["#fb7156", "#2dd4bf", "#facc15"] },
    orange:   { light: ["#f97316", "#14b8a6", "#eab308"], dark: ["#fb923c", "#2dd4bf", "#facc15"] },
    amber:    { light: ["#d97706", "#0d9488", "#dc2626"], dark: ["#fbbf24", "#2dd4bf", "#f87171"] },
    gold:     { light: ["#ca8a04", "#0284c7", "#ea580c"], dark: ["#facc15", "#38bdf8", "#fb923c"] },
    lime:     { light: ["#65a30d", "#0d9488", "#f59e0b"], dark: ["#a3e635", "#2dd4bf", "#fbbf24"] },
    mint:     { light: ["#10b981", "#f97316", "#eab308"], dark: ["#34d399", "#fb923c", "#facc15"] },
    slate:    { light: ["#475569", "#94a3b8", "#ea580c"], dark: ["#94a3b8", "#e2e8f0", "#fb923c"] },
  },
};

export function isTriColorTheme(styleId: AppearanceStyle): styleId is TriColorThemeId {
  return styleId === "mecha" || styleId === "filetabs" || styleId === "tape";
}

type ColorRole = "surface" | "border" | "text" | "accent";

const BARE_HSL_TRIPLET_RE = /^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/;
const COLOR_TOKEN_RE =
  /rgba?\(\s*\d+(?:\.\d+)?\s*[, ]\s*\d+(?:\.\d+)?\s*[, ]\s*\d+(?:\.\d+)?(?:\s*(?:,|\/)\s*[\d.]+%?)?\s*\)|hsla?\(\s*-?\d+(?:\.\d+)?(?:deg)?\s*[, ]\s*\d+(?:\.\d+)?%\s*[, ]\s*\d+(?:\.\d+)?%(?:\s*(?:,|\/)\s*[\d.]+%?)?\s*\)|#[0-9a-fA-F]{3,8}\b/gi;

function normalizeHue(h: number): number {
  return ((h % 360) + 360) % 360;
}

function signedHueDiff(from: number, to: number): number {
  let diff = ((to - from) % 360 + 540) % 360 - 180;
  if (diff === -180) diff = 180;
  return diff;
}

function hueDistance(a: number, b: number): number {
  return Math.abs(signedHueDiff(a, b));
}

function formatNum(n: number, decimals = 1): string {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(n * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatHslTriplet(c: HslColor): string {
  return `${Math.round(normalizeHue(c.h))} ${formatNum(clampNumber(c.s, 0, 100), 1)}% ${formatNum(clampNumber(c.l, 0, 100), 1)}%`;
}

function parseBareHslTriplet(value: string): HslColor | null {
  const m = value.trim().match(BARE_HSL_TRIPLET_RE);
  if (!m) return null;
  return {
    h: normalizeHue(parseFloat(m[1])),
    s: clampNumber(parseFloat(m[2]), 0, 100),
    l: clampNumber(parseFloat(m[3]), 0, 100),
  };
}

function getHslLuminance(c: HslColor): number {
  const { r, g, b } = hslToRgb(c.h, c.s, c.l);
  return getRelativeLuminance([r, g, b]);
}

function getColorRoleForProp(prop: string): ColorRole {
  if (prop.includes("foreground") || prop === "color" || prop === "--canvas-group-badge-fg") {
    return "text";
  }
  if (prop.includes("border") || prop === "--input" || prop === "--cm-indent-guide" || prop.includes("outline")) {
    return "border";
  }
  if (
    prop.includes("dot") ||
    prop.includes("line") ||
    prop.includes("marquee") ||
    prop.includes("badge-bg") ||
    prop.includes("selection") ||
    prop.includes("shadow")
  ) {
    return "accent";
  }
  return "surface";
}

/**
 * Resolves the target accent HSL for either a built-in preset or custom hex color.
 */
export function resolveAccentHsl(
  theme: AppTheme,
  customAccentColor: string | undefined,
  mode: "light" | "dark"
): HslColor {
  if (theme !== "custom") {
    const preset = PRESET_ACCENT_HSL[theme];
    if (preset) return preset[mode];
    return PRESET_ACCENT_HSL.emerald[mode];
  }
  const rgb = hexToRgb(customAccentColor || "#26A295") ?? { r: 38, g: 162, b: 149 };
  return rgbToHsl(rgb.r, rgb.g, rgb.b, 174);
}

/**
 * Returns true when `theme` is the visual theme's native primary/default accent color.
 * In this case, zero overrides are generated so the theme's colors remain 100% unchanged.
 */
export function isVisualThemeDefaultAccent(
  appearanceStyle: AppearanceStyle,
  theme: AppTheme
): boolean {
  if (theme === "custom") return false;
  const profile = VISUAL_THEME_HARMONY_PROFILES[appearanceStyle] ?? VISUAL_THEME_HARMONY_PROFILES.default;
  return theme === profile.recommendedTheme;
}

function computeChromaScale(targetAccent: HslColor): number {
  if (targetAccent.s <= 4) return 0;
  if (targetAccent.s >= 45) return 1;
  return clampNumber(targetAccent.s / 45, 0, 1);
}

/**
 * Transforms an individual HSL color so it harmonizes with `targetAccent` according to the
 * visual theme's profile while preserving pure white, pure black, and lightness structure.
 */
export function transformThemeHsl(
  source: HslColor,
  mode: "light" | "dark",
  profile: VisualThemeHarmonyProfile,
  targetAccent: HslColor,
  role: ColorRole
): HslColor {
  const { h, s, l } = source;

  // Never tint pure white or pure black (preserves OLED black, crisp white paper, drop shadows & specular rims)
  if (l <= 0.5 || l >= 99.5) {
    return { h: 0, s: 0, l };
  }

  const chromaScale = computeChromaScale(targetAccent);
  const anchorHue = mode === "dark" ? profile.darkAnchorHue : profile.lightAnchorHue;

  if (profile.strategy === "tint-neutral") {
    if (s > 2) {
      const deltaHue = signedHueDiff(anchorHue, targetAccent.h);
      return {
        h: normalizeHue(h + deltaHue),
        s: clampNumber(s * chromaScale, 0, 100),
        l,
      };
    }

    // Neutral gray surface/border/text inside midnight or eink
    if (role === "text" && (l <= 8 || l >= 96)) {
      return {
        h: normalizeHue(targetAccent.h),
        s: clampNumber(6 * chromaScale, 0, 100),
        l,
      };
    }

    const baseSat =
      role === "border" || role === "accent"
        ? mode === "dark"
          ? profile.neutralBorderSatDark ?? 22
          : profile.neutralBorderSatLight ?? 16
        : mode === "dark"
        ? profile.neutralSurfaceSatDark ?? 14
        : profile.neutralSurfaceSatLight ?? 10;

    return {
      h: normalizeHue(targetAccent.h),
      s: clampNumber(baseSat * chromaScale, 0, 100),
      l,
    };
  }

  // For rotate & unify strategies, pure achromatic grays (S <= 1%) stay neutral (e.g. brutalism #111 ink)
  if (s <= 1) {
    return { h: 0, s: 0, l };
  }

  if (profile.strategy === "unify") {
    const chassisHue = mode === "dark" ? profile.darkChassisHue : profile.lightChassisHue;
    const chassisBandMaxSat =
      mode === "dark"
        ? profile.chassisBandMaxSatDark ?? 40
        : profile.chassisBandMaxSatLight ?? 45;
    const chassisMaxSat =
      mode === "dark"
        ? profile.chassisMaxSatDark ?? 26
        : profile.chassisMaxSatLight ?? 24;

    if (
      typeof chassisHue === "number" &&
      hueDistance(h, chassisHue) <= 34 &&
      hueDistance(h, anchorHue) > 34 &&
      s <= chassisBandMaxSat
    ) {
      const microOffset = signedHueDiff(chassisHue, h) * 0.4;
      return {
        h: normalizeHue(targetAccent.h + microOffset),
        s: clampNumber(Math.min(s, chassisMaxSat) * chromaScale, 0, 100),
        l,
      };
    }
  }

  // Standard harmony-preserving hue rotation
  const deltaHue = signedHueDiff(anchorHue, targetAccent.h);
  return {
    h: normalizeHue(h + deltaHue),
    s: clampNumber(s * chromaScale, 0, 100),
    l,
  };
}

function parseColorTokenToHsl(token: string): { hsl: HslColor; alpha: string | null; format: "hex" | "rgb" | "hsl" } | null {
  const trimmed = token.trim();
  if (trimmed.startsWith("#")) {
    const raw = trimmed.slice(1).toLowerCase();
    const rgb = hexToRgb(trimmed);
    if (!rgb) return null;
    let alpha: string | null = null;
    if (raw.length === 4) {
      const a = parseInt(raw[3] + raw[3], 16) / 255;
      if (a < 1) alpha = formatNum(a, 3);
    } else if (raw.length === 8) {
      const a = parseInt(raw.slice(6, 8), 16) / 255;
      if (a < 1) alpha = formatNum(a, 3);
    }
    return { hsl: rgbToHsl(rgb.r, rgb.g, rgb.b), alpha, format: "hex" };
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = parseFloat(rgbMatch[1]);
    const g = parseFloat(rgbMatch[2]);
    const b = parseFloat(rgbMatch[3]);
    const alpha = rgbMatch[4] ? rgbMatch[4].trim() : null;
    return { hsl: rgbToHsl(r, g, b), alpha, format: "rgb" };
  }

  const hslMatch = trimmed.match(
    /^hsla?\(\s*(-?\d+(?:\.\d+)?)(?:deg)?\s*[, ]\s*(\d+(?:\.\d+)?)%\s*[, ]\s*(\d+(?:\.\d+)?)%(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/i
  );
  if (hslMatch) {
    const alpha = hslMatch[4] ? hslMatch[4].trim() : null;
    return {
      hsl: {
        h: normalizeHue(parseFloat(hslMatch[1])),
        s: clampNumber(parseFloat(hslMatch[2]), 0, 100),
        l: clampNumber(parseFloat(hslMatch[3]), 0, 100),
      },
      alpha,
      format: "hsl",
    };
  }

  return null;
}

function formatHslToken(hsl: HslColor, alpha: string | null, format: "hex" | "rgb" | "hsl"): string {
  if (format === "hsl") {
    const h = Math.round(normalizeHue(hsl.h));
    const s = formatNum(clampNumber(hsl.s, 0, 100), 1);
    const l = formatNum(clampNumber(hsl.l, 0, 100), 1);
    return alpha ? `hsl(${h} ${s}% ${l}% / ${alpha})` : `hsl(${h} ${s}% ${l}%)`;
  }

  const { r, g, b } = hslToRgb(hsl.h, hsl.s, hsl.l);
  if (format === "rgb" || alpha) {
    return alpha ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
  }
  return rgbToHex(r, g, b);
}

function transformCssValueColors(
  prop: string,
  value: string,
  mode: "light" | "dark",
  profile: VisualThemeHarmonyProfile,
  targetAccent: HslColor
): string {
  const role = getColorRoleForProp(prop);

  // Bare HSL triplet used by Tailwind CSS custom properties (`--background`, `--border`, etc.)
  const bare = parseBareHslTriplet(value);
  if (bare) {
    const next = transformThemeHsl(bare, mode, profile, targetAccent, role);
    return formatHslTriplet(next);
  }

  // Inline hex / rgb / rgba / hsl / hsla tokens inside gradients, borders, shadows, etc.
  return value.replace(COLOR_TOKEN_RE, (token) => {
    const parsed = parseColorTokenToHsl(token);
    if (!parsed) return token;
    const next = transformThemeHsl(parsed.hsl, mode, profile, targetAccent, role);
    return formatHslToken(next, parsed.alpha, parsed.format);
  });
}

/**
 * Nudges a foreground color's lightness to guarantee WCAG readability against `bg`
 * without altering hue or saturation unnecessarily.
 */
function ensureContrastAgainstBg(
  fg: HslColor,
  bg: HslColor,
  minContrast: number,
  allowPolarityFlip = false
): HslColor {
  const bgLum = getHslLuminance(bg);
  let current = { ...fg };
  if (getContrastRatio(getHslLuminance(current), bgLum) >= minContrast) {
    return current;
  }

  // Exact WCAG contrast midpoint between pure white (lum=1) and pure black (lum=0) is ~0.1791
  const preferDarker = bgLum >= 0.179;
  const step = preferDarker ? -2 : 2;
  for (let i = 0; i < 52; i++) {
    const nextL = clampNumber(current.l + step, 2, 100);
    if (nextL === current.l) break;
    current = { ...current, l: nextL };
    if (getContrastRatio(getHslLuminance(current), bgLum) >= minContrast) {
      return current;
    }
  }

  if (allowPolarityFlip) {
    const darkCandidate: HslColor = { h: fg.h, s: Math.min(fg.s, 20), l: 4 };
    const whiteRatio = getContrastRatio(1, bgLum);
    const darkRatio = getContrastRatio(getHslLuminance(darkCandidate), bgLum);
    return whiteRatio >= darkRatio ? { h: 0, s: 0, l: 100 } : darkCandidate;
  }

  return current;
}

const ROOT_CONTRAST_PAIRS: ReadonlyArray<{ fgProp: string; bgProp: string; floor: number }> = [
  { fgProp: "--foreground", bgProp: "--background", floor: 7.0 },
  { fgProp: "--card-foreground", bgProp: "--card", floor: 7.0 },
  { fgProp: "--popover-foreground", bgProp: "--popover", floor: 7.0 },
  { fgProp: "--secondary-foreground", bgProp: "--secondary", floor: 5.5 },
  { fgProp: "--sidebar-foreground", bgProp: "--sidebar-background", floor: 7.0 },
  { fgProp: "--sidebar-accent-foreground", bgProp: "--sidebar-accent", floor: 5.0 },
  { fgProp: "--muted-foreground", bgProp: "--muted", floor: 4.5 },
];

function applyRootBlockContrastSafety(
  originalDecls: ExtractedCssDecl[],
  transformedDecls: ExtractedCssDecl[]
): ExtractedCssDecl[] {
  const origByProp = new Map<string, string>();
  for (const d of originalDecls) origByProp.set(d.prop, d.value);

  const nextByProp = new Map<string, ExtractedCssDecl>();
  for (const d of transformedDecls) nextByProp.set(d.prop, { ...d });

  for (const { fgProp, bgProp, floor } of ROOT_CONTRAST_PAIRS) {
    const fgDecl = nextByProp.get(fgProp);
    const bgDecl = nextByProp.get(bgProp) ?? nextByProp.get("--background");
    if (!fgDecl || !bgDecl) continue;

    const origFg = parseBareHslTriplet(origByProp.get(fgProp) ?? "");
    const origBg = parseBareHslTriplet(origByProp.get(bgProp) ?? origByProp.get("--background") ?? "");
    const nextFg = parseBareHslTriplet(fgDecl.value);
    const nextBg = parseBareHslTriplet(bgDecl.value);
    if (!nextFg || !nextBg) continue;

    const origRatio =
      origFg && origBg ? getContrastRatio(getHslLuminance(origFg), getHslLuminance(origBg)) : floor;
    const targetRatio = Math.min(origRatio, floor);
    const safeFg = ensureContrastAgainstBg(nextFg, nextBg, targetRatio, false);
    fgDecl.value = formatHslTriplet(safeFg);
  }

  // Also protect canvas group badge legibility (`--canvas-group-badge-fg` on `--canvas-group-badge-bg`)
  const badgeBgDecl = nextByProp.get("--canvas-group-badge-bg");
  const badgeFgDecl = nextByProp.get("--canvas-group-badge-fg");
  if (badgeBgDecl && badgeFgDecl) {
    const parsedBg = parseColorTokenToHsl(badgeBgDecl.value);
    const parsedFg = parseColorTokenToHsl(badgeFgDecl.value);
    if (parsedBg && parsedFg) {
      const safeFg = ensureContrastAgainstBg(parsedFg.hsl, parsedBg.hsl, 4.5, true);
      badgeFgDecl.value = formatHslToken(safeFg, parsedFg.alpha, parsedFg.format);
    }
  }

  return transformedDecls.map((d) => nextByProp.get(d.prop) ?? d);
}

function applySelectionContrastSafety(transformedDecls: ExtractedCssDecl[]): ExtractedCssDecl[] {
  const bgDecl = transformedDecls.find((d) => d.prop === "background" || d.prop === "background-color");
  const colorDecl = transformedDecls.find((d) => d.prop === "color");
  if (!bgDecl || !colorDecl) return transformedDecls;

  const parsedBg = parseColorTokenToHsl(bgDecl.value);
  const parsedFg = parseColorTokenToHsl(colorDecl.value);
  if (!parsedBg || !parsedFg) return transformedDecls;

  const safeFg = ensureContrastAgainstBg(parsedFg.hsl, parsedBg.hsl, 4.5, true);
  return transformedDecls.map((d) =>
    d.prop === "color"
      ? { ...d, value: formatHslToken(safeFg, parsedFg.alpha, parsedFg.format) }
      : d
  );
}

const TRICOLOR_STRIPE_GRADIENT_RE =
  /linear-gradient\(\s*90deg\s*,\s*([^,]+?)\s+0%\s*,\s*([^,]+?)\s+(\d+(?:\.\d+)?%)\s*,\s*([^,]+?)\s+(\d+(?:\.\d+)?%)\s*,\s*([^,]+?)\s+(\d+(?:\.\d+)?%)\s*,\s*([^,]+?)\s+(\d+(?:\.\d+)?%)\s*,\s*([^,]+?)\s+100%\s*\)/i;

function hslHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(normalizeHue(h), clampNumber(s, 0, 100), clampNumber(l, 0, 100));
  return rgbToHex(r, g, b);
}

/**
 * Generates a curated, theme-authentic tri-color `[s1, s2, s3]` stripe palette
 * for arbitrary `"custom"` hex accents so custom colors stay as cohesive as presets.
 */
function deriveCustomTriColorSet(
  styleId: TriColorThemeId,
  customAccentColor: string | undefined,
  mode: "light" | "dark"
): readonly [string, string, string] {
  const accentHsl = resolveAccentHsl("custom", customAccentColor, mode);
  const isDark = mode === "dark";

  // Low-saturation / grayscale custom picks -> sleek stealth metallic + optic trio
  if (accentHsl.s <= 14) {
    return TRICOLOR_THEME_PRESETS[styleId].slate[mode];
  }

  const h = normalizeHue(accentHsl.h);
  // Anchor Stripe 1 directly to the custom accent hue with crisp contrast-tuned saturation & lightness
  const s1 = hslHex(
    h,
    clampNumber(accentHsl.s, isDark ? 58 : 54, isDark ? 92 : 88),
    isDark ? clampNumber(Math.max(accentHsl.l, 58), 58, 72) : clampNumber(accentHsl.l, 38, 52)
  );

  if (styleId === "mecha") {
    if (h >= 330 || h < 20) {
      return isDark ? [s1, "#94a3b8", "#facc15"] : [s1, "#334155", "#eab308"];
    }
    if (h < 34) {
      return isDark ? [s1, "#94a3b8", "#2dd4bf"] : [s1, "#334155", "#0d9488"];
    }
    if (h < 65) {
      return isDark ? [s1, "#f87171", "#60a5fa"] : [s1, "#dc2626", "#1d4ed8"];
    }
    if (h < 165) {
      return isDark ? [s1, "#38bdf8", "#fbbf24"] : [s1, "#0284c7", "#f59e0b"];
    }
    if (h < 190) {
      return isDark ? [s1, "#60a5fa", "#fbbf24"] : [s1, "#2563eb", "#f59e0b"];
    }
    if (h < 205) {
      return isDark ? [s1, "#818cf8", "#fbbf24"] : [s1, "#4f46e5", "#f59e0b"];
    }
    if (h < 245) {
      return isDark ? [s1, "#ef4444", "#facc15"] : [s1, "#dc2626", "#eab308"];
    }
    if (h < 280) {
      return isDark ? [s1, "#34d399", "#fbbf24"] : [s1, "#10b981", "#f59e0b"];
    }
    return isDark ? [s1, "#818cf8", "#22d3ee"] : [s1, "#4f46e5", "#06b6d4"];
  }

  if (styleId === "filetabs") {
    if (h >= 330 || h < 20) {
      return isDark ? [s1, "#fbbf24", "#2dd4bf"] : [s1, "#f59e0b", "#0d9488"];
    }
    if (h < 65) {
      return isDark ? [s1, "#38bdf8", "#fb7185"] : [s1, "#0284c7", "#e11d48"];
    }
    if (h < 165) {
      return isDark ? [s1, "#38bdf8", "#fbbf24"] : [s1, "#0ea5e9", "#f59e0b"];
    }
    if (h < 235) {
      return isDark ? [s1, "#fbbf24", "#fb923c"] : [s1, "#f59e0b", "#f97316"];
    }
    if (h < 305) {
      return isDark ? [s1, "#38bdf8", "#f472b6"] : [s1, "#0ea5e9", "#ec4899"];
    }
    return isDark ? [s1, "#38bdf8", "#fbbf24"] : [s1, "#0ea5e9", "#f59e0b"];
  }

  // `tape` — 80s retro Hi-Fi VU meter / cassette J-card stripes
  if (h >= 330 || h < 20) {
    return isDark ? [s1, "#2dd4bf", "#facc15"] : [s1, "#0d9488", "#eab308"];
  }
  if (h < 35) {
    return isDark ? [s1, "#2dd4bf", "#facc15"] : [s1, "#14b8a6", "#eab308"];
  }
  if (h < 65) {
    return isDark ? [s1, "#2dd4bf", "#f87171"] : [s1, "#14b8a6", "#dc2626"];
  }
  if (h < 235) {
    return isDark ? [s1, "#fb923c", "#facc15"] : [s1, "#f97316", "#eab308"];
  }
  return isDark ? [s1, "#22d3ee", "#fbbf24"] : [s1, "#0891b2", "#f59e0b"];
}

/**
 * Resolves the curated `[stripe1, stripe2, stripe3]` colors for tri-color Visual Themes
 * (`mecha`, `filetabs`, `tape`) across all 19 preset accents and arbitrary custom hex colors.
 */
export function resolveTriColorSet(
  styleId: TriColorThemeId,
  theme: AppTheme,
  customAccentColor: string | undefined,
  mode: "light" | "dark"
): readonly [string, string, string] {
  if (theme !== "custom") {
    const preset = TRICOLOR_THEME_PRESETS[styleId][theme];
    if (preset) return preset[mode];
    return TRICOLOR_THEME_PRESETS[styleId].emerald[mode];
  }
  return deriveCustomTriColorSet(styleId, customAccentColor, mode);
}

function applyHexToColorValue(originalValue: string, hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return originalValue;
  const parsed = parseColorTokenToHsl(originalValue);
  if (!parsed) return hex;
  if (parsed.alpha !== null) {
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${parsed.alpha})`;
  }
  return hex;
}

function applyTriColorDeclOverride(
  styleId: TriColorThemeId,
  rule: ExtractedThemeColorRule,
  origDecl: ExtractedCssDecl,
  transformedValue: string,
  triColors: readonly [string, string, string]
): string {
  const [s1, s2, s3] = triColors;

  // 1. Replace the 3-band horizontal stripe layer while keeping Layer 1 card fill harmonized
  if (origDecl.prop === "background-image" && TRICOLOR_STRIPE_GRADIENT_RE.test(transformedValue)) {
    return transformedValue.replace(
      TRICOLOR_STRIPE_GRADIENT_RE,
      (_m, _c1a, _c1b, p1, _c2a, p2, _c2b, p3, _c3a, p4) =>
        `linear-gradient(90deg, ${s1} 0%, ${s1} ${p1}, ${s2} ${p2}, ${s2} ${p3}, ${s3} ${p4}, ${s3} 100%)`
    );
  }

  // 2. Mecha sidebar right armor trim aligns directly with Stripe 1
  if (
    styleId === "mecha" &&
    origDecl.prop === "border-right" &&
    rule.selector.includes('[data-sidebar="sidebar"]')
  ) {
    return transformedValue.replace(COLOR_TOKEN_RE, s1);
  }

  // 3. Root canvas & CodeMirror accent tokens match the curated `[s1, s2]` pair
  if (rule.isRootTokenBlock) {
    if (styleId === "mecha") {
      if (
        origDecl.prop === "--canvas-dot-color" ||
        origDecl.prop === "--canvas-group-border" ||
        origDecl.prop === "--canvas-group-badge-bg" ||
        origDecl.prop === "--cm-active-line-bg" ||
        (origDecl.prop === "--cm-indent-guide" && rule.mode === "light")
      ) {
        return applyHexToColorValue(origDecl.value, s1);
      }
      if (origDecl.prop === "--canvas-line-color") {
        return applyHexToColorValue(origDecl.value, s2);
      }
    } else if (styleId === "filetabs") {
      if (
        origDecl.prop === "--canvas-dot-color" ||
        origDecl.prop === "--canvas-group-border" ||
        origDecl.prop === "--canvas-group-badge-bg" ||
        origDecl.prop === "--cm-active-line-bg" ||
        (origDecl.prop === "--cm-indent-guide" && rule.mode === "light")
      ) {
        return applyHexToColorValue(origDecl.value, s1);
      }
      if (
        origDecl.prop === "--canvas-line-color" ||
        (origDecl.prop === "--cm-indent-guide" && rule.mode === "dark")
      ) {
        return applyHexToColorValue(origDecl.value, s2);
      }
    } else if (styleId === "tape") {
      if (
        origDecl.prop === "--cm-active-line-bg" ||
        (origDecl.prop === "--canvas-line-color" && rule.mode === "light") ||
        (origDecl.prop === "--canvas-dot-color" && rule.mode === "dark") ||
        (origDecl.prop === "--canvas-group-badge-bg" && rule.mode === "dark")
      ) {
        return applyHexToColorValue(origDecl.value, s1);
      }
      if (origDecl.prop === "--canvas-line-color" && rule.mode === "dark") {
        return applyHexToColorValue(origDecl.value, s2);
      }
    }
  }

  return transformedValue;
}

function transformRule(
  styleId: AppearanceStyle,
  rule: ExtractedThemeColorRule,
  profile: VisualThemeHarmonyProfile,
  targetAccent: HslColor,
  triColors?: readonly [string, string, string]
): string {
  let transformedDecls = rule.decls.map((decl) => {
    let value = transformCssValueColors(decl.prop, decl.value, rule.mode, profile, targetAccent);
    if (triColors && isTriColorTheme(styleId)) {
      value = applyTriColorDeclOverride(styleId, rule, decl, value, triColors);
    }
    return { ...decl, value };
  });

  if (rule.isRootTokenBlock) {
    transformedDecls = applyRootBlockContrastSafety(rule.decls, transformedDecls);
  } else if (rule.selector.includes("::selection")) {
    transformedDecls = applySelectionContrastSafety(transformedDecls);
  }

  const body = transformedDecls
    .map((d) => `${d.prop}: ${d.value}${d.important ? " !important" : ""};`)
    .join(" ");
  return `${rule.selector} { ${body} }`;
}

const cssCache = new Map<string, string>();
const MAX_CSS_CACHE_ENTRIES = 64;

/**
 * Generates the harmonized CSS rules for a Visual Theme + Accent Color pair.
 * Returns `""` when the accent color is the visual theme's native `recommendedTheme`
 * so default theme palettes remain 100% untouched.
 */
export function buildVisualThemeHarmonyCss(
  appearanceStyle: AppearanceStyle,
  theme: AppTheme,
  customAccentColor?: string
): string {
  const styleId: AppearanceStyle =
    appearanceStyle && appearanceStyle in VISUAL_THEME_HARMONY_PROFILES
      ? appearanceStyle
      : "default";

  if (isVisualThemeDefaultAccent(styleId, theme)) {
    return "";
  }

  const normalizedCustom =
    theme === "custom"
      ? (() => {
          const rgb = hexToRgb(customAccentColor || "#26A295");
          return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : "#26a295";
        })()
      : "";

  const cacheKey = `${styleId}|${theme}|${normalizedCustom}`;
  const cached = cssCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const profile = VISUAL_THEME_HARMONY_PROFILES[styleId];
  const rules = THEME_COLOR_RULES[styleId];
  if (!rules || rules.length === 0) {
    return "";
  }

  const lightAccent = resolveAccentHsl(theme, normalizedCustom || undefined, "light");
  const darkAccent = resolveAccentHsl(theme, normalizedCustom || undefined, "dark");
  const lightTriColors = isTriColorTheme(styleId)
    ? resolveTriColorSet(styleId, theme, normalizedCustom || undefined, "light")
    : undefined;
  const darkTriColors = isTriColorTheme(styleId)
    ? resolveTriColorSet(styleId, theme, normalizedCustom || undefined, "dark")
    : undefined;

  const output = rules
    .map((rule) =>
      transformRule(
        styleId,
        rule,
        profile,
        rule.mode === "dark" ? darkAccent : lightAccent,
        rule.mode === "dark" ? darkTriColors : lightTriColors
      )
    )
    .join("\n");

  if (cssCache.size >= MAX_CSS_CACHE_ENTRIES) {
    const oldestKey = cssCache.keys().next().value;
    if (oldestKey !== undefined) cssCache.delete(oldestKey);
  }
  cssCache.set(cacheKey, output);
  return output;
}

/**
 * Applies (or clears) the harmonized visual-theme CSS rules in `document.head`.
 *
 * - Default accent (`theme === recommendedTheme`): removes/empties the harmony `<style>`
 *   element so `src/index.css` renders 100% unmodified.
 * - Any other preset or custom accent: injects harmonized rules at the end of `<head>` so
 *   both CSS tokens and theme-specific gradients/glass/borders/shadows align smoothly.
 */
export function applyVisualThemeAccentHarmony(
  appearanceStyle: AppearanceStyle,
  theme: AppTheme,
  customAccentColor?: string
): void {
  if (typeof document === "undefined") return;

  const css = buildVisualThemeHarmonyCss(appearanceStyle, theme, customAccentColor);
  if (!css) {
    applyHarmonyCssToDom("", "");
    return;
  }

  const harmonyAttr = theme === "custom" ? `custom:${customAccentColor || "#26A295"}` : theme;
  applyHarmonyCssToDom(css, harmonyAttr);
}

/**
 * Resolves the effective surface/background tone for a Visual Theme independently from Accent Color:
 * - Neutral themes (`default`, `midnight`, `eink`): always `{ toneTheme: null }`.
 * - `"default"`: returns `{ toneTheme: null }` so the Visual Theme keeps its original
 *   background & surface palette regardless of which Accent Color is selected.
 * - `"match-accent"` (or omitted): follows the active Accent Color (including custom hex accents,
 *   still bypassed when it matches the theme's native default).
 * - Any explicit preset sub-tone: applies that sub-tone independently of Accent Color
 *   (still bypassed when the explicit preset equals the theme's native `recommendedTheme`).
 */
export function resolveVisualThemeToneTarget(
  appearanceStyle: AppearanceStyle,
  appearanceStyleTone: AppearanceStyleTone | undefined,
  accentTheme: AppTheme,
  customAccentColor?: string
): ResolvedThemeToneTarget {
  const styleId: AppearanceStyle =
    appearanceStyle && appearanceStyle in VISUAL_THEME_HARMONY_PROFILES
      ? appearanceStyle
      : "default";

  if (!supportsVisualThemeTone(styleId)) {
    return { toneTheme: null };
  }

  const resolvedToneMode = appearanceStyleTone ?? "match-accent";

  if (resolvedToneMode === "default") {
    return { toneTheme: null };
  }

  if (resolvedToneMode === "match-accent") {
    if (isVisualThemeDefaultAccent(styleId, accentTheme)) {
      return { toneTheme: null };
    }
    return {
      toneTheme: accentTheme,
      customHex: accentTheme === "custom" ? customAccentColor : undefined,
    };
  }

  if (isVisualThemeDefaultAccent(styleId, resolvedToneMode)) {
    return { toneTheme: null };
  }

  return { toneTheme: resolvedToneMode };
}

export interface ResolvedThemeToneTarget {
  /** `null` keeps the Visual Theme's original CSS 100% untouched (zero harmony rules emitted). */
  toneTheme: AppTheme | null;
  customHex?: string;
}

const PREVIEW_STYLE_COLOR_PROP_MAP: Record<string, string> = {
  background: "background",
  backgroundColor: "background-color",
  backgroundImage: "background-image",
  color: "color",
  border: "border",
  borderColor: "border-color",
  borderTop: "border-top",
  borderRight: "border-right",
  borderBottom: "border-bottom",
  borderLeft: "border-left",
  borderTopColor: "border-top-color",
  borderRightColor: "border-right-color",
  borderBottomColor: "border-bottom-color",
  borderLeftColor: "border-left-color",
  boxShadow: "box-shadow",
  outline: "outline",
  outlineColor: "outline-color",
};

/**
 * Harmonizes a CSS color, gradient, border, or shadow value inside a Visual Theme
 * mini mockup preview using the exact same per-theme profile as `buildVisualThemeToneHarmonyCss`.
 *
 * Returns `value` unmodified when `toneTarget.toneTheme === null` (theme default or neutral theme).
 */
export function harmonizeVisualThemePreviewValue(
  appearanceStyle: AppearanceStyle,
  prop: string,
  value: string,
  mode: "light" | "dark",
  toneTarget: ResolvedThemeToneTarget
): string {
  if (!toneTarget.toneTheme || !value) return value;
  const profile =
    VISUAL_THEME_HARMONY_PROFILES[appearanceStyle] ?? VISUAL_THEME_HARMONY_PROFILES.default;
  const targetAccent = resolveAccentHsl(toneTarget.toneTheme, toneTarget.customHex, mode);
  return transformCssValueColors(prop, value, mode, profile, targetAccent);
}

/**
 * Harmonizes every color-bearing CSS property on a Visual Theme mini preview inline style object
 * while leaving non-color properties (`borderRadius`, `clipPath`, `backdropFilter`, `backgroundSize`, etc.) intact.
 */
export function harmonizeVisualThemePreviewStyle<T extends object>(
  appearanceStyle: AppearanceStyle,
  styleObj: T,
  mode: "light" | "dark",
  toneTarget: ResolvedThemeToneTarget
): T {
  if (!toneTarget.toneTheme) return styleObj;
  const profile =
    VISUAL_THEME_HARMONY_PROFILES[appearanceStyle] ?? VISUAL_THEME_HARMONY_PROFILES.default;
  const targetAccent = resolveAccentHsl(toneTarget.toneTheme, toneTarget.customHex, mode);
  let changed = false;
  const next: Record<string, unknown> = { ...(styleObj as Record<string, unknown>) };
  for (const [key, rawVal] of Object.entries(next)) {
    const cssProp = PREVIEW_STYLE_COLOR_PROP_MAP[key];
    if (!cssProp || typeof rawVal !== "string" || !rawVal) continue;
    const transformed = transformCssValueColors(cssProp, rawVal, mode, profile, targetAccent);
    if (transformed !== rawVal) {
      next[key] = transformed;
      changed = true;
    }
  }
  return changed ? (next as T) : styleObj;
}

/**
 * Generates harmonized CSS for the Visual Theme's chosen sub-tone (`appearanceStyleTone`),
 * returning `""` when `"default"` or when the resolved tone matches the theme's native palette.
 */
export function buildVisualThemeToneHarmonyCss(
  appearanceStyle: AppearanceStyle,
  appearanceStyleTone: AppearanceStyleTone | undefined,
  accentTheme: AppTheme,
  customAccentColor?: string
): string {
  const resolved = resolveVisualThemeToneTarget(
    appearanceStyle,
    appearanceStyleTone,
    accentTheme,
    customAccentColor
  );
  if (!resolved.toneTheme) {
    return "";
  }
  return buildVisualThemeHarmonyCss(appearanceStyle, resolved.toneTheme, resolved.customHex);
}

/**
 * Applies (or clears) the Visual Theme's sub-tone CSS in `document.head` independently from Accent Color.
 */
export function applyVisualThemeToneHarmony(
  appearanceStyle: AppearanceStyle,
  appearanceStyleTone: AppearanceStyleTone | undefined,
  accentTheme: AppTheme,
  customAccentColor?: string
): void {
  if (typeof document === "undefined") return;
  const resolved = resolveVisualThemeToneTarget(
    appearanceStyle,
    appearanceStyleTone,
    accentTheme,
    customAccentColor
  );
  if (!resolved.toneTheme) {
    clearVisualThemeAccentHarmony();
    return;
  }
  const css = buildVisualThemeHarmonyCss(appearanceStyle, resolved.toneTheme, resolved.customHex);
  if (!css) {
    clearVisualThemeAccentHarmony();
    return;
  }
  const harmonyAttr =
    resolved.toneTheme === "custom"
      ? `custom:${resolved.customHex || "#26A295"}`
      : resolved.toneTheme;
  applyHarmonyCssToDom(css, harmonyAttr);
  saveCachedVisualThemeHarmony({
    key: buildVisualThemeHarmonyCacheKey(
      appearanceStyle,
      appearanceStyleTone,
      accentTheme,
      customAccentColor
    ),
    harmonyAttr,
    css,
  });
}

registerVisualThemeToneHarmony(applyVisualThemeToneHarmony);
