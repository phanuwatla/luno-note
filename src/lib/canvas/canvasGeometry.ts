import type {
  CanvasAlignmentGuide,
  CanvasColor,
  CanvasEdgeStyle,
  CanvasNode,
  CanvasNodeShape,
  CanvasNodeSide,
  CanvasPoint,
  CanvasRect,
  CanvasStroke,
  CanvasViewport,
} from "./canvasTypes";
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from "./canvasSchema";
import { getShapeBorderAnchor } from "./canvasShapes";

export interface CanvasResolvedColor {
  border: string;
  surface: string;
  accent: string;
  text: string;
  badgeText: string;
}

const PRESET_COLOR_HEX: Record<string, string> = {
  "1": "#ef4444", // Red
  "2": "#f97316", // Orange
  "3": "#eab308", // Yellow
  "4": "#10b981", // Green
  "5": "#06b6d4", // Cyan
  "6": "#8b5cf6", // Purple
};

export const CANVAS_COLOR_PRESETS: Array<{ id: string; hex: string }> = [
  { id: "1", hex: PRESET_COLOR_HEX["1"] },
  { id: "2", hex: PRESET_COLOR_HEX["2"] },
  { id: "3", hex: PRESET_COLOR_HEX["3"] },
  { id: "4", hex: PRESET_COLOR_HEX["4"] },
  { id: "5", hex: PRESET_COLOR_HEX["5"] },
  { id: "6", hex: PRESET_COLOR_HEX["6"] },
];

/**
 * Resolves a JSON Canvas preset ("1".."6") or CSS color into harmonized surface/border/accent tokens.
 */
export function resolveCanvasColorToken(
  color?: CanvasColor,
  isDark = false
): CanvasResolvedColor | null {
  if (!color) return null;
  const hex = PRESET_COLOR_HEX[color] || color;
  if (hex.startsWith("#")) {
    const clean = hex.slice(1);
    const normalized =
      clean.length === 3
        ? clean
            .split("")
            .map((ch) => ch + ch)
            .join("")
        : clean.slice(0, 6);
    if (/^[0-9a-fA-F]{6}$/.test(normalized)) {
      const r = parseInt(normalized.slice(0, 2), 16);
      const g = parseInt(normalized.slice(2, 4), 16);
      const b = parseInt(normalized.slice(4, 6), 16);
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return {
        accent: `rgb(${r}, ${g}, ${b})`,
        border: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.68 : 0.62})`,
        surface: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.14 : 0.08})`,
        text: `rgb(${r}, ${g}, ${b})`,
        badgeText: luminance > 0.72 ? "#0f172a" : "#ffffff",
      };
    }
  }

  return {
    accent: hex,
    border: hex,
    surface: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.03)",
    text: hex,
    badgeText: "#ffffff",
  };
}

export function screenToWorld(screen: CanvasPoint, viewport: CanvasViewport): CanvasPoint {
  return {
    x: (screen.x - viewport.x) / viewport.zoom,
    y: (screen.y - viewport.y) / viewport.zoom,
  };
}

export function worldToScreen(world: CanvasPoint, viewport: CanvasViewport): CanvasPoint {
  return {
    x: world.x * viewport.zoom + viewport.x,
    y: world.y * viewport.zoom + viewport.y,
  };
}

/**
 * Zooms smoothly around a given screen anchor point (e.g., mouse cursor or viewport center).
 */
export function zoomViewportAtPoint(
  viewport: CanvasViewport,
  nextZoomRaw: number,
  anchorScreen: CanvasPoint
): CanvasViewport {
  const nextZoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, nextZoomRaw));
  const worldAtAnchor = screenToWorld(anchorScreen, viewport);
  return {
    zoom: nextZoom,
    x: anchorScreen.x - worldAtAnchor.x * nextZoom,
    y: anchorScreen.y - worldAtAnchor.y * nextZoom,
  };
}

/**
 * Computes a bounding box covering all nodes and strokes.
 */
