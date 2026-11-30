import { describe, it, expect, beforeEach } from "vitest";
import {
  createEmptyCanvasDocument,
  createEmptyCanvasJson,
  extractCanvasLinkedTargets,
  extractCanvasSearchableText,
  parseCanvasDocument,
  sanitizeCanvasColor,
  sanitizeCanvasFilePath,
  sanitizeCanvasLinkUrl,
  serializeCanvasDocument,
  summarizeCanvasDocument,
} from "./canvasSchema";
import {
  computeEdgeGeometry,
  computeFitViewport,
  computeSnapPosition,
  findNodesInsideGroup,
  getNodeAnchorPoint,
  hitTestStroke,
  isRectInViewport,
  rectsIntersect,
  resolveAutoEdgeSides,
  screenToWorld,
  worldToScreen,
  zoomViewportAtPoint,
} from "./canvasGeometry";
import {
  canRedoCanvas,
  canUndoCanvas,
  createCanvasHistory,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
} from "./canvasHistory";
import { generateCanvasSvg } from "./canvasExporter";
import { getCanvasTemplateDocument, getCanvasTemplateJson } from "./canvasTemplates";
import type { CanvasDocument, CanvasNode } from "./canvasTypes";

describe("Canvas Schema Parser, Serializer & Sanitizers", () => {
  it("parses empty string safely without parseError", () => {
    const res = parseCanvasDocument("");
    expect(res.parseError).toBe(false);
    expect(res.doc).toEqual({ nodes: [], edges: [] });
  });

  it("recovers safely on malformed JSON and reports parseError: true", () => {
    const res = parseCanvasDocument("{ not valid json");
    expect(res.parseError).toBe(true);
    expect(res.doc.nodes).toEqual([]);
    expect(res.doc.edges).toEqual([]);
  });

  it("blocks dangerous URLs, traversal paths, and CSS injection payloads (LN-SEC-02)", () => {
    expect(sanitizeCanvasLinkUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeCanvasLinkUrl("vbscript:msgbox(1)")).toBe("");
    expect(sanitizeCanvasLinkUrl("data:text/html,<script>alert(1)</script>")).toBe("");
    expect(sanitizeCanvasLinkUrl("file:///etc/passwd")).toBe("");
    expect(sanitizeCanvasLinkUrl("https://example.com/docs")).toBe("https://example.com/docs");
    expect(sanitizeCanvasLinkUrl("mailto:team@example.com")).toBe("mailto:team@example.com");

    expect(sanitizeCanvasFilePath("../../secret/key.txt")).toBe("");
    expect(sanitizeCanvasFilePath("notes\\design\\arch.md")).toBe("notes/design/arch.md");

    expect(sanitizeCanvasColor("red; background: url(javascript:alert(1))")).toBeUndefined();
    expect(sanitizeCanvasColor("#0d9488")).toBe("#0d9488");
    expect(sanitizeCanvasColor("4")).toBe("4");
  });

  it("round-trips valid JSON Canvas 1.0 + Luno extensions and drops dangling edges", () => {
    const raw = JSON.stringify({
      nodes: [
        { id: "n1", type: "text", x: 10, y: 20, width: 240, height: 120, text: "# Idea\nCheck [[ProjectAlpha]]" },
        { id: "n2", type: "file", x: 400, y: 20, width: 220, height: 140, file: "notes/Spec.md" },
        { id: "n3", type: "link", x: 10, y: 260, width: 220, height: 90, url: "javascript:alert(1)" },
        { id: "n4", type: "group", x: -20, y: -20, width: 700, height: 400, label: "Main Group", color: "5" },
      ],
      edges: [
        { id: "e1", fromNode: "n1", toNode: "n2", fromSide: "right", toSide: "left", label: "references" },
        { id: "e-dangling", fromNode: "n1", toNode: "missing-node" },
      ],
      luno: {
        version: 1,
        grid: "lines",
        snapToGrid: true,
        strokes: [
          { id: "s1", tool: "pen", color: "4", width: 3, points: [{ x: 0, y: 0 }, { x: 50, y: 25 }] },
        ],
      },
    });

    const parsed = parseCanvasDocument(raw);
    expect(parsed.parseError).toBe(false);
    // Invalid javascript: link node is dropped safely; dangling edge is dropped safely
    expect(parsed.doc.nodes.map((n) => n.id)).toEqual(["n1", "n2", "n4"]);
    expect(parsed.doc.edges.map((e) => e.id)).toEqual(["e1"]);
    expect(parsed.doc.luno?.grid).toBe("lines");
    expect(parsed.doc.luno?.snapToGrid).toBe(true);
    expect(parsed.doc.luno?.strokes?.length).toBe(1);

    const serialized = serializeCanvasDocument(parsed.doc);
    const reparsed = parseCanvasDocument(serialized);
    expect(reparsed.parseError).toBe(false);
    expect(reparsed.doc.nodes.length).toBe(3);

    const targets = extractCanvasLinkedTargets(serialized);
    expect(targets.files).toEqual(["notes/Spec.md"]);
    expect(targets.wikilinks).toContain("ProjectAlpha");

    const searchable = extractCanvasSearchableText(serialized);
    expect(searchable).toContain("Main Group");
    expect(searchable).toContain("references");

    const summary = summarizeCanvasDocument(serialized);
    expect(summary).toEqual({
      nodeCount: 3,
      edgeCount: 1,
      groupCount: 1,
      textCount: 1,
      fileCount: 1,
      linkCount: 0,
      strokeCount: 1,
    });
  });

  it("creates valid empty json and starter templates for EN and TH", () => {
    const empty = parseCanvasDocument(createEmptyCanvasJson());
    expect(empty.parseError).toBe(false);
    expect(empty.doc).toEqual(createEmptyCanvasDocument());

    const mindmapEn = getCanvasTemplateDocument("canvas-mindmap", "en");
    const mindmapTh = parseCanvasDocument(getCanvasTemplateJson("canvas-mindmap", "th"));
    expect(mindmapEn.nodes.length).toBeGreaterThan(2);
    expect(mindmapTh.parseError).toBe(false);
    expect(mindmapTh.doc.edges.length).toBeGreaterThan(0);
  });
});

