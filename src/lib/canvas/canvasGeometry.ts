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
  CanvasStrokeTool,
  CanvasViewport,
} from "./canvasTypes";
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from "./canvasSchema";
import { getShapeBorderAnchor } from "./canvasShapes";
import { getContrastForeground } from "@/lib/colorContrast";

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
      return {
        accent: `rgb(${r}, ${g}, ${b})`,
        border: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.68 : 0.62})`,
        surface: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.14 : 0.08})`,
        text: `rgb(${r}, ${g}, ${b})`,
        badgeText: getContrastForeground(`#${normalized}`),
      };
    }
  }

  return {
    accent: hex,
    border: hex,
    surface: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.03)",
    text: hex,
    badgeText: getContrastForeground(hex),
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

    // Place label at true arc-length midpoint of the orthogonal polyline
    let totalLen = 0;
    const segLens: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      segLens.push(segLen);
      totalLen += segLen;
    }
    let midPoint: CanvasPoint = {
      x: (fromPoint.x + toPoint.x) / 2,
      y: (fromPoint.y + toPoint.y) / 2,
    };
    if (totalLen > 0) {
      let remaining = totalLen / 2;
      for (let i = 0; i < segLens.length; i++) {
        const segLen = segLens[i];
        if (remaining <= segLen || i === segLens.length - 1) {
          const t = segLen > 0 ? Math.max(0, Math.min(1, remaining / segLen)) : 0.5;
          midPoint = {
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
          };
          break;
        }
        remaining -= segLen;
      }
    }

    const toAngle = (Math.atan2(toPoint.y - p2.y, toPoint.x - p2.x) * 180) / Math.PI;
    const fromAngle = (Math.atan2(fromPoint.y - p1.y, fromPoint.x - p1.x) * 180) / Math.PI;

    return {
      path,
      fromPoint,
      toPoint,
      midPoint,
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
export type CanvasGroupLayoutAction =
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "alignTop"
  | "alignMiddle"
  | "alignBottom"
  | "arrangeRow"
  | "arrangeColumn"
  | "arrangeGrid"
  | "distributeHorizontal"
  | "distributeVertical"
  | "justifyHorizontally"
  | "justifyVertically";

/**
 * Aligns, arranges, distributes, or justifies all child nodes inside a Group node.
 * Returns a new nodes array (or the original array if the group has no children).
 */
export function arrangeGroupChildren(
  group: CanvasNode,
  allNodes: CanvasNode[],
  action: CanvasGroupLayoutAction
): CanvasNode[] {
  if (group.type !== "group") return allNodes;
  const children = findNodesInsideGroup(group, allNodes);
  if (children.length === 0) return allNodes;

  const PAD = 24;
  const GAP = 20;
  const innerX = group.x + PAD;
  const innerY = group.y + PAD;
  const innerW = Math.max(80, group.width - PAD * 2);
  const innerH = Math.max(60, group.height - PAD * 2);

  const updates = new Map<string, Partial<CanvasNode>>();
  let nextGroupWidth = group.width;
  let nextGroupHeight = group.height;

  switch (action) {
    case "alignLeft":
      for (const c of children) {
        updates.set(c.id, { x: Math.round(innerX) });
      }
      break;

    case "alignCenter":
      for (const c of children) {
        updates.set(c.id, { x: Math.round(group.x + (group.width - c.width) / 2) });
      }
      break;

    case "alignRight":
      for (const c of children) {
        updates.set(c.id, { x: Math.round(group.x + group.width - PAD - c.width) });
      }
      break;

    case "alignTop":
      for (const c of children) {
        updates.set(c.id, { y: Math.round(innerY) });
      }
      break;

    case "alignMiddle":
      for (const c of children) {
        updates.set(c.id, { y: Math.round(group.y + (group.height - c.height) / 2) });
      }
      break;

    case "alignBottom":
      for (const c of children) {
        updates.set(c.id, { y: Math.round(group.y + group.height - PAD - c.height) });
      }
      break;

    case "arrangeRow": {
      const sorted = [...children].sort((a, b) => a.x - b.x || a.y - b.y);
      const maxH = Math.max(...sorted.map((c) => c.height));
      let cursorX = innerX;
      for (const c of sorted) {
        updates.set(c.id, {
          x: Math.round(cursorX),
          y: Math.round(innerY + (maxH - c.height) / 2),
        });
        cursorX += c.width + GAP;
      }
      const totalW = cursorX - GAP - innerX;
      nextGroupWidth = Math.max(group.width, Math.round(totalW + PAD * 2));
      nextGroupHeight = Math.max(group.height, Math.round(maxH + PAD * 2));
      break;
    }

    case "arrangeColumn": {
      const sorted = [...children].sort((a, b) => a.y - b.y || a.x - b.x);
      const maxW = Math.max(...sorted.map((c) => c.width));
      let cursorY = innerY;
      for (const c of sorted) {
        updates.set(c.id, {
          x: Math.round(innerX + (maxW - c.width) / 2),
          y: Math.round(cursorY),
        });
        cursorY += c.height + GAP;
      }
      const totalH = cursorY - GAP - innerY;
      nextGroupWidth = Math.max(group.width, Math.round(maxW + PAD * 2));
      nextGroupHeight = Math.max(group.height, Math.round(totalH + PAD * 2));
      break;
    }

    case "arrangeGrid": {
      const sorted = [...children].sort(
        (a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x
      );
      const cols = Math.max(1, Math.ceil(Math.sqrt(sorted.length)));
      const rows = Math.ceil(sorted.length / cols);
      const colWidths = Array.from({ length: cols }, () => 0);
      const rowHeights = Array.from({ length: rows }, () => 0);

      sorted.forEach((c, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        colWidths[col] = Math.max(colWidths[col], c.width);
        rowHeights[row] = Math.max(rowHeights[row], c.height);
      });

      const colStarts: number[] = [];
      let cx = innerX;
      for (let col = 0; col < cols; col++) {
        colStarts.push(cx);
        cx += colWidths[col] + GAP;
      }

      const rowStarts: number[] = [];
      let cy = innerY;
      for (let row = 0; row < rows; row++) {
        rowStarts.push(cy);
        cy += rowHeights[row] + GAP;
      }

      sorted.forEach((c, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        updates.set(c.id, {
          x: Math.round(colStarts[col] + (colWidths[col] - c.width) / 2),
          y: Math.round(rowStarts[row] + (rowHeights[row] - c.height) / 2),
        });
      });

      const totalW = cx - GAP - innerX;
      const totalH = cy - GAP - innerY;
      nextGroupWidth = Math.max(group.width, Math.round(totalW + PAD * 2));
      nextGroupHeight = Math.max(group.height, Math.round(totalH + PAD * 2));
      break;
    }

    case "distributeHorizontal": {
      if (children.length < 2) return allNodes;
      const sorted = [...children].sort((a, b) => a.x - b.x || a.y - b.y);
      const sumW = sorted.reduce((acc, c) => acc + c.width, 0);
      if (sorted.length === 2) {
        const gap = Math.max(GAP, (innerW - sumW) / 3);
        updates.set(sorted[0].id, { x: Math.round(innerX + gap) });
        updates.set(sorted[1].id, { x: Math.round(innerX + gap * 2 + sorted[0].width) });
      } else {
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const span = Math.max(sumW, last.x + last.width - first.x);
        const gap = (span - sumW) / (sorted.length - 1);
        let cursorX = first.x;
        for (const c of sorted) {
          updates.set(c.id, { x: Math.round(cursorX) });
          cursorX += c.width + gap;
        }
      }
      break;
    }

    case "distributeVertical": {
      if (children.length < 2) return allNodes;
      const sorted = [...children].sort((a, b) => a.y - b.y || a.x - b.x);
      const sumH = sorted.reduce((acc, c) => acc + c.height, 0);
      if (sorted.length === 2) {
        const gap = Math.max(GAP, (innerH - sumH) / 3);
        updates.set(sorted[0].id, { y: Math.round(innerY + gap) });
        updates.set(sorted[1].id, { y: Math.round(innerY + gap * 2 + sorted[0].height) });
      } else {
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const span = Math.max(sumH, last.y + last.height - first.y);
        const gap = (span - sumH) / (sorted.length - 1);
        let cursorY = first.y;
        for (const c of sorted) {
          updates.set(c.id, { y: Math.round(cursorY) });
          cursorY += c.height + gap;
        }
      }
      break;
    }

    case "justifyHorizontally":
      for (const c of children) {
        updates.set(c.id, { x: Math.round(innerX), width: Math.round(innerW) });
      }
      break;

    case "justifyVertically":
      for (const c of children) {
        updates.set(c.id, { y: Math.round(innerY), height: Math.round(innerH) });
      }
      break;
  }

  return allNodes.map((n) => {
    if (n.id === group.id && (nextGroupWidth !== group.width || nextGroupHeight !== group.height)) {
      return { ...n, width: nextGroupWidth, height: nextGroupHeight } as CanvasNode;
    }
    const patch = updates.get(n.id);
    return patch ? ({ ...n, ...patch } as CanvasNode) : n;
  });
}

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

export type StrokeHandleName = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotate";

export interface StrokeSelectionFrame {
  box: CanvasRect;
  center: CanvasPoint;
  rotation: number;
  stemStart: CanvasPoint;
  handles: Record<StrokeHandleName, CanvasPoint>;
}

/**
 * Rotates a 2D point around `center` by `deg` degrees clockwise (screen coordinates).
 */
export function rotatePoint(pt: CanvasPoint, center: CanvasPoint, deg: number): CanvasPoint {
  if (Math.abs(deg) < 0.001) return { x: pt.x, y: pt.y };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

function pointToSegmentDistSq(pt: CanvasPoint, a: CanvasPoint, b: CanvasPoint): number {
  const segDx = b.x - a.x;
  const segDy = b.y - a.y;
  const lenSq = segDx * segDx + segDy * segDy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((pt.x - a.x) * segDx + (pt.y - a.y) * segDy) / lenSq));
  }
  const projX = a.x + t * segDx;
  const projY = a.y + t * segDy;
  const dx = pt.x - projX;
  const dy = pt.y - projY;
  return dx * dx + dy * dy;
}

