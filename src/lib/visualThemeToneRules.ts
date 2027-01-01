import type { AppTheme, AppearanceStyle, AppearanceStyleTone } from "@/hooks/useAppSettings";
import { APP_VERSION } from "@/lib/appVersion";
import { safeSetLocalStorageItem } from "@/lib/storageUtils";

export const THEME_HARMONY_STYLE_ELEMENT_ID = "luno-theme-accent-harmony";
export const BOOT_THEME_HARMONY_STORAGE_KEY = "luno-boot-theme-harmony";
export const BOOT_THEME_HARMONY_CACHE_VERSION = 2;

/**
 * Neutral / monochrome Visual Themes whose core identity is pure white, pure black OLED,
 * or distraction-free monochrome ink paper. These themes intentionally keep their surface
 * backgrounds unchanged and omit the per-card Theme Color Tone selector.
 */
export const NEUTRAL_THEMES_WITHOUT_TONE = new Set<AppearanceStyle>([
  "default",
  "midnight",
  "eink",
]);

export function supportsVisualThemeTone(appearanceStyle: AppearanceStyle): boolean {
  return !NEUTRAL_THEMES_WITHOUT_TONE.has(appearanceStyle);
}

export interface CachedThemeHarmonyEntry {
  v: number;
  appVersion?: string;
  key: string;
  harmonyAttr: string;
  css: string;
}

const HEX_6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_3_RE = /^#[0-9a-fA-F]{3}$/;

export function normalizeHarmonyCustomAccentKey(raw: string | undefined): string {
  const trimmed = (raw || "#26a295").trim();
  if (HEX_6_RE.test(trimmed)) return trimmed.toLowerCase();
  if (HEX_3_RE.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return "#26a295";
}

export function buildVisualThemeHarmonyCacheKey(
  appearanceStyle: AppearanceStyle | string | undefined,
  appearanceStyleTone: AppearanceStyleTone | string | undefined,
  accentTheme: AppTheme | string | undefined,
  customAccentColor?: string
): string {
  const style = appearanceStyle || "default";
  const tone = appearanceStyleTone || "match-accent";
  const accent = accentTheme || "emerald";
  const customKey =
    tone === "match-accent" && accent === "custom"
      ? normalizeHarmonyCustomAccentKey(customAccentColor)
      : "";
  return `${style}|${tone}|${accent}|${customKey}`;
}

let lastSavedHarmonyKey: string | null = null;
let lastSavedHarmonyCss: string | null = null;

export function saveCachedVisualThemeHarmony(entry: {
  key: string;
  harmonyAttr: string;
  css: string;
}): void {
  if (typeof localStorage === "undefined") return;
  if (!entry.css || !entry.key) {
    clearCachedVisualThemeHarmony();
    return;
  }
  if (
    lastSavedHarmonyKey === entry.key &&
    lastSavedHarmonyCss === entry.css &&
    localStorage.getItem(BOOT_THEME_HARMONY_STORAGE_KEY) !== null
  ) {
    return;
  }
  try {
    const payload: CachedThemeHarmonyEntry = {
      v: BOOT_THEME_HARMONY_CACHE_VERSION,
      appVersion: APP_VERSION,
      key: entry.key,
      harmonyAttr: entry.harmonyAttr,
      css: entry.css,
    };
    safeSetLocalStorageItem(BOOT_THEME_HARMONY_STORAGE_KEY, JSON.stringify(payload));
    lastSavedHarmonyKey = entry.key;
    lastSavedHarmonyCss = entry.css;
  } catch {
    /* ignore storage errors */
  }
}

export function clearCachedVisualThemeHarmony(): void {
  lastSavedHarmonyKey = null;
  lastSavedHarmonyCss = null;
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(BOOT_THEME_HARMONY_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

export function readCachedVisualThemeHarmony(): CachedThemeHarmonyEntry | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(BOOT_THEME_HARMONY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.v !== BOOT_THEME_HARMONY_CACHE_VERSION ||
      typeof parsed.key !== "string" ||
      typeof parsed.css !== "string" ||
      !parsed.css
    ) {
      return null;
    }
    return {
      v: parsed.v,
      appVersion: typeof parsed.appVersion === "string" ? parsed.appVersion : undefined,
      key: parsed.key,
      harmonyAttr: typeof parsed.harmonyAttr === "string" ? parsed.harmonyAttr : "",
      css: parsed.css,
    };
  } catch {
    return null;
  }
}

/**
 * Injects or updates `#luno-theme-accent-harmony` at the very end of `<head>` so its
 * cascade order strictly supersedes `src/index.css` in both production and Vite dev mode.
 */
export function applyHarmonyCssToDom(css: string, harmonyAttr: string): void {
  if (typeof document === "undefined") return;
  const head = document.head || document.documentElement;
  let styleEl = document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID) as HTMLStyleElement | null;

  if (!css) {
    if (styleEl) {
      styleEl.textContent = "";
      styleEl.remove();
    }
    document.documentElement.removeAttribute("data-theme-harmony");
    return;
  }

  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = THEME_HARMONY_STYLE_ELEMENT_ID;
    styleEl.setAttribute("data-luno-theme-harmony", "true");
    head.appendChild(styleEl);
  } else if (head.lastElementChild !== styleEl) {
    // Keep at the end of <head> so cascade order always supersedes src/index.css
    head.appendChild(styleEl);
  }

  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
  if (harmonyAttr) {
    document.documentElement.setAttribute("data-theme-harmony", harmonyAttr);
  }
}

export function clearVisualThemeAccentHarmony(): void {
  if (typeof document !== "undefined") {
    const styleEl = document.getElementById(THEME_HARMONY_STYLE_ELEMENT_ID);
    if (styleEl) {
      styleEl.textContent = "";
      styleEl.remove();
    }
    document.documentElement.removeAttribute("data-theme-harmony");
  }
  clearCachedVisualThemeHarmony();
}

