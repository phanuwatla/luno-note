/**
 * Shared annotation tool presets, color palettes, font sizes, and slider ranges
 * used across both PDF Editor and Infinite Canvas (LN-REUSE-01).
 */

export const ANNOTATION_STROKE_COLORS: readonly string[] = [
  "#000000",
  "#26A295",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#d946ef",
  "#ec4899",
  "#f43f5e",
  "#f97316",
  "#eab308",
  "#84cc16",
  "#10b981",
  "#14b8a6",
  "#64748b",
  "#ffffff",
];

export const ANNOTATION_HIGHLIGHT_COLORS: readonly string[] = [
  "#facc15",
  "#4ade80",
  "#38bdf8",
  "#f472b6",
  "#fb923c",
  "#c084fc",
  "#2dd4bf",
  "#f87171",
];

export const ANNOTATION_FONT_SIZES: readonly number[] = [
  10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48,
];

export const ANNOTATION_TOOL_DEFAULTS = {
  penColorLight: "#000000",
  penColorDark: "#ffffff",
  penWidth: 3,
  highlightColor: "#facc15",
  highlightWidth: 16,
  highlightOpacity: 0.4,
  eraserWidth: 20,
  fontSize: 16,
} as const;

export const ANNOTATION_TOOL_RANGES = {
  penWidth: { min: 1, max: 24, step: 1 },
  highlightWidth: { min: 8, max: 48, step: 1 },
  eraserWidth: { min: 8, max: 64, step: 1 },
} as const;

export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && HEX_COLOR_RE.test(value);
}