export const STROKE_PRESSURE_MIN_SCALE = 0.3;
export const STROKE_PRESSURE_RANGE = 1.4;

/**
 * Maps stylus pressure `p` in [0.05, 1] to a stroke width multiplier matching
 * PDF Editor's pressure curve (`0.3 + p * 1.4`, where neutral `0.5` yields `1.0`).
 */
export function getPressureWidthScale(pressure?: number): number {
  if (pressure === undefined || !Number.isFinite(pressure)) return 1;
  const clamped = Math.max(0.05, Math.min(1, pressure));
  return STROKE_PRESSURE_MIN_SCALE + clamped * STROKE_PRESSURE_RANGE;
}

/**
 * Returns true when a pen stroke carries genuine variable or non-neutral stylus pressure data.
 * Legacy mouse strokes recorded constant `p = 0.5` and stay on the fast uniform-width path.
 */
export function hasStrokePressureData(stroke: CanvasStroke): boolean {
  if (stroke.tool !== "pen" || stroke.points.length === 0) return false;
  let hasDefined = false;
  let minP = Infinity;
  let maxP = -Infinity;
  for (let i = 0; i < stroke.points.length; i++) {
    const p = stroke.points[i].p;
    if (p === undefined || !Number.isFinite(p)) continue;
    hasDefined = true;
    if (p < minP) minP = p;
    if (p > maxP) maxP = p;
  }
  if (!hasDefined) return false;
  return maxP - minP > 0.015 || Math.abs(minP - 0.5) > 0.02;
}

