import { clampNumber, hexToRgb, hslToRgb, parseColorToHex, rgbToHex, rgbToHsl } from "@/lib/colorUtils";

export type LunoLogoThemeId =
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

export type LunoLogoThreeStops = readonly [string, string, string];

export interface LunoLogoPalette {
  mintTop: LunoLogoThreeStops;
  lid: LunoLogoThreeStops;
  base: LunoLogoThreeStops;
  seam: string;
  notch: string;
}

export const LUNO_LOGO_VIEWBOX = "91 87 416 456";
export const LUNO_LOGO_WIDTH = 416;
export const LUNO_LOGO_HEIGHT = 456;
export const LUNO_LOGO_ASPECT_RATIO = LUNO_LOGO_WIDTH / LUNO_LOGO_HEIGHT;

export const LUNO_LOGO_PATHS = {
  base: "M108 288c0-12 14-19 24-13l157 91c12 7 27 7 39 0l141-78c11-6 21 0 21 11v103c0 19-9 35-26 45l-131 75c-16 9-36 9-52 0l-148-86c-16-9-25-23-25-42z",
  seam: "M109 289C109 308 118 323 133 332L281 418C297 427 317 427 334 418L476 337C485 332 489 324 489 315C489 327 486 334 477 340L335 421C317 431 296 431 280 421L132 335C117 326 109 311 109 293Z",
  lid: "M108 239C108 257 116 272 133 282L280 368C297 378 318 378 335 368L480 286C486 283 490 277 490 272V312C490 322 485 331 475 336L333 417C317 426 297 426 281 417L133 331C117 322 108 307 108 289Z",
  notch: "M349 419l68-39-4 13c-2 6-5 10-11 13l-43 25c-4 2-7 1-9-2l-4-5c-1-2 0-4 3-5z",
  mintTop:
    "M125 197l147-96c11-7 24 0 24 13v66c0 12 8 22 19 26l161 50c16 5 18 22 4 30l-145 82c-17 10-38 10-55 0l-147-86c-33-19-35-66-8-85z",
} as const;

export const LUNO_LOGO_GRADIENT_SPECS = {
  mintTop: {
    x1: "159",
    y1: "127",
    x2: "455",
    y2: "326",
    offsets: ["0", ".52", "1"] as const,
  },
  lid: {
    x1: "111",
    y1: "250",
    x2: "486",
    y2: "379",
    offsets: ["0", ".65", "1"] as const,
  },
  base: {
    x1: "111",
    y1: "327",
    x2: "484",
    y2: "480",
    offsets: ["0", ".58", "1"] as const,
  },
} as const;

/**
 * Verbatim gradient palette from `public/luno_icon.svg` (`luno-app-mark.svg`)
 * used for the default `emerald` accent theme.
 */
export const ORIGINAL_EMERALD_PALETTE: LunoLogoPalette = {
  mintTop: ["#A5F5BD", "#71E3BC", "#4CCAB3"],
  lid: ["#43CDB0", "#299F93", "#1B837F"],
  base: ["#42BDA4", "#269B90", "#147674"],
  seam: "#125D59",
  notch: "#126862",
};

interface HueArcAnchor {
  /** Hue in degrees [0..360]. */
  hue: number;
  /** Top highlight start hue offset (brightest corner). */
  topStart: number;
  /** Top highlight end hue offset (core-adjacent edge). */
  topEnd: number;
  /** Body/lid bright-side hue offset. */
  bodyStart: number;
  /** Body/lid deep-side hue offset. */
  bodyEnd: number;
  /**
   * Gentle hue-specific CIE L* offset accounting for sRGB chroma cusp so red,
   * coral, rose, violet, and blue retain rich fresh chroma without looking
   * milky or harsh.
   */
  lstarOffset: number;
}

/**
 * Circular piecewise-linear hue-harmony anchors across the full 360° wheel.
 * Ensures every accent hue — both preset themes and arbitrary custom colors —
 * sweeps along a smooth, natural analogous arc without clashing cross-hue shifts.
 */
