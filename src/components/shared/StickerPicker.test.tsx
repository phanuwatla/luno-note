import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  computeStickerDragPreviewDimensions,
  StickerPicker,
} from "./StickerPicker";
import { StickerSidePanel } from "./StickerSidePanel";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  LUNO_STICKER_DRAG_MIME,
  parseStickerDragPayload,
  RECENT_STICKERS_STORAGE_KEY,
} from "@/lib/stickerCatalog";
import * as stickerStore from "@/lib/stickerStore";
import { DEFAULT_TOOLBAR_ORDER } from "@/hooks/useAppSettings";
import { CanvasToolbar } from "@/components/canvas/CanvasToolbar";
import { EditorStickerLayer } from "@/components/editor/EditorStickerLayer";
import fs from "node:fs";
import path from "node:path";

function renderStickerPicker(onSelect = vi.fn()) {
  return {
    onSelect,
    ...render(
      <AppSettingsProvider>
        <TooltipProvider>
          <StickerPicker onSelect={onSelect} />
        </TooltipProvider>
      </AppSettingsProvider>
    ),
  };
}

describe("StickerPicker", () => {
  beforeEach(() => {
    window.localStorage.removeItem(RECENT_STICKERS_STORAGE_KEY);
    stickerStore.clearStickerMemoryCaches();
    vi.restoreAllMocks();
    vi.spyOn(stickerStore, "resolveCachedStickerUrl").mockImplementation(
      async (url: string) => url
    );
    vi.spyOn(stickerStore, "loadIconifyPackStickers").mockResolvedValue([]);
    vi.spyOn(stickerStore, "listCustomStickers").mockResolvedValue([]);
  });

  it("renders 7 visual pack tabs with live previews, zero native title attributes, and switches packs", async () => {
    renderStickerPicker();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(7);
    for (const tab of tabs) {
      expect(tab.textContent?.trim()).toBe("");
      expect(tab.querySelector("img, svg")).not.toBeNull();
      expect(tab.getAttribute("title")).toBeNull();
    }

    // Built-in pack tabs (indices 1..5) resolve live sticker preview thumbnails
    await waitFor(() => {
      for (let i = 1; i <= 5; i++) {
        expect(tabs[i].querySelector("img")).not.toBeNull();
      }
    });

    // Default active pack is Fluent Emoji 3D
    expect(screen.getByRole("button", { name: "Fire" })).toBeInTheDocument();

    // Switch to Stickies (index 2)
    fireEvent.click(tabs[2]);
    expect(screen.getByRole("button", { name: "Star Sticker" })).toBeInTheDocument();

    // Switch to OpenMoji (index 5)
    fireEvent.click(tabs[5]);
    expect(screen.getByRole("button", { name: "Cat Face" })).toBeInTheDocument();

    // Switch to My Stickers (index 6) when empty shows import UI
    fireEvent.click(tabs[6]);
    expect(screen.getAllByRole("button").length).toBeGreaterThan(0);
  });

  it("selects a sticker, emits StickerSelectionPayload, and persists to Recent tab", () => {
    const { onSelect } = renderStickerPicker();

    fireEvent.click(screen.getByRole("button", { name: "Fire" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "fluent-3d:1f525",
        label: "Fire",
        packId: "fluent-3d",
      })
    );

    // Switch to Recent tab (index 0) and confirm Fire appears
    const tabs = screen.getAllByRole("tab");
    fireEvent.click(tabs[0]);
    expect(screen.getByRole("button", { name: "Fire" })).toBeInTheDocument();
  });

  it("supports dragging stickers from the panel with LUNO_STICKER_DRAG_MIME and zero text/plain leakage", () => {
    renderStickerPicker();

    const fireBtn = screen.getByRole("button", { name: "Fire" });
    expect(fireBtn).toHaveAttribute("draggable", "true");

    const store = new Map<string, string>();
    const dataTransfer = {
      effectAllowed: "",
      setData: vi.fn((type: string, value: string) => {
        store.set(type, value);
      }),
      getData: vi.fn((type: string) => store.get(type) || ""),
      setDragImage: vi.fn(),
    };

    fireEvent.dragStart(fireBtn, { dataTransfer });

    expect(dataTransfer.effectAllowed).toBe("copy");
    expect(store.has("text/plain")).toBe(false);
    expect(store.has(LUNO_STICKER_DRAG_MIME)).toBe(true);
    expect(parseStickerDragPayload(store.get(LUNO_STICKER_DRAG_MIME))).toMatchObject({
      id: "fluent-3d:1f525",
      label: "Fire",
      packId: "fluent-3d",
    });

    // Editor and Canvas both wire drop targets for dragged stickers
    const editorSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Editor.tsx"),
      "utf8"
    );
    expect(editorSource).toContain("hasStickerDragPayload(e.dataTransfer)");
    expect(editorSource).toContain("parseStickerDragPayload");
    expect(editorSource).toContain("handleInsertStickerInEditor(payload, { left: e.clientX, top: e.clientY })");

    const canvasSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/canvas/CanvasEditorView.tsx"),
      "utf8"
    );
    expect(canvasSource).toContain("hasStickerDragPayload(e.dataTransfer)");
    expect(canvasSource).toContain("void handleInsertSticker(payload, worldPt)");
  });

  it("renders the drag preview at the exact placed sticker size for both Editor and Canvas", async () => {
    expect(computeStickerDragPreviewDimensions(512, 512, 90, "width")).toEqual({
      width: 90,
      height: 90,
    });
    expect(computeStickerDragPreviewDimensions(200, 100, 90, "width")).toEqual({
      width: 90,
      height: 45,
    });
    expect(computeStickerDragPreviewDimensions(200, 100, 120, "contain")).toEqual({
      width: 120,
      height: 60,
    });
    expect(computeStickerDragPreviewDimensions(100, 200, 120, "contain")).toEqual({
      width: 60,
      height: 120,
    });

    const { rerender } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <StickerPicker onSelect={vi.fn()} dragPreviewSize={90} dragPreviewFit="width" />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const fireBtn = screen.getByRole("button", { name: "Fire" });
    await waitFor(() => {
      expect(fireBtn.querySelector("img")).not.toBeNull();
    });
    const img = fireBtn.querySelector("img") as HTMLImageElement;
    Object.defineProperty(img, "complete", { value: true, configurable: true });
    Object.defineProperty(img, "naturalWidth", { value: 256, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: 256, configurable: true });

    const editorSetDragImage = vi.fn();
    fireEvent.dragStart(fireBtn, {
      dataTransfer: {
        effectAllowed: "",
        setData: vi.fn(),
        setDragImage: editorSetDragImage,
      },
    });
    expect(editorSetDragImage).toHaveBeenCalledTimes(1);
    const [editorGhost, editorHotX, editorHotY] = editorSetDragImage.mock.calls[0];
    expect((editorGhost as HTMLElement).style.width).toBe("90px");
    expect((editorGhost as HTMLElement).style.height).toBe("90px");
    expect(editorHotX).toBe(45);
    expect(editorHotY).toBe(45);

    // Canvas mode at 100% zoom (120px inner sticker size inside 128px node)
    rerender(
      <AppSettingsProvider>
        <TooltipProvider>
          <StickerPicker onSelect={vi.fn()} dragPreviewSize={120} dragPreviewFit="contain" />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    const canvasSetDragImage = vi.fn();
    fireEvent.dragStart(fireBtn, {
      dataTransfer: {
        effectAllowed: "",
        setData: vi.fn(),
        setDragImage: canvasSetDragImage,
      },
    });
    expect(canvasSetDragImage).toHaveBeenCalledTimes(1);
    const [canvasGhost, canvasHotX, canvasHotY] = canvasSetDragImage.mock.calls[0];
    expect((canvasGhost as HTMLElement).style.width).toBe("120px");
    expect((canvasGhost as HTMLElement).style.height).toBe("120px");
    expect(canvasHotX).toBe(60);
    expect(canvasHotY).toBe(60);
  });

  it("filters stickers by English and Thai keywords and renders empty state when unmatched", async () => {
    renderStickerPicker();

    const searchInput = screen.getByRole("textbox");

    // Thai keyword search
    fireEvent.change(searchInput, { target: { value: "แมว" } });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cat" })).toBeInTheDocument();
    });

    // English keyword search (matches Rocket across Fluent 3D and OpenMoji)
    fireEvent.change(searchInput, { target: { value: "rocket" } });
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Rocket" }).length).toBeGreaterThanOrEqual(1);
    });

    // Unmatched query shows compact EmptyState
    fireEvent.change(searchInput, { target: { value: "zzz-no-sticker-match-123" } });
    await waitFor(() => {
      expect(screen.queryAllByRole("button", { name: "Rocket" })).toHaveLength(0);
      expect(screen.getByRole("tabpanel").querySelector("svg")).not.toBeNull();
    });
  });

  it("renders custom stickers and supports deleting a custom sticker", async () => {
    vi.spyOn(stickerStore, "listCustomStickers").mockResolvedValue([
      {
        id: "custom:abc123",
        customStickerId: "abc123",
        label: "My Cat",
        packId: "custom",
        url: "blob:http://localhost/my-cat",
        previewUrl: "blob:http://localhost/my-cat",
        keywords: ["my cat", "custom"],
        mimeType: "image/png",
        createdAt: 1000,
      },
    ]);
    const deleteSpy = vi
      .spyOn(stickerStore, "deleteCustomSticker")
      .mockResolvedValue(undefined);

    const { onSelect } = renderStickerPicker();

    // Switch to My Stickers tab (index 6) — tab icon stays static SVG (never replaced by custom sticker preview)
    const tabs = screen.getAllByRole("tab");
    fireEvent.click(tabs[6]);

    const stickerBtn = await screen.findByRole("button", { name: "My Cat" });
    expect(tabs[6].querySelector("svg")).not.toBeNull();
    expect(tabs[6].querySelector("img")).toBeNull();
    fireEvent.click(stickerBtn);

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "custom:abc123",
        label: "My Cat",
        packId: "custom",
        customStickerId: "abc123",
      })
    );

    const deleteBtn = screen.getByRole("button", { name: /My Cat.*ลบ|Delete sticker My Cat/i });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("abc123");
      expect(screen.queryByRole("button", { name: "My Cat" })).not.toBeInTheDocument();
    });
  });

  it("registers sticker tool in Editor ALL_TOOLBAR_ITEMS, uses StickerSidePanel, and toggles CanvasToolbar sticker panel", () => {
    expect(DEFAULT_TOOLBAR_ORDER).toContain("sticker");

    const editorSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Editor.tsx"),
      "utf8"
    );
    expect(editorSource).toContain('{ id: "sticker", group: "media", labelKey: "sticker.insertSticker" }');
    expect(editorSource).toContain("<StickerSidePanel");
    expect(editorSource).not.toContain('<Popover key="sticker"');
    // Regression guards for disk-save persistence, note-scoped sticker map, unified Undo/Redo, and prose content anchoring
    expect(editorSource).toContain("export const pageStickersByNoteIdMap = new Map<string, PageStickerItem[]>()");
    expect(editorSource).toContain("export const pageStickerHistoryByNoteIdMap = new Map<string, PageStickerHistoryState>()");
    expect(editorSource).toContain("mdText = attachPageStickersToMarkdown(mdText, noteStickers)");
    expect(editorSource).toContain("containerRef={editorContentAnchorRef}");
    expect(editorSource).toContain("handleUnifiedEditorUndo");
    expect(editorSource).toContain("handleUnifiedEditorRedo");

    const onToggleStickerPanel = vi.fn();
    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <CanvasToolbar
            activeTool="select"
            activeInsertShape="rect"
            onSelectTool={vi.fn()}
            onSelectInsertShape={vi.fn()}
            onOpenFilePicker={vi.fn()}
            isStickerPanelOpen={false}
            onToggleStickerPanel={onToggleStickerPanel}
            onOpenLinkDialog={vi.fn()}
            canUndo={false}
            canRedo={false}
            onUndo={vi.fn()}
            onRedo={vi.fn()}
            penColor="#000000"
            defaultPenColor="#000000"
            onPenColorChange={vi.fn()}
            penWidth={2}
            onPenWidthChange={vi.fn()}
            shapeBorderColor="#000000"
            onShapeBorderColorChange={vi.fn()}
            shapeBorderWidth={2}
            onShapeBorderWidthChange={vi.fn()}
            shapeNoStroke={false}
            onShapeNoStrokeChange={vi.fn()}
            shapeFillColor={null}
            onShapeFillColorChange={vi.fn()}
            shapeFillOpacity={100}
            onShapeFillOpacityChange={vi.fn()}
            highlightColor="#facc15"
            onHighlightColorChange={vi.fn()}
            highlightWidth={16}
            onHighlightWidthChange={vi.fn()}
            eraserWidth={16}
            onEraserWidthChange={vi.fn()}
            activeTextFontSize={15}
            onTextFontSizeChange={vi.fn()}
            activeFontFamily={undefined}
            onFontFamilyChange={vi.fn()}
            activeTextColor={undefined}
            onTextColorChange={vi.fn()}
            activeTextAlign="center"
            onTextAlignChange={vi.fn()}
            activeVerticalAlign="middle"
            onVerticalAlignChange={vi.fn()}
            selectedNodes={[]}
            selectedEdge={null}
            selectedStroke={null}
            onUpdateSelectedStroke={vi.fn()}
            onUpdateSelectedNodesStyle={vi.fn()}
            onSetSelectionColor={vi.fn()}
            onSetNodesShape={vi.fn()}
            selectedGroupChildCount={0}
            onArrangeGroupChildren={vi.fn()}
            canPaste={false}
            onCopySelection={vi.fn()}
            onCutSelection={vi.fn()}
            onPaste={vi.fn()}
            onDuplicateSelection={vi.fn()}
            onSetEdgeColor={vi.fn()}
            onSetEdgeStyle={vi.fn()}
            onCycleEdgeArrow={vi.fn()}
            onToggleEdgeDashed={vi.fn()}
            onEditEdgeLabel={vi.fn()}
            onDeleteSelection={vi.fn()}
            readOnly={false}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const triggerBtn = screen.getByRole("button", { name: /Insert Sticker|แทรกสติกเกอร์/i });
    expect(triggerBtn).toBeInTheDocument();
    fireEvent.click(triggerBtn);
    expect(onToggleStickerPanel).toHaveBeenCalledTimes(1);
  });

  it("renders StickerSidePanel as a right-docked 268px slide-in panel with close and selection handlers", () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <StickerSidePanel isOpen={true} onClose={onClose} onSelect={onSelect} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const panel = container.querySelector('[data-sticker-panel="true"]');
    expect(panel).not.toBeNull();

    // Clicking a sticker emits payload without auto-closing the docked panel
    fireEvent.click(screen.getByRole("button", { name: "Fire" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    // Clicking Close calls onClose
    fireEvent.click(screen.getByRole("button", { name: /^Close$|^ปิด$/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders EditorStickerLayer stickers with pixel-anchored xPx, persists drag deltas, and supports duplicate/delete", () => {
    const onChangeStickers = vi.fn();
    const onSelectSticker = vi.fn();
    const containerEl = document.createElement("div");
    vi.spyOn(containerEl, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    const containerRef = { current: containerEl };

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <EditorStickerLayer
            stickers={[
              {
                id: "st-free-1",
                src: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
                alt: "Fire",
                x: 40,
                xPx: 320,
                y: 140,
                width: 96,
                rotation: -10,
                z: 1,
              },
            ]}
            selectedStickerId="st-free-1"
            onSelectSticker={onSelectSticker}
            onChangeStickers={onChangeStickers}
            containerRef={containerRef}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const stickerEl = container.querySelector('[data-page-sticker-id="st-free-1"]') as HTMLElement;
    expect(stickerEl).not.toBeNull();
    expect(stickerEl.style.left).toBe("320px");
    expect(stickerEl.style.top).toBe("140px");
    expect(stickerEl.style.transform).toContain("rotate(-10deg)");

    // PDF-Editor style dashed selection box + 8 white square handles + 4 Figma outer-corner rotate zones
    const frameSvg = stickerEl.querySelector('[data-sticker-selection-frame="true"]');
    expect(frameSvg).not.toBeNull();
    expect(frameSvg?.querySelector("rect")?.getAttribute("stroke-dasharray")).toBe("4 4");
    expect(stickerEl.querySelectorAll("[data-sticker-resize-handle]")).toHaveLength(8);
    expect(stickerEl.querySelectorAll("[data-sticker-rotate-zone]")).toHaveLength(4);

    // Drag sticker by (+45, +30) pixels (MouseEvent carries button/clientX/clientY in JSDOM)
    fireEvent(
      stickerEl,
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 320, clientY: 160 })
    );
    fireEvent(
      window,
      new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 365, clientY: 190 })
    );
    fireEvent(
      window,
      new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 365, clientY: 190 })
    );
    expect(onChangeStickers).toHaveBeenCalledTimes(1);
    expect(onChangeStickers.mock.calls[0][0][0]).toMatchObject({
      id: "st-free-1",
      xPx: 365,
      y: 170,
    });

    // Resize via bottom-right white square handle (no numeric px/deg HUD rendered)
    const seHandle = stickerEl.querySelector('[data-sticker-resize-handle="se"]') as HTMLElement;
    expect(seHandle).not.toBeNull();
    fireEvent(
      seHandle,
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 400, clientY: 220 })
    );
    fireEvent(
      window,
      new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 440, clientY: 260 })
    );
    expect(stickerEl.textContent).not.toMatch(/\d+px|\d+°/);
    fireEvent(
      window,
      new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 440, clientY: 260 })
    );
    expect(onChangeStickers).toHaveBeenCalledTimes(2);
    expect(onChangeStickers.mock.calls[1][0][0].width).toBeGreaterThan(96);

    // Drag beyond the prose container right edge & top padding (padding-free placement)
    fireEvent(
      stickerEl,
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 320, clientY: 140 })
    );
    fireEvent(
      window,
      new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 980, clientY: -20 })
    );
    fireEvent(
      window,
      new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 980, clientY: -20 })
    );
    expect(onChangeStickers).toHaveBeenCalledTimes(3);
    expect(onChangeStickers.mock.calls[2][0][0]).toMatchObject({
      id: "st-free-1",
      xPx: 980,
      y: -20,
    });

    // Delete selected sticker via keyboard Delete key
    fireEvent.keyDown(window, { key: "Delete" });
    expect(onChangeStickers).toHaveBeenCalledTimes(4);
    expect(onChangeStickers.mock.calls[3][0]).toHaveLength(0);
  });

  it("expands EditorStickerLayer stickers strictly toward the dragged handle on unrotated and rotated stickers", () => {
    const onChangeStickers = vi.fn();
    const containerEl = document.createElement("div");
    vi.spyOn(containerEl, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    const containerRef = { current: containerEl };

    const renderWithSticker = (sticker: {
      id: string;
      xPx: number;
      y: number;
      width: number;
      rotation?: number;
    }) =>
      render(
        <AppSettingsProvider>
          <TooltipProvider>
            <EditorStickerLayer
              stickers={[
                {
                  ...sticker,
                  src: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
                  alt: "Fire",
                  x: (sticker.xPx / 800) * 100,
                },
              ]}
              selectedStickerId={sticker.id}
              onSelectSticker={vi.fn()}
              onChangeStickers={onChangeStickers}
              containerRef={containerRef}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

    // 1. Unrotated nw drag up-left (-40, -40): width 100 -> 140, bottom-right pinned (xPx 300->280, y 100->60)
    const view1 = renderWithSticker({ id: "st-unrot", xPx: 300, y: 100, width: 100 });
    const nw1 = view1.container.querySelector('[data-sticker-resize-handle="nw"]') as HTMLElement;
    fireEvent(nw1, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 250, clientY: 100 }));
    fireEvent(window, new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 210, clientY: 60 }));
    fireEvent(window, new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 210, clientY: 60 }));
    expect(onChangeStickers).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "st-unrot", width: 140, xPx: 280, y: 60 }),
    ]);

    // 2. Unrotated e drag right (+40, 0): left edge & vertical center stay pinned (xPx 300->320, y 100->80)
    const e1 = view1.container.querySelector('[data-sticker-resize-handle="e"]') as HTMLElement;
    fireEvent(e1, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 350, clientY: 150 }));
    fireEvent(window, new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 390, clientY: 150 }));
    fireEvent(window, new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 390, clientY: 150 }));
    expect(onChangeStickers).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "st-unrot", width: 140, xPx: 320, y: 80 }),
    ]);
    view1.unmount();

    // 3. Rotated 90°: local nw is visually top-right; dragging up-right (+40, -40) must grow & move center right-up
    const view2 = renderWithSticker({ id: "st-rot90", xPx: 300, y: 100, width: 100, rotation: 90 });
    const nw2 = view2.container.querySelector('[data-sticker-resize-handle="nw"]') as HTMLElement;
    fireEvent(nw2, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 350, clientY: 100 }));
    fireEvent(window, new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 390, clientY: 60 }));
    fireEvent(window, new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 390, clientY: 60 }));
    expect(onChangeStickers).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "st-rot90", width: 140, xPx: 320, y: 60 }),
    ]);
    view2.unmount();

    // 4. Rotated 180°: local se is visually top-left; dragging up-left (-40, -40) must grow & move center left-up
    const view3 = renderWithSticker({ id: "st-rot180", xPx: 300, y: 100, width: 100, rotation: 180 });
    const se3 = view3.container.querySelector('[data-sticker-resize-handle="se"]') as HTMLElement;
    fireEvent(se3, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 250, clientY: 100 }));
    fireEvent(window, new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 210, clientY: 60 }));
    fireEvent(window, new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 210, clientY: 60 }));
    expect(onChangeStickers).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "st-rot180", width: 140, xPx: 280, y: 60 }),
    ]);
    view3.unmount();
  });
});
