import { safeSetLocalStorageItem } from "@/lib/storageUtils";
import { hslToRgb, rgbToHex } from "@/lib/colorUtils";

export const BOOT_THEME_STORAGE_KEY = "luno-boot-theme";
export const DEFAULT_DARK_BACKGROUND_HEX = "#16181d";
export const DEFAULT_LIGHT_BACKGROUND_HEX = "#ffffff";
export const DEFAULT_DARK_FOREGROUND_HEX = "#e8eaee";
export const DEFAULT_LIGHT_FOREGROUND_HEX = "#1b222d";
export const DEFAULT_DARK_PRIMARY_HEX = "#2ab7a9";
export const DEFAULT_LIGHT_PRIMARY_HEX = "#26a295";

export type StartupColorScheme = "light" | "dark" | "system";

export interface BootThemeSnapshot {
  colorScheme: StartupColorScheme;
  isDark: boolean;
  bg: string;
  fg: string;
  primary: string;
  darkBg?: string;
  lightBg?: string;
  style?: string;
  theme?: string;
  fontFamily?: string;
  animationsEnabled?: boolean;
  cssVars?: Record<string, string>;
}

const BOOT_INLINE_CSS_VAR_KEYS = [
  "--primary",
  "--primary-foreground",
  "--accent",
  "--accent-foreground",
  "--ring",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-ring",
  "--logo-filter",
  "--foreground",
  "--card-foreground",
  "--popover-foreground",
  "--secondary-foreground",
  "--muted-foreground",
  "--sidebar-foreground",
  "--sidebar-accent-foreground",
  "--editor-foreground",
] as const;

const HEX_6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_3_RE = /^#[0-9a-fA-F]{3}$/;
const RGB_RE = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;
const HSL_TRIPLET_RE = /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/;
const HSL_FUNC_RE = /^hsla?\(\s*(\d+(?:\.\d+)?)(?:deg)?\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%(?:\s*[,/]\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;

/**
 * Converts a computed CSS color (`#hex`, `rgb(...)`, `rgba(...)`, `hsl(...)`, or Tailwind HSL triplet `222 14% 10%`)
 * into a normalized opaque 6-digit `#rrggbb` string. Returns `null` for transparent or unparseable values.
 */
export function parseCssColorToHex(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "transparent" || trimmed === "none") return null;

  if (HEX_6_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (HEX_3_RE.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }

  const rgbMatch = RGB_RE.exec(trimmed);
  if (rgbMatch) {
    const alphaRaw = rgbMatch[4];
    if (alphaRaw !== undefined) {
      const alpha = alphaRaw.endsWith("%")
        ? parseFloat(alphaRaw) / 100
        : parseFloat(alphaRaw);
      if (Number.isFinite(alpha) && alpha <= 0.01) {
        return null;
      }
    }
    const r = Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[1]))));
    const g = Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[2]))));
    const b = Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[3]))));
    return rgbToHex(r, g, b).toLowerCase();
  }

  const hslTripletMatch = HSL_TRIPLET_RE.exec(trimmed);
  if (hslTripletMatch) {
    const h = parseFloat(hslTripletMatch[1]);
    const s = parseFloat(hslTripletMatch[2]);
    const l = parseFloat(hslTripletMatch[3]);
    const rgb = hslToRgb(h, s, l);
    return rgbToHex(rgb.r, rgb.g, rgb.b).toLowerCase();
  }

  const hslFuncMatch = HSL_FUNC_RE.exec(trimmed);
  if (hslFuncMatch) {
    const alphaRaw = hslFuncMatch[4];
    if (alphaRaw !== undefined) {
      const alpha = alphaRaw.endsWith("%")
        ? parseFloat(alphaRaw) / 100
        : parseFloat(alphaRaw);
      if (Number.isFinite(alpha) && alpha <= 0.01) {
        return null;
      }
    }
    const h = parseFloat(hslFuncMatch[1]);
    const s = parseFloat(hslFuncMatch[2]);
    const l = parseFloat(hslFuncMatch[3]);
    const rgb = hslToRgb(h, s, l);
    return rgbToHex(rgb.r, rgb.g, rgb.b).toLowerCase();
  }

  return null;
}

export function readStoredBootThemeSnapshot(): BootThemeSnapshot | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(BOOT_THEME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as BootThemeSnapshot;
  } catch {
    return null;
  }
}