const HUE_ARC_ANCHORS: readonly HueArcAnchor[] = [
  { hue: 0, topStart: 16, topEnd: 3, bodyStart: 2, bodyEnd: -10, lstarOffset: -8 },
  { hue: 14, topStart: 16, topEnd: 3, bodyStart: 2, bodyEnd: -10, lstarOffset: -6 },
  { hue: 26, topStart: 15, topEnd: 3, bodyStart: 2, bodyEnd: -10, lstarOffset: -4 },
  { hue: 38, topStart: 12, topEnd: 2, bodyStart: 1, bodyEnd: -11, lstarOffset: -2 },
  { hue: 50, topStart: 8, topEnd: 1, bodyStart: -1, bodyEnd: -12, lstarOffset: -1 },
  { hue: 68, topStart: -4, topEnd: 2, bodyStart: 3, bodyEnd: 16, lstarOffset: -1 },
  { hue: 86, topStart: -10, topEnd: 3, bodyStart: 4, bodyEnd: 20, lstarOffset: -1 },
  { hue: 122, topStart: -16, topEnd: 2, bodyStart: 4, bodyEnd: 18, lstarOffset: -1 },
  { hue: 158, topStart: -22, topEnd: -3, bodyStart: -2, bodyEnd: 10, lstarOffset: 0 },
  { hue: 174, topStart: -28, topEnd: -5, bodyStart: -5, bodyEnd: 6, lstarOffset: 0 },
  { hue: 192, topStart: -18, topEnd: -4, bodyStart: -3, bodyEnd: 10, lstarOffset: -2 },
  { hue: 217, topStart: -16, topEnd: -4, bodyStart: -2, bodyEnd: 12, lstarOffset: -7 },
  { hue: 240, topStart: -14, topEnd: -3, bodyStart: -1, bodyEnd: 12, lstarOffset: -8 },
  { hue: 266, topStart: 16, topEnd: 4, bodyStart: 2, bodyEnd: -12, lstarOffset: -8 },
  { hue: 296, topStart: 18, topEnd: 4, bodyStart: 2, bodyEnd: -12, lstarOffset: -6 },
  { hue: 326, topStart: 16, topEnd: 4, bodyStart: 2, bodyEnd: -11, lstarOffset: -7 },
  { hue: 347, topStart: 16, topEnd: 3, bodyStart: 2, bodyEnd: -10, lstarOffset: -8 },
  { hue: 360, topStart: 16, topEnd: 3, bodyStart: 2, bodyEnd: -10, lstarOffset: -8 },
];

/** Canonical base HSL for each preset Accent Theme. */
const PRESET_THEME_BASE_HSL: Record<Exclude<LunoLogoThemeId, "emerald" | "custom">, { h: number; s: number; l: number }> = {
  teal: { h: 166, s: 72, l: 42 },
  cyan: { h: 189, s: 82, l: 46 },
  sky: { h: 199, s: 82, l: 50 },
  blue: { h: 217, s: 82, l: 54 },
  indigo: { h: 239, s: 76, l: 60 },
  violet: { h: 262, s: 76, l: 58 },
  lavender: { h: 255, s: 74, l: 69 },
  fuchsia: { h: 292, s: 76, l: 59 },
  rose: { h: 347, s: 76, l: 53 },
  ruby: { h: 342, s: 78, l: 44 },
  crimson: { h: 354, s: 80, l: 53 },
  coral: { h: 14, s: 82, l: 58 },
  orange: { h: 25, s: 84, l: 55 },
  amber: { h: 38, s: 84, l: 51 },
  gold: { h: 46, s: 84, l: 50 },
  lime: { h: 84, s: 74, l: 47 },
  mint: { h: 158, s: 64, l: 52 },
  slate: { h: 215, s: 16, l: 46 },
};

/**
 * Exact perceptual CIE L* targets measured from `luno-app-mark.svg`
 * so every accent preserves the identical soft top-to-base 3D lighting
 * and clean recessed notch/seam depth of the original emerald artwork.
 */