describe("Canvas Geometry, Snapping, Culling & Grouping", () => {
  it("converts coordinates cleanly between world and screen space and zooms anchored at cursor", () => {
    const vp = { x: 100, y: 50, zoom: 2 };
    const worldPt = screenToWorld({ x: 300, y: 250 }, vp);
    expect(worldPt).toEqual({ x: 100, y: 100 });
    expect(worldToScreen(worldPt, vp)).toEqual({ x: 300, y: 250 });

    const anchorScreen = { x: 240, y: 180 };
    const before = screenToWorld(anchorScreen, vp);
    const zoomed = zoomViewportAtPoint(vp, 3, anchorScreen);
    const after = screenToWorld(anchorScreen, zoomed);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
  });

  it("culls off-screen nodes accurately while retaining visible nodes", () => {
    const vp = { x: 0, y: 0, zoom: 1 };
    expect(isRectInViewport({ x: 100, y: 100, width: 200, height: 120 }, vp, 1000, 800)).toBe(true);
    expect(isRectInViewport({ x: 5000, y: 5000, width: 200, height: 120 }, vp, 1000, 800)).toBe(false);
    expect(rectsIntersect({ x: 0, y: 0, width: 50, height: 50 }, { x: 40, y: 40, width: 50, height: 50 })).toBe(true);
    expect(rectsIntersect({ x: 0, y: 0, width: 50, height: 50 }, { x: 100, y: 100, width: 50, height: 50 })).toBe(false);
  });

  it("finds child nodes inside groups, snaps to nearby siblings, and computes fit viewport", () => {
    const group: CanvasNode = { id: "g1", type: "group", x: 0, y: 0, width: 500, height: 400, label: "G" };
    const inside: CanvasNode = { id: "n1", type: "text", x: 40, y: 60, width: 200, height: 100, text: "A" };
    const outside: CanvasNode = { id: "n2", type: "text", x: 700, y: 60, width: 200, height: 100, text: "B" };

    expect(findNodesInsideGroup(group, [group, inside, outside]).map((n) => n.id)).toEqual(["n1"]);

    const snapped = computeSnapPosition({ x: 43, y: 59, width: 120, height: 80 }, [inside], {
      snapThreshold: 6,
    });
    expect(snapped.x).toBe(40);
    expect(snapped.y).toBe(60);
    expect(snapped.guides.length).toBe(2);

    const fitted = computeFitViewport([inside, outside], [], 1200, 800);
    expect(fitted.zoom).toBeGreaterThan(0);
  });

  it("computes bezier/straight/step edge paths and hit-tests freehand strokes", () => {
    const fromNode = { x: 0, y: 0, width: 100, height: 60 };
    const toNode = { x: 300, y: 0, width: 100, height: 60 };
    const sides = resolveAutoEdgeSides(fromNode, toNode);
    expect(sides).toEqual({ fromSide: "right", toSide: "left" });

    const bezier = computeEdgeGeometry(
      getNodeAnchorPoint(fromNode, sides.fromSide),
      sides.fromSide,
      getNodeAnchorPoint(toNode, sides.toSide),
      sides.toSide,
      "bezier"
    );
    expect(bezier.path.startsWith("M ")).toBe(true);
    expect(bezier.path).toContain(" C ");

    const step = computeEdgeGeometry(
      getNodeAnchorPoint(fromNode, "right"),
      "right",
      getNodeAnchorPoint(toNode, "left"),
      "left",
      "step"
    );
    expect(step.path).toContain(" L ");

    const stroke = {
      id: "st1",
      tool: "pen" as const,
      color: "4",
      width: 4,
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
    };
    expect(hitTestStroke(stroke, { x: 50, y: 4 }, 10)).toBe(true);
    expect(hitTestStroke(stroke, { x: 50, y: 40 }, 10)).toBe(false);
  });
});

