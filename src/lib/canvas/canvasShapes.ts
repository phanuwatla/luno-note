import type { CanvasNodeShape } from "./canvasTypes";

export interface CanvasShapeDefinition {
  id: CanvasNodeShape;
  category: "flowchart" | "basic";
  defaultWidth: number;
  defaultHeight: number;
  minComfortableWidth: number;
  minComfortableHeight: number;
}

export const CANVAS_SHAPE_CATALOG: CanvasShapeDefinition[] = [
  // Flowchart essentials
  { id: "rect", category: "flowchart", defaultWidth: 220, defaultHeight: 84, minComfortableWidth: 160, minComfortableHeight: 64 },
  { id: "pill", category: "flowchart", defaultWidth: 200, defaultHeight: 68, minComfortableWidth: 150, minComfortableHeight: 56 },
  { id: "diamond", category: "flowchart", defaultWidth: 200, defaultHeight: 132, minComfortableWidth: 160, minComfortableHeight: 112 },
  { id: "parallelogram", category: "flowchart", defaultWidth: 230, defaultHeight: 88, minComfortableWidth: 170, minComfortableHeight: 68 },
  { id: "cylinder", category: "flowchart", defaultWidth: 180, defaultHeight: 128, minComfortableWidth: 140, minComfortableHeight: 104 },
  { id: "document", category: "flowchart", defaultWidth: 220, defaultHeight: 112, minComfortableWidth: 160, minComfortableHeight: 88 },
  { id: "hexagon", category: "flowchart", defaultWidth: 220, defaultHeight: 100, minComfortableWidth: 160, minComfortableHeight: 80 },
  // Basic & diagram shapes
  { id: "circle", category: "basic", defaultWidth: 150, defaultHeight: 150, minComfortableWidth: 120, minComfortableHeight: 120 },
  { id: "triangle", category: "basic", defaultWidth: 180, defaultHeight: 150, minComfortableWidth: 140, minComfortableHeight: 116 },
  { id: "cloud", category: "basic", defaultWidth: 240, defaultHeight: 136, minComfortableWidth: 176, minComfortableHeight: 104 },
];

export const ALL_CANVAS_NODE_SHAPES: CanvasNodeShape[] = [
  "card",
  "sticky",
  ...CANVAS_SHAPE_CATALOG.map((item) => item.id),
];

const VECTOR_SHAPE_SET = new Set<CanvasNodeShape>([
  "diamond",
  "parallelogram",
  "hexagon",
  "cylinder",
  "document",
  "circle",
  "triangle",
  "cloud",
]);

const GEOMETRIC_TEXT_SHAPE_SET = new Set<CanvasNodeShape>([
  "rect",
  "pill",
  "diamond",
  "parallelogram",
  "hexagon",
  "cylinder",
  "document",
  "circle",
  "triangle",
  "cloud",
]);

export interface CanvasShapeSvgSpec {
  /** Closed outer boundary path (used for background fill, tint fill, and outer border). */
  outlinePath: string;
  /** Optional interior stroke-only detail paths (such as the top rim of a cylinder). */
  detailPaths: string[];
}

export function getShapeDefinition(shape?: CanvasNodeShape): CanvasShapeDefinition | undefined {
  if (!shape) return undefined;
  return CANVAS_SHAPE_CATALOG.find((item) => item.id === shape);
}

/**
 * Returns true when `shape` renders via SVG vector geometry rather than standard CSS box borders.
 */
export function isVectorCanvasShape(shape?: CanvasNodeShape): boolean {
  return Boolean(shape && VECTOR_SHAPE_SET.has(shape));
}

/**
 * Returns true when text inside the node should be centered (flowchart & geometric shapes).
 */
export function isCenteredShapeText(shape?: CanvasNodeShape): boolean {
  return Boolean(shape && GEOMETRIC_TEXT_SHAPE_SET.has(shape));
}

export function getShapeDefaultDimensions(shape?: CanvasNodeShape): { width: number; height: number } {
  if (shape === "sticky") return { width: 220, height: 96 };
  const def = getShapeDefinition(shape);
  if (def) return { width: def.defaultWidth, height: def.defaultHeight };
  return { width: 280, height: 56 };
}

/**
 * Computes comfortable pixel padding inside a shape so text remains safely inside angled/curved borders.
 */