const ORIGINAL_LSTAR_PROFILE = {
  mintTop: [90.3, 83.0, 74.2] as const,
  lid: [74.8, 59.3, 49.5] as const,
  base: [69.6, 57.9, 44.8] as const,
  seam: 35.4,
  notch: 39.4,
};

const REFERENCE_EMERALD_LSTAR = 60.5;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapHue(h: number): number {
  return ((h % 360) + 360) % 360;
}

function srgbChannelToLinear(c: number): number {
  const n = clampNumber(c, 0, 255) / 255;
  return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
}

function rgbToLstar(r: number, g: number, b: number): number {
  const y =
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b);
  const f = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  return 116 * f - 16;
}

function hslHexWithLstar(h: number, s: number, targetLstar: number): string {
  const hue = wrapHue(h);
  const sat = clampNumber(s, 0, 100);
  const target = clampNumber(targetLstar, 10, 98);
  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2;
    const rgb = hslToRgb(hue, sat, mid);
    if (rgbToLstar(rgb.r, rgb.g, rgb.b) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const rgb = hslToRgb(hue, sat, (lo + hi) / 2);
  return rgbToHex(rgb.r, rgb.g, rgb.b).toUpperCase();
}

function sampleHueArc(hue: number): Omit<HueArcAnchor, "hue"> {
  const h = wrapHue(hue);
  for (let i = 0; i < HUE_ARC_ANCHORS.length - 1; i += 1) {
    const a = HUE_ARC_ANCHORS[i];
    const b = HUE_ARC_ANCHORS[i + 1];
    if (h >= a.hue && h <= b.hue) {
      const span = b.hue - a.hue || 1;
      const t = (h - a.hue) / span;
      return {
        topStart: lerp(a.topStart, b.topStart, t),
        topEnd: lerp(a.topEnd, b.topEnd, t),
        bodyStart: lerp(a.bodyStart, b.bodyStart, t),
        bodyEnd: lerp(a.bodyEnd, b.bodyEnd, t),
        lstarOffset: lerp(a.lstarOffset, b.lstarOffset, t),
      };
    }
  }
  return HUE_ARC_ANCHORS[0];
}

function buildThreeStopsLstar(
  h0: number,
  h1: number,
  h2: number,
  sValues: readonly [number, number, number],
  lstarValues: readonly [number, number, number]
): LunoLogoThreeStops {
  return [
    hslHexWithLstar(h0, sValues[0], lstarValues[0]),
    hslHexWithLstar(h1, sValues[1], lstarValues[1]),
    hslHexWithLstar(h2, sValues[2], lstarValues[2]),
  ];
}

/**
 * Generates a cohesive 5-layer isometric Luno mark palette tailored to any `(h, s, l)` accent,
 * preserving the original mark's luminous top facet and smooth lid/base shading.
 */
export function buildLunoLogoPaletteFromHsl(h: number, s: number, l: number): LunoLogoPalette {
  const hue = wrapHue(h);
  const sat = clampNumber(s, 0, 100);
  const light = clampNumber(l, 0, 100);

  const userRgb = hslToRgb(hue, sat, light);
  const userLstar = rgbToLstar(userRgb.r, userRgb.g, userRgb.b);

  // Neutral / Slate / Grayscale / Monochrome custom colors
  if (sat < 18) {
    const tintSat = clampNumber(sat * 0.85, 0, 16);
    const lstarBias = clampNumber((userLstar - REFERENCE_EMERALD_LSTAR) * 0.34, -16, 4);
    const shift3 = (vals: readonly [number, number, number], minL = 22, maxL = 94) =>
      vals.map((v) => clampNumber(v + lstarBias, minL, maxL)) as unknown as readonly [number, number, number];

    return {
      mintTop: buildThreeStopsLstar(
        hue - 4,
        hue,
        hue + 2,
        [tintSat, tintSat, tintSat],
        shift3(ORIGINAL_LSTAR_PROFILE.mintTop, 36, 94)
      ),
      lid: buildThreeStopsLstar(
        hue,
        hue + 2,
        hue + 4,
        [tintSat, tintSat * 1.05, tintSat * 1.1],
        shift3(ORIGINAL_LSTAR_PROFILE.lid, 26, 82)
      ),
      base: buildThreeStopsLstar(
        hue,
        hue + 2,
        hue + 4,
        [tintSat * 0.9, tintSat * 1.05, tintSat * 1.15],
        shift3(ORIGINAL_LSTAR_PROFILE.base, 22, 78)
      ),
      seam: hslHexWithLstar(hue + 4, tintSat * 1.15, clampNumber(ORIGINAL_LSTAR_PROFILE.seam + lstarBias, 16, 48)),
      notch: hslHexWithLstar(hue + 4, tintSat * 1.15, clampNumber(ORIGINAL_LSTAR_PROFILE.notch + lstarBias, 18, 52)),
    };
  }

  const arc = sampleHueArc(hue);

  // Preserve the original emerald mark's fresh saturation curve, scaling smoothly
  // down for muted/dusty custom colors.
  const satScale = clampNumber(0.32 + (sat / 74) * 0.74, 0.36, 1.08);
  const scaleS = (vals: readonly [number, number, number]) =>
    vals.map((v) => clampNumber(v * satScale, 14, 86)) as unknown as readonly [number, number, number];

  const userToneShift =
    userLstar < 40
      ? clampNumber((userLstar - 40) * 0.34 - 2, -12, -2)
      : clampNumber((userLstar - REFERENCE_EMERALD_LSTAR) * 0.14, -2.5, 4);
  const lstarBias = arc.lstarOffset + userToneShift;

  const shift3 = (vals: readonly [number, number, number], minL = 22, maxL = 94) =>
    vals.map((v) => clampNumber(v + lstarBias, minL, maxL)) as unknown as readonly [number, number, number];

  const topH0 = hue + arc.topStart;
  const topH1 = hue + lerp(arc.topStart, arc.topEnd, 0.55);
  const topH2 = hue + arc.topEnd;

  const bodyH0 = hue + arc.bodyStart;
  const bodyH1 = hue + lerp(arc.bodyStart, arc.bodyEnd, 0.55);
  const bodyH2 = hue + arc.bodyEnd;

  return {
    mintTop: buildThreeStopsLstar(
      topH0,
      topH1,
      topH2,
      scaleS([78, 68, 58]),
      shift3(ORIGINAL_LSTAR_PROFILE.mintTop, 46, 94)
    ),
    lid: buildThreeStopsLstar(
      bodyH0,
      bodyH1,
      bodyH2,
      scaleS([60, 62, 66]),
      shift3(ORIGINAL_LSTAR_PROFILE.lid, 32, 82)
    ),
    base: buildThreeStopsLstar(
      bodyH0,
      bodyH1,
      bodyH2,
      scaleS([52, 62, 70]),
      shift3(ORIGINAL_LSTAR_PROFILE.base, 28, 78)
    ),
    seam: hslHexWithLstar(
      bodyH2,
      clampNumber(68 * satScale, 16, 78),
      clampNumber(ORIGINAL_LSTAR_PROFILE.seam + lstarBias * 0.85, 20, 48)
    ),
    notch: hslHexWithLstar(
      bodyH2,
      clampNumber(70 * satScale, 16, 80),
      clampNumber(ORIGINAL_LSTAR_PROFILE.notch + lstarBias * 0.85, 22, 52)
    ),
  };
}

/**
 * Resolves the tailored Luno mark palette for any preset accent theme
 * or custom hex accent color.
 * - `"emerald"` (default) preserves the exact original colors from `public/luno_icon.svg`.
 * - Every other preset & custom color receives a perceptually harmonious analogous gradient.
 */
export function resolveLunoLogoPalette(
  theme: LunoLogoThemeId = "emerald",
  customAccentColor?: string
): LunoLogoPalette {
  if (!theme || theme === "emerald") {
    return ORIGINAL_EMERALD_PALETTE;
  }

  if (theme === "custom") {
    const normalizedHex = parseColorToHex(customAccentColor);
    if (!normalizedHex) {
      return ORIGINAL_EMERALD_PALETTE;
    }
    const rgb = hexToRgb(normalizedHex);
    if (!rgb) {
      return ORIGINAL_EMERALD_PALETTE;
    }
    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b, 174);
    return buildLunoLogoPaletteFromHsl(h, s, l);
  }

  const preset = PRESET_THEME_BASE_HSL[theme];
  if (!preset) {
    return ORIGINAL_EMERALD_PALETTE;
  }
  return buildLunoLogoPaletteFromHsl(preset.h, preset.s, preset.l);
}

