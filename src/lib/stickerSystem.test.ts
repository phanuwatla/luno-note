import { describe, it, expect, beforeEach } from "vitest";
import {
  ALL_CURATED_STICKERS,
  CURATED_STICKERS_BY_PACK,
  buildIconifySvgMarkup,
  getRecentStickers,
  getStickerFallbackUrls,
  hasStickerDragPayload,
  isKnownStickerCdnUrl,
  LUNO_STICKER_DRAG_MIME,
  parseIconifyStickerUrl,
  parseStickerDragPayload,
  recordRecentSticker,
  removeRecentStickerById,
  sanitizeSvgMarkup,
  serializeStickerDragPayload,
  type BuiltinStickerPackId,
} from "./stickerCatalog";
import { sanitizeHtml } from "./sanitizeHtml";
import { createTurndownService } from "@/components/editor/turndownService";
import {
  MIN_NODE_WIDTH,
  MIN_STICKER_DIMENSION,
  extractCanvasLinkedTargets,
  isCanvasStickerNode,
  parseCanvasDocument,
} from "@/lib/canvas/canvasSchema";
import { resolveFilePreviewMeta } from "@/lib/canvas/canvasMediaResolver";
import { generateCanvasSvg } from "@/lib/canvas/canvasExporter";
import { getRelevantLunoKnowledge } from "@/lib/lunoKnowledge";
import {
  attachPageStickersToMarkdown,
  clearStickerRedoStack,
  createEmptyStickerHistory,
  parsePageStickersFromMarkdown,
  popStickerRedo,
  popStickerUndo,
  pushStickerHistoryEntry,
  shouldRedoStickerNext,
  shouldUndoStickerNext,
  stripPageStickersComment,
  type PageStickerItem,
} from "@/lib/pageStickers";
import { stripHtmlAndMarkdown } from "@/lib/snippetUtils";
import { countWords } from "@/lib/wordCount";
import { generatePdfHtml } from "@/lib/pdfExportGenerator";
import {
  computeAnchoredProportionalResize,
  computeAnchoredRectResize,
  type SelectionResizeHandle,
} from "@/lib/selectionCursor";