/**
 * Synchronously restores cached Theme Color Tone CSS immediately after `src/index.css` is imported
 * (before React mounts) so both Vite dev mode and production Electron paint the exact chosen tone
 * on Frame 0 with zero delay and without loading the 407 KB theme-rules bundle.
 */
export function restoreCachedThemeHarmonyFromStorage(): boolean {
  if (typeof document === "undefined" || typeof localStorage === "undefined") return false;
  try {
    const rawSettings = localStorage.getItem("notes-app-settings");
    if (!rawSettings) return false;
    const settings = JSON.parse(rawSettings) as {
      appearanceStyle?: AppearanceStyle;
      appearanceStyleTone?: AppearanceStyleTone;
      theme?: AppTheme;
      customAccentColor?: string;
    };
    const style = (settings?.appearanceStyle || "default") as AppearanceStyle;
    const tone = (settings?.appearanceStyleTone || "match-accent") as AppearanceStyleTone;
    const accent = (settings?.theme || "emerald") as AppTheme;

    if (!supportsVisualThemeTone(style) || tone === "default") {
      return false;
    }

    const expectedKey = buildVisualThemeHarmonyCacheKey(
      style,
      tone,
      accent,
      settings?.customAccentColor
    );
    const cached = readCachedVisualThemeHarmony();
    if (cached && cached.key === expectedKey && cached.css) {
      applyHarmonyCssToDom(cached.css, cached.harmonyAttr);
      return true;
    }
  } catch {
    /* ignore storage errors */
  }
  return false;
}

export type ApplyVisualThemeToneHarmonyFn = (
  appearanceStyle: AppearanceStyle,
  appearanceStyleTone: AppearanceStyleTone | undefined,
  accentTheme: AppTheme,
  customAccentColor?: string
) => void;

let registeredApplyToneHarmony: ApplyVisualThemeToneHarmonyFn | null = null;
let pendingHarmonyRequestId = 0;

export function registerVisualThemeToneHarmony(fn: ApplyVisualThemeToneHarmonyFn): void {
  registeredApplyToneHarmony = fn;
}

/**
 * Applies (or clears) Visual Theme tone harmony without forcing `virtual:luno-theme-color-rules`
 * (~400 KB) into the initial startup bundle:
 *
 * - Runs 100% synchronously when no harmony is needed or once `visualThemeHarmony.ts` is loaded.
 * - On cold startup before `visualThemeHarmony.ts` is loaded, restores the exact cached CSS from
 *   `localStorage["luno-boot-theme-harmony"]` synchronously in 0ms (zero visual flash).
 * - Only dynamically imports `visualThemeHarmony.ts` on a first-time cache miss or version upgrade.
 */
export function requestVisualThemeToneHarmony(options: {
  appearanceStyle: AppearanceStyle;
  appearanceStyleTone: AppearanceStyleTone | undefined;
  accentTheme: AppTheme;
  customAccentColor?: string;
  recommendedTheme?: AppTheme;
  onApplied?: () => void;
}): void {
  const {
    appearanceStyle,
    appearanceStyleTone,
    accentTheme,
    customAccentColor,
    recommendedTheme,
    onApplied,
  } = options;

  const resolvedToneMode = appearanceStyleTone ?? "match-accent";
  const needsHarmony =
    supportsVisualThemeTone(appearanceStyle) &&
    resolvedToneMode !== "default" &&
    !(
      resolvedToneMode === "match-accent" &&
      recommendedTheme !== undefined &&
      accentTheme !== "custom" &&
      accentTheme === recommendedTheme
    ) &&
    !(
      resolvedToneMode !== "match-accent" &&
      recommendedTheme !== undefined &&
      resolvedToneMode === recommendedTheme
    );

  const reqId = ++pendingHarmonyRequestId;

  if (!needsHarmony) {
    clearVisualThemeAccentHarmony();
    return;
  }

  if (registeredApplyToneHarmony) {
    registeredApplyToneHarmony(
      appearanceStyle,
      appearanceStyleTone,
      accentTheme,
      customAccentColor
    );
    return;
  }

  // Fast 0ms path: restore exact precomputed CSS from localStorage cache immediately
  const expectedKey = buildVisualThemeHarmonyCacheKey(
    appearanceStyle,
    resolvedToneMode,
    accentTheme,
    customAccentColor
  );
  const cached = readCachedVisualThemeHarmony();
  if (cached && cached.key === expectedKey && cached.css) {
    applyHarmonyCssToDom(cached.css, cached.harmonyAttr);
    if (cached.appVersion === APP_VERSION) {
      return;
    }
    // Version changed: keep 0ms cached visual active and refresh rules silently when idle
    const refreshInBackground = () => {
      if (reqId !== pendingHarmonyRequestId) return;
      void import("@/lib/visualThemeHarmony").then((mod) => {
        if (reqId !== pendingHarmonyRequestId) return;
        mod.applyVisualThemeToneHarmony(
          appearanceStyle,
          appearanceStyleTone,
          accentTheme,
          customAccentColor
        );
        onApplied?.();
      });
    };
    if (typeof window !== "undefined" && typeof (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback === "function") {
      (window as unknown as { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(refreshInBackground);
    } else if (typeof window !== "undefined") {
      window.setTimeout(refreshInBackground, 1200);
    }
    return;
  }

  void import("@/lib/visualThemeHarmony").then((mod) => {
    if (reqId !== pendingHarmonyRequestId) return;
    mod.applyVisualThemeToneHarmony(
      appearanceStyle,
      appearanceStyleTone,
      accentTheme,
      customAccentColor
    );
    onApplied?.();
  });
}