/**
 * Builds a complete standalone SVG markup string of the Luno mark themed to the
 * active accent color (used for dynamic themed favicons and exports).
 */
export function buildLunoLogoSvg(
  theme: LunoLogoThemeId = "emerald",
  customAccentColor?: string,
  idPrefix = ""
): string {
  const palette = resolveLunoLogoPalette(theme, customAccentColor);
  const p = idPrefix ? `${idPrefix}-` : "";

  const renderGrad = (
    id: "mintTop" | "lid" | "base",
    stops: LunoLogoThreeStops
  ): string => {
    const spec = LUNO_LOGO_GRADIENT_SPECS[id];
    const svgId = id === "mintTop" ? `${p}mint-top` : `${p}${id}`;
    const stopTags = stops
      .map((color, idx) =>
        idx === 0
          ? `<stop stop-color="${color}"/>`
          : `<stop offset="${spec.offsets[idx]}" stop-color="${color}"/>`
      )
      .join("");
    return `<linearGradient id="${svgId}" x1="${spec.x1}" y1="${spec.y1}" x2="${spec.x2}" y2="${spec.y2}" gradientUnits="userSpaceOnUse">${stopTags}</linearGradient>`;
  };

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LUNO_LOGO_WIDTH}" height="${LUNO_LOGO_HEIGHT}" viewBox="${LUNO_LOGO_VIEWBOX}" role="img" aria-label="Luno App mark">`,
    "<defs>",
    renderGrad("mintTop", palette.mintTop),
    renderGrad("lid", palette.lid),
    renderGrad("base", palette.base),
    "</defs>",
    `<g id="${p}book">`,
    `<path fill="url(#${p}base)" d="${LUNO_LOGO_PATHS.base}"/>`,
    `<path fill="${palette.seam}" fill-opacity=".44" d="${LUNO_LOGO_PATHS.seam}"/>`,
    `<path fill="url(#${p}lid)" d="${LUNO_LOGO_PATHS.lid}"/>`,
    `<path fill="${palette.notch}" d="${LUNO_LOGO_PATHS.notch}" transform="translate(0 -10)"/>`,
    `<path fill="url(#${p}mint-top)" d="${LUNO_LOGO_PATHS.mintTop}"/>`,
    "</g>",
    "</svg>",
  ].join("");
}

