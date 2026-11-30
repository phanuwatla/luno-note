import { describe, it, expect, beforeEach } from "vitest";
import type { CanvasEdge, CanvasNode } from "./canvasTypes";
import {
  buildExternalPasteNode,
  clearCanvasClipboard,
  cloneCanvasSubgraph,
  collectCanvasSubgraph,
  getCanvasClipboardSnapshot,
  hasCanvasClipboardContent,
  incrementCanvasClipboardPasteCount,
  parseCanvasClipboardPayload,
  resolveCanvasPasteFromTexts,
  serializeCanvasClipboardPayload,
  setCanvasClipboardSelection,
} from "./canvasClipboard";

describe("canvasClipboard", () => {
  beforeEach(() => {
    clearCanvasClipboard();
  });

  const sampleNodes: CanvasNode[] = [
    { id: "n1", type: "text", x: 100, y: 100, width: 280, height: 80, text: "First Card", color: "3", shape: "sticky" },
    { id: "n2", type: "link", x: 500, y: 120, width: 440, height: 300, url: "https://example.com", title: "Docs" },
    { id: "n3", type: "text", x: 900, y: 120, width: 280, height: 56, text: "Unselected" },
  ];

  const sampleEdges: CanvasEdge[] = [
    { id: "e1", fromNode: "n1", fromSide: "right", toNode: "n2", toSide: "left", label: "ref" },
    { id: "e2", fromNode: "n2", fromSide: "right", toNode: "n3", toSide: "left", label: "outside" },
  ];

  it("collects selected nodes and only internal edges wholly within selection", () => {
    const sub = collectCanvasSubgraph({ nodes: sampleNodes, edges: sampleEdges }, new Set(["n1", "n2"]));
    expect(sub.nodes.map((n) => n.id)).toEqual(["n1", "n2"]);
    expect(sub.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("clones nodes and edges with fresh type-prefixed IDs and anchorCenter positioning", () => {
    const sub = collectCanvasSubgraph({ nodes: sampleNodes, edges: sampleEdges }, new Set(["n1", "n2"]));
    const cloned = cloneCanvasSubgraph(sub.nodes, sub.edges, {
      anchorCenter: { x: 1000, y: 800 },
    });

    expect(cloned.nodes).toHaveLength(2);
    expect(cloned.nodes[0].id).not.toBe("n1");
    expect(cloned.nodes[0].id).toMatch(/^node-/);
    expect(cloned.nodes[1].id).not.toBe("n2");
    expect(cloned.nodes[1].id).toMatch(/^link-/);
    expect(cloned.edges).toHaveLength(1);
    expect(cloned.edges[0].id).not.toBe("e1");
    expect(cloned.edges[0].fromNode).toBe(cloned.nodes[0].id);
    expect(cloned.edges[0].toNode).toBe(cloned.nodes[1].id);
    expect(cloned.edges[0].label).toBe("ref");

    // Relative offset between n1 and n2 stays preserved
    expect(cloned.nodes[1].x - cloned.nodes[0].x).toBe(400);
    expect(cloned.nodes[1].y - cloned.nodes[0].y).toBe(20);
  });

  it("serializes and validates clipboard payloads safely (blocking unsafe link/file payloads)", () => {
    const serialized = serializeCanvasClipboardPayload(sampleNodes.slice(0, 2), sampleEdges.slice(0, 1));
    const parsed = parseCanvasClipboardPayload(serialized);
    expect(parsed).not.toBeNull();
    expect(parsed?.nodes).toHaveLength(2);
    expect(parsed?.edges).toHaveLength(1);

    const malicious = JSON.stringify({
      lunoCanvasClipboard: 1,
      nodes: [
        { id: "bad-link", type: "link", x: 0, y: 0, width: 200, height: 100, url: "javascript:alert(1)" },
        { id: "bad-file", type: "file", x: 0, y: 0, width: 200, height: 100, file: "../secret.txt" },
        { id: "safe-text", type: "text", x: 10, y: 20, width: 220, height: 56, text: "Safe" },
      ],
      edges: [],
    });
    const sanitized = parseCanvasClipboardPayload(malicious);
    expect(sanitized?.nodes).toHaveLength(1);
    expect(sanitized?.nodes[0].id).toBe("safe-text");
    expect(parseCanvasClipboardPayload("plain text")).toBeNull();
  });

  it("resolves external copied text/URLs when clipboard changed vs falls back to internal memory", () => {
    const sub = collectCanvasSubgraph({ nodes: sampleNodes, edges: sampleEdges }, new Set(["n1"]));
    const serialized = setCanvasClipboardSelection(sub.nodes, sub.edges, "canvas-a");
    expect(serialized).toBeTruthy();
    expect(hasCanvasClipboardContent()).toBe(true);
    expect(getCanvasClipboardSnapshot()?.pasteCount).toBe(0);
    expect(incrementCanvasClipboardPasteCount()).toBe(1);

    // Matching OS clipboard text -> resolves as copied canvas nodes
    const fromMatching = resolveCanvasPasteFromTexts(serialized);
    expect(fromMatching?.kind).toBe("nodes");

    // Empty / blocked OS clipboard -> falls back seamlessly to internal memory
    const fromBlockedOs = resolveCanvasPasteFromTexts(null);
    expect(fromBlockedOs?.kind).toBe("nodes");

    // User subsequently copied external text in another app -> resolves as external-text
    const fromExternal = resolveCanvasPasteFromTexts("https://luno.example.com/guide");
    expect(fromExternal).toEqual({
      kind: "external-text",
      text: "https://luno.example.com/guide",
    });

    const linkNode = buildExternalPasteNode("https://luno.example.com/guide", { x: 400, y: 300 });
    expect(linkNode.type).toBe("link");
    const textNode = buildExternalPasteNode("Line 1\nLine 2", { x: 400, y: 300 });
    expect(textNode.type).toBe("text");
    if (textNode.type === "text") {
      expect(textNode.text).toBe("Line 1\nLine 2");
    }
  });
});