describe("Sticker Catalog & Security", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("provides valid, unique curated stickers across all 5 free packs", () => {
    const packs: BuiltinStickerPackId[] = [
      "fluent-3d",
      "stickies",
      "plump",
      "freehand",
      "openmoji",
    ];
    const ids = new Set<string>();

    for (const packId of packs) {
      const items = CURATED_STICKERS_BY_PACK[packId];
      expect(items.length).toBeGreaterThanOrEqual(25);
      for (const item of items) {
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
        expect(item.url.startsWith("https://")).toBe(true);
        expect(isKnownStickerCdnUrl(item.url)).toBe(true);
        expect(getStickerFallbackUrls(item.url).length).toBeGreaterThanOrEqual(2);
      }
    }

    expect(ALL_CURATED_STICKERS.length).toBe(ids.size);
  });

  it("parses Iconify sticker URLs and rejects unrelated URLs", () => {
    expect(
      parseIconifyStickerUrl("https://api.iconify.design/streamline-stickies-color/sun.svg")
    ).toEqual({ prefix: "streamline-stickies-color", name: "sun" });
    expect(parseIconifyStickerUrl("https://example.com/sun.svg")).toBeNull();
    expect(isKnownStickerCdnUrl("https://evil.example/sticker.svg")).toBe(false);
  });

  it("sanitizes SVG markup by stripping scripts, foreignObject, and event handlers", () => {
    const dirty =
      '<svg viewBox="0 0 24 24" onload="alert(1)"><script>alert(2)</script><foreignObject><div>x</div></foreignObject><circle cx="12" cy="12" r="10" fill="red" onclick="evil()" /></svg>';
    const clean = sanitizeSvgMarkup(dirty);
    expect(clean).not.toBeNull();
    expect(clean).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onload");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("foreignObject");
    expect(sanitizeSvgMarkup("<div>not an svg</div>")).toBeNull();
  });

  it("builds safe standalone SVG markup from Iconify glyph body", () => {
    const svg = buildIconifySvgMarkup('<path d="M0 0h24v24H0z" fill="#ff0" />', 40, 40);
    expect(svg).not.toBeNull();
    expect(svg).toContain('viewBox="0 0 40 40"');
    expect(svg).toContain("<path");
  });

  it("records, deduplicates, and removes recent stickers cleanly", () => {
    recordRecentSticker({
      id: "fluent-3d:1f525",
      label: "Fire",
      packId: "fluent-3d",
      url: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
    });
    recordRecentSticker({
      id: "stickies:sun",
      label: "Sun Sticker",
      packId: "stickies",
      url: "https://api.iconify.design/streamline-stickies-color/sun.svg",
    });
    recordRecentSticker({
      id: "fluent-3d:1f525",
      label: "Fire",
      packId: "fluent-3d",
      url: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
    });

    const recent = getRecentStickers();
    expect(recent).toHaveLength(2);
    expect(recent[0].id).toBe("fluent-3d:1f525");

    removeRecentStickerById("fluent-3d:1f525");
    expect(getRecentStickers().map((r) => r.id)).toEqual(["stickies:sun"]);
  });

  it("serializes, parses, and validates sticker drag-and-drop payloads safely", () => {
    const builtinRaw = serializeStickerDragPayload({
      id: "fluent-3d:1f525",
      label: "Fire",
      packId: "fluent-3d",
      url: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
      previewUrl: "blob:http://localhost/should-not-serialize",
    });
    expect(builtinRaw).not.toContain("blob:");
    expect(parseStickerDragPayload(builtinRaw)).toEqual({
      id: "fluent-3d:1f525",
      label: "Fire",
      packId: "fluent-3d",
      url: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
      mimeType: undefined,
    });

    const customRaw = serializeStickerDragPayload({
      id: "custom:abc123",
      label: "My Cat",
      packId: "custom",
      url: "",
      customStickerId: "abc123",
      mimeType: "image/png",
    });
    expect(parseStickerDragPayload(customRaw)).toEqual({
      id: "custom:abc123",
      label: "My Cat",
      packId: "custom",
      url: "",
      customStickerId: "abc123",
      mimeType: "image/png",
    });

    // Reject unsafe URLs, traversal IDs, and malformed payloads
    expect(
      parseStickerDragPayload(
        JSON.stringify({ id: "x", label: "Evil", packId: "fluent-3d", url: "javascript:alert(1)" })
      )
    ).toBeNull();
    expect(
      parseStickerDragPayload(
        JSON.stringify({ id: "custom:bad", label: "Bad", packId: "custom", url: "", customStickerId: "../secret" })
      )
    ).toBeNull();
    expect(parseStickerDragPayload("not-json")).toBeNull();

    expect(
      hasStickerDragPayload({ types: [LUNO_STICKER_DRAG_MIME] } as unknown as DataTransfer)
    ).toBe(true);
    expect(
      hasStickerDragPayload({ types: ["text/plain"] } as unknown as DataTransfer)
    ).toBe(false);
  });
});

describe("Editor Sticker Sanitization & Markdown Serialization", () => {
  it("preserves data-sticker attribute through sanitizeHtml while stripping XSS handlers", () => {
    const html =
      '<img src="https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp" alt="Fire" width="96" data-sticker="true" onerror="alert(1)" />';
    const clean = sanitizeHtml(html);
    expect(clean).toContain('data-sticker="true"');
    expect(clean).not.toContain("onerror");
  });

  it("serializes sticker images via Turndown with data-sticker attribute preserved", () => {
    const td = createTurndownService();
    const md = td.turndown(
      '<p><img src="https://api.iconify.design/streamline-stickies-color/star.svg" alt="Star Sticker" width="96" data-relative-src="https://api.iconify.design/streamline-stickies-color/star.svg" data-sticker="true" /></p>'
    );
    expect(md).toContain('data-sticker="true"');
    expect(md).toContain('width="96"');
    expect(md).toContain("https://api.iconify.design/streamline-stickies-color/star.svg");

    // Regular image serialization must remain unchanged
    const regularMd = td.turndown(
      '<p><img src="attachments/photo.png" alt="Photo" width="320" data-relative-src="attachments/photo.png" /></p>'
    );
    expect(regularMd.trim()).toBe("![Photo|320](attachments/photo.png)");
  });
});