export function getShapeTextPadding(
  shape: CanvasNodeShape | undefined,
  width: number,
  height: number,
): { top: number; right: number; bottom: number; left: number } {
  switch (shape) {
    case "diamond":
      return {
        top: Math.max(18, Math.round(height * 0.2)),
        right: Math.max(26, Math.round(width * 0.22)),
        bottom: Math.max(18, Math.round(height * 0.2)),
        left: Math.max(26, Math.round(width * 0.22)),
      };
    case "triangle":
      return {
        top: Math.max(28, Math.round(height * 0.34)),
        right: Math.max(24, Math.round(width * 0.21)),
        bottom: Math.max(12, Math.round(height * 0.1)),
        left: Math.max(24, Math.round(width * 0.21)),
      };
    case "parallelogram": {
      const skewPad = Math.max(18, Math.round(Math.min(width * 0.18, height * 0.45) + 8));
      return { top: 10, right: skewPad, bottom: 10, left: skewPad };
    }
    case "hexagon": {
      const wingPad = Math.max(20, Math.round(Math.min(width * 0.16, height * 0.4) + 6));
      return { top: 10, right: wingPad, bottom: 10, left: wingPad };
    }
    case "cylinder": {
      const lidH = Math.max(14, Math.round(Math.min(height * 0.16, 22) * 1.9));
      return { top: lidH + 4, right: 16, bottom: 14, left: 16 };
    }
    case "document": {
      const waveH = Math.max(14, Math.round(Math.min(height * 0.16, 20) * 1.4));
      return { top: 12, right: 16, bottom: waveH + 6, left: 16 };
    }
    case "circle":
      return {
        top: Math.max(14, Math.round(height * 0.15)),
        right: Math.max(18, Math.round(width * 0.15)),
        bottom: Math.max(14, Math.round(height * 0.15)),
        left: Math.max(18, Math.round(width * 0.15)),
      };
    case "cloud":
      return {
        top: Math.max(20, Math.round(height * 0.24)),
        right: Math.max(26, Math.round(width * 0.18)),
        bottom: Math.max(16, Math.round(height * 0.18)),
        left: Math.max(26, Math.round(width * 0.18)),
      };
    case "pill":
      return { top: 10, right: 24, bottom: 10, left: 24 };
    default:
      if (height <= 72) {
        return { top: 10, right: 14, bottom: 10, left: 14 };
      }
      return { top: 14, right: 14, bottom: 14, left: 14 };
  }
}

const fmt = (n: number) => Math.round(n * 100) / 100;

/**
 * Generates exact-pixel SVG paths for any Canvas shape within a `width x height` box.
 * Shared across live Canvas rendering, toolbar icons, and SVG/PNG exports.
 */
