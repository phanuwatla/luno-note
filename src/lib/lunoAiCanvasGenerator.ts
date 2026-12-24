import {
  parseCanvasDocument,
  sanitizeCanvasColor,
  serializeCanvasDocument,
} from "@/lib/canvas/canvasSchema";
import type {
  CanvasDocument,
  CanvasEdge,
  CanvasGroupNode,
  CanvasNode,
  CanvasNodeShape,
  CanvasTextNode,
} from "@/lib/canvas/canvasTypes";

export type AiCanvasLayoutType = "mindmap" | "flowchart" | "kanban" | "concept";

export interface AiCanvasSectionSpec {
  title: string;
  color?: string;
  items: string[];
}

export interface AiCanvasFlowStepSpec {
  id?: string;
  label: string;
  shape?: CanvasNodeShape;
  color?: string;
  next?: Array<{ to: string; label?: string }>;
}

export interface AiCanvasBoardSpec {
  title: string;
  layout: AiCanvasLayoutType;
  sections?: AiCanvasSectionSpec[];
  steps?: AiCanvasFlowStepSpec[];
}

export interface GeneratedAiCanvasResult {
  json: string;
  nodeCount: number;
  groupCount: number;
  edgeCount: number;
  preview: string;
}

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

const PALETTE_CYCLE = ["5", "4", "6", "3", "2", "1"] as const;

function stripControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if ((code <= 0x08) || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f) || code === 0x7f) {
      continue;
    }
    out += raw[i];
  }
  return out;
}

function cleanText(raw: unknown, maxLen: number = 240): string {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).trim().slice(0, maxLen);
}

function safeShape(raw: unknown, fallback: CanvasNodeShape): CanvasNodeShape {
  if (typeof raw === "string" && VALID_SHAPES.has(raw as CanvasNodeShape)) {
    return raw as CanvasNodeShape;
  }
  return fallback;
}

function safeColor(raw: unknown, fallbackIdx: number): string {
  const sanitized = sanitizeCanvasColor(raw);
  return sanitized || PALETTE_CYCLE[fallbackIdx % PALETTE_CYCLE.length];
}

function estimateCardHeight(text: string, width: number, minHeight: number = 84): number {
  const lines = text.split("\n");
  const charsPerLine = Math.max(16, Math.floor((width - 32) / 8.5));
  let visualLines = 0;
  for (const line of lines) {
    visualLines += Math.max(1, Math.ceil(line.length / charsPerLine));
  }
  return Math.min(340, Math.max(minHeight, 44 + visualLines * 22));
}

function buildMindMapCanvas(spec: AiCanvasBoardSpec): CanvasDocument {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const title = cleanText(spec.title, 100) || "Mind Map";
  const sections = (spec.sections || []).slice(0, 8);

  const centerId = "node_center";
  const centerNode: CanvasTextNode = {
    id: centerId,
    type: "text",
    x: -130,
    y: -45,
    width: 260,
    height: 90,
    shape: "pill",
    color: "5",
    textAlign: "center",
    verticalAlign: "middle",
    text: `## ${title}`,
  };
  nodes.push(centerNode);

  const leftSections: AiCanvasSectionSpec[] = [];
  const rightSections: AiCanvasSectionSpec[] = [];
  sections.forEach((sec, idx) => {
    if (idx % 2 === 0) rightSections.push(sec);
    else leftSections.push(sec);
  });

  const layoutSide = (sideSections: AiCanvasSectionSpec[], dir: 1 | -1, colorOffset: number) => {
    const branchX = dir === 1 ? 260 : -500;
    const leafX = dir === 1 ? 580 : -800;
    const totalHeight = sideSections.reduce(
      (sum, sec) => sum + Math.max(1, Math.min(sec.items.length, 6)) * 112 + 48,
      0
    );
    let cursorY = -Math.round(totalHeight / 2);

    sideSections.forEach((sec, sIdx) => {
      const color = safeColor(sec.color, sIdx + colorOffset);
      const items = (sec.items || []).map((i) => cleanText(i, 180)).filter(Boolean).slice(0, 6);
      const blockHeight = Math.max(1, items.length) * 108;
      const branchY = cursorY + Math.round(blockHeight / 2) - 42;
      const branchId = `branch_${dir > 0 ? "r" : "l"}_${sIdx}`;

      nodes.push({
        id: branchId,
        type: "text",
        x: branchX,
        y: branchY,
        width: 240,
        height: 84,
        shape: "card",
        color,
        textAlign: "center",
        verticalAlign: "middle",
        text: `### ${cleanText(sec.title, 80) || `Topic ${sIdx + 1}`}`,
      });

      edges.push({
        id: `edge_${centerId}_${branchId}`,
        fromNode: centerId,
        fromSide: dir === 1 ? "right" : "left",
        toNode: branchId,
        toSide: dir === 1 ? "left" : "right",
        toEnd: "arrow",
        color,
        style: "bezier",
      });

      items.forEach((itemText, iIdx) => {
        const leafId = `leaf_${branchId}_${iIdx}`;
        const leafH = estimateCardHeight(itemText, 240, 76);
        const leafY = cursorY + iIdx * 108;
        nodes.push({
          id: leafId,
          type: "text",
          x: leafX,
          y: leafY,
          width: 240,
          height: leafH,
          shape: "card",
          color,
          textAlign: "left",
          verticalAlign: "middle",
          text: itemText,
        });
        edges.push({
          id: `edge_${branchId}_${leafId}`,
          fromNode: branchId,
          fromSide: dir === 1 ? "right" : "left",
          toNode: leafId,
          toSide: dir === 1 ? "left" : "right",
          toEnd: "arrow",
          color,
          style: "bezier",
        });
      });

      cursorY += blockHeight + 48;
    });
  };

  layoutSide(rightSections, 1, 0);
  layoutSide(leftSections, -1, 3);

  return { nodes, edges };
}

