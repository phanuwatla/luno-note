import type {
  CanvasColor,
  CanvasDocument,
  CanvasEdge,
  CanvasEdgeEnd,
  CanvasEdgeStyle,
  CanvasFileNode,
  CanvasGridStyle,
  CanvasGroupBackgroundStyle,
  CanvasGroupNode,
  CanvasLinkNode,
  CanvasLunoMetadata,
  CanvasNode,
  CanvasNodeShape,
  CanvasNodeSide,
  CanvasPoint,
  CanvasStroke,
  CanvasStrokeTool,
  CanvasSummary,
  CanvasTextAlign,
  CanvasTextNode,
  CanvasVerticalAlign,
  CanvasViewport,
} from "./canvasTypes";
import { extractNoteLinks, extractNoteMediaLinks, type ExtractedMediaLink } from "@/lib/graphUtils";

const PRESET_COLOR_SET = new Set(["1", "2", "3", "4", "5", "6"]);
const SAFE_CSS_COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,8}|transparent|[a-zA-Z]{1,20}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/+-]+\))$/;
const VALID_SIDES = new Set<CanvasNodeSide>(["top", "right", "bottom", "left"]);
const VALID_ENDS = new Set<CanvasEdgeEnd>(["none", "arrow"]);
const VALID_EDGE_STYLES = new Set<CanvasEdgeStyle>(["bezier", "straight", "step"]);
const VALID_SHAPES = new Set<CanvasNodeShape>([
  "card",
  "sticky",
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
const VALID_GRIDS = new Set<CanvasGridStyle>(["dots", "lines", "none"]);
const VALID_BG_STYLES = new Set<CanvasGroupBackgroundStyle>(["cover", "ratio", "repeat"]);
const VALID_TEXT_ALIGNS = new Set<CanvasTextAlign>(["left", "center", "right"]);
const VALID_VERTICAL_ALIGNS = new Set<CanvasVerticalAlign>(["top", "middle", "bottom"]);
const VALID_STROKE_TOOLS = new Set<CanvasStrokeTool>([
  "pen",
  "highlighter",
  "rectangle",
  "circle",
  "line",
  "arrow",
]);

export const MIN_CANVAS_ZOOM = 0.15;
export const MAX_CANVAS_ZOOM = 3.0;
export const MIN_NODE_WIDTH = 100;
export const MIN_NODE_HEIGHT = 44;
export const MIN_STICKER_DIMENSION = 48;
export const MAX_NODE_DIMENSION = 20000;
export const MAX_CANVAS_COORDINATE = 1000000;

export function isCanvasStickerNode(node: CanvasNode | null | undefined): boolean {
  return Boolean(node && node.type === "file" && node.subpath === "#sticker");
}

export function createEmptyCanvasDocument(): CanvasDocument {
  return {
    nodes: [],
    edges: [],
  };
}

export function createEmptyCanvasJson(): string {
  return JSON.stringify(createEmptyCanvasDocument(), null, 2);
}

/**
 * Validates and clamps finite numbers safely.
 */
export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Validates preset ("1".."6") or safe CSS color strings (blocks CSS injection).
 */
export function sanitizeCanvasColor(color: unknown): CanvasColor | undefined {
  if (typeof color !== "string") return undefined;
  const trimmed = color.trim();
  if (!trimmed) return undefined;
  if (PRESET_COLOR_SET.has(trimmed)) return trimmed;
  if (SAFE_CSS_COLOR_RE.test(trimmed)) return trimmed;
  return undefined;
}

/**
 * Validates URLs on link nodes (allows http/https/mailto only; blocks javascript:/vbscript:/data:/file:).
 */
export function sanitizeCanvasLinkUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === "http:" || protocol === "https:" || protocol === "mailto:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

/**
 * Normalizes workspace-relative paths (or safe http/https image URLs) inside file/group nodes, rejecting traversal segments.
 */
export function sanitizeCanvasFilePath(rawPath: unknown): string {
  if (typeof rawPath !== "string") return "";
  const trimmed = rawPath.replace(/\0/g, "").trim();
  if (!trimmed) return "";
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch {
      return "";
    }
    return "";
  }
  const cleaned = trimmed.replace(/\\/g, "/");
  const segments = cleaned.split("/").filter((seg) => seg !== "" && seg !== ".");
  if (segments.some((seg) => seg === "..")) {
    return "";
  }
  return segments.join("/");
}

const SAFE_FONT_FAMILY_ID_RE = /^[a-zA-Z0-9 _-]{1,80}$/;

function sanitizeCanvasFontFamily(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_FONT_FAMILY_ID_RE.test(trimmed)) return undefined;
  return trimmed;
}