export type LunoAiLogoTwoStops = readonly [string, string];

export interface LunoAiLogoPalette {
  mint: LunoLogoThreeStops;
  light: string;
  sparkle: LunoAiLogoTwoStops;
}

export const LUNO_AI_LOGO_VIEWBOX = "0 0 128 128";

export const LUNO_AI_LOGO_PATHS = {
  body: "M 13,64 C 13,41 32,19 58,15 C 65,14 71,15 71,19 C 71,22 67,25 67,30 C 67,37 75,40 83,40 C 102,40 115,53 115,70 C 115,90 99,104 77,104 L 53,104 C 48,104 45,106 40,109 L 32,114 C 28,116 24,114 25,109 L 27,98 C 27.5,95.5 27,94 25,92 C 17,84 13,75 13,64 Z",
  eyes: "M 42,60 C 43,55 46.5,52.5 51,53.2 C 55.5,53.9 57.5,57.6 56.7,62.1 L 55.4,69.4 C 54.5,74.3 51,76.8 46.7,76.1 C 42.4,75.4 40,72 41,67.3 Z M 68.6,62.8 C 69.5,57.9 73,55.3 77.3,56 C 81.7,56.7 84.1,60.2 83.2,64.9 L 81.9,72.3 C 81,77.1 77.5,79.6 73.2,78.9 C 68.8,78.2 66.6,74.7 67.4,70 Z",
  sparkle:
    "M96.6000,11.8000 C97.5709,11.8000 98.1428,12.4650 98.7147,13.7817 C99.9117,16.5215 100.2309,18.7160 101.6141,20.0859 C102.9840,21.4691 105.1785,21.7883 107.9183,22.9853 C109.2350,23.5572 109.9000,24.1291 109.9000,25.1000 C109.9000,26.0709 109.2350,26.6428 107.9183,27.2147 C105.1785,28.4117 102.9840,28.7309 101.6141,30.1141 C100.2309,31.4840 99.9117,33.6785 98.7147,36.4183 C98.1428,37.7350 97.5709,38.4000 96.6000,38.4000 C95.6291,38.4000 95.0572,37.7350 94.4853,36.4183 C93.2883,33.6785 92.9691,31.4840 91.5859,30.1141 C90.2160,28.7309 88.0215,28.4117 85.2817,27.2147 C83.9650,26.6428 83.3000,26.0709 83.3000,25.1000 C83.3000,24.1291 83.9650,23.5572 85.2817,22.9853 C88.0215,21.7883 90.2160,21.4691 91.5859,20.0859 C92.9691,18.7160 93.2883,16.5215 94.4853,13.7817 C95.0572,12.4650 95.6291,11.8000 96.6000,11.8000 Z",
} as const;

