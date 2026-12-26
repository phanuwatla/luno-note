import { hexToRgb, rgbToHex } from "@/lib/colorUtils";
import {
  resolveLunoAiLogoPalette,
  resolveLunoLogoPalette,
  type LunoLogoThemeId,
} from "@/lib/lunoLogoPalette";

export type LunoAiClickAnimationId = "spin-360" | "double-bounce" | "star-toss";

export interface LunoAiClickAnimationMeta {
  readonly id: LunoAiClickAnimationId;
  /** Exact SMIL duration in milliseconds (matches `data-ms` in each source SVG). */
  readonly durationMs: number;
}

export const LUNO_AI_CLICK_ANIMATIONS: readonly LunoAiClickAnimationMeta[] = [
  { id: "spin-360", durationMs: 1_200 },
  { id: "double-bounce", durationMs: 1_320 },
  { id: "star-toss", durationMs: 1_750 },
] as const;

type SvgRawModule = { default: string };

/**
 * Strictly lazy dynamic imports so none of the 3 click-animation SVGs
 * (especially the 1.94 MB 3D spin asset) are loaded until the user clicks.
 */
const CLICK_ANIMATION_LOADERS: Record<LunoAiClickAnimationId, () => Promise<SvgRawModule>> = {
  "spin-360": () => import("@/assets/luno-ai/click-01-spin-360.svg?raw"),
  "double-bounce": () => import("@/assets/luno-ai/click-02-double-bounce.svg?raw"),
  "star-toss": () => import("@/assets/luno-ai/click-03-star-toss.svg?raw"),
};

const rawSvgCache = new Map<LunoAiClickAnimationId, string>();
const inFlightLoads = new Map<LunoAiClickAnimationId, Promise<string>>();

/**
 * Randomly selects one of the 3 click animations.
 * When `lastPlayedId` is provided, picks uniformly among the remaining animations
 * so consecutive clicks feel varied while preserving uniform long-run distribution.
 */
export function pickRandomLunoAiClickAnimation(
  lastPlayedId?: LunoAiClickAnimationId | null,
  randomFn: () => number = Math.random
): LunoAiClickAnimationMeta {
  const pool =
    lastPlayedId && LUNO_AI_CLICK_ANIMATIONS.length > 1
      ? LUNO_AI_CLICK_ANIMATIONS.filter((item) => item.id !== lastPlayedId)
      : LUNO_AI_CLICK_ANIMATIONS;
  const raw = randomFn();
  const normalized = Number.isFinite(raw) ? Math.min(0.9999999, Math.max(0, raw)) : 0;
  const index = Math.floor(normalized * pool.length);
  return pool[index] ?? pool[0];
}

function stripAnyScriptBlocks(svgMarkup: string): string {
  return svgMarkup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
}

/**
 * Loads ONLY the requested click-animation SVG on demand and caches it in memory.
 */
export async function loadLunoAiClickAnimationSvg(id: LunoAiClickAnimationId): Promise<string> {
  const cached = rawSvgCache.get(id);
  if (cached !== undefined) {
    return cached;
  }

  const existing = inFlightLoads.get(id);
  if (existing) {
    return existing;
  }

  const loader = CLICK_ANIMATION_LOADERS[id];
  const loadPromise = loader()
    .then((mod) => {
      const sanitized = stripAnyScriptBlocks(typeof mod?.default === "string" ? mod.default : "");
      if (!sanitized) {
        throw new Error(`Empty click animation SVG for "${id}"`);
      }
      rawSvgCache.set(id, sanitized);
      return sanitized;
    })
    .finally(() => {
      inFlightLoads.delete(id);
    });

  inFlightLoads.set(id, loadPromise);
  return loadPromise;
}

export function isLunoAiClickAnimationLoaded(id: LunoAiClickAnimationId): boolean {
  return rawSvgCache.has(id);
}

export function clearLunoAiClickAnimationCache(): void {
  rawSvgCache.clear();
  inFlightLoads.clear();
}