function normalizeNodeBase(raw: Record<string, unknown>, index: number): {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: CanvasColor;
  shape?: CanvasNodeShape;
  fontScale?: number;
  fontFamily?: string;
  textColor?: CanvasColor;
  textAlign?: CanvasTextAlign;
  verticalAlign?: CanvasVerticalAlign;
  borderColor?: CanvasColor;
  borderWidth?: number;
  noStroke?: boolean;
  fillColor?: CanvasColor;
  fillOpacity?: number;
  rotation?: number;
} {
  const isStickerRaw = raw.type === "file" && typeof raw.subpath === "string" && raw.subpath.trim() === "#sticker";
  const minW = isStickerRaw ? MIN_STICKER_DIMENSION : MIN_NODE_WIDTH;
  const minH = isStickerRaw ? MIN_STICKER_DIMENSION : MIN_NODE_HEIGHT;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `node-${index + 1}`;
  const x = Math.round(clampNumber(raw.x, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0));
  const y = Math.round(clampNumber(raw.y, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0));
  const width = Math.round(clampNumber(raw.width, minW, MAX_NODE_DIMENSION, isStickerRaw ? 128 : 260));
  const height = Math.round(clampNumber(raw.height, minH, MAX_NODE_DIMENSION, isStickerRaw ? 128 : 140));
  const color = sanitizeCanvasColor(raw.color);
  const shape =
    typeof raw.shape === "string" && VALID_SHAPES.has(raw.shape as CanvasNodeShape)
      ? (raw.shape as CanvasNodeShape)
      : undefined;
  const fontScale =
    raw.fontScale !== undefined
      ? clampNumber(raw.fontScale, 0.5, 3.5, 1)
      : undefined;
  const fontFamily = sanitizeCanvasFontFamily(raw.fontFamily);
  const textColor = sanitizeCanvasColor(raw.textColor);
  const textAlign =
    typeof raw.textAlign === "string" && VALID_TEXT_ALIGNS.has(raw.textAlign as CanvasTextAlign)
      ? (raw.textAlign as CanvasTextAlign)
      : undefined;
  const verticalAlign =
    typeof raw.verticalAlign === "string" &&
    VALID_VERTICAL_ALIGNS.has(raw.verticalAlign as CanvasVerticalAlign)
      ? (raw.verticalAlign as CanvasVerticalAlign)
      : undefined;
  const borderColor = sanitizeCanvasColor(raw.borderColor);
  const borderWidth =
    raw.borderWidth !== undefined ? clampNumber(raw.borderWidth, 1, 24, 1.5) : undefined;
  const noStroke = raw.noStroke === true ? true : undefined;
  const fillColor =
    raw.fillColor === "none" ? "none" : sanitizeCanvasColor(raw.fillColor);
  const fillOpacity =
    raw.fillOpacity !== undefined ? Math.round(clampNumber(raw.fillOpacity, 10, 100, 100)) : undefined;
  const rotation =
    raw.rotation !== undefined
      ? Math.round(clampNumber(raw.rotation, -360, 360, 0) * 10) / 10
      : undefined;

  return {
    id,
    x,
    y,
    width,
    height,
    ...(color ? { color } : {}),
    ...(shape && shape !== "card" ? { shape } : {}),
    ...(fontScale !== undefined && fontScale !== 1 ? { fontScale } : {}),
    ...(fontFamily ? { fontFamily } : {}),
    ...(textColor ? { textColor } : {}),
    ...(textAlign ? { textAlign } : {}),
    ...(verticalAlign ? { verticalAlign } : {}),
    ...(borderColor ? { borderColor } : {}),
    ...(borderWidth !== undefined ? { borderWidth } : {}),
    ...(noStroke ? { noStroke } : {}),
    ...(fillColor ? { fillColor } : {}),
    ...(fillOpacity !== undefined ? { fillOpacity } : {}),
    ...(rotation !== undefined && Math.abs(rotation) > 0.05 ? { rotation } : {}),
  };
}