describe("Canvas Sticker Schema, Media Classification & Borderless Export", () => {
  it("allows sticker nodes down to 48px while clamping regular cards to 100px", () => {
    const raw = JSON.stringify({
      nodes: [
        {
          id: "sticker-1",
          type: "file",
          x: 10,
          y: 20,
          width: 56,
          height: 56,
          file: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
          subpath: "#sticker",
        },
        {
          id: "card-1",
          type: "text",
          x: 200,
          y: 20,
          width: 56,
          height: 56,
          text: "Regular card",
        },
      ],
      edges: [],
    });

    const { doc, parseError } = parseCanvasDocument(raw);
    expect(parseError).toBe(false);
    expect(doc.nodes).toHaveLength(2);

    const stickerNode = doc.nodes.find((n) => n.id === "sticker-1");
    const regularCard = doc.nodes.find((n) => n.id === "card-1");

    expect(isCanvasStickerNode(stickerNode)).toBe(true);
    expect(stickerNode?.width).toBe(56);
    expect(stickerNode?.height).toBe(56);
    expect(MIN_STICKER_DIMENSION).toBe(48);

    expect(isCanvasStickerNode(regularCard)).toBe(false);
    expect(regularCard?.width).toBe(MIN_NODE_WIDTH);
  });

  it("classifies #sticker nodes as images and excludes decorative sticker nodes from workspace graph file links", () => {
    expect(
      resolveFilePreviewMeta(
        "https://api.iconify.design/streamline-stickies-color/sun.svg",
        undefined,
        "#sticker"
      )
    ).toEqual({ kind: "image" });

    const raw = JSON.stringify({
      nodes: [
        {
          id: "sticker-cdn",
          type: "file",
          x: 0,
          y: 0,
          width: 128,
          height: 128,
          file: "https://api.iconify.design/streamline-stickies-color/sun.svg",
          subpath: "#sticker",
        },
        {
          id: "sticker-custom",
          type: "file",
          x: 200,
          y: 0,
          width: 128,
          height: 128,
          file: "attachments/sticker_abc.png",
          subpath: "#sticker",
        },
        {
          id: "img-real",
          type: "file",
          x: 400,
          y: 0,
          width: 240,
          height: 180,
          file: "attachments/diagram.png",
          subpath: "#image",
        },
      ],
      edges: [],
    });

    const linked = extractCanvasLinkedTargets(raw);
    expect(linked.files).toEqual(["attachments/diagram.png"]);
  });

  it("exports Canvas sticker nodes borderlessly with meet aspect ratio and no card label", () => {
    const fakeDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const svg = generateCanvasSvg(
      {
        nodes: [
          {
            id: "sticker-1",
            type: "file",
            x: 40,
            y: 40,
            width: 128,
            height: 128,
            file: "https://api.iconify.design/streamline-stickies-color/sun.svg",
            subpath: "#sticker",
          },
          {
            id: "img-1",
            type: "file",
            x: 260,
            y: 40,
            width: 240,
            height: 180,
            file: "attachments/photo.png",
            subpath: "#image",
          },
        ],
        edges: [],
      },
      {
        imageDataUrls: {
          "sticker-1": fakeDataUrl,
          "img-1": fakeDataUrl,
        },
      }
    );

    expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
    expect(svg).not.toContain('clip-path="url(#clip-sticker-1)"');
    expect(svg).not.toContain("sun.svg");
    // Regular image still uses clipped card frame
    expect(svg).toContain('clip-path="url(#clip-img-1)"');
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
  });

  it("keeps Luno AI product knowledge synced with Editor & Canvas stickers (LN-AI-01)", () => {
    expect(getRelevantLunoKnowledge("How do I add a sticker?")).toContain("Hybrid Sticker Picker");
    expect(getRelevantLunoKnowledge("แทรกสติกเกอร์ยังไง")).toContain("Hybrid Sticker Picker");
  });

  it("persists and restores free-placement page stickers in Markdown without affecting snippets or word count", () => {
    const baseMd = "# My Note\n\nHello world!";
    const serialized = attachPageStickersToMarkdown(baseMd, [
      {
        id: "st-1",
        src: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
        alt: "Fire -- Hot > All",
        x: 74.5,
        xPx: 412,
        y: 120,
        width: 112,
        rotation: -12,
        z: 2,
      },
      {
        id: "st-bad",
        src: "javascript:alert(1)",
        alt: "Evil",
        x: 50,
        y: 50,
        width: 96,
      },
      {
        id: "st-traversal",
        src: "../../etc/passwd",
        alt: "Escape",
        x: 50,
        y: 50,
        width: 96,
      },
    ]);

    expect(serialized).toContain("<!--luno:stickers");
    expect(serialized).not.toContain("javascript:");
    expect(serialized).not.toContain("etc/passwd");

    const parsed = parsePageStickersFromMarkdown(serialized);
    expect(parsed.bodyWithoutStickers.trim()).toBe(baseMd);
    expect(parsed.stickers).toHaveLength(1);
    expect(parsed.stickers[0]).toMatchObject({
      id: "st-1",
      alt: "Fire -- Hot > All",
      x: 74.5,
      xPx: 412,
      y: 120,
      width: 112,
      rotation: -12,
      z: 2,
    });
    // Ensure literal ">" inside alt never breaks HTML comment parsing
    expect(serialized.match(/<!--luno:stickers\s+[^>]*-->/)).not.toBeNull();

    // Blank Markdown note with only stickers round-trips cleanly
    const blankWithSticker = attachPageStickersToMarkdown("", [
      {
        id: "st-blank",
        src: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
        alt: "Blank",
        x: 35,
        xPx: 220,
        y: -16,
        width: 96,
      },
    ]);
    const parsedBlank = parsePageStickersFromMarkdown(blankWithSticker);
    expect(parsedBlank.bodyWithoutStickers).toBe("");
    expect(parsedBlank.stickers).toHaveLength(1);
    expect(parsedBlank.stickers[0]).toMatchObject({ id: "st-blank", xPx: 220, y: -16 });

    // Snippet & word count must completely ignore sticker metadata
    expect(stripHtmlAndMarkdown(serialized)).toBe("My Note Hello world!");
    expect(countWords(serialized)).toBe(countWords(baseMd));

    // Stripping all stickers removes the comment cleanly
    expect(attachPageStickersToMarkdown(serialized, [])).toBe(baseMd);
    expect(stripPageStickersComment(serialized)).toBe(baseMd);
  });

  it("renders free-placement page stickers inside PDF export HTML at their exact coordinates", () => {
    const fakeDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const html = generatePdfHtml({
      title: "Test Note",
      bodyHtml: "<p>Paragraph text</p>",
      pageStickers: [
        {
          id: "st-pdf-px",
          src: fakeDataUrl,
          alt: "Star",
          x: 80,
          xPx: 320,
          y: 64,
          width: 96,
          rotation: 15,
          z: 1,
        },
        {
          id: "st-pdf-legacy",
          src: fakeDataUrl,
          alt: "Legacy",
          x: 60,
          y: 20,
          width: 80,
          z: 2,
        },
      ],
    });
    expect(html).toContain('class="pdf-content-anchor"');
    expect(html).toContain('class="pdf-sticker-layer"');
    expect(html).toContain(
      "left:320px;top:64px;width:96px;transform:translate(-50%,0) rotate(15deg);"
    );
    expect(html).toContain("left:60%;top:20px;width:80px;transform:translate(-50%,0) rotate(0deg);");
  });

  it("preserves and exports rotation on Canvas stickers", () => {
    const raw = JSON.stringify({
      nodes: [
        {
          id: "sticker-rot",
          type: "file",
          x: 100,
          y: 100,
          width: 120,
          height: 120,
          rotation: -15,
          file: "https://api.iconify.design/streamline-stickies-color/star.svg",
          subpath: "#sticker",
        },
      ],
      edges: [],
    });

    const { doc } = parseCanvasDocument(raw);
    expect(doc.nodes[0]?.rotation).toBe(-15);

    const fakeDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const svg = generateCanvasSvg(doc, { imageDataUrls: { "sticker-rot": fakeDataUrl } });
    expect(svg).toContain('transform="rotate(-15 160 160)"');
  });

  it("interleaves page sticker Undo/Redo cleanly with ProseMirror text undoDepth", () => {
    const s1: PageStickerItem = {
      id: "st-1",
      src: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
      alt: "Fire",
      x: 50,
      xPx: 200,
      y: 80,
      width: 96,
    };
    const s1Moved: PageStickerItem = { ...s1, xPx: 340, y: 140 };
    const s1Rotated: PageStickerItem = { ...s1Moved, rotation: 15 };

    // Timeline: text edit #1 (pmDepth=1) -> insert sticker -> move sticker -> text edit #2 (pmDepth=2) -> rotate sticker
    let hist = createEmptyStickerHistory();
    let pmDepth = 1;

    hist = pushStickerHistoryEntry(hist, [], [s1], pmDepth);
    hist = pushStickerHistoryEntry(hist, [s1], [s1Moved], pmDepth);
    pmDepth = 2; // new text edit in TipTap
    hist = pushStickerHistoryEntry(hist, [s1Moved], [s1Rotated], pmDepth);

    // Undo #1: rotates sticker back (pmDepth=2 <= 2)
    expect(shouldUndoStickerNext(hist, pmDepth)).toBe(true);
    const u1 = popStickerUndo(hist, pmDepth);
    expect(u1?.restoredStickers).toEqual([s1Moved]);
    hist = u1!.nextState;

    // Undo #2: text edit #2 is newer than moved sticker (pmDepth=2 > 1), so TipTap undoes text first
    expect(shouldUndoStickerNext(hist, pmDepth)).toBe(false);
    expect(popStickerUndo(hist, pmDepth)).toBeNull();
    pmDepth = 1; // TipTap undid text edit #2

    // Undo #3: un-moves sticker
    expect(shouldUndoStickerNext(hist, pmDepth)).toBe(true);
    const u3 = popStickerUndo(hist, pmDepth);
    expect(u3?.restoredStickers).toEqual([s1]);
    hist = u3!.nextState;

    // Undo #4: removes inserted sticker
    const u4 = popStickerUndo(hist, pmDepth);
    expect(u4?.restoredStickers).toEqual([]);
    hist = u4!.nextState;

    // Undo #5: TipTap undoes text edit #1
    expect(shouldUndoStickerNext(hist, pmDepth)).toBe(false);
    pmDepth = 0;

    // Redo #1: TipTap must redo text edit #1 before re-inserting sticker (pmDepth=0 < 1)
    expect(shouldRedoStickerNext(hist, pmDepth)).toBe(false);
    pmDepth = 1;

    // Redo #2 & #3: re-inserts and re-moves sticker in exact forward order
    const r2 = popStickerRedo(hist, pmDepth);
    expect(r2?.restoredStickers).toEqual([s1]);
    hist = r2!.nextState;

    const r3 = popStickerRedo(hist, pmDepth);
    expect(r3?.restoredStickers).toEqual([s1Moved]);
    hist = r3!.nextState;

    // Redo #4: TipTap must redo text edit #2 before re-rotating sticker (pmDepth=1 < 2)
    expect(shouldRedoStickerNext(hist, pmDepth)).toBe(false);
    pmDepth = 2;

    // Redo #5: re-rotates sticker
    const r5 = popStickerRedo(hist, pmDepth);
    expect(r5?.restoredStickers).toEqual([s1Rotated]);
    hist = r5!.nextState;
    expect(hist.future).toHaveLength(0);

    // New non-history text edit after an undo clears sticker redo stack cleanly
    const uAgain = popStickerUndo(hist, pmDepth)!;
    expect(uAgain.nextState.future).toHaveLength(1);
    const diverged = clearStickerRedoStack(uAgain.nextState);
    expect(diverged.future).toHaveLength(0);
  });

  it("pins the opposite anchor and expands strictly toward the dragged handle across all 8 handles and any rotation", () => {
    const handles: SelectionResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
    const angles = [0, 35, 90, 180, -45, -135];

    const worldPoint = (
      cx: number,
      cy: number,
      w: number,
      h: number,
      rotDeg: number,
      fx: number,
      fy: number
    ) => {
      const rad = (rotDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const lx = fx * w;
      const ly = fy * h;
      return {
        x: cx + lx * cos - ly * sin,
        y: cy + lx * sin + ly * cos,
      };
    };

    for (const rotDeg of angles) {
      for (const handle of handles) {
        const hx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
        const hy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

        // Compute exact outward world direction for this handle at rotDeg
        const rad = (rotDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const outwardW = hx * 40;
        const outwardH = hy * 24;
        const dragDx = outwardW * cos - outwardH * sin;
        const dragDy = outwardW * sin + outwardH * cos;

        // 1. Proportional resize (Editor & Canvas stickers)
        const baseCx = 300;
        const baseCy = 200;
        const baseW = 100;
        const baseH = 60;
        const anchorBefore = worldPoint(baseCx, baseCy, baseW, baseH, rotDeg, -0.5 * hx, -0.5 * hy);
        const handleBefore = worldPoint(baseCx, baseCy, baseW, baseH, rotDeg, 0.5 * hx, 0.5 * hy);

        const prop = computeAnchoredProportionalResize({
          handle,
          centerX: baseCx,
          centerY: baseCy,
          width: baseW,
          height: baseH,
          rotationDeg: rotDeg,
          dx: dragDx,
          dy: dragDy,
          minWidth: 32,
          maxWidth: 360,
        });

        expect(prop.width).toBeGreaterThan(baseW);
        const anchorAfter = worldPoint(
          prop.centerX,
          prop.centerY,
          prop.width,
          prop.height,
          rotDeg,
          -0.5 * hx,
          -0.5 * hy
        );
        const handleAfter = worldPoint(
          prop.centerX,
          prop.centerY,
          prop.width,
          prop.height,
          rotDeg,
          0.5 * hx,
          0.5 * hy
        );

        // Opposite anchor must stay mathematically pinned (0px drift)
        expect(anchorAfter.x).toBeCloseTo(anchorBefore.x, 5);
        expect(anchorAfter.y).toBeCloseTo(anchorBefore.y, 5);

        // Dragged handle must move strictly in the positive drag direction (dot product > 0)
        const moveX = handleAfter.x - handleBefore.x;
        const moveY = handleAfter.y - handleBefore.y;
        expect(moveX * dragDx + moveY * dragDy).toBeGreaterThan(0);

        // 2. Independent rect resize (Canvas regular nodes & rotated rect helper)
        const rect = computeAnchoredRectResize({
          handle,
          x: 250,
          y: 170,
          width: baseW,
          height: baseH,
          rotationDeg: rotDeg,
          dx: dragDx,
          dy: dragDy,
          minWidth: 48,
          minHeight: 48,
        });

        const rectAnchorAfter = worldPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
          rect.width,
          rect.height,
          rotDeg,
          -0.5 * hx,
          -0.5 * hy
        );
        const rectHandleAfter = worldPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
          rect.width,
          rect.height,
          rotDeg,
          0.5 * hx,
          0.5 * hy
        );

        expect(rectAnchorAfter.x).toBeCloseTo(anchorBefore.x, 5);
        expect(rectAnchorAfter.y).toBeCloseTo(anchorBefore.y, 5);
        expect(rectHandleAfter.x).toBeCloseTo(handleBefore.x + dragDx, 5);
        expect(rectHandleAfter.y).toBeCloseTo(handleBefore.y + dragDy, 5);
      }
    }
  });
});