function buildKanbanCanvas(spec: AiCanvasBoardSpec): CanvasDocument {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const sections =
    spec.sections && spec.sections.length > 0
      ? spec.sections.slice(0, 6)
      : [
          { title: "To Do", color: "2", items: [] },
          { title: "In Progress", color: "3", items: [] },
          { title: "Done", color: "4", items: [] },
        ];

  const colWidth = 300;
  const colGap = 48;
  const padX = 20;
  const padTop = 52;
  const cardGap = 16;

  sections.forEach((sec, colIdx) => {
    const color = safeColor(sec.color, colIdx);
    const items = (sec.items || []).map((i) => cleanText(i, 200)).filter(Boolean).slice(0, 8);
    const colX = colIdx * (colWidth + colGap);
    let cardY = padTop;
    const colCards: CanvasTextNode[] = [];

    items.forEach((itemText, itemIdx) => {
      const cardW = colWidth - padX * 2;
      const cardH = estimateCardHeight(itemText, cardW, 88);
      colCards.push({
        id: `kanban_card_${colIdx}_${itemIdx}`,
        type: "text",
        x: colX + padX,
        y: cardY,
        width: cardW,
        height: cardH,
        shape: "sticky",
        color,
        textAlign: "left",
        verticalAlign: "top",
        text: itemText,
      });
      cardY += cardH + cardGap;
    });

    const groupHeight = Math.max(260, cardY + 12);
    const groupNode: CanvasGroupNode = {
      id: `kanban_group_${colIdx}`,
      type: "group",
      x: colX,
      y: 0,
      width: colWidth,
      height: groupHeight,
      color,
      label: cleanText(sec.title, 60) || `Column ${colIdx + 1}`,
    };
    nodes.push(groupNode, ...colCards);
  });

  return { nodes, edges };
}

function buildFlowchartCanvas(spec: AiCanvasBoardSpec): CanvasDocument {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];

  const steps: AiCanvasFlowStepSpec[] =
    spec.steps && spec.steps.length > 0
      ? spec.steps.slice(0, 20)
      : (spec.sections || [])
          .flatMap((sec) => [sec.title, ...sec.items])
          .map((t) => cleanText(t, 160))
          .filter(Boolean)
          .slice(0, 14)
          .map((label, idx, arr) => ({
            id: `step_${idx + 1}`,
            label,
            shape: idx === 0 || idx === arr.length - 1 ? "pill" : "rect",
          }));

  const stepIds: string[] = [];
  let currentY = 0;

  steps.forEach((step, idx) => {
    const id = cleanText(step.id, 40) || `step_${idx + 1}`;
    stepIds.push(id);
    const label = cleanText(step.label, 180) || `Step ${idx + 1}`;
    const shape = safeShape(
      step.shape,
      idx === 0 || idx === steps.length - 1 ? "pill" : "rect"
    );
    const width = shape === "diamond" ? 220 : 260;
    const height = shape === "diamond" ? 120 : estimateCardHeight(label, width, 80);
    const color = safeColor(step.color, idx);

    nodes.push({
      id,
      type: "text",
      x: -Math.round(width / 2),
      y: currentY,
      width,
      height,
      shape,
      color,
      textAlign: "center",
      verticalAlign: "middle",
      text: label,
    });

    currentY += height + 72;
  });

  const validIdSet = new Set(stepIds);
  let hasExplicitEdges = false;

  steps.forEach((step, idx) => {
    const fromId = stepIds[idx];
    if (Array.isArray(step.next) && step.next.length > 0) {
      hasExplicitEdges = true;
      step.next.slice(0, 4).forEach((link, lIdx) => {
        const toId = cleanText(link.to, 40);
        if (toId && validIdSet.has(toId) && toId !== fromId) {
          edges.push({
            id: `flow_edge_${fromId}_${toId}_${lIdx}`,
            fromNode: fromId,
            fromSide: "bottom",
            toNode: toId,
            toSide: "top",
            toEnd: "arrow",
            style: "step",
            ...(link.label ? { label: cleanText(link.label, 40) } : {}),
          });
        }
      });
    }
  });

  if (!hasExplicitEdges) {
    for (let i = 0; i < stepIds.length - 1; i++) {
      edges.push({
        id: `flow_seq_${i}`,
        fromNode: stepIds[i],
        fromSide: "bottom",
        toNode: stepIds[i + 1],
        toSide: "top",
        toEnd: "arrow",
        style: "bezier",
      });
    }
  }

  return { nodes, edges };
}