export function computeContentBounds(
  nodes: CanvasNode[],
  strokes: CanvasStroke[] = []
): CanvasRect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    if (node.x < minX) minX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.x + node.width > maxX) maxX = node.x + node.width;
    if (node.y + node.height > maxY) maxY = node.y + node.height;
  }

  for (const stroke of strokes) {
    for (const pt of stroke.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Computes camera transform that neatly fits the provided nodes and strokes inside the container.
 */
export function computeFitViewport(
  nodes: CanvasNode[],
  strokes: CanvasStroke[],
  containerWidth: number,
  containerHeight: number,
  padding = 48,
  maxZoom = 1.2
): CanvasViewport {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return { x: 0, y: 0, zoom: 1 };
  }

  const bounds = computeContentBounds(nodes, strokes);
  if (!bounds) {
    return { x: containerWidth / 2, y: containerHeight / 2, zoom: 1 };
  }

  const availW = Math.max(80, containerWidth - padding * 2);
  const availH = Math.max(80, containerHeight - padding * 2);
  const fitZoom = Math.min(availW / bounds.width, availH / bounds.height, maxZoom);
  const zoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, fitZoom));

  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  return {
    zoom,
    x: containerWidth / 2 - centerX * zoom,
    y: containerHeight / 2 - centerY * zoom,
  };
}

/**
 * Viewport culling check to skip rendering off-screen cards on large boards (LN-PERF-02).
 */
export function isRectInViewport(
  rect: CanvasRect,
  viewport: CanvasViewport,
  containerWidth: number,
  containerHeight: number,
  bufferPx = 220
): boolean {
  if (containerWidth <= 0 || containerHeight <= 0) return true;
  const left = (-viewport.x - bufferPx) / viewport.zoom;
  const top = (-viewport.y - bufferPx) / viewport.zoom;
  const right = (containerWidth - viewport.x + bufferPx) / viewport.zoom;
  const bottom = (containerHeight - viewport.y + bufferPx) / viewport.zoom;

  return !(
    rect.x + rect.width < left ||
    rect.x > right ||
    rect.y + rect.height < top ||
    rect.y > bottom
  );
}

export function getNodeAnchorPoint(
  node: CanvasRect & { shape?: CanvasNodeShape },
  side: CanvasNodeSide
): CanvasPoint {
  return getShapeBorderAnchor(node, side);
}

export function getClosestNodeSide(
  node: CanvasRect & { shape?: CanvasNodeShape },
  targetPoint: CanvasPoint
): CanvasNodeSide {
  const sides: CanvasNodeSide[] = ["top", "right", "bottom", "left"];
  let bestSide: CanvasNodeSide = "right";
  let bestDist = Infinity;
  for (const side of sides) {
    const anchor = getNodeAnchorPoint(node, side);
    const dx = anchor.x - targetPoint.x;
    const dy = anchor.y - targetPoint.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      bestSide = side;
    }
  }
  return bestSide;
}

export function resolveAutoEdgeSides(
  fromNode: CanvasRect & { shape?: CanvasNodeShape },
  toNode: CanvasRect & { shape?: CanvasNodeShape },
  explicitFromSide?: CanvasNodeSide,
  explicitToSide?: CanvasNodeSide
): { fromSide: CanvasNodeSide; toSide: CanvasNodeSide } {
  const fromCenter = { x: fromNode.x + fromNode.width / 2, y: fromNode.y + fromNode.height / 2 };
  const toCenter = { x: toNode.x + toNode.width / 2, y: toNode.y + toNode.height / 2 };

  const dx = toCenter.x - fromCenter.x;
  const dy = toCenter.y - fromCenter.y;

  let autoFrom: CanvasNodeSide;
  let autoTo: CanvasNodeSide;
  if (Math.abs(dx) >= Math.abs(dy)) {
    autoFrom = dx >= 0 ? "right" : "left";
    autoTo = dx >= 0 ? "left" : "right";
  } else {
    autoFrom = dy >= 0 ? "bottom" : "top";
    autoTo = dy >= 0 ? "top" : "bottom";
  }

  return {
    fromSide: explicitFromSide || autoFrom,
    toSide: explicitToSide || autoTo,
  };
}