describe("Canvas History & Exporter", () => {
  beforeEach(() => {
    // fresh docs per test
  });

  it("supports push, coalescing within window, undo, and redo", () => {
    const d0: CanvasDocument = { nodes: [], edges: [] };
    const d1: CanvasDocument = {
      nodes: [{ id: "1", type: "text", x: 10, y: 10, width: 100, height: 80, text: "H" }],
      edges: [],
    };
    const d2: CanvasDocument = {
      nodes: [{ id: "1", type: "text", x: 10, y: 10, width: 100, height: 80, text: "Hello" }],
      edges: [],
    };

    let h = createCanvasHistory(d0);
    expect(canUndoCanvas(h)).toBe(false);
    h = pushCanvasHistory(h, d1, "edit:1", 1000);
    h = pushCanvasHistory(h, d2, "edit:1", 1100); // coalesced
    expect(h.past.length).toBe(1);
    expect(h.present).toBe(d2);

    h = undoCanvasHistory(h);
    expect(h.present).toBe(d0);
    expect(canRedoCanvas(h)).toBe(true);

    h = redoCanvasHistory(h);
    expect(h.present).toBe(d2);
  });

  it("escapes HTML/XML characters in exported SVG", () => {
    const doc: CanvasDocument = {
      nodes: [
        {
          id: "xss",
          type: "text",
          x: 0,
          y: 0,
          width: 240,
          height: 120,
          text: `<script>alert("xss")</script> & Notes`,
        },
      ],
      edges: [],
    };
    const svg = generateCanvasSvg(doc, { isDark: false });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).not.toContain("<script>alert");
    expect(svg).toContain("&lt;script&gt;");
  });
});