interface PressureSample {
  x: number;
  y: number;
  r: number;
}

/**
 * Generates a smooth, closed variable-width outline polygon for a pressure-sensitive pen stroke.
 * Shared across live Canvas 2D rendering, SVG/PNG exports, and Mini Previews (LN-REUSE-01).
 */
export function buildPressureStrokeOutline(
  points: CanvasPoint[],
  baseWidth: number
): CanvasPoint[] {
  if (points.length === 0) return [];

  const getRadius = (p?: number) =>
    Math.max(0.45, (Math.max(0.5, baseWidth) * getPressureWidthScale(p)) / 2);

  const buildCirclePolygon = (cx: number, cy: number, r: number, segs = 12): CanvasPoint[] => {
    const circle: CanvasPoint[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      circle.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return circle;
  };

  if (points.length === 1) {
    return buildCirclePolygon(points[0].x, points[0].y, getRadius(points[0].p));
  }

  // 1. Subdivide along the exact same midpoint quadratic Bézier curve as uniform strokes
  const rawSamples: PressureSample[] = [];
  const pushSample = (x: number, y: number, r: number) => {
    const prev = rawSamples[rawSamples.length - 1];
    if (prev && (x - prev.x) ** 2 + (y - prev.y) ** 2 < 0.0025) {
      if (r > prev.r) prev.r = r;
      return;
    }
    rawSamples.push({ x, y, r });
  };

  const n = points.length;
  const radii = points.map((pt) => getRadius(pt.p));

  if (n === 2) {
    const segLen = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
    const steps = Math.max(2, Math.min(8, Math.ceil(segLen / Math.max(1.5, baseWidth * 0.6))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      pushSample(
        points[0].x + (points[1].x - points[0].x) * t,
        points[0].y + (points[1].y - points[0].y) * t,
        radii[0] + (radii[1] - radii[0]) * t
      );
    }
  } else {
    pushSample(points[0].x, points[0].y, radii[0]);
    let prevMidX = (points[0].x + points[1].x) / 2;
    let prevMidY = (points[0].y + points[1].y) / 2;
    let prevMidR = (radii[0] + radii[1]) / 2;

    const firstLen = Math.hypot(prevMidX - points[0].x, prevMidY - points[0].y);
    if (firstLen > Math.max(2, baseWidth)) {
      pushSample(
        (points[0].x + prevMidX) / 2,
        (points[0].y + prevMidY) / 2,
        (radii[0] + prevMidR) / 2
      );
    }
    pushSample(prevMidX, prevMidY, prevMidR);

    for (let i = 1; i < n - 1; i++) {
      const ctrl = points[i];
      const ctrlR = radii[i];
      const nextMidX = (ctrl.x + points[i + 1].x) / 2;
      const nextMidY = (ctrl.y + points[i + 1].y) / 2;
      const nextMidR = (ctrlR + radii[i + 1]) / 2;

      const chord =
        Math.hypot(ctrl.x - prevMidX, ctrl.y - prevMidY) +
        Math.hypot(nextMidX - ctrl.x, nextMidY - ctrl.y);
      const steps = Math.max(2, Math.min(8, Math.ceil(chord / Math.max(1.5, baseWidth * 0.6))));

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        const x = mt * mt * prevMidX + 2 * mt * t * ctrl.x + t * t * nextMidX;
        const y = mt * mt * prevMidY + 2 * mt * t * ctrl.y + t * t * nextMidY;
        const r = mt * mt * prevMidR + 2 * mt * t * ctrlR + t * t * nextMidR;
        pushSample(x, y, r);
      }

      prevMidX = nextMidX;
      prevMidY = nextMidY;
      prevMidR = nextMidR;
    }

    const lastPt = points[n - 1];
    const lastR = radii[n - 1];
    const tailLen = Math.hypot(lastPt.x - prevMidX, lastPt.y - prevMidY);
    if (tailLen > Math.max(2, baseWidth)) {
      pushSample((prevMidX + lastPt.x) / 2, (prevMidY + lastPt.y) / 2, (prevMidR + lastR) / 2);
    }
    pushSample(lastPt.x, lastPt.y, lastR);
  }

  const m = rawSamples.length;
  if (m < 2) {
    const only = rawSamples[0] || { x: points[0].x, y: points[0].y, r: radii[0] };
    return buildCirclePolygon(only.x, only.y, only.r);
  }

  // 2. Compute unit segment tangents and smoothed per-vertex left/right offset rails
  const segDirs: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < m - 1; i++) {
    const dx = rawSamples[i + 1].x - rawSamples[i].x;
    const dy = rawSamples[i + 1].y - rawSamples[i].y;
    const len = Math.hypot(dx, dy) || 1;
    segDirs.push({ x: dx / len, y: dy / len });
  }

  const left: CanvasPoint[] = new Array(m);
  const right: CanvasPoint[] = new Array(m);

  for (let i = 0; i < m; i++) {
    let tx: number;
    let ty: number;
    if (i === 0) {
      tx = segDirs[0].x;
      ty = segDirs[0].y;
    } else if (i === m - 1) {
      tx = segDirs[m - 2].x;
      ty = segDirs[m - 2].y;
    } else {
      const ax = segDirs[i - 1].x + segDirs[i].x;
      const ay = segDirs[i - 1].y + segDirs[i].y;
      const len = Math.hypot(ax, ay);
      if (len < 1e-4) {
        tx = segDirs[i].x;
        ty = segDirs[i].y;
      } else {
        tx = ax / len;
        ty = ay / len;
      }
    }
    const nx = -ty;
    const ny = tx;
    const s = rawSamples[i];
    left[i] = { x: s.x + nx * s.r, y: s.y + ny * s.r };
    right[i] = { x: s.x - nx * s.r, y: s.y - ny * s.r };
  }

  // 3. Assemble closed ribbon with rounded start & end semicircles
  const outline: CanvasPoint[] = [];
  for (let i = 0; i < m; i++) {
    outline.push(left[i]);
  }

  const CAP_STEPS = 5;
  const endSample = rawSamples[m - 1];
  const endLeftAngle = Math.atan2(left[m - 1].y - endSample.y, left[m - 1].x - endSample.x);
  for (let k = 1; k < CAP_STEPS; k++) {
    const angle = endLeftAngle - (k / CAP_STEPS) * Math.PI;
    outline.push({
      x: endSample.x + Math.cos(angle) * endSample.r,
      y: endSample.y + Math.sin(angle) * endSample.r,
    });
  }

  for (let i = m - 1; i >= 0; i--) {
    outline.push(right[i]);
  }

  const startSample = rawSamples[0];
  const startRightAngle = Math.atan2(right[0].y - startSample.y, right[0].x - startSample.x);
  for (let k = 1; k < CAP_STEPS; k++) {
    const angle = startRightAngle - (k / CAP_STEPS) * Math.PI;
    outline.push({
      x: startSample.x + Math.cos(angle) * startSample.r,
      y: startSample.y + Math.sin(angle) * startSample.r,
    });
  }

  return outline;
}