export function parseCanvasNode(raw: unknown, index: number): CanvasNode | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === "string" ? obj.type : "text";
  const base = normalizeNodeBase(obj, index);

  if (type === "file") {
    const file = sanitizeCanvasFilePath(obj.file);
    if (!file) return null;
    const subpath = typeof obj.subpath === "string" && obj.subpath.trim() ? obj.subpath.trim() : undefined;
    const node: CanvasFileNode = {
      ...base,
      type: "file",
      file,
      ...(subpath ? { subpath } : {}),
    };
    return node;
  }

  if (type === "link") {
    const url = sanitizeCanvasLinkUrl(obj.url);
    if (!url) return null;
    const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim() : undefined;
    const node: CanvasLinkNode = {
      ...base,
      type: "link",
      url,
      ...(title ? { title } : {}),
    };
    return node;
  }

  if (type === "group") {
    const label = typeof obj.label === "string" ? obj.label : undefined;
    const background = sanitizeCanvasFilePath(obj.background);
    const backgroundStyle =
      typeof obj.backgroundStyle === "string" && VALID_BG_STYLES.has(obj.backgroundStyle as CanvasGroupBackgroundStyle)
        ? (obj.backgroundStyle as CanvasGroupBackgroundStyle)
        : undefined;
    const node: CanvasGroupNode = {
      ...base,
      type: "group",
      ...(label !== undefined ? { label } : {}),
      ...(background ? { background } : {}),
      ...(backgroundStyle ? { backgroundStyle } : {}),
    };
    return node;
  }

  const text = typeof obj.text === "string" ? obj.text : "";
  const node: CanvasTextNode = {
    ...base,
    type: "text",
    text,
  };
  return node;
}

export function parseCanvasEdge(raw: unknown, index: number, validNodeIds: Set<string>): CanvasEdge | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const fromNode = typeof obj.fromNode === "string" ? obj.fromNode.trim() : "";
  const toNode = typeof obj.toNode === "string" ? obj.toNode.trim() : "";
  if (!fromNode || !toNode || !validNodeIds.has(fromNode) || !validNodeIds.has(toNode)) {
    return null;
  }

  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `edge-${index + 1}`;
  const fromSide =
    typeof obj.fromSide === "string" && VALID_SIDES.has(obj.fromSide as CanvasNodeSide)
      ? (obj.fromSide as CanvasNodeSide)
      : undefined;
  const toSide =
    typeof obj.toSide === "string" && VALID_SIDES.has(obj.toSide as CanvasNodeSide)
      ? (obj.toSide as CanvasNodeSide)
      : undefined;
  const fromEnd =
    typeof obj.fromEnd === "string" && VALID_ENDS.has(obj.fromEnd as CanvasEdgeEnd)
      ? (obj.fromEnd as CanvasEdgeEnd)
      : undefined;
  const toEnd =
    typeof obj.toEnd === "string" && VALID_ENDS.has(obj.toEnd as CanvasEdgeEnd)
      ? (obj.toEnd as CanvasEdgeEnd)
      : undefined;
  const color = sanitizeCanvasColor(obj.color);
  const label = typeof obj.label === "string" && obj.label.trim() ? obj.label.trim() : undefined;
  const style =
    typeof obj.style === "string" && VALID_EDGE_STYLES.has(obj.style as CanvasEdgeStyle)
      ? (obj.style as CanvasEdgeStyle)
      : undefined;
  const dashed = obj.dashed === true ? true : undefined;

  return {
    id,
    fromNode,
    ...(fromSide ? { fromSide } : {}),
    ...(fromEnd ? { fromEnd } : {}),
    toNode,
    ...(toSide ? { toSide } : {}),
    ...(toEnd ? { toEnd } : {}),
    ...(color ? { color } : {}),
    ...(label ? { label } : {}),
    ...(style && style !== "bezier" ? { style } : {}),
    ...(dashed ? { dashed } : {}),
  };
}

