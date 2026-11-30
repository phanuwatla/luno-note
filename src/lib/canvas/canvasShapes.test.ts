import { describe, it, expect } from "vitest";
import {
  ALL_CANVAS_NODE_SHAPES,
  CANVAS_SHAPE_CATALOG,
  buildCanvasShapeSvgSpec,
  getShapeBorderAnchor,
  getShapeDefaultDimensions,
  getShapeDefinition,
  getShapeTextPadding,
  isCenteredShapeText,
  isVectorCanvasShape,
} from "./canvasShapes";
import { parseCanvasDocument, serializeCanvasDocument } from "./canvasSchema";
import { generateCanvasSvg } from "./canvasExporter";
import type { CanvasNodeShape } from "./canvasTypes";

describe("canvasShapes", () => {
  it("exposes both flowchart and basic shapes in catalog", () => {
    const categories = new Set(CANVAS_SHAPE_CATALOG.map((item) => item.category));
    expect(categories.has("flowchart")).toBe(true);
    expect(categories.has("basic")).toBe(true);

    const ids = CANVAS_SHAPE_CATALOG.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ALL_CANVAS_NODE_SHAPES).toEqual(["card", "sticky", ...ids]);
  });

  it("builds valid SVG geometry specs for every shape", () => {
    for (const shape of ALL_CANVAS_NODE_SHAPES) {
      const dims = getShapeDefaultDimensions(shape);
      expect(dims.width).toBeGreaterThan(0);
      expect(dims.height).toBeGreaterThan(0);

      const spec = buildCanvasShapeSvgSpec(shape, dims.width, dims.height);
      expect(spec.outlinePath.startsWith("M ")).toBe(true);
      expect(spec.outlinePath.endsWith("Z")).toBe(true);

      if (shape === "cylinder") {
        expect(spec.detailPaths).toHaveLength(1);
        expect(spec.detailPaths[0].startsWith("M ")).toBe(true);
      } else {
        expect(spec.detailPaths).toHaveLength(0);
      }
    }
  });

  it("classifies vector shapes and centered shape text correctly", () => {
    expect(isVectorCanvasShape("card")).toBe(false);
    expect(isVectorCanvasShape("sticky")).toBe(false);
    expect(isVectorCanvasShape("rect")).toBe(false);
    expect(isVectorCanvasShape("pill")).toBe(false);
    expect(isVectorCanvasShape("diamond")).toBe(true);
    expect(isVectorCanvasShape("parallelogram")).toBe(true);
    expect(isVectorCanvasShape("hexagon")).toBe(true);
    expect(isVectorCanvasShape("cylinder")).toBe(true);
    expect(isVectorCanvasShape("document")).toBe(true);
    expect(isVectorCanvasShape("circle")).toBe(true);
    expect(isVectorCanvasShape("triangle")).toBe(true);
    expect(isVectorCanvasShape("cloud")).toBe(true);

    expect(isCenteredShapeText("card")).toBe(false);
    expect(isCenteredShapeText("sticky")).toBe(false);
    expect(isCenteredShapeText("rect")).toBe(true);
    expect(isCenteredShapeText("pill")).toBe(true);
    expect(isCenteredShapeText("diamond")).toBe(true);
    expect(isCenteredShapeText("cloud")).toBe(true);
  });

  it("provides generous interior padding for angled and curved shapes", () => {
    const cardPad = getShapeTextPadding("card", 200, 140);
    const diamondPad = getShapeTextPadding("diamond", 200, 140);
    const trianglePad = getShapeTextPadding("triangle", 200, 140);
    const cylinderPad = getShapeTextPadding("cylinder", 200, 140);
    const documentPad = getShapeTextPadding("document", 200, 140);
    const cloudPad = getShapeTextPadding("cloud", 200, 140);

    expect(diamondPad.left).toBeGreaterThan(cardPad.left);
    expect(diamondPad.top).toBeGreaterThan(cardPad.top);
    expect(trianglePad.top).toBeGreaterThan(cardPad.top);
    expect(cylinderPad.top).toBeGreaterThan(cardPad.top);
    expect(documentPad.bottom).toBeGreaterThan(cardPad.bottom);
    expect(cloudPad.left).toBeGreaterThan(cardPad.left);
  });

  it("attaches edge anchors smoothly onto slanted borders", () => {
    const triLeft = getShapeBorderAnchor(
      { x: 100, y: 200, width: 160, height: 120, shape: "triangle" },
      "left",
    );
    const triRight = getShapeBorderAnchor(
      { x: 100, y: 200, width: 160, height: 120, shape: "triangle" },
      "right",
    );
    expect(triLeft).toEqual({ x: 140, y: 260 });
    expect(triRight).toEqual({ x: 220, y: 260 });

    const paraLeft = getShapeBorderAnchor(
      { x: 100, y: 200, width: 200, height: 100, shape: "parallelogram" },
      "left",
    );
    const paraRight = getShapeBorderAnchor(
      { x: 100, y: 200, width: 200, height: 100, shape: "parallelogram" },
      "right",
    );
    expect(paraLeft.x).toBeGreaterThan(100);
    expect(paraRight.x).toBeLessThan(300);

    const rectRight = getShapeBorderAnchor(
      { x: 100, y: 200, width: 200, height: 100, shape: "rect" },
      "right",
    );
    expect(rectRight).toEqual({ x: 300, y: 250 });
  });

  it("round-trips every shape type through canvasSchema and exports vector SVG", () => {
    const shapes: CanvasNodeShape[] = ALL_CANVAS_NODE_SHAPES;
    const raw = serializeCanvasDocument({
      nodes: shapes.map((shape, index) => {
        const dims = getShapeDefaultDimensions(shape);
        const def = getShapeDefinition(shape);
        expect(shape === "card" || shape === "sticky" ? def : def?.id).toBe(
          shape === "card" || shape === "sticky" ? undefined : shape,
        );
        return {
          id: `n-${index}`,
          type: "text" as const,
          x: index * 260,
          y: 0,
          width: dims.width,
          height: dims.height,
          text: `Shape ${shape}`,
          shape,
        };
      }),
      edges: [],
    });

    const { doc, parseError } = parseCanvasDocument(raw);
    expect(parseError).toBe(false);
    expect(doc.nodes.map((n) => (n.type === "text" ? (n.shape ?? "card") : undefined))).toEqual(shapes);

    const svg = generateCanvasSvg(doc, { isDark: false });
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).toContain("<path d=\"");
    expect(svg).toContain("Shape diamond");
    expect(svg).toContain("Shape cylinder");
    expect(svg).toContain("Shape cloud");
  });
});