const PRESSURE_OUTLINE_CACHE = new WeakMap<CanvasStroke, CanvasPoint[]>();

/**
 * Returns a cached closed variable-width outline for immutable committed strokes (LN-PERF-02).
 */
export function getCachedPressureStrokeOutline(
  stroke: CanvasStroke,
  bypassCache = false
): CanvasPoint[] {
  if (bypassCache) {
    return buildPressureStrokeOutline(stroke.points, stroke.width);
  }
  const cached = PRESSURE_OUTLINE_CACHE.get(stroke);
  if (cached) return cached;
  const built = buildPressureStrokeOutline(stroke.points, stroke.width);
  PRESSURE_OUTLINE_CACHE.set(stroke, built);
  return built;
}

/**
 * Formats a closed pressure stroke outline polygon into a smooth SVG path `d` attribute.
 */
export function buildPressureStrokeSvgPath(outline: CanvasPoint[]): string {
  const len = outline.length;
  if (len === 0) return "";
  const round2 = (v: number) => Math.round(v * 100) / 100;
  if (len < 3) {
    return (
      outline
        .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${round2(pt.x)} ${round2(pt.y)}`)
        .join(" ") + " Z"
    );
  }
  const startMidX = round2((outline[len - 1].x + outline[0].x) / 2);
  const startMidY = round2((outline[len - 1].y + outline[0].y) / 2);
  let d = `M ${startMidX} ${startMidY}`;
  for (let i = 0; i < len; i++) {
    const curr = outline[i];
    const next = outline[(i + 1) % len];
    const midX = round2((curr.x + next.x) / 2);
    const midY = round2((curr.y + next.y) / 2);
    d += ` Q ${round2(curr.x)} ${round2(curr.y)} ${midX} ${midY}`;
  }
  return `${d} Z`;
}

/**
 * Computes the unrotated local bounding box of a freehand stroke or vector shape.
 */
export function getStrokeLocalBounds(stroke: CanvasStroke): CanvasRect | null {
  const pts = stroke.points;
  if (pts.length === 0) return null;
  if ((stroke.tool === "rectangle" || stroke.tool === "circle") && pts.length >= 2) {
    const x = Math.min(pts[0].x, pts[1].x);
    const y = Math.min(pts[0].y, pts[1].y);
    const w = Math.abs(pts[1].x - pts[0].x);
    const h = Math.abs(pts[1].y - pts[0].y);
    return { x, y, width: Math.max(2, w), height: Math.max(2, h) };
  }
  let minX = pts[0].x;
  let maxX = pts[0].x;
  let minY = pts[0].y;
  let maxY = pts[0].y;
  let maxPressureScale = 1;
  const checkPressure = hasStrokePressureData(stroke);
  if (checkPressure) {
    maxPressureScale = getPressureWidthScale(pts[0].p);
  }
  for (let i = 1; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    if (checkPressure) {
      const s = getPressureWidthScale(pt.p);
      if (s > maxPressureScale) maxPressureScale = s;
    }
  }
  const pad = Math.max(3, (stroke.width * maxPressureScale) / 2);
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(pad * 2, maxX - minX + pad * 2),
    height: Math.max(pad * 2, maxY - minY + pad * 2),
  };
}

/**
 * Computes the world-space axis-aligned bounding box of a stroke (accounting for rotation).
 */
export function getStrokeBounds(stroke: CanvasStroke): CanvasRect | null {
  const local = getStrokeLocalBounds(stroke);
  if (!local) return null;
  const rot = stroke.rotation || 0;
  if (Math.abs(rot) < 0.01) return local;
  const center = { x: local.x + local.width / 2, y: local.y + local.height / 2 };
  const corners = [
    rotatePoint({ x: local.x, y: local.y }, center, rot),
    rotatePoint({ x: local.x + local.width, y: local.y }, center, rot),
    rotatePoint({ x: local.x + local.width, y: local.y + local.height }, center, rot),
    rotatePoint({ x: local.x, y: local.y + local.height }, center, rot),
  ];
  let minX = corners[0].x;
  let maxX = corners[0].x;
  let minY = corners[0].y;
  let maxY = corners[0].y;
  for (let i = 1; i < corners.length; i++) {
    if (corners[i].x < minX) minX = corners[i].x;
    if (corners[i].x > maxX) maxX = corners[i].x;
    if (corners[i].y < minY) minY = corners[i].y;
    if (corners[i].y > maxY) maxY = corners[i].y;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(2, maxX - minX),
    height: Math.max(2, maxY - minY),
  };
}

/**
 * Computes the snug selection frame, 8 resize handles, and top rotation handle
 * matching PDF Editor's selection frame (`g = 2`, stem `14px`).
 */
export function getStrokeSelectionFrame(
  stroke: CanvasStroke,
  zoom: number
): StrokeSelectionFrame | null {
  const local = getStrokeLocalBounds(stroke);
  if (!local) return null;
  const safeZoom = Math.max(0.15, zoom);
  const pad = 4 / safeZoom;
  const box: CanvasRect = {
    x: local.x - pad,
    y: local.y - pad,
    width: local.width + pad * 2,
    height: local.height + pad * 2,
  };
  const center: CanvasPoint = {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  };
  const rotation = stroke.rotation || 0;
  const stemLen = 16 / safeZoom;
  const localHandles: Record<StrokeHandleName, CanvasPoint> = {
    nw: { x: box.x, y: box.y },
    n: { x: box.x + box.width / 2, y: box.y },
    ne: { x: box.x + box.width, y: box.y },
    e: { x: box.x + box.width, y: box.y + box.height / 2 },
    se: { x: box.x + box.width, y: box.y + box.height },
    s: { x: box.x + box.width / 2, y: box.y + box.height },
    sw: { x: box.x, y: box.y + box.height },
    w: { x: box.x, y: box.y + box.height / 2 },
    rotate: { x: box.x + box.width / 2, y: box.y - stemLen },
  };
  const handles = {} as Record<StrokeHandleName, CanvasPoint>;
  (Object.keys(localHandles) as StrokeHandleName[]).forEach((name) => {
    handles[name] = rotatePoint(localHandles[name], center, rotation);
  });
  return {
    box,
    center,
    rotation,
    stemStart: rotatePoint(localHandles.n, center, rotation),
    handles,
  };
}

/**
 * Applies subtle magnetic angle snapping around cardinal (0/90/180/270°) and diagonal
 * (45/135/225/315°) angles during free rotation, or strict 15° snapping while holding Shift.
 */
export function snapRotationAngle(angleDeg: number, shiftKey: boolean): number {
  if (shiftKey) {
    return Math.round(angleDeg / 15) * 15;
  }
  const nearest45 = Math.round(angleDeg / 45) * 45;
  const isCardinal = ((nearest45 % 90) + 90) % 90 === 0;
  const threshold = isCardinal ? 4.5 : 3;
  if (Math.abs(angleDeg - nearest45) <= threshold) {
    return nearest45;
  }
  return angleDeg;
}

/**
 * Hit-tests the 8 resize handles and Figma-style outer-corner rotation zones of a selected stroke.
 * Directly over a corner handle triggers resize; slightly outside a corner triggers rotate.
 */
export function hitTestStrokeHandle(
  stroke: CanvasStroke,
  worldPt: CanvasPoint,
  zoom: number
): StrokeHandleName | null {
  const frame = getStrokeSelectionFrame(stroke, zoom);
  if (!frame) return null;
  const safeZoom = Math.max(0.15, zoom);
  const r = 7 / safeZoom;
  const rSq = r * r;
  const resizeOrder: Exclude<StrokeHandleName, "rotate">[] = [
    "nw",
    "ne",
    "se",
    "sw",
    "n",
    "e",
    "s",
    "w",
  ];
  for (const name of resizeOrder) {
    const pt = frame.handles[name];
    const dx = worldPt.x - pt.x;
    const dy = worldPt.y - pt.y;
    if (dx * dx + dy * dy <= rSq) {
      return name;
    }
  }

  // Figma-style outer-corner rotate zones (slightly outside the 4 corners)
  const localPt = rotatePoint(worldPt, frame.center, -frame.rotation);
  const { box } = frame;
  const isOutsideBox =
    localPt.x < box.x ||
    localPt.x > box.x + box.width ||
    localPt.y < box.y ||
    localPt.y > box.y + box.height;
  if (isOutsideBox) {
    const rotOuterR = 22 / safeZoom;
    const rotOuterRSq = rotOuterR * rotOuterR;
    const corners: CanvasPoint[] = [
      { x: box.x, y: box.y },
      { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height },
      { x: box.x, y: box.y + box.height },
    ];
    for (const c of corners) {
      const dx = localPt.x - c.x;
      const dy = localPt.y - c.y;
      if (dx * dx + dy * dy <= rotOuterRSq) {
        return "rotate";
      }
    }
  }

  return null;
}

/**
 * Checks whether a world point falls inside a selected stroke's (possibly rotated) selection box.
 */
export function isPointInStrokeSelectionBox(
  stroke: CanvasStroke,
  worldPt: CanvasPoint,
  zoom: number
): boolean {
  const frame = getStrokeSelectionFrame(stroke, zoom);
  if (!frame) return false;
  const localPt = rotatePoint(worldPt, frame.center, -frame.rotation);
  const margin = 4 / Math.max(0.15, zoom);
  return (
    localPt.x >= frame.box.x - margin &&
    localPt.x <= frame.box.x + frame.box.width + margin &&
    localPt.y >= frame.box.y - margin &&
    localPt.y <= frame.box.y + frame.box.height + margin
  );
}

/**
 * Returns a translated copy of a freehand stroke shifted by `(dx, dy)` in world coordinates.
 */
export function translateStroke(stroke: CanvasStroke, dx: number, dy: number): CanvasStroke {
  return {
    ...stroke,
    points: stroke.points.map((pt) => ({
      ...pt,
      x: Math.round((pt.x + dx) * 100) / 100,
      y: Math.round((pt.y + dy) * 100) / 100,
    })),
  };
}

/**
 * Resizes a stroke or drawn shape from one of the 8 selection handles, matching PDF Editor's
 * axis-aware edge stretching (`n`/`s`/`e`/`w`) and proportional corner scaling (`nw`/`ne`/`se`/`sw`).
 */
export function scaleStrokeFromHandle(
  initialStroke: CanvasStroke,
  handle: Exclude<StrokeHandleName, "rotate">,
  startWorld: CanvasPoint,
  currentWorld: CanvasPoint
): CanvasStroke {
  const local = getStrokeLocalBounds(initialStroke);
  if (!local) return initialStroke;
  const rot = initialStroke.rotation || 0;
  const center = { x: local.x + local.width / 2, y: local.y + local.height / 2 };

  const startLocal = rotatePoint(startWorld, center, -rot);
  const currLocal = rotatePoint(currentWorld, center, -rot);

  let anchorLocal: CanvasPoint;
  switch (handle) {
    case "nw":
      anchorLocal = { x: local.x + local.width, y: local.y + local.height };
      break;
    case "n":
      anchorLocal = { x: center.x, y: local.y + local.height };
      break;
    case "ne":
      anchorLocal = { x: local.x, y: local.y + local.height };
      break;
    case "w":
      anchorLocal = { x: local.x + local.width, y: center.y };
      break;
    case "e":
      anchorLocal = { x: local.x, y: center.y };
      break;
    case "sw":
      anchorLocal = { x: local.x + local.width, y: local.y };
      break;
    case "s":
      anchorLocal = { x: center.x, y: local.y };
      break;
    case "se":
      anchorLocal = { x: local.x, y: local.y };
      break;
  }

  let sx = 1;
  let sy = 1;
  if (handle === "e" || handle === "w") {
    const baseW = Math.max(4, Math.abs(startLocal.x - anchorLocal.x));
    const curW = Math.max(4, Math.abs(currLocal.x - anchorLocal.x));
    sx = Math.min(20, Math.max(0.08, curW / baseW));
  } else if (handle === "n" || handle === "s") {
    const baseH = Math.max(4, Math.abs(startLocal.y - anchorLocal.y));
    const curH = Math.max(4, Math.abs(currLocal.y - anchorLocal.y));
    sy = Math.min(20, Math.max(0.08, curH / baseH));
  } else {
    const baseD = Math.max(4, Math.hypot(startLocal.x - anchorLocal.x, startLocal.y - anchorLocal.y));
    const curD = Math.max(4, Math.hypot(currLocal.x - anchorLocal.x, currLocal.y - anchorLocal.y));
    const uniform = Math.min(20, Math.max(0.08, curD / baseD));
    sx = uniform;
    sy = uniform;
  }

  if (Math.abs(rot) < 0.01) {
    return {
      ...initialStroke,
      points: initialStroke.points.map((pt) => ({
        ...pt,
        x: Math.round((anchorLocal.x + (pt.x - anchorLocal.x) * sx) * 100) / 100,
        y: Math.round((anchorLocal.y + (pt.y - anchorLocal.y) * sy) * 100) / 100,
      })),
    };
  }

  // For rotated rectangle/circle, keep the anchor point pinned in world space
  const anchorWorldBefore = rotatePoint(anchorLocal, center, rot);
  const scaledLocalPts = initialStroke.points.map((pt) => ({
    ...pt,
    x: anchorLocal.x + (pt.x - anchorLocal.x) * sx,
    y: anchorLocal.y + (pt.y - anchorLocal.y) * sy,
  }));
  const newMinX = Math.min(...scaledLocalPts.map((p) => p.x));
  const newMaxX = Math.max(...scaledLocalPts.map((p) => p.x));
  const newMinY = Math.min(...scaledLocalPts.map((p) => p.y));
  const newMaxY = Math.max(...scaledLocalPts.map((p) => p.y));
  const newCenter = { x: (newMinX + newMaxX) / 2, y: (newMinY + newMaxY) / 2 };
  const anchorWorldAfter = rotatePoint(anchorLocal, newCenter, rot);
  const shiftX = anchorWorldBefore.x - anchorWorldAfter.x;
  const shiftY = anchorWorldBefore.y - anchorWorldAfter.y;

  return {
    ...initialStroke,
    points: scaledLocalPts.map((pt) => ({
      ...pt,
      x: Math.round((pt.x + shiftX) * 100) / 100,
      y: Math.round((pt.y + shiftY) * 100) / 100,
    })),
  };
}

/**
 * Rotates a stroke or vector shape around `center` by `deltaDeg` degrees.
 * Stores `rotation` on the stroke so the selection frame and 8 resize handles rotate
 * smoothly together with the stroke across all tools (pen, highlighter, line, arrow, shapes).
 */
export function rotateStrokeByDelta(
  initialStroke: CanvasStroke,
  _center: CanvasPoint,
  deltaDeg: number
): CanvasStroke {
  const nextRot = ((((initialStroke.rotation || 0) + deltaDeg) % 360) + 360) % 360;
  return {
    ...initialStroke,
    rotation: Math.round(nextRot * 100) / 100,
  };
}

/**
 * Constrains end point while holding Shift, matching PDF Editor's exact constraints:
 * - rectangle / circle: equal width & height (square / circle)
 * - highlighter: horizontal or vertical snap
 * - pen / line / arrow: 45° angle increments
 */
export function constrainDrawPoint(
  start: CanvasPoint,
  current: CanvasPoint,
  tool: CanvasStrokeTool,
  isShift: boolean
): CanvasPoint {
  if (!isShift) return current;
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  if (tool === "rectangle" || tool === "circle") {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return {
      x: start.x + (dx >= 0 ? size : -size),
      y: start.y + (dy >= 0 ? size : -size),
    };
  }
  if (tool === "highlighter") {
    return Math.abs(dx) >= Math.abs(dy)
      ? { x: current.x, y: start.y }
      : { x: start.x, y: current.y };
  }
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return current;
  const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: Math.round((start.x + Math.cos(snappedAngle) * dist) * 100) / 100,
    y: Math.round((start.y + Math.sin(snappedAngle) * dist) * 100) / 100,
  };
}

/**
 * Computes arrowhead wing endpoints for a vector arrow, matching PDF Editor proportions.
 */
export function computeArrowHeadPoints(
  start: CanvasPoint,
  end: CanvasPoint,
  strokeWidth: number
): { wing1: CanvasPoint; wing2: CanvasPoint } | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) return null;
  const headLen = Math.min(Math.max(10, strokeWidth * 3.5), dist * 0.65);
  const ang = Math.atan2(dy, dx);
  const wa = Math.PI / 6.5;
  return {
    wing1: {
      x: end.x - headLen * Math.cos(ang - wa),
      y: end.y - headLen * Math.sin(ang - wa),
    },
    wing2: {
      x: end.x - headLen * Math.cos(ang + wa),
      y: end.y - headLen * Math.sin(ang + wa),
    },
  };
}

/**
 * Hit-tests a freehand stroke or drawn vector shape against a world coordinate point
 * (used by selection & eraser).
 */
export function hitTestStroke(stroke: CanvasStroke, point: CanvasPoint, tolerance = 10): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;

  if ((stroke.tool === "rectangle" || stroke.tool === "circle") && pts.length >= 2) {
    const local = getStrokeLocalBounds(stroke);
    if (!local) return false;
    const center = { x: local.x + local.width / 2, y: local.y + local.height / 2 };
    const testPt = rotatePoint(point, center, -(stroke.rotation || 0));
    const edgeTol = tolerance + (stroke.noStroke ? 0 : stroke.width / 2);
    const hasFill = Boolean(stroke.fillColor && stroke.fillColor !== "none");

    if (stroke.tool === "rectangle") {
      if (
        hasFill &&
        testPt.x >= local.x - edgeTol &&
        testPt.x <= local.x + local.width + edgeTol &&
        testPt.y >= local.y - edgeTol &&
        testPt.y <= local.y + local.height + edgeTol
      ) {
        return true;
      }
      const tl = { x: local.x, y: local.y };
      const tr = { x: local.x + local.width, y: local.y };
      const br = { x: local.x + local.width, y: local.y + local.height };
      const bl = { x: local.x, y: local.y + local.height };
      const rSq = edgeTol * edgeTol;
      return (
        pointToSegmentDistSq(testPt, tl, tr) <= rSq ||
        pointToSegmentDistSq(testPt, tr, br) <= rSq ||
        pointToSegmentDistSq(testPt, br, bl) <= rSq ||
        pointToSegmentDistSq(testPt, bl, tl) <= rSq
      );
    }

    // Ellipse hit test
    const rx = Math.max(1, local.width / 2);
    const ry = Math.max(1, local.height / 2);
    const nx = (testPt.x - center.x) / (rx + edgeTol);
    const ny = (testPt.y - center.y) / (ry + edgeTol);
    const outer = nx * nx + ny * ny;
    if (outer > 1) return false;
    if (hasFill) return true;
    const innerRx = Math.max(0.5, rx - edgeTol);
    const innerRy = Math.max(0.5, ry - edgeTol);
    if (rx <= edgeTol || ry <= edgeTol) return true;
    const inx = (testPt.x - center.x) / innerRx;
    const iny = (testPt.y - center.y) / innerRy;
    return inx * inx + iny * iny >= 1;
  }

  let testPoint = point;
  const strokeRot = stroke.rotation || 0;
  if (Math.abs(strokeRot) > 0.01) {
    const local = getStrokeLocalBounds(stroke);
    if (local) {
      const center = { x: local.x + local.width / 2, y: local.y + local.height / 2 };
      testPoint = rotatePoint(point, center, -strokeRot);
    }
  }

  const r = tolerance + stroke.width / 2;
  const rSq = r * r;
  if (pts.length === 1) {
    const dx = testPoint.x - pts[0].x;
    const dy = testPoint.y - pts[0].y;
    return dx * dx + dy * dy <= rSq;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    if (pointToSegmentDistSq(testPoint, pts[i], pts[i + 1]) <= rSq) {
      return true;
    }
  }

  if (stroke.tool === "arrow" && pts.length >= 2) {
    const head = computeArrowHeadPoints(pts[0], pts[pts.length - 1], stroke.width);
    if (head) {
      const tip = pts[pts.length - 1];
      if (
        pointToSegmentDistSq(testPoint, head.wing1, tip) <= rSq ||
        pointToSegmentDistSq(testPoint, head.wing2, tip) <= rSq
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Partial-path splitting eraser matching PDF Editor's eraser behavior:
 * - For `pen` / `highlighter`: clips out ONLY the portions touched by the eraser capsule
 *   `(segA -> segB, radius)` and splits remaining untouched sections into separate strokes.
 * - For vector shapes (`rectangle` / `circle` / `line` / `arrow`): removes the shape when hit.
 * Returns `[stroke]` (same reference) when untouched so callers can skip commits cleanly.
 */
export function eraseStrokeByCapsule(
  stroke: CanvasStroke,
  segA: CanvasPoint,
  segB: CanvasPoint,
  radius: number
): CanvasStroke[] {
  const pts = stroke.points;
  if (pts.length === 0) return [];

  // Broadphase AABB check for fast rejection
  const bounds = getStrokeBounds(stroke);
  if (bounds) {
    const pad = radius + stroke.width / 2 + 2;
    const minEx = Math.min(segA.x, segB.x) - pad;
    const maxEx = Math.max(segA.x, segB.x) + pad;
    const minEy = Math.min(segA.y, segB.y) - pad;
    const maxEy = Math.max(segA.y, segB.y) + pad;
    if (
      bounds.x + bounds.width < minEx ||
      bounds.x > maxEx ||
      bounds.y + bounds.height < minEy ||
      bounds.y > maxEy
    ) {
      return [stroke];
    }
  }

  // Vector shapes erase as whole objects when intersected (exact PDF Editor behavior)
  if (
    stroke.tool === "rectangle" ||
    stroke.tool === "circle" ||
    stroke.tool === "line" ||
    stroke.tool === "arrow"
  ) {
    const capsuleLen = Math.hypot(segB.x - segA.x, segB.y - segA.y);
    const steps = Math.max(1, Math.ceil(capsuleLen / Math.max(4, radius * 0.5)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sample = { x: segA.x + (segB.x - segA.x) * t, y: segA.y + (segB.y - segA.y) * t };
      if (hitTestStroke(stroke, sample, radius)) {
        return [];
      }
    }
    return [stroke];
  }

  const strokeRot = stroke.rotation || 0;
  const hasRot = Math.abs(strokeRot) > 0.01;
  const localForRot = hasRot ? getStrokeLocalBounds(stroke) : null;
  const rotCenter = localForRot
    ? { x: localForRot.x + localForRot.width / 2, y: localForRot.y + localForRot.height / 2 }
    : null;
  const localSegA = rotCenter ? rotatePoint(segA, rotCenter, -strokeRot) : segA;
  const localSegB = rotCenter ? rotatePoint(segB, rotCenter, -strokeRot) : segB;

  const eraseR = radius + stroke.width * 0.35;
  const eraseRSq = eraseR * eraseR;
  const isPointErased = (pt: CanvasPoint) => pointToSegmentDistSq(pt, localSegA, localSegB) <= eraseRSq;

  if (pts.length === 1) {
    return pointToSegmentDistSq(pts[0], localSegA, localSegB) <= (radius + stroke.width / 2) ** 2
      ? []
      : [stroke];
  }

  // Sample each polyline segment finely enough that thin eraser sweeps cleanly split long lines
  const stepLen = Math.max(1.5, Math.min(4, radius * 0.35));
  let anyErased = false;
  const pieces: CanvasPoint[][] = [];
  let currentPiece: CanvasPoint[] = [];

  const pushPoint = (pt: CanvasPoint) => {
    const prev = currentPiece[currentPiece.length - 1];
    if (!prev || (prev.x - pt.x) ** 2 + (prev.y - pt.y) ** 2 >= 0.25) {
      currentPiece.push({
        x: Math.round(pt.x * 100) / 100,
        y: Math.round(pt.y * 100) / 100,
        ...(pt.p !== undefined ? { p: pt.p } : {}),
      });
    }
  };

  const refineBoundary = (
    a: CanvasPoint,
    b: CanvasPoint,
    aErased: boolean
  ): CanvasPoint => {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 6; iter++) {
      const mid = (lo + hi) / 2;
      const midPt = { x: a.x + (b.x - a.x) * mid, y: a.y + (b.y - a.y) * mid };
      if (isPointErased(midPt) === aErased) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const t = aErased ? hi : lo;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      p: a.p !== undefined && b.p !== undefined ? a.p + (b.p - a.p) * t : a.p ?? b.p,
    };
  };

  let prevPt = pts[0];
  let prevErased = isPointErased(prevPt);
  if (prevErased) {
    anyErased = true;
  } else {
    pushPoint(prevPt);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    const subSteps = Math.max(1, Math.ceil(segLen / stepLen));

    for (let s = 1; s <= subSteps; s++) {
      const t = s / subSteps;
      const sample: CanvasPoint = {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        p: a.p !== undefined && b.p !== undefined ? a.p + (b.p - a.p) * t : a.p ?? b.p,
      };
      const erased = isPointErased(sample);
      if (erased) anyErased = true;

      if (!prevErased && !erased) {
        if (s === subSteps) pushPoint(b);
      } else if (!prevErased && erased) {
        const cutPt = refineBoundary(prevPt, sample, false);
        pushPoint(cutPt);
        if (currentPiece.length >= 2) {
          pieces.push(currentPiece);
        }
        currentPiece = [];
      } else if (prevErased && !erased) {
        const resumePt = refineBoundary(prevPt, sample, true);
        pushPoint(resumePt);
        if (s === subSteps) pushPoint(b);
      }

      prevPt = sample;
      prevErased = erased;
    }
  }

  if (currentPiece.length >= 2) {
    pieces.push(currentPiece);
  }

  if (!anyErased) return [stroke];

  return pieces.map((piecePoints, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : `${stroke.id}-s${idx}-${Math.random().toString(36).slice(2, 6)}`,
    rotation: rotCenter ? undefined : stroke.rotation,
    points: rotCenter
      ? piecePoints.map((pt) => {
          const rotated = rotatePoint(pt, rotCenter, strokeRot);
          return {
            ...pt,
            x: Math.round(rotated.x * 100) / 100,
            y: Math.round(rotated.y * 100) / 100,
          };
        })
      : piecePoints,
  }));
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