function parseCanvasStroke(raw: unknown, index: number): CanvasStroke | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.points) || obj.points.length === 0) return null;

  const points: CanvasPoint[] = [];
  for (const pt of obj.points) {
    if (!pt || typeof pt !== "object" || Array.isArray(pt)) continue;
    const pObj = pt as Record<string, unknown>;
    const x = Number(pObj.x);
    const y = Number(pObj.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const pressure =
      pObj.p !== undefined ? clampNumber(pObj.p, 0.05, 1, 0.5) : undefined;
    points.push({
      x: Math.round(clampNumber(x, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0) * 100) / 100,
      y: Math.round(clampNumber(y, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0) * 100) / 100,
      ...(pressure !== undefined ? { p: pressure } : {}),
    });
  }

  if (points.length === 0) return null;

  const tool: CanvasStrokeTool =
    typeof obj.tool === "string" && VALID_STROKE_TOOLS.has(obj.tool as CanvasStrokeTool)
      ? (obj.tool as CanvasStrokeTool)
      : "pen";
  const color = sanitizeCanvasColor(obj.color) || "4";
  const width = clampNumber(obj.width, 1, 48, tool === "highlighter" ? 16 : 3);
  const opacity = obj.opacity !== undefined ? clampNumber(obj.opacity, 0.1, 1, tool === "highlighter" ? 0.4 : 1) : undefined;
  const fillColor =
    obj.fillColor === null ? null : sanitizeCanvasColor(obj.fillColor);
  const fillOpacity =
    obj.fillOpacity !== undefined ? Math.round(clampNumber(obj.fillOpacity, 10, 100, 100)) : undefined;
  const noStroke = obj.noStroke === true ? true : undefined;
  const rotation =
    obj.rotation !== undefined
      ? Math.round(clampNumber(obj.rotation, -360, 360, 0) * 100) / 100
      : undefined;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `stroke-${index + 1}`;

  return {
    id,
    tool,
    color,
    width,
    ...(opacity !== undefined ? { opacity } : {}),
    ...(fillColor ? { fillColor } : {}),
    ...(fillOpacity !== undefined ? { fillOpacity } : {}),
    ...(noStroke ? { noStroke } : {}),
    ...(rotation !== undefined && Math.abs(rotation) > 0.01 ? { rotation } : {}),
    points,
  };
}

function parseViewport(raw: unknown): CanvasViewport | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const x = clampNumber(obj.x, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0);
  const y = clampNumber(obj.y, -MAX_CANVAS_COORDINATE, MAX_CANVAS_COORDINATE, 0);
  const zoom = clampNumber(obj.zoom, MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM, 1);
  return { x, y, zoom };
}

/**
 * Parses a raw `.canvas` string into a validated, sanitized `CanvasDocument`.
 * Never throws on invalid input; reports `parseError: true` when JSON is malformed.
 */
