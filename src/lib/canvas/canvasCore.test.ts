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
  arrangeGroupChildren,
  buildPressureStrokeOutline,
  buildPressureStrokeSvgPath,
  computeEdgeGeometry,
  computeFitViewport,
  computeSnapPosition,
  constrainDrawPoint,
  eraseStrokeByCapsule,
  findNodesInsideGroup,
  getNodeAnchorPoint,
  getPressureWidthScale,
  getStrokeBounds,
  getStrokeSelectionFrame,
  hasStrokePressureData,
  hitTestStroke,
  hitTestStrokeHandle,
  isRectInViewport,
  rectsIntersect,
  resolveAutoEdgeSides,
  resolveCanvasColorToken,
  rotateStrokeByDelta,
  scaleStrokeFromHandle,
  screenToWorld,
  snapRotationAngle,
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
import {
  CANVAS_STARTER_TEMPLATE_IDS,
  getCanvasTemplateDocument,
  getCanvasTemplateJson,
} from "./canvasTemplates";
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

  it("creates valid empty json and all starter templates for EN and TH without dangling edges", () => {
    const empty = parseCanvasDocument(createEmptyCanvasJson());
    expect(empty.parseError).toBe(false);
    expect(empty.doc).toEqual(createEmptyCanvasDocument());

    expect(CANVAS_STARTER_TEMPLATE_IDS.length).toBeGreaterThanOrEqual(12);
    for (const templateId of CANVAS_STARTER_TEMPLATE_IDS) {
      for (const lang of ["en", "th"] as const) {
        const rawDoc = getCanvasTemplateDocument(templateId, lang);
        const parsed = parseCanvasDocument(getCanvasTemplateJson(templateId, lang));
        expect(parsed.parseError, `${templateId} (${lang}) parse error`).toBe(false);
        expect(parsed.doc.nodes.length, `${templateId} (${lang}) node count`).toBe(rawDoc.nodes.length);
        expect(parsed.doc.edges.length, `${templateId} (${lang}) edge count`).toBe(rawDoc.edges.length);
        expect(parsed.doc.nodes.length).toBeGreaterThan(2);
      }
    }

    const flowchart = getCanvasTemplateDocument("canvas-flowchart", "en");
    const shapes = new Set(flowchart.nodes.map((n) => n.shape).filter(Boolean));
    expect(shapes.has("pill")).toBe(true);
    expect(shapes.has("parallelogram")).toBe(true);
    expect(shapes.has("diamond")).toBe(true);
    expect(shapes.has("cylinder")).toBe(true);
    expect(shapes.has("document")).toBe(true);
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

  it("uses readable contrasted badgeText across all Canvas color presets in resolveCanvasColorToken", () => {
    expect(resolveCanvasColorToken("1", false)?.badgeText).toBe("#ffffff"); // Red
    expect(resolveCanvasColorToken("2", false)?.badgeText).toBe("#ffffff"); // Orange
    expect(resolveCanvasColorToken("3", false)?.badgeText).toBe("#0f172a"); // Yellow
    expect(resolveCanvasColorToken("4", false)?.badgeText).toBe("#ffffff"); // Green
    expect(resolveCanvasColorToken("5", true)?.badgeText).toBe("#ffffff");  // Cyan
    expect(resolveCanvasColorToken("6", true)?.badgeText).toBe("#ffffff");  // Purple
    expect(resolveCanvasColorToken("#fef08a", false)?.badgeText).toBe("#0f172a");
  });

  it("resolves active theme CSS variables and sticky fill in exported SVG when DOM mode matches", () => {
    const root = document.documentElement;
    root.classList.remove("dark");
    root.style.setProperty("--background", "38 30% 96%");
    root.style.setProperty("--muted", "38 22% 90%");
    root.style.setProperty("--canvas-group-bg", "hsl(var(--muted) / 0.30)");
    root.style.setProperty("--canvas-sticky-bg", "rgba(254, 243, 199, 0.92)");

    try {
      const doc: CanvasDocument = {
        nodes: [
          { id: "grp", type: "group", x: 0, y: 0, width: 320, height: 220, label: "Warm Group" },
          { id: "stk", type: "text", shape: "sticky", x: 20, y: 30, width: 180, height: 120, text: "Sticky" },
        ],
        edges: [],
      };
      const lightSvg = generateCanvasSvg(doc, { isDark: false });
      expect(lightSvg).toContain("hsl(38 30% 96%)");
      expect(lightSvg).toContain("hsl(38 22% 90% / 0.30)");
      expect(lightSvg).toContain("rgba(254, 243, 199, 0.92)");
      expect(lightSvg).not.toContain("var(--");

      // Mismatched dark export while DOM is light must fall back cleanly instead of exporting light colors
      const darkSvg = generateCanvasSvg(doc, { isDark: true });
      expect(darkSvg).toContain("#0f172a");
      expect(darkSvg).not.toContain("hsl(38 30% 96%)");
    } finally {
      root.style.removeProperty("--background");
      root.style.removeProperty("--muted");
      root.style.removeProperty("--canvas-group-bg");
      root.style.removeProperty("--canvas-sticky-bg");
    }
  });

  it("splits pen/highlighter strokes by partial eraser capsule while removing hit vector shapes", () => {
    const longPen = {
      id: "pen-split",
      tool: "pen" as const,
      color: "#000000",
      width: 4,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 200, y: 0 },
      ],
    };
    const splitPieces = eraseStrokeByCapsule(longPen, { x: 100, y: -5 }, { x: 100, y: 5 }, 12);
    expect(splitPieces).toHaveLength(2);
    expect(splitPieces[0].points[splitPieces[0].points.length - 1].x).toBeLessThan(95);
    expect(splitPieces[1].points[0].x).toBeGreaterThan(105);

    const rectShape = {
      id: "shape-rect",
      tool: "rectangle" as const,
      color: "#000000",
      width: 3,
      fillColor: "#3b82f6",
      fillOpacity: 40,
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 80 },
      ],
    };
    // Interior hit on filled rectangle erases whole shape
    expect(eraseStrokeByCapsule(rectShape, { x: 60, y: 45 }, { x: 60, y: 45 }, 8)).toEqual([]);
    // Miss keeps shape unchanged
    expect(eraseStrokeByCapsule(rectShape, { x: 300, y: 300 }, { x: 310, y: 310 }, 8)).toEqual([
      rectShape,
    ]);
  });

  it("supports 8-handle resize, rotation, Shift draw constraints, and SVG export for vector shapes", () => {
    const rect = {
      id: "r1",
      tool: "rectangle" as const,
      color: "#000000",
      width: 3,
      fillColor: "#0ea5e9",
      fillOpacity: 50,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
    };

    const frame = getStrokeSelectionFrame(rect, 1);
    expect(frame).not.toBeNull();
    expect(
      hitTestStrokeHandle(rect, { x: frame!.handles.nw.x - 10, y: frame!.handles.nw.y - 10 }, 1)
    ).toBe("rotate");
    expect(hitTestStrokeHandle(rect, frame!.handles.se, 1)).toBe("se");

    // Edge-handle stretch scales only that axis
    const stretchedRight = scaleStrokeFromHandle(rect, "e", { x: 100, y: 25 }, { x: 150, y: 25 });
    const stretchedBounds = getStrokeBounds(stretchedRight);
    expect(stretchedBounds?.width).toBeCloseTo(150, 0);
    expect(stretchedBounds?.height).toBeCloseTo(50, 0);

    // Rotation around center stores normalized rotation angle
    const rotated = rotateStrokeByDelta(rect, { x: 50, y: 25 }, 45);
    expect(rotated.rotation).toBe(45);

    // Shift constraints match PDF Editor (square/circle, H/V highlighter, 45° line/arrow)
    expect(constrainDrawPoint({ x: 0, y: 0 }, { x: 80, y: 30 }, "rectangle", true)).toEqual({
      x: 80,
      y: 80,
    });
    expect(constrainDrawPoint({ x: 0, y: 0 }, { x: 80, y: 20 }, "highlighter", true)).toEqual({
      x: 80,
      y: 0,
    });

    const arrow = {
      id: "a1",
      tool: "arrow" as const,
      color: "#ef4444",
      width: 3,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    };
    const svg = generateCanvasSvg({ nodes: [], edges: [], luno: { version: 1, strokes: [rect, arrow] } });
    expect(svg).toContain("<rect");
    expect(svg).toContain('fill-opacity="0.5"');
    expect(svg).toContain("<line");
  });

  it("aligns, arranges, distributes, and justifies child nodes inside a Group", () => {
    const group = {
      id: "g1",
      type: "group" as const,
      x: 0,
      y: 0,
      width: 500,
      height: 400,
      label: "Group",
    };
    const nodes = [
      group,
      { id: "c1", type: "text" as const, x: 40, y: 50, width: 100, height: 60, text: "A" },
      { id: "c2", type: "text" as const, x: 180, y: 120, width: 120, height: 80, text: "B" },
      { id: "c3", type: "text" as const, x: 340, y: 240, width: 100, height: 60, text: "C" },
    ];

    const alignedLeft = arrangeGroupChildren(group, nodes, "alignLeft");
    expect(alignedLeft.find((n) => n.id === "c1")?.x).toBe(24);
    expect(alignedLeft.find((n) => n.id === "c2")?.x).toBe(24);
    expect(alignedLeft.find((n) => n.id === "c3")?.x).toBe(24);

    const alignedCenter = arrangeGroupChildren(group, nodes, "alignCenter");
    expect(alignedCenter.find((n) => n.id === "c1")?.x).toBe(200);
    expect(alignedCenter.find((n) => n.id === "c2")?.x).toBe(190);

    const arrangedCol = arrangeGroupChildren(group, nodes, "arrangeColumn");
    const col1 = arrangedCol.find((n) => n.id === "c1")!;
    const col2 = arrangedCol.find((n) => n.id === "c2")!;
    const col3 = arrangedCol.find((n) => n.id === "c3")!;
    expect(col1.y).toBe(24);
    expect(col2.y).toBe(col1.y + col1.height + 20);
    expect(col3.y).toBe(col2.y + col2.height + 20);

    const arrangedGrid = arrangeGroupChildren(group, nodes, "arrangeGrid");
    const g1 = arrangedGrid.find((n) => n.id === "c1")!;
    const g2 = arrangedGrid.find((n) => n.id === "c2")!;
    const g3 = arrangedGrid.find((n) => n.id === "c3")!;
    expect(g2.x).toBeGreaterThan(g1.x);
    expect(g3.y).toBeGreaterThan(g1.y);

    const distH = arrangeGroupChildren(group, nodes, "distributeHorizontal");
    const dh1 = distH.find((n) => n.id === "c1")!;
    const dh2 = distH.find((n) => n.id === "c2")!;
    const dh3 = distH.find((n) => n.id === "c3")!;
    expect(dh2.x - (dh1.x + dh1.width)).toBe(dh3.x - (dh2.x + dh2.width));

    const justifiedH = arrangeGroupChildren(group, nodes, "justifyHorizontally");
    expect(justifiedH.find((n) => n.id === "c1")).toMatchObject({ x: 24, width: 452 });
    expect(justifiedH.find((n) => n.id === "c2")).toMatchObject({ x: 24, width: 452 });

    const justifiedV = arrangeGroupChildren(group, nodes, "justifyVertically");
    expect(justifiedV.find((n) => n.id === "c1")).toMatchObject({ y: 24, height: 352 });
  });

  it("exports SVG with high visual fidelity (grid, custom shape fill/border, font/color, markdown, image, and smooth strokes)", () => {
    const svg = generateCanvasSvg(
      {
        nodes: [
          {
            id: "s1",
            type: "text",
            shape: "diamond",
            x: 40,
            y: 40,
            width: 220,
            height: 140,
            text: "**Important** *Check*",
            borderColor: "#f43f5e",
            borderWidth: 3,
            fillColor: "#3b82f6",
            fillOpacity: 60,
            textColor: "#ffffff",
            fontFamily: "prompt",
            fontScale: 1.5,
            textAlign: "right",
            verticalAlign: "bottom",
          },
          {
            id: "img1",
            type: "file",
            x: 320,
            y: 40,
            width: 240,
            height: 160,
            file: "photo.png",
          },
        ],
        edges: [],
        luno: {
          version: 1,
          grid: "dots",
          strokes: [
            {
              id: "pen1",
              tool: "pen",
              color: "#000000",
              width: 3,
              points: [
                { x: 10, y: 10 },
                { x: 40, y: 30 },
                { x: 80, y: 20 },
              ],
            },
          ],
        },
      },
      {
        isDark: false,
        gridStyle: "dots",
        baseFontSize: 16,
        imageDataUrls: { img1: "data:image/png;base64,iVBORw0KGgo=" },
        embeddedFontCss: `@font-face{font-family:'Prompt';src:url("data:font/woff2;base64,AAAA") format("woff2");}`,
      }
    );

    expect(svg).toContain('<style>@font-face{font-family:\'Prompt\';');
    expect(svg).toContain('id="luno-grid-dots"');
    expect(svg).toContain('id="luno-card-shadow"');
    expect(svg).toContain('fill-opacity="0.6"');
    expect(svg).toContain('stroke-width="3"');
    expect(svg).toContain('text-anchor="end"');
    expect(svg).toContain('font-size="24"');
    expect(svg).toContain("Prompt");
    expect(svg).toContain('<tspan font-weight="700">Important</tspan>');
    expect(svg).toContain('<tspan font-style="italic">Check</tspan>');
    expect(svg).toContain('href="data:image/png;base64,iVBORw0KGgo="');
    expect(svg).toContain(" Q ");
  });

  it("rotates freehand stroke selection frames, uses Figma outer-corner rotate zones, and magnetically snaps key angles", () => {
    // Magnetic snap around cardinal & diagonal angles without Shift
    expect(snapRotationAngle(87.2, false)).toBe(90);
    expect(snapRotationAngle(183.5, false)).toBe(180);
    expect(snapRotationAngle(43, false)).toBe(45);
    expect(snapRotationAngle(62, false)).toBe(62);
    // Strict 15° snap with Shift
    expect(snapRotationAngle(22, true)).toBe(15);
    expect(snapRotationAngle(23, true)).toBe(30);

    const stroke = {
      id: "pen-rot-1",
      tool: "pen" as const,
      color: "#111111",
      width: 3,
      points: [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
        { x: 200, y: 160 },
      ],
    };

    const frame = getStrokeSelectionFrame(stroke, 1)!;
    // Directly on NW corner -> resize ("nw")
    expect(hitTestStrokeHandle(stroke, frame.handles.nw, 1)).toBe("nw");
    // Slightly outside NW corner -> Figma-style rotate ("rotate")
    expect(
      hitTestStrokeHandle(stroke, { x: frame.handles.nw.x - 10, y: frame.handles.nw.y - 10 }, 1)
    ).toBe("rotate");
    // Old top stem position above N handle is no longer a rotate handle
    expect(
      hitTestStrokeHandle(stroke, { x: frame.handles.n.x, y: frame.handles.n.y - 16 }, 1)
    ).toBeNull();

    // Rotating a pen stroke updates rotation so the selection frame rotates with it
    const rotated = rotateStrokeByDelta(stroke, frame.center, 90);
    expect(rotated.rotation).toBe(90);
    const rotatedFrame = getStrokeSelectionFrame(rotated, 1)!;
    expect(rotatedFrame.rotation).toBe(90);
    // Hit testing works accurately on the 90°-rotated stroke
    expect(hitTestStroke(rotated, { x: frame.center.x, y: frame.center.y + 40 }, 10)).toBe(true);
  });

  it("computes variable-width pressure ink outlines and exports filled SVG paths for stylus strokes", () => {
    // Neutral pressure 0.5 matches PDF Editor's 1.0x nominal width; light < 1.0x < heavy
    expect(getPressureWidthScale(0.5)).toBeCloseTo(1.0, 4);
    expect(getPressureWidthScale(0.1)).toBeLessThan(0.5);
    expect(getPressureWidthScale(1.0)).toBeCloseTo(1.7, 4);

    // Legacy mouse strokes with uniform 0.5 pressure stay on the fast uniform path
    const uniformMouseStroke = {
      id: "mouse-1",
      tool: "pen" as const,
      color: "#111111",
      width: 4,
      points: [
        { x: 0, y: 0, p: 0.5 },
        { x: 60, y: 0, p: 0.5 },
      ],
    };
    expect(hasStrokePressureData(uniformMouseStroke)).toBe(false);

    // Stylus stroke with varying pressure activates variable-width outline rendering
    const stylusStroke = {
      id: "pen-press-1",
      tool: "pen" as const,
      color: "#0ea5e9",
      width: 6,
      points: [
        { x: 0, y: 0, p: 0.15 },
        { x: 40, y: 0, p: 0.5 },
        { x: 80, y: 0, p: 0.95 },
      ],
    };
    expect(hasStrokePressureData(stylusStroke)).toBe(true);

    const outline = buildPressureStrokeOutline(stylusStroke.points, stylusStroke.width);
    expect(outline.length).toBeGreaterThan(12);

    // Heavy end (x ≈ 80) must be wider vertically than light start (x ≈ 0)
    const startYs = outline.filter((pt) => Math.abs(pt.x - 0) < 6).map((pt) => pt.y);
    const endYs = outline.filter((pt) => Math.abs(pt.x - 80) < 6).map((pt) => pt.y);
    const startThickness = Math.max(...startYs) - Math.min(...startYs);
    const endThickness = Math.max(...endYs) - Math.min(...endYs);
    expect(endThickness).toBeGreaterThan(startThickness * 2);

    // Bounds expand to cover max-pressure thickness so heavy strokes never clip
    const bounds = getStrokeBounds(stylusStroke)!;
    expect(bounds.height).toBeGreaterThan(stylusStroke.width * 1.5);

    const pathD = buildPressureStrokeSvgPath(outline);
    expect(pathD.startsWith("M ")).toBe(true);
    expect(pathD.endsWith(" Z")).toBe(true);

    const svg = generateCanvasSvg({
      nodes: [],
      edges: [],
      luno: { version: 1, strokes: [stylusStroke] },
    });
    expect(svg).toContain('fill="rgb(14, 165, 233)"');
    expect(svg).toContain('stroke="none"');
  });
});
