/**
 * Shared color-contrast helpers (WCAG 2.x relative luminance).
 *
 * Use these to pick a readable foreground (e.g. a checkmark, badge label, or button text)
 * on top of arbitrary user/preset swatch colors, instead of hardcoding `text-white`.
 */

export type ContrastTone = "light" | "dark";

/** Dark foreground used on bright/pastel swatches (slate-900). */
export const CONTRAST_DARK_FG = "#0f172a";
/** Light foreground used on saturated/deep swatches. */
export const CONTRAST_LIGHT_FG = "#ffffff";

/**
 * Default white-contrast threshold tuned for saturated UI badges & swatches so vibrant
 * mid-tones (emerald #10b981, cyan #06b6d4, orange #f97316, sky #0ea5e9, teal #14b8a6)
 * keep crisp white text while genuinely bright colors (yellow #eab308, lime #84cc16,
 * amber #f59e0b, light pastels, white) switch to dark text.
 */
export const DEFAULT_MIN_WHITE_CONTRAST = 2.3;

/** Parses `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` / `rgba()` into an RGB tuple (0-255). */
export function parseColorToRgb(color: string | null | undefined): [number, number, number] | null {
  if (!color) return null;
  const c = color.trim().toLowerCase();
  if (c.startsWith("#")) {
    const raw = c.slice(1);
    const full =
      raw.length === 3 || raw.length === 4
        ? raw
            .slice(0, 3)
            .split("")
            .map((ch) => ch + ch)
            .join("")
        : raw.length === 6 || raw.length === 8
        ? raw.slice(0, 6)
        : null;
    if (!full || !/^[0-9a-f]{6}$/.test(full)) return null;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }
  const m = c.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/);
  if (m) {
    return [
      Math.min(255, parseInt(m[1], 10)),
      Math.min(255, parseInt(m[2], 10)),
      Math.min(255, parseInt(m[3], 10)),
    ];
  }
  return null;
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function getRelativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two luminance values. */
export function getContrastRatio(l1: number, l2: number): number {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Computes foreground tone directly from a WCAG relative luminance value (`0..1`).
 */
export function getContrastToneFromLuminance(
  luminance: number,
  minWhiteContrast = DEFAULT_MIN_WHITE_CONTRAST
): ContrastTone {
  const whiteContrast = getContrastRatio(luminance, 1);
  return whiteContrast >= minWhiteContrast ? "light" : "dark";
}

/**
 * Returns which foreground tone stays readable on `background`.
 * Unparseable colors fall back to `"light"`.
 */
export function getContrastTone(
  background: string | null | undefined,
  minWhiteContrast = DEFAULT_MIN_WHITE_CONTRAST
): ContrastTone {
  const rgb = parseColorToRgb(background);
  if (!rgb) return "light";
  return getContrastToneFromLuminance(getRelativeLuminance(rgb), minWhiteContrast);
}

/** Hex foreground color that stays readable on `background`. */
export function getContrastForeground(
  background: string | null | undefined,
  minWhiteContrast = DEFAULT_MIN_WHITE_CONTRAST
): string {
  return getContrastTone(background, minWhiteContrast) === "dark"
    ? CONTRAST_DARK_FG
    : CONTRAST_LIGHT_FG;
}

/** Tailwind text class (`text-white` / `text-slate-900`) that stays readable on `background`. */
export function getContrastTextClass(
  background: string | null | undefined,
  minWhiteContrast = DEFAULT_MIN_WHITE_CONTRAST
): string {
  return getContrastTone(background, minWhiteContrast) === "dark"
    ? "text-slate-900"
    : "text-white";
}