function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return hexA.toUpperCase();
  const t = Math.min(1, Math.max(0, ratioB));
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return rgbToHex(r, g, bl).toUpperCase();
}

/**
 * Adapts the SVG gradient stops inside `<defs>` to match Luno Note's active accent theme.
 * - `"emerald"` keeps the exact original SVG untouched.
 * - Other presets & custom hex accents replace only the `<defs>` slice (< 2 KB)
 *   in a single pass, taking < 0.1 ms even on the 1.94 MB spin SVG.
 */
export function applyThemeToLunoAiClickAnimationSvg(
  rawSvg: string,
  theme: LunoLogoThemeId = "emerald",
  customAccentColor?: string
): string {
  if (!rawSvg || !theme || theme === "emerald") {
    return rawSvg;
  }

  const defsStart = rawSvg.indexOf("<defs>");
  const defsEnd = rawSvg.indexOf("</defs>");
  if (defsStart === -1 || defsEnd === -1 || defsEnd <= defsStart) {
    return rawSvg;
  }

  const aiPalette = resolveLunoAiLogoPalette(theme, customAccentColor);
  const logoPalette = resolveLunoLogoPalette(theme, customAccentColor);

  const colorMap: Record<string, string> = {
    // Core 2D crescent-body, radial light, and sparkle gradients
    "#A0F4BC": aiPalette.mint[0],
    "#56DDB0": aiPalette.mint[1],
    "#189986": aiPalette.mint[2],
    "#E0FFD2": aiPalette.light,
    "#7DE7B2": aiPalette.sparkle[0],
    "#22A68B": aiPalette.sparkle[1],
    // 3D puff base stops (Spin-360)
    "#A4F2C2": mixHexColors(aiPalette.mint[0], aiPalette.mint[1], 0.08),
    "#62DBAE": mixHexColors(aiPalette.mint[1], aiPalette.mint[0], 0.12),
    "#32B89A": mixHexColors(aiPalette.mint[1], aiPalette.mint[2], 0.56),
    "#219780": mixHexColors(aiPalette.mint[2], logoPalette.base[2], 0.15),
    // 3D puff rim-highlight and deep-shadow shading stops
    "#B1F6D2": mixHexColors(aiPalette.mint[0], aiPalette.light, 0.35),
    "#D6FFE0": mixHexColors(aiPalette.light, "#FFFFFF", 0.12),
    "#087C69": logoPalette.notch,
    "#0C7266": logoPalette.seam,
    // 3D puff specular sheen stops
    "#E4FFD5": mixHexColors(aiPalette.light, "#FFFFFF", 0.18),
    "#D7FFD3": aiPalette.light,
    "#CDFED6": mixHexColors(aiPalette.light, aiPalette.mint[0], 0.32),
    "#C6FDE1": mixHexColors(aiPalette.light, aiPalette.mint[0], 0.45),
  };

  const defsSlice = rawSvg.slice(defsStart, defsEnd);
  const recoloredDefs = defsSlice.replace(/#[0-9A-Fa-f]{6}/g, (match) => {
    const replacement = colorMap[match.toUpperCase()];
    return replacement ?? match;
  });

  return `${rawSvg.slice(0, defsStart)}${recoloredDefs}${rawSvg.slice(defsEnd)}`;
}

export interface LunoAiClickAnimationObjectUrl {
  readonly url: string;
  readonly revoke: () => void;
}

/**
 * Wraps the sanitized SVG markup in an isolated `image/svg+xml` URL so `<img>`
 * starts SMIL cleanly at `0s`, plays once without looping, and never executes scripts.
 */
export function createLunoAiClickAnimationUrl(svgMarkup: string): LunoAiClickAnimationObjectUrl {
  const safeSvg = stripAnyScriptBlocks(svgMarkup);
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const blob = new Blob([safeSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    let revoked = false;
    return {
      url,
      revoke: () => {
        if (revoked) return;
        revoked = true;
        if (typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
      },
    };
  }

  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`,
    revoke: () => {},
  };
}
