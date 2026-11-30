import type {
  CanvasDocument,
  CanvasEdge,
  CanvasLinkNode,
  CanvasNode,
  CanvasPoint,
  CanvasRect,
  CanvasTextNode,
} from "./canvasTypes";
import { parseCanvasEdge, parseCanvasNode, sanitizeCanvasLinkUrl } from "./canvasSchema";

export interface CanvasClipboardPayload {
  lunoCanvasClipboard: 1;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface CanvasClipboardMemoryEntry {
  payload: CanvasClipboardPayload;
  serialized: string;
  sourceCanvasId?: string;
  pasteCount: number;
}

export type ResolvedCanvasPaste =
  | {
      kind: "nodes";
      nodes: CanvasNode[];
      edges: CanvasEdge[];
      fromInternalMemory: boolean;
    }
  | {
      kind: "external-text";
      text: string;
    };

let internalClipboardEntry: CanvasClipboardMemoryEntry | null = null;
const clipboardListeners = new Set<() => void>();

function notifyClipboardSubscribers(): void {
  for (const listener of clipboardListeners) {
    try {
      listener();
    } catch {
      /* ignore */
    }
  }
}

export function subscribeCanvasClipboard(listener: () => void): () => void {
  clipboardListeners.add(listener);
  return () => {
    clipboardListeners.delete(listener);
  };
}

export function clearCanvasClipboard(): void {
  if (!internalClipboardEntry) return;
  internalClipboardEntry = null;
  notifyClipboardSubscribers();
}

export function getCanvasClipboardSnapshot(): CanvasClipboardMemoryEntry | null {
  return internalClipboardEntry;
}

export function hasCanvasClipboardContent(): boolean {
  return Boolean(internalClipboardEntry && internalClipboardEntry.payload.nodes.length > 0);
}

/**
 * Collects selected nodes (preserving document order) and internal edges connecting them.
 */
export function collectCanvasSubgraph(
  doc: Pick<CanvasDocument, "nodes" | "edges">,
  nodeIds: Set<string>,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (nodeIds.size === 0) return { nodes: [], edges: [] };
  const nodes = doc.nodes.filter((n) => nodeIds.has(n.id));
  const includedIds = new Set(nodes.map((n) => n.id));
  const edges = doc.edges.filter((e) => includedIds.has(e.fromNode) && includedIds.has(e.toNode));
  return { nodes, edges };
}

/**
 * Computes the union bounding box of a list of canvas nodes.
 */
export function getNodesBoundingBox(nodes: CanvasNode[]): CanvasRect | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

function createClonedNodeId(node: CanvasNode): string {
  const shortUuid = crypto.randomUUID().slice(0, 8);
  if (node.type === "group") return `group-${shortUuid}`;
  if (node.type === "file") return `file-${shortUuid}`;
  if (node.type === "link") return `link-${shortUuid}`;
  return `node-${shortUuid}`;
}

/**
 * Deep-clones nodes and remaps internal edges with fresh IDs and optional position translation.
 * Shared across both Duplicate (Ctrl+D) and Copy/Paste workflows.
 */
export function cloneCanvasSubgraph(
  sourceNodes: CanvasNode[],
  sourceEdges: CanvasEdge[],
  options?: {
    offsetX?: number;
    offsetY?: number;
    anchorCenter?: CanvasPoint;
  },
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (sourceNodes.length === 0) return { nodes: [], edges: [] };

  let dx = options?.offsetX ?? 28;
  let dy = options?.offsetY ?? 28;

  if (options?.anchorCenter) {
    const bbox = getNodesBoundingBox(sourceNodes);
    if (bbox) {
      const currentCenterX = bbox.x + bbox.width / 2;
      const currentCenterY = bbox.y + bbox.height / 2;
      dx = Math.round(options.anchorCenter.x - currentCenterX + (options.offsetX ?? 0));
      dy = Math.round(options.anchorCenter.y - currentCenterY + (options.offsetY ?? 0));
    }
  }

  const idMap = new Map<string, string>();
  const clonedNodes: CanvasNode[] = sourceNodes.map((node) => {
    const nextId = createClonedNodeId(node);
    idMap.set(node.id, nextId);
    return {
      ...node,
      id: nextId,
      x: Math.round(node.x + dx),
      y: Math.round(node.y + dy),
    };
  });

  const clonedEdges: CanvasEdge[] = [];
  for (const edge of sourceEdges) {
    const nextFrom = idMap.get(edge.fromNode);
    const nextTo = idMap.get(edge.toNode);
    if (nextFrom && nextTo) {
      clonedEdges.push({
        ...edge,
        id: `edge-${crypto.randomUUID().slice(0, 8)}`,
        fromNode: nextFrom,
        toNode: nextTo,
      });
    }
  }

  return { nodes: clonedNodes, edges: clonedEdges };
}

/**
 * Serializes sanitized copied nodes & edges into a portable Luno Canvas clipboard envelope.
 */
export function serializeCanvasClipboardPayload(nodes: CanvasNode[], edges: CanvasEdge[]): string {
  const validIds = new Set<string>();
  const cleanNodes: CanvasNode[] = [];
  nodes.forEach((raw, idx) => {
    const parsed = parseCanvasNode(raw, idx);
    if (parsed) {
      cleanNodes.push(parsed);
      validIds.add(parsed.id);
    }
  });
  const cleanEdges: CanvasEdge[] = [];
  edges.forEach((raw, idx) => {
    const parsed = parseCanvasEdge(raw, idx, validIds);
    if (parsed) cleanEdges.push(parsed);
  });
  const payload: CanvasClipboardPayload = {
    lunoCanvasClipboard: 1,
    nodes: cleanNodes,
    edges: cleanEdges,
  };
  return JSON.stringify(payload);
}

/**
 * Parses and sanitizes a serialized Luno Canvas clipboard envelope, returning `null` for other text.
 */
export function parseCanvasClipboardPayload(rawText: string): CanvasClipboardPayload | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("{") || !trimmed.includes("lunoCanvasClipboard")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!parsed || parsed.lunoCanvasClipboard !== 1 || !Array.isArray(parsed.nodes)) {
      return null;
    }
    const validIds = new Set<string>();
    const nodes: CanvasNode[] = [];
    parsed.nodes.forEach((item, idx) => {
      const node = parseCanvasNode(item, idx);
      if (node) {
        nodes.push(node);
        validIds.add(node.id);
      }
    });
    if (nodes.length === 0) return null;

    const edges: CanvasEdge[] = [];
    if (Array.isArray(parsed.edges)) {
      parsed.edges.forEach((item, idx) => {
        const edge = parseCanvasEdge(item, idx, validIds);
        if (edge) edges.push(edge);
      });
    }
    return {
      lunoCanvasClipboard: 1,
      nodes,
      edges,
    };
  } catch {
    return null;
  }
}