export function resolveBootBackgroundHex(options: {
  bootSnapshot?: BootThemeSnapshot | null;
  colorScheme?: StartupColorScheme;
  appearanceStyle?: string;
  systemPrefersDark: boolean;
}): { isDark: boolean; bg: string; fg: string; primary: string } {
  const { bootSnapshot, colorScheme, appearanceStyle, systemPrefersDark } = options;
  const effectiveScheme: StartupColorScheme =
    colorScheme === "dark" || colorScheme === "light" || colorScheme === "system"
      ? colorScheme
      : bootSnapshot?.colorScheme === "dark" ||
        bootSnapshot?.colorScheme === "light" ||
        bootSnapshot?.colorScheme === "system"
      ? bootSnapshot.colorScheme
      : "system";

  const isDark =
    effectiveScheme === "dark"
      ? true
      : effectiveScheme === "light"
      ? false
      : systemPrefersDark;

  const style = appearanceStyle || bootSnapshot?.style || "default";

  let bg: string | null = null;
  if (bootSnapshot) {
    if (isDark) {
      bg =
        parseCssColorToHex(bootSnapshot.darkBg) ||
        (bootSnapshot.isDark ? parseCssColorToHex(bootSnapshot.bg) : null);
    } else {
      bg =
        parseCssColorToHex(bootSnapshot.lightBg) ||
        (!bootSnapshot.isDark ? parseCssColorToHex(bootSnapshot.bg) : null);
    }
  }

  if (!bg) {
    if (isDark) {
      if (style === "midnight") bg = "#000000";
      else if (style === "nord") bg = "#2e3440";
      else if (style === "catppuccin") bg = "#1e1e2e";
      else if (style === "solarized") bg = "#002b36";
      else if (style === "eink") bg = "#121212";
      else bg = DEFAULT_DARK_BACKGROUND_HEX;
    } else {
      if (style === "paper") bg = "#f8f5ef";
      else if (style === "solarized") bg = "#fdf6e3";
      else if (style === "eink") bg = "#f7f7f5";
      else bg = DEFAULT_LIGHT_BACKGROUND_HEX;
    }
  }

  const fg =
    (bootSnapshot && bootSnapshot.isDark === isDark ? parseCssColorToHex(bootSnapshot.fg) : null) ||
    (isDark ? DEFAULT_DARK_FOREGROUND_HEX : DEFAULT_LIGHT_FOREGROUND_HEX);
  const primary =
    parseCssColorToHex(bootSnapshot?.primary) ||
    (isDark ? DEFAULT_DARK_PRIMARY_HEX : DEFAULT_LIGHT_PRIMARY_HEX);

  return { isDark, bg, fg, primary };
}

/**
 * Resolves the active DOM surface colors and syncs them to both `localStorage["luno-boot-theme"]`
 * and Electron's main process (`syncWindowAppearance`) so future launches open immediately in
 * the exact dark/light surface color without any white flash.
 */
export function syncStartupAppearanceFromDom(options: {
  colorScheme: StartupColorScheme;
  isDark: boolean;
  appearanceStyle: string;
  theme: string;
  fontFamily?: string;
  animationsEnabled: boolean;
}): BootThemeSnapshot | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;

  const rootStyle =
    typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(document.documentElement)
      : null;
  const bodyStyle =
    document.body && typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(document.body)
      : null;

  const bgHex =
    parseCssColorToHex(rootStyle?.getPropertyValue("--background")) ||
    parseCssColorToHex(bodyStyle?.backgroundColor) ||
    (options.isDark ? DEFAULT_DARK_BACKGROUND_HEX : DEFAULT_LIGHT_BACKGROUND_HEX);

  const fgHex =
    parseCssColorToHex(rootStyle?.getPropertyValue("--foreground")) ||
    parseCssColorToHex(bodyStyle?.color) ||
    (options.isDark ? DEFAULT_DARK_FOREGROUND_HEX : DEFAULT_LIGHT_FOREGROUND_HEX);

  const primaryHex =
    parseCssColorToHex(rootStyle?.getPropertyValue("--primary")) ||
    (options.isDark ? DEFAULT_DARK_PRIMARY_HEX : DEFAULT_LIGHT_PRIMARY_HEX);

  const cssVars: Record<string, string> = {};
  for (const key of BOOT_INLINE_CSS_VAR_KEYS) {
    const inlineVal = document.documentElement.style.getPropertyValue(key).trim();
    if (inlineVal) {
      cssVars[key] = inlineVal;
    }
  }

  const prev = readStoredBootThemeSnapshot();
  const next: BootThemeSnapshot = {
    colorScheme: options.colorScheme,
    isDark: options.isDark,
    bg: bgHex,
    fg: fgHex,
    primary: primaryHex,
    darkBg: options.isDark ? bgHex : prev?.darkBg,
    lightBg: !options.isDark ? bgHex : prev?.lightBg,
    style: options.appearanceStyle,
    theme: options.theme,
    fontFamily: options.fontFamily,
    animationsEnabled: options.animationsEnabled,
    ...(Object.keys(cssVars).length > 0 ? { cssVars } : {}),
  };

  try {
    safeSetLocalStorageItem(BOOT_THEME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }

  try {
    window.electronAPI?.syncWindowAppearance?.({
      backgroundColor: bgHex,
      isDark: options.isDark,
      colorScheme: options.colorScheme,
    });
  } catch {
    /* ignore IPC errors */
  }

  // Remove the temporary pre-boot inline style once the full app styles are active
  const bootStyleEl = document.getElementById("luno-boot-style");
  if (bootStyleEl) {
    bootStyleEl.remove();
  }

  return next;
}