function getSideNormal(side: CanvasNodeSide): { nx: number; ny: number } {
  switch (side) {
    case "top":
      return { nx: 0, ny: -1 };
    case "right":
      return { nx: 1, ny: 0 };
    case "bottom":
      return { nx: 0, ny: 1 };
    case "left":
      return { nx: -1, ny: 0 };
  }
}

export interface ComputedEdgeGeometry {
  path: string;
  fromPoint: CanvasPoint;
  toPoint: CanvasPoint;
  midPoint: CanvasPoint;
  fromAngleDeg: number;
  toAngleDeg: number;
}

export interface EdgeGeometryOptions {
  trimStart?: number;
  trimEnd?: number;
}

/**
 * Computes SVG path, label midpoint, and arrow angles for bezier, straight, or orthogonal step connectors.
 * Optional `trimStart`/`trimEnd` shortens the rendered stroke slightly inside arrowheads so strokes
 * never blunt or poke through sharp arrow tips.
 */
export function computeEdgeGeometry(
  fromPoint: CanvasPoint,
  fromSide: CanvasNodeSide,
  toPoint: CanvasPoint,
  toSide: CanvasNodeSide,
  style: CanvasEdgeStyle = "bezier",
  options?: EdgeGeometryOptions
): ComputedEdgeGeometry {
  const dx = toPoint.x - fromPoint.x;
  const dy = toPoint.y - fromPoint.y;
  const dist = Math.hypot(dx, dy);
  const rawTrimStart = options?.trimStart ?? 0;
  const rawTrimEnd = options?.trimEnd ?? 0;
  const trimStart = dist > 8 ? Math.min(rawTrimStart, dist * 0.25) : 0;
  const trimEnd = dist > 8 ? Math.min(rawTrimEnd, dist * 0.25) : 0;

  if (style === "straight") {
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const ux = dist > 0 ? dx / dist : 0;
    const uy = dist > 0 ? dy / dist : 0;
    const pathStart = { x: fromPoint.x + ux * trimStart, y: fromPoint.y + uy * trimStart };
    const pathEnd = { x: toPoint.x - ux * trimEnd, y: toPoint.y - uy * trimEnd };
    return {
      path: `M ${pathStart.x} ${pathStart.y} L ${pathEnd.x} ${pathEnd.y}`,
      fromPoint,
      toPoint,
      midPoint: { x: (fromPoint.x + toPoint.x) / 2, y: (fromPoint.y + toPoint.y) / 2 },
      fromAngleDeg: angle + 180,
      toAngleDeg: angle,
    };
  }

  if (style === "step") {
    const stub = Math.min(36, Math.max(16, dist * 0.25));
    const n1 = getSideNormal(fromSide);
    const n2 = getSideNormal(toSide);
    const stepTrimStart = Math.min(trimStart, stub * 0.6);
    const stepTrimEnd = Math.min(trimEnd, stub * 0.6);
    const pathStart = { x: fromPoint.x + n1.nx * stepTrimStart, y: fromPoint.y + n1.ny * stepTrimStart };
    const pathEnd = { x: toPoint.x + n2.nx * stepTrimEnd, y: toPoint.y + n2.ny * stepTrimEnd };
    const p1 = { x: fromPoint.x + n1.nx * stub, y: fromPoint.y + n1.ny * stub };
    const p2 = { x: toPoint.x + n2.nx * stub, y: toPoint.y + n2.ny * stub };

    const pts: CanvasPoint[] = [pathStart, p1];
    const isFromHoriz = fromSide === "left" || fromSide === "right";
    const isToHoriz = toSide === "left" || toSide === "right";

    if (isFromHoriz && isToHoriz) {
      const midX = (p1.x + p2.x) / 2;
      pts.push({ x: midX, y: p1.y }, { x: midX, y: p2.y });
    } else if (!isFromHoriz && !isToHoriz) {
      const midY = (p1.y + p2.y) / 2;
      pts.push({ x: p1.x, y: midY }, { x: p2.x, y: midY });
    } else if (isFromHoriz && !isToHoriz) {
      pts.push({ x: p2.x, y: p1.y });
    } else {
      pts.push({ x: p1.x, y: p2.y });
    }
    pts.push(p2, pathEnd);

    const path = pts
      .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${Math.round(pt.x * 10) / 10} ${Math.round(pt.y * 10) / 10}`)
      .join(" ");
    const midIdx = Math.floor(pts.length / 2);
    const a = pts[midIdx - 1];
    const b = pts[midIdx];
    const toAngle = (Math.atan2(toPoint.y - p2.y, toPoint.x - p2.x) * 180) / Math.PI;
    const fromAngle = (Math.atan2(fromPoint.y - p1.y, fromPoint.x - p1.x) * 180) / Math.PI;

    return {
      path,
      fromPoint,
      toPoint,
      midPoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      fromAngleDeg: fromAngle,
      toAngleDeg: toAngle,
    };
  }

  // Smooth cubic bezier curve
  const handleOffset = Math.min(180, Math.max(48, dist * 0.42));
  const n1 = getSideNormal(fromSide);
  const n2 = getSideNormal(toSide);

  const c1 = { x: fromPoint.x + n1.nx * handleOffset, y: fromPoint.y + n1.ny * handleOffset };
  const c2 = { x: toPoint.x + n2.nx * handleOffset, y: toPoint.y + n2.ny * handleOffset };
  const bezTrimStart = Math.min(trimStart, handleOffset * 0.25);
  const bezTrimEnd = Math.min(trimEnd, handleOffset * 0.25);
  const pathStart = { x: fromPoint.x + n1.nx * bezTrimStart, y: fromPoint.y + n1.ny * bezTrimStart };
  const pathEnd = { x: toPoint.x + n2.nx * bezTrimEnd, y: toPoint.y + n2.ny * bezTrimEnd };

  // Cubic Bezier midpoint at t = 0.5
  const midX = 0.125 * fromPoint.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * toPoint.x;
  const midY = 0.125 * fromPoint.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * toPoint.y;

  const toAngleDeg = (Math.atan2(toPoint.y - c2.y, toPoint.x - c2.x) * 180) / Math.PI;
  const fromAngleDeg = (Math.atan2(fromPoint.y - c1.y, fromPoint.x - c1.x) * 180) / Math.PI;

  return {
    path: `M ${pathStart.x} ${pathStart.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${pathEnd.x} ${pathEnd.y}`,
    fromPoint,
    toPoint,
    midPoint: { x: midX, y: midY },
    fromAngleDeg,
    toAngleDeg,
  };
}

/**
 * Checks whether two rectangles overlap (used for Marquee selection).
 */
export function rectsIntersect(a: CanvasRect, b: CanvasRect): boolean {
  return !(
    a.x + a.width < b.x ||
    a.x > b.x + b.width ||
    a.y + a.height < b.y ||
    a.y > b.y + b.height
  );
}

/**
 * Returns non-group (or nested smaller group) nodes whose centers fall inside the target group.
 */
export function findNodesInsideGroup(group: CanvasNode, allNodes: CanvasNode[]): CanvasNode[] {
  if (group.type !== "group") return [];
  return allNodes.filter((n) => {
    if (n.id === group.id) return false;
    if (n.type === "group" && n.width * n.height >= group.width * group.height) {
      return false;
    }
    const cx = n.x + n.width / 2;
    const cy = n.y + n.height / 2;
    return (
      cx >= group.x &&
      cx <= group.x + group.width &&
      cy >= group.y &&
      cy <= group.y + group.height
    );
  });
}

/**
 * Computes optional grid snap + smart alignment guides against nearby sibling nodes.
 */
export function computeSnapPosition(
  movingRect: CanvasRect,
  otherNodes: CanvasNode[],
  options: {
    gridSize?: number;
    snapToGrid?: boolean;
    snapThreshold?: number;
  } = {}
): { x: number; y: number; guides: CanvasAlignmentGuide[] } {
  const { gridSize = 20, snapToGrid = false, snapThreshold = 6 } = options;
  let nextX = movingRect.x;
  let nextY = movingRect.y;
  const guides: CanvasAlignmentGuide[] = [];

  if (snapToGrid && gridSize > 0) {
    nextX = Math.round(nextX / gridSize) * gridSize;
    nextY = Math.round(nextY / gridSize) * gridSize;
  }

  let bestDx = Infinity;
  let snappedXVal: number | null = null;
  let bestGuideX: CanvasAlignmentGuide | null = null;

  let bestDy = Infinity;
  let snappedYVal: number | null = null;
  let bestGuideY: CanvasAlignmentGuide | null = null;

  const movingEdgesX = [
    { offset: 0, val: movingRect.x },
    { offset: movingRect.width / 2, val: movingRect.x + movingRect.width / 2 },
    { offset: movingRect.width, val: movingRect.x + movingRect.width },
  ];
  const movingEdgesY = [
    { offset: 0, val: movingRect.y },
    { offset: movingRect.height / 2, val: movingRect.y + movingRect.height / 2 },
    { offset: movingRect.height, val: movingRect.y + movingRect.height },
  ];

  for (const other of otherNodes) {
    const otherXs = [other.x, other.x + other.width / 2, other.x + other.width];
    for (const m of movingEdgesX) {
      for (const ox of otherXs) {
        const diff = Math.abs(m.val - ox);
        if (diff <= snapThreshold && diff < bestDx) {
          bestDx = diff;
          snappedXVal = ox - m.offset;
          bestGuideX = {
            axis: "x",
            position: ox,
            start: Math.min(movingRect.y, other.y) - 16,
            end: Math.max(movingRect.y + movingRect.height, other.y + other.height) + 16,
          };
        }
      }
    }

    const otherYs = [other.y, other.y + other.height / 2, other.y + other.height];
    for (const m of movingEdgesY) {
      for (const oy of otherYs) {
        const diff = Math.abs(m.val - oy);
        if (diff <= snapThreshold && diff < bestDy) {
          bestDy = diff;
          snappedYVal = oy - m.offset;
          bestGuideY = {
            axis: "y",
            position: oy,
            start: Math.min(movingRect.x, other.x) - 16,
            end: Math.max(movingRect.x + movingRect.width, other.x + other.width) + 16,
          };
        }
      }
    }
  }

  if (snappedXVal !== null && bestGuideX) {
    nextX = snappedXVal;
    guides.push(bestGuideX);
  }
  if (snappedYVal !== null && bestGuideY) {
    nextY = snappedYVal;
    guides.push(bestGuideY);
  }

  return {
    x: Math.round(nextX),
    y: Math.round(nextY),
    guides,
  };
}

/**
 * Hit-tests a freehand stroke against a world coordinate point (used by stroke eraser).
 */
export function hitTestStroke(stroke: CanvasStroke, point: CanvasPoint, tolerance = 10): boolean {
  const r = tolerance + stroke.width / 2;
  const rSq = r * r;
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const dx = point.x - pts[0].x;
    const dy = point.y - pts[0].y;
    return dx * dx + dy * dy <= rSq;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segDx = b.x - a.x;
    const segDy = b.y - a.y;
    const lenSq = segDx * segDx + segDy * segDy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((point.x - a.x) * segDx + (point.y - a.y) * segDy) / lenSq));
    }
    const projX = a.x + t * segDx;
    const projY = a.y + t * segDy;
    const dx = point.x - projX;
    const dy = point.y - projY;
    if (dx * dx + dy * dy <= rSq) {
      return true;
    }
  }

  return false;
}

const TARGET_MIN_WEB_WIDTH_PX = 500;

/**
 * Computes a responsive web zoom/scale factor so embedded websites adapt smoothly
 * to the Canvas link card's width and height without clipping horizontally on narrow cards.
 */
export function computeResponsiveWebScale(width: number, height: number): number {
  if (!width || !Number.isFinite(width) || width <= 0) return 0.85;
  const widthScale = Math.min(0.9, Math.max(0.42, width / TARGET_MIN_WEB_WIDTH_PX));
  if (height > 0 && Number.isFinite(height) && height < 210) {
    return Math.min(widthScale, Math.max(0.42, height / 260));
  }
  return widthScale;
}