/**
 * Updates the shared in-app Canvas clipboard and returns the serialized JSON payload.
 */
export function setCanvasClipboardSelection(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  sourceCanvasId?: string,
): string | null {
  if (nodes.length === 0) return null;
  const serialized = serializeCanvasClipboardPayload(nodes, edges);
  const parsed = parseCanvasClipboardPayload(serialized);
  if (!parsed) return null;

  internalClipboardEntry = {
    payload: parsed,
    serialized,
    sourceCanvasId,
    pasteCount: 0,
  };
  notifyClipboardSubscribers();
  return serialized;
}

export function incrementCanvasClipboardPasteCount(): number {
  if (!internalClipboardEntry) return 1;
  internalClipboardEntry = {
    ...internalClipboardEntry,
    pasteCount: internalClipboardEntry.pasteCount + 1,
  };
  return internalClipboardEntry.pasteCount;
}

/**
 * Resolves the effective clipboard data for a Canvas paste action, preferring newer external
 * OS clipboard content (Luno Canvas JSON, URLs, or text) while cleanly falling back to the
 * in-app memory clipboard when OS clipboard read access is unavailable (e.g. headless/browser).
 */
export function resolveCanvasPasteFromTexts(osClipboardText: string | null | undefined): ResolvedCanvasPaste | null {
  const text = typeof osClipboardText === "string" ? osClipboardText : "";
  const parsedCanvas = parseCanvasClipboardPayload(text);
  if (parsedCanvas) {
    return {
      kind: "nodes",
      nodes: parsedCanvas.nodes,
      edges: parsedCanvas.edges,
      fromInternalMemory: Boolean(internalClipboardEntry && text.trim() === internalClipboardEntry.serialized),
    };
  }

  const trimmed = text.trim();
  if (trimmed.length > 0 && (!internalClipboardEntry || text !== internalClipboardEntry.serialized)) {
    // External text was copied after any previous Canvas card copy
    return {
      kind: "external-text",
      text: trimmed,
    };
  }

  if (internalClipboardEntry && internalClipboardEntry.payload.nodes.length > 0) {
    return {
      kind: "nodes",
      nodes: internalClipboardEntry.payload.nodes,
      edges: internalClipboardEntry.payload.edges,
      fromInternalMemory: true,
    };
  }

  return null;
}

/**
 * Reads plain text from Electron native clipboard or Web Async Clipboard API safely.
 */
export async function readSystemClipboardText(): Promise<string | null> {
  if (typeof window !== "undefined") {
    try {
      const electronAPI = window.electronAPI;
      if (electronAPI?.readClipboardText) {
        const res = await electronAPI.readClipboardText();
        if (typeof res === "string") return res;
      }
    } catch {
      /* fall through to navigator.clipboard */
    }
  }
  if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
    try {
      return await navigator.clipboard.readText();
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Creates a sanitized Canvas card node from pasted external plain text or URL.
 */
export function buildExternalPasteNode(rawText: string, center: CanvasPoint): CanvasLinkNode | CanvasTextNode {
  const trimmed = rawText.trim();
  const isSingleUrlLine = !/[\r\n]/.test(trimmed) && /^https?:\/\/\S+$/i.test(trimmed);
  if (isSingleUrlLine) {
    const safeUrl = sanitizeCanvasLinkUrl(trimmed);
    if (safeUrl) {
      return {
        id: `link-${crypto.randomUUID().slice(0, 8)}`,
        type: "link",
        x: Math.round(center.x - 220),
        y: Math.round(center.y - 150),
        width: 440,
        height: 300,
        url: safeUrl,
      };
    }
  }

  const estimatedLines = Math.min(8, Math.max(1, trimmed.split(/\r?\n/).length));
  const width = 280;
  const height = Math.min(240, Math.max(56, estimatedLines * 24 + 28));
  return {
    id: `node-${crypto.randomUUID().slice(0, 8)}`,
    type: "text",
    x: Math.round(center.x - width / 2),
    y: Math.round(center.y - height / 2),
    width,
    height,
    text: trimmed,
  };
}