function buildConceptCanvas(spec: AiCanvasBoardSpec): CanvasDocument {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const sections = (spec.sections || []).slice(0, 6);

  const cols = Math.min(3, Math.max(1, sections.length));
  const boxWidth = 320;
  const gapX = 56;
  const gapY = 56;
  const rowHeights: number[] = [];

  const prepared = sections.map((sec, idx) => {
    const color = safeColor(sec.color, idx);
    const items = (sec.items || []).map((i) => cleanText(i, 200)).filter(Boolean).slice(0, 6);
    let innerY = 52;
    const cardHeights = items.map((text) => {
      const h = estimateCardHeight(text, boxWidth - 40, 80);
      innerY += h + 16;
      return h;
    });
    const groupH = Math.max(200, innerY + 12);
    const row = Math.floor(idx / cols);
    rowHeights[row] = Math.max(rowHeights[row] || 0, groupH);
    return { sec, color, items, cardHeights, groupH, row, col: idx % cols };
  });

  prepared.forEach((entry, idx) => {
    const x = entry.col * (boxWidth + gapX);
    let y = 0;
    for (let r = 0; r < entry.row; r++) {
      y += (rowHeights[r] || 240) + gapY;
    }

    const groupId = `concept_group_${idx}`;
    nodes.push({
      id: groupId,
      type: "group",
      x,
      y,
      width: boxWidth,
      height: entry.groupH,
      color: entry.color,
      label: cleanText(entry.sec.title, 70) || `Group ${idx + 1}`,
    });

    let cardY = y + 52;
    entry.items.forEach((text, iIdx) => {
      const h = entry.cardHeights[iIdx];
      nodes.push({
        id: `concept_card_${idx}_${iIdx}`,
        type: "text",
        x: x + 20,
        y: cardY,
        width: boxWidth - 40,
        height: h,
        shape: "card",
        color: entry.color,
        textAlign: "left",
        verticalAlign: "top",
        text,
      });
      cardY += h + 16;
    });

    if (idx > 0 && entry.col > 0) {
      edges.push({
        id: `concept_edge_${idx - 1}_${idx}`,
        fromNode: `concept_group_${idx - 1}`,
        fromSide: "right",
        toNode: groupId,
        toSide: "left",
        toEnd: "arrow",
        style: "bezier",
      });
    }
  });

  return { nodes, edges };
}

/**
 * Generates a schema-validated JSON Canvas 1.0 document for Luno Note's Infinite Canvas
 * from structured AI layout specifications (mindmap, flowchart, kanban, concept).
 */
export function generateAiCanvasBoard(spec: AiCanvasBoardSpec): GeneratedAiCanvasResult {
  const layout: AiCanvasLayoutType =
    spec.layout === "flowchart" || spec.layout === "kanban" || spec.layout === "concept"
      ? spec.layout
      : "mindmap";

  const rawDoc =
    layout === "flowchart"
      ? buildFlowchartCanvas(spec)
      : layout === "kanban"
        ? buildKanbanCanvas(spec)
        : layout === "concept"
          ? buildConceptCanvas(spec)
          : buildMindMapCanvas(spec);

  // Round-trip through Luno Note's authoritative canvasSchema sanitizer for guaranteed validity
  const serializedInitial = serializeCanvasDocument(rawDoc);
  const { doc: sanitizedDoc } = parseCanvasDocument(serializedInitial);
  const json = serializeCanvasDocument(sanitizedDoc);

  const groupCount = sanitizedDoc.nodes.filter((n) => n.type === "group").length;
  const nodeCount = sanitizedDoc.nodes.length - groupCount;
  const edgeCount = sanitizedDoc.edges.length;
  const preview = `${cleanText(spec.title, 80) || "Canvas"} (${layout}) · ${nodeCount} cards, ${groupCount} groups, ${edgeCount} connectors`;

  return {
    json,
    nodeCount,
    groupCount,
    edgeCount,
    preview,
  };
}