export const LUNO_AI_LOGO_GRADIENT_SPECS = {
  mint: {
    x1: "28",
    y1: "24",
    x2: "98",
    y2: "110",
    offsets: ["0", ".46", "1"] as const,
  },
  light: {
    cx: "33",
    cy: "26",
    r: "75",
    gradientTransform: "translate(2 3)",
    opacity: "0.43",
  },
  sparkle: {
    x1: "87",
    y1: "14",
    x2: "105",
    y2: "36",
    offsets: ["0", "1"] as const,
  },
} as const;

/**
 * Verbatim gradient palette from `luno-ai-sparkle.svg`
 * used for the default `emerald` accent theme.
 */
export const ORIGINAL_EMERALD_AI_PALETTE: LunoAiLogoPalette = {
  mint: ["#A0F4BC", "#56DDB0", "#189986"],
  light: "#E0FFD2",
  sparkle: ["#7DE7B2", "#22A68B"],
};

const ORIGINAL_AI_LSTAR_PROFILE = {
  mint: [89.2, 79.4, 56.5] as const,
  light: 96.4,
  sparkle: [84.4, 61.1] as const,
};

/**
 * Generates a cohesive theme-adaptive palette for the Luno AI crescent-chat mark
 * matching `buildLunoLogoPaletteFromHsl`'s perceptual CIE L* lighting and analogous hue arc.
 */