export function parseCanvasDocument(rawContent?: string | null): {
  doc: CanvasDocument;
  parseError: boolean;
} {
  if (!rawContent || !rawContent.trim()) {
    return { doc: createEmptyCanvasDocument(), parseError: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return { doc: createEmptyCanvasDocument(), parseError: true };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { doc: createEmptyCanvasDocument(), parseError: true };
  }

  const root = parsed as Record<string, unknown>;
  const rawNodes = Array.isArray(root.nodes) ? root.nodes : [];
  const rawEdges = Array.isArray(root.edges) ? root.edges : [];

  const nodes: CanvasNode[] = [];
  const seenNodeIds = new Set<string>();
  for (let i = 0; i < rawNodes.length; i++) {
    const node = parseCanvasNode(rawNodes[i], i);
    if (!node) continue;
    let uniqueId = node.id;
    let suffix = 2;
    while (seenNodeIds.has(uniqueId)) {
      uniqueId = `${node.id}-${suffix++}`;
    }
    node.id = uniqueId;
    seenNodeIds.add(uniqueId);
    nodes.push(node);
  }

  const edges: CanvasEdge[] = [];
  const seenEdgeIds = new Set<string>();
  for (let i = 0; i < rawEdges.length; i++) {
    const edge = parseCanvasEdge(rawEdges[i], i, seenNodeIds);
    if (!edge) continue;
    let uniqueId = edge.id;
    let suffix = 2;
    while (seenEdgeIds.has(uniqueId)) {
      uniqueId = `${edge.id}-${suffix++}`;
    }
    edge.id = uniqueId;
    seenEdgeIds.add(uniqueId);
    edges.push(edge);
  }

  let luno: CanvasLunoMetadata | undefined;
  if (root.luno && typeof root.luno === "object" && !Array.isArray(root.luno)) {
    const rawLuno = root.luno as Record<string, unknown>;
    const viewport = parseViewport(rawLuno.viewport);
    const grid =
      typeof rawLuno.grid === "string" && VALID_GRIDS.has(rawLuno.grid as CanvasGridStyle)
        ? (rawLuno.grid as CanvasGridStyle)
        : undefined;
    const snapToGrid = typeof rawLuno.snapToGrid === "boolean" ? rawLuno.snapToGrid : undefined;
    const rawStrokes = Array.isArray(rawLuno.strokes) ? rawLuno.strokes : [];
    const strokes: CanvasStroke[] = [];
    for (let i = 0; i < rawStrokes.length; i++) {
      const stroke = parseCanvasStroke(rawStrokes[i], i);
      if (stroke) strokes.push(stroke);
    }

    if (viewport || grid || snapToGrid !== undefined || strokes.length > 0) {
      luno = {
        version: 1,
        ...(viewport ? { viewport } : {}),
        ...(grid ? { grid } : {}),
        ...(snapToGrid !== undefined ? { snapToGrid } : {}),
        ...(strokes.length > 0 ? { strokes } : {}),
      };
    }
  }

  return {
    doc: {
      nodes,
      edges,
      ...(luno ? { luno } : {}),
    },
    parseError: false,
  };
}

/**
 * Serializes a `CanvasDocument` into formatted JSON Canvas 1.0 text.
 * Omits empty `luno` metadata to stay compact and cleanly interoperable.
 */
export function serializeCanvasDocument(doc: CanvasDocument): string {
  const cleanLuno = doc.luno
    ? {
        version: doc.luno.version || 1,
        ...(doc.luno.viewport ? { viewport: doc.luno.viewport } : {}),
        ...(doc.luno.grid && doc.luno.grid !== "dots" ? { grid: doc.luno.grid } : {}),
        ...(doc.luno.snapToGrid ? { snapToGrid: true } : {}),
        ...(doc.luno.strokes && doc.luno.strokes.length > 0 ? { strokes: doc.luno.strokes } : {}),
      }
    : undefined;

  const hasLunoFields = Boolean(
    cleanLuno &&
      (cleanLuno.viewport ||
        cleanLuno.grid ||
        cleanLuno.snapToGrid ||
        (cleanLuno.strokes && cleanLuno.strokes.length > 0))
  );

  const payload: CanvasDocument = {
    nodes: doc.nodes,
    edges: doc.edges,
    ...(hasLunoFields && cleanLuno ? { luno: cleanLuno } : {}),
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Extracts searchable plain text from a `.canvas` document for workspace search.
 */
export function extractCanvasSearchableText(rawContent?: string | null): string {
  if (!rawContent || !rawContent.trim()) return "";
  const { doc, parseError } = parseCanvasDocument(rawContent);
  if (parseError) return "";

  const parts: string[] = [];
  for (const node of doc.nodes) {
    if (node.type === "text" && node.text) {
      parts.push(node.text);
    } else if (node.type === "file" && node.file) {
      parts.push(node.file);
      if (node.subpath) parts.push(node.subpath);
    } else if (node.type === "link") {
      if (node.title) parts.push(node.title);
      if (node.url) parts.push(node.url);
    } else if (node.type === "group" && node.label) {
      parts.push(node.label);
    }
  }
  for (const edge of doc.edges) {
    if (edge.label) parts.push(edge.label);
  }
  return parts.join("\n");
}

/**
 * Extracts referenced workspace files, [[wikilinks]], and local media embeds from a `.canvas` document
 * so Relations Graph and Backlinks stay connected to canvas boards.
 * Excludes decorative sticker nodes (`#sticker`) and external web URLs.
 */
export function extractCanvasLinkedTargets(rawContent?: string | null): {
  files: string[];
  wikilinks: string[];
  media: ExtractedMediaLink[];
} {
  if (!rawContent || !rawContent.trim()) {
    return { files: [], wikilinks: [], media: [] };
  }
  const { doc, parseError } = parseCanvasDocument(rawContent);
  if (parseError) {
    return { files: [], wikilinks: [], media: [] };
  }

  const files = new Set<string>();
  const wikilinks = new Set<string>();
  const mediaMap = new Map<string, ExtractedMediaLink>();

  for (const node of doc.nodes) {
    if (node.type === "file" && node.file) {
      if (isCanvasStickerNode(node) || /^https?:\/\//i.test(node.file)) {
        continue;
      }
      files.add(node.file);
    } else if (node.type === "text" && node.text) {
      for (const target of extractNoteLinks(node.text)) {
        wikilinks.add(target);
      }
      for (const item of extractNoteMediaLinks(node.text)) {
        if (!mediaMap.has(item.src)) {
          mediaMap.set(item.src, item);
        }
      }
    }
  }

  return {
    files: Array.from(files),
    wikilinks: Array.from(wikilinks),
    media: Array.from(mediaMap.values()),
  };
}

/**
 * Computes structural summary counts for RightPanel properties and diff views.
 */
export function summarizeCanvasDocument(rawContent?: string | null): CanvasSummary {
  const { doc } = parseCanvasDocument(rawContent);
  let groupCount = 0;
  let textCount = 0;
  let fileCount = 0;
  let linkCount = 0;

  for (const node of doc.nodes) {
    if (node.type === "group") groupCount += 1;
    else if (node.type === "file") fileCount += 1;
    else if (node.type === "link") linkCount += 1;
    else textCount += 1;
  }

  return {
    nodeCount: doc.nodes.length,
    edgeCount: doc.edges.length,
    groupCount,
    textCount,
    fileCount,
    linkCount,
    strokeCount: doc.luno?.strokes?.length ?? 0,
  };
}

export const CANVAS_MINIMAP_OPEN_STORAGE_KEY = "luno-canvas-minimap-open";
export const CANVAS_MINIMAP_SYNC_EVENT = "luno:canvas-minimap-change";

/**
 * Loads the persisted Canvas minimap open/closed preference cleanly.
 */
export function loadPersistedCanvasMinimapOpen(): boolean {
  try {
    const raw = localStorage.getItem(CANVAS_MINIMAP_OPEN_STORAGE_KEY);
    if (raw === "false" || raw === "0") return false;
    if (raw === "true" || raw === "1") return true;
  } catch {
    /* ignore storage errors */
  }
  return true;
}

/**
 * Persists Canvas minimap visibility and broadcasts the update to open panes.
 */
export function savePersistedCanvasMinimapOpen(open: boolean): void {
  try {
    localStorage.setItem(CANVAS_MINIMAP_OPEN_STORAGE_KEY, open ? "true" : "false");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(CANVAS_MINIMAP_SYNC_EVENT, { detail: { open } }));
    }
  } catch {
    /* ignore storage errors */
  }
}