export function buildCanvasShapeSvgSpec(
  shape: CanvasNodeShape | undefined,
  width: number,
  height: number,
  inset = 1.25,
): CanvasShapeSvgSpec {
  const safeW = Math.max(8, width);
  const safeH = Math.max(8, height);
  const x0 = inset;
  const y0 = inset;
  const x1 = safeW - inset;
  const y1 = safeH - inset;
  const iw = Math.max(2, x1 - x0);
  const ih = Math.max(2, y1 - y0);
  const cx = safeW / 2;
  const cy = safeH / 2;

  switch (shape) {
    case "diamond":
      return {
        outlinePath: `M ${fmt(cx)} ${fmt(y0)} L ${fmt(x1)} ${fmt(cy)} L ${fmt(cx)} ${fmt(y1)} L ${fmt(x0)} ${fmt(cy)} Z`,
        detailPaths: [],
      };

    case "parallelogram": {
      const skew = Math.min(iw * 0.22, ih * 0.55);
      return {
        outlinePath: `M ${fmt(x0 + skew)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y0)} L ${fmt(x1 - skew)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y1)} Z`,
        detailPaths: [],
      };
    }

    case "hexagon": {
      const wing = Math.min(iw * 0.18, ih * 0.45);
      return {
        outlinePath: `M ${fmt(x0 + wing)} ${fmt(y0)} L ${fmt(x1 - wing)} ${fmt(y0)} L ${fmt(x1)} ${fmt(cy)} L ${fmt(x1 - wing)} ${fmt(y1)} L ${fmt(x0 + wing)} ${fmt(y1)} L ${fmt(x0)} ${fmt(cy)} Z`,
        detailPaths: [],
      };
    }

    case "cylinder": {
      const rx = iw / 2;
      const ry = Math.min(ih * 0.16, 22);
      const topY = y0 + ry;
      const botY = y1 - ry;
      return {
        outlinePath: `M ${fmt(x0)} ${fmt(topY)} A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x1)} ${fmt(topY)} L ${fmt(x1)} ${fmt(botY)} A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x0)} ${fmt(botY)} Z`,
        detailPaths: [`M ${fmt(x0)} ${fmt(topY)} A ${fmt(rx)} ${fmt(ry)} 0 0 0 ${fmt(x1)} ${fmt(topY)}`],
      };
    }

    case "document": {
      const wave = Math.min(ih * 0.16, 20);
      const baseY = y1 - wave;
      return {
        outlinePath: `M ${fmt(x0)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y0)} L ${fmt(x1)} ${fmt(baseY)} Q ${fmt(x0 + iw * 0.75)} ${fmt(baseY - wave)} ${fmt(cx)} ${fmt(baseY)} Q ${fmt(x0 + iw * 0.25)} ${fmt(y1)} ${fmt(x0)} ${fmt(baseY)} Z`,
        detailPaths: [],
      };
    }

    case "circle": {
      const rx = iw / 2;
      const ry = ih / 2;
      return {
        outlinePath: `M ${fmt(cx)} ${fmt(y0)} A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(cx)} ${fmt(y1)} A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(cx)} ${fmt(y0)} Z`,
        detailPaths: [],
      };
    }

    case "triangle":
      return {
        outlinePath: `M ${fmt(cx)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y1)} Z`,
        detailPaths: [],
      };

    case "cloud": {
      const px = (t: number) => fmt(x0 + iw * t);
      const py = (t: number) => fmt(y0 + ih * t);
      return {
        outlinePath: [
          `M ${px(0.22)} ${py(0.86)}`,
          `C ${px(0.06)} ${py(0.86)}, ${px(0.02)} ${py(0.7)}, ${px(0.09)} ${py(0.57)}`,
          `C ${px(0.05)} ${py(0.42)}, ${px(0.16)} ${py(0.29)}, ${px(0.3)} ${py(0.31)}`,
          `C ${px(0.37)} ${py(0.11)}, ${px(0.64)} ${py(0.1)}, ${px(0.72)} ${py(0.29)}`,
          `C ${px(0.88)} ${py(0.27)}, ${px(0.97)} ${py(0.43)}, ${px(0.91)} ${py(0.58)}`,
          `C ${px(0.97)} ${py(0.73)}, ${px(0.89)} ${py(0.86)}, ${px(0.76)} ${py(0.86)}`,
          "Z",
        ].join(" "),
        detailPaths: [],
      };
    }

    case "pill": {
      const r = Math.min(iw / 2, ih / 2);
      return {
        outlinePath: `M ${fmt(x0 + r)} ${fmt(y0)} L ${fmt(x1 - r)} ${fmt(y0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1 - r)} ${fmt(y1)} L ${fmt(x0 + r)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0 + r)} ${fmt(y0)} Z`,
        detailPaths: [],
      };
    }

    case "rect":
    default: {
      const r = Math.min(shape === "rect" ? 8 : 12, iw / 4, ih / 4);
      return {
        outlinePath: `M ${fmt(x0 + r)} ${fmt(y0)} L ${fmt(x1 - r)} ${fmt(y0)} Q ${fmt(x1)} ${fmt(y0)} ${fmt(x1)} ${fmt(y0 + r)} L ${fmt(x1)} ${fmt(y1 - r)} Q ${fmt(x1)} ${fmt(y1)} ${fmt(x1 - r)} ${fmt(y1)} L ${fmt(x0 + r)} ${fmt(y1)} Q ${fmt(x0)} ${fmt(y1)} ${fmt(x0)} ${fmt(y1 - r)} L ${fmt(x0)} ${fmt(y0 + r)} Q ${fmt(x0)} ${fmt(y0)} ${fmt(x0 + r)} ${fmt(y0)} Z`,
        detailPaths: [],
      };
    }
  }
}

/**
 * Returns the visual anchor point on a node border, accounting for slanted shape edges
 * such as triangles and parallelograms.
 */
export function getShapeBorderAnchor(
  rect: { x: number; y: number; width: number; height: number; shape?: CanvasNodeShape },
  side: "top" | "right" | "bottom" | "left",
): { x: number; y: number } {
  if (rect.shape === "triangle") {
    if (side === "left") return { x: rect.x + rect.width * 0.25, y: rect.y + rect.height / 2 };
    if (side === "right") return { x: rect.x + rect.width * 0.75, y: rect.y + rect.height / 2 };
  }
  if (rect.shape === "parallelogram") {
    const skew = Math.min(rect.width * 0.22, rect.height * 0.55);
    if (side === "left") return { x: rect.x + skew / 2, y: rect.y + rect.height / 2 };
    if (side === "right") return { x: rect.x + rect.width - skew / 2, y: rect.y + rect.height / 2 };
  }
  switch (side) {
    case "top":
      return { x: rect.x + rect.width / 2, y: rect.y };
    case "right":
      return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
    case "bottom":
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
    case "left":
      return { x: rect.x, y: rect.y + rect.height / 2 };
  }
}