export function buildLunoAiLogoPaletteFromHsl(h: number, s: number, l: number): LunoAiLogoPalette {
  const hue = wrapHue(h);
  const sat = clampNumber(s, 0, 100);
  const light = clampNumber(l, 0, 100);

  const userRgb = hslToRgb(hue, sat, light);
  const userLstar = rgbToLstar(userRgb.r, userRgb.g, userRgb.b);

  if (sat < 18) {
    const tintSat = clampNumber(sat * 0.85, 0, 16);
    const lstarBias = clampNumber((userLstar - REFERENCE_EMERALD_LSTAR) * 0.34, -16, 4);
    const mintLstar = ORIGINAL_AI_LSTAR_PROFILE.mint.map((v) =>
      clampNumber(v + lstarBias, 24, 94)
    ) as unknown as readonly [number, number, number];
    return {
      mint: buildThreeStopsLstar(hue - 4, hue, hue + 4, [tintSat, tintSat, tintSat * 1.1], mintLstar),
      light: hslHexWithLstar(hue - 4, tintSat * 0.8, clampNumber(ORIGINAL_AI_LSTAR_PROFILE.light + lstarBias * 0.35, 76, 98)),
      sparkle: [
        hslHexWithLstar(hue - 2, tintSat, clampNumber(ORIGINAL_AI_LSTAR_PROFILE.sparkle[0] + lstarBias, 30, 92)),
        hslHexWithLstar(hue + 4, tintSat * 1.05, clampNumber(ORIGINAL_AI_LSTAR_PROFILE.sparkle[1] + lstarBias, 26, 82)),
      ],
    };
  }

  const arc = sampleHueArc(hue);
  const satScale = clampNumber(0.32 + (sat / 74) * 0.74, 0.36, 1.08);
  const scaleS = (vals: readonly [number, number, number]) =>
    vals.map((v) => clampNumber(v * satScale, 14, 86)) as unknown as readonly [number, number, number];

  const userToneShift =
    userLstar < 40
      ? clampNumber((userLstar - 40) * 0.34 - 2, -12, -2)
      : clampNumber((userLstar - REFERENCE_EMERALD_LSTAR) * 0.14, -2.5, 4);
  const lstarBias = arc.lstarOffset + userToneShift;

  const topH0 = hue + arc.topStart;
  const topH1 = hue + lerp(arc.topStart, arc.topEnd, 0.55);
  const bodyH0 = hue + arc.bodyStart;
  const bodyH2 = hue + arc.bodyEnd;

  const mintLstar = ORIGINAL_AI_LSTAR_PROFILE.mint.map((v) =>
    clampNumber(v + lstarBias, 32, 94)
  ) as unknown as readonly [number, number, number];

  return {
    mint: buildThreeStopsLstar(topH0, bodyH0, bodyH2, scaleS([78, 67, 72]), mintLstar),
    light: hslHexWithLstar(
      topH0,
      clampNumber(82 * satScale, 16, 90),
      clampNumber(ORIGINAL_AI_LSTAR_PROFILE.light + lstarBias * 0.3, 84, 98)
    ),
    sparkle: [
      hslHexWithLstar(
        topH1,
        clampNumber(70 * satScale, 16, 86),
        clampNumber(ORIGINAL_AI_LSTAR_PROFILE.sparkle[0] + lstarBias, 42, 92)
      ),
      hslHexWithLstar(
        bodyH2,
        clampNumber(66 * satScale, 16, 82),
        clampNumber(ORIGINAL_AI_LSTAR_PROFILE.sparkle[1] + lstarBias, 34, 82)
      ),
    ],
  };
}

/**
 * Resolves the tailored Luno AI mark palette for any preset accent theme
 * or custom hex accent color.
 * - `"emerald"` (default) preserves the exact original colors from `luno-ai-sparkle.svg`.
 * - Every other preset & custom color receives a perceptually harmonious analogous gradient.
 */
export function resolveLunoAiLogoPalette(
  theme: LunoLogoThemeId = "emerald",
  customAccentColor?: string
): LunoAiLogoPalette {
  if (!theme || theme === "emerald") {
    return ORIGINAL_EMERALD_AI_PALETTE;
  }

  if (theme === "custom") {
    const normalizedHex = parseColorToHex(customAccentColor);
    if (!normalizedHex) {
      return ORIGINAL_EMERALD_AI_PALETTE;
    }
    const rgb = hexToRgb(normalizedHex);
    if (!rgb) {
      return ORIGINAL_EMERALD_AI_PALETTE;
    }
    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b, 174);
    return buildLunoAiLogoPaletteFromHsl(h, s, l);
  }

  const preset = PRESET_THEME_BASE_HSL[theme];
  if (!preset) {
    return ORIGINAL_EMERALD_AI_PALETTE;
  }
  return buildLunoAiLogoPaletteFromHsl(preset.h, preset.s, preset.l);
}
