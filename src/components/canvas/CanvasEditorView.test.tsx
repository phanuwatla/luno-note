import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";
import { videoLocalCache } from "@/components/editor/VideoNodeView";
import { CanvasEditorView } from "./CanvasEditorView";
import { computeResponsiveWebScale } from "@/lib/canvas/canvasGeometry";
import { clearCanvasClipboard } from "@/lib/canvas/canvasClipboard";
import { clearCanvasHistorySession } from "@/lib/canvas/canvasHistory";

beforeAll(() => {
  if (typeof globalThis.DOMRect === "undefined") {
    globalThis.DOMRect = class DOMRectPolyfill {
      static fromRect(rect?: { x?: number; y?: number; width?: number; height?: number }) {
        return {
          x: rect?.x ?? 0,
          y: rect?.y ?? 0,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
          top: rect?.y ?? 0,
          left: rect?.x ?? 0,
          right: (rect?.x ?? 0) + (rect?.width ?? 0),
          bottom: (rect?.y ?? 0) + (rect?.height ?? 0),
          toJSON() {
            return this;
          },
        };
      }
    } as unknown as typeof DOMRect;
  } else if (typeof globalThis.DOMRect.fromRect !== "function") {
    globalThis.DOMRect.fromRect = (rect?: DOMRectInit) =>
      new DOMRect(rect?.x ?? 0, rect?.y ?? 0, rect?.width ?? 0, rect?.height ?? 0);
  }
  if (typeof globalThis.PointerEvent === "undefined") {
    class JsdomPointerEvent extends MouseEvent {
      pointerId: number;
      pointerType: string;
      pressure: number;
      isPrimary: boolean;
      width: number;
      height: number;
      private _coalesced: PointerEvent[];
      constructor(
        type: string,
        params: PointerEventInit & { coalescedEvents?: PointerEvent[] } = {}
      ) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
        this.pointerType = params.pointerType ?? "mouse";
        this.pressure = params.pressure ?? 0;
        this.isPrimary = params.isPrimary ?? true;
        this.width = params.width ?? 1;
        this.height = params.height ?? 1;
        this._coalesced = params.coalescedEvents ?? [];
      }
      getCoalescedEvents() {
        return this._coalesced;
      }
    }
    globalThis.PointerEvent = JsdomPointerEvent as unknown as typeof PointerEvent;
  }
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => {};
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => {};
  }
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

function renderCanvas(
  note: Note,
  overrides: Partial<React.ComponentProps<typeof CanvasEditorView>> = {}
) {
  const onContentChange = vi.fn();
  const onRequestSave = vi.fn();

  const view = render(
    <AppSettingsProvider>
      <TooltipProvider delayDuration={0}>
        <div className="h-[720px] w-[1080px] relative">
          <div id="breadcrumb-save-status-main" />
          <div id="breadcrumb-editor-actions-main" />
          <CanvasEditorView
            note={note}
            notes={[note]}
            paneId="main"
            isVisible={true}
            readOnly={false}
            saveStatus="saved"
            lastEditedTime={Date.now()}
            onContentChange={onContentChange}
            onRequestSave={onRequestSave}
            {...overrides}
          />
        </div>
      </TooltipProvider>
    </AppSettingsProvider>
  );

  return { ...view, onContentChange, onRequestSave };
}

describe("CanvasEditorView Component", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCanvasClipboard();
    clearCanvasHistorySession();
  });

  const makeCanvasNote = (content: string, id = "canvas-1"): Note => ({
    id,
    title: "Architecture",
    fileName: "Architecture.canvas",
    content,
    contentFormat: "canvas",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  it("renders empty hint and lets user add a text card, edit it, and undo/redo", async () => {
    const { onContentChange } = renderCanvas(makeCanvasNote(""));

    expect(screen.getByText(/Blank Infinite Canvas|กระดานแคนวาสว่างเปล่า/)).toBeInTheDocument();

    const addCardBtn = screen.getByRole("button", { name: /Add Text Card|เพิ่มการ์ดข้อความ/ });
    fireEvent.click(addCardBtn);
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 300, clientY: 240, pointerId: 1 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 300, clientY: 240, pointerId: 1 });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalled();
    });

    const textarea = await screen.findByPlaceholderText(/Write Markdown|พิมพ์ข้อความ/);
    fireEvent.change(textarea, { target: { value: "Roadmap Phase 1" } });
    fireEvent.blur(textarea);

    await waitFor(() => {
      expect(screen.getByText("Roadmap Phase 1")).toBeInTheDocument();
    });

    const latestPayload = onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string;
    const parsed = JSON.parse(latestPayload);
    expect(parsed.nodes).toHaveLength(1);
    expect(parsed.nodes[0].text).toBe("Roadmap Phase 1");
    expect(parsed.nodes[0].height).toBe(56);

    // Undo reverts to initial empty canvas (or pre-edit state depending on coalesce)
    const undoBtn = screen.getByRole("button", { name: /Undo|เลิกทำ/ });
    fireEvent.click(undoBtn);

    const redoBtn = screen.getByRole("button", { name: /Redo|ทำซ้ำ/ });
    expect(redoBtn).not.toBeDisabled();
  });

  it("displays safe warning on malformed JSON without crashing and deletes selected node", async () => {
    const malformedView = renderCanvas(makeCanvasNote("{ broken json"));
    expect(screen.getByText(/Malformed .canvas JSON|ตรวจพบไฟล์ .canvas/)).toBeInTheDocument();
    expect(document.querySelector('[data-editor-toolbar="true"]')).toBeTruthy();
    malformedView.unmount();

    const validJson = JSON.stringify({
      nodes: [
        { id: "n-del", type: "text", x: 100, y: 100, width: 220, height: 120, text: "Delete Me" },
      ],
      edges: [],
    });

    const { onContentChange } = renderCanvas(makeCanvasNote(validJson, "canvas-2"));
    expect(screen.getByText("Delete Me")).toBeInTheDocument();

    const card = screen.getByText("Delete Me").closest("[data-canvas-node]") || screen.getByText("Delete Me");
    fireEvent.pointerDown(card, { button: 0, clientX: 120, clientY: 120 });

    const deleteBtn = await screen.findByRole("button", { name: /Delete Selection|ลบสิ่งที่เลือก/ });
    expect(deleteBtn).not.toBeDisabled();
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(screen.queryByText("Delete Me")).toBeNull();
      expect(onContentChange).toHaveBeenCalled();
    });
  });

  it("hides creation dock tools when in read-only mode", () => {
    renderCanvas(makeCanvasNote(""), { readOnly: true });
    expect(screen.queryByRole("button", { name: /Add Text Card|เพิ่มการ์ดข้อความ/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Pan \(Hand\)|เลื่อนมุมมอง/ })).toBeInTheDocument();
  });

  it("renders linked Markdown note cards with editor formatting and resolves image file cards", async () => {
    const mdNote: Note = {
      id: "note-md-1",
      title: "csc-review",
      fileName: "csc-review.md",
      content: "# Architecture Review\n\nThis includes #review and **bold text**.",
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const imgNote: Note = {
      id: "note-img-1",
      title: "part1_1",
      fileName: "part1_1.jpg",
      folderPath: "PSYC-Explore/Chapter 1",
      content: "",
      fileType: "image",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const canvasContent = JSON.stringify({
      nodes: [
        { id: "file-md", type: "file", x: 40, y: 40, width: 320, height: 220, file: "csc-review.md" },
        {
          id: "file-img",
          type: "file",
          x: 400,
          y: 40,
          width: 280,
          height: 200,
          file: "PSYC-Explore/Chapter 1/part1_1.jpg",
        },
      ],
      edges: [{ id: "edge-1", fromNode: "file-md", fromSide: "right", toNode: "file-img", toSide: "left" }],
    });

    const resolveAssetDataUrl = vi.fn().mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");

    const view = renderCanvas(makeCanvasNote(canvasContent, "canvas-rich"), {
      notes: [mdNote, imgNote],
      resolveAssetDataUrl,
    });

    await waitFor(() => {
      const editorPreview = view.container.querySelector(".luno-reading-view");
      expect(editorPreview).toBeTruthy();
      expect(editorPreview?.querySelector("h1")?.textContent).toBe("csc-review");
      expect(screen.getByText("bold text").tagName.toLowerCase()).toBe("strong");
    });

    await waitFor(() => {
      expect(screen.getByText("part1_1")).toBeInTheDocument();
      const img = view.container.querySelector('img[alt="PSYC-Explore/Chapter 1/part1_1.jpg"]') as HTMLImageElement | null;
      expect(img).toBeTruthy();
      expect(img?.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");
    });

    // Verify balanced SVG connection edge stroke and arrow sizing, plus selected stroke highlight
    const visibleEdgePath = view.container.querySelector('svg g.pointer-events-none > path') as SVGPathElement | null;
    const hitEdgePath = view.container.querySelector('svg path[stroke="transparent"]') as SVGPathElement | null;
    const arrowPolygon = view.container.querySelector('svg g.pointer-events-none > polygon') as SVGPolygonElement | null;
    expect(visibleEdgePath?.getAttribute("stroke-width")).toBe("2");
    expect(arrowPolygon?.getAttribute("points")).toBe("-8,-3.8 0,0 -8,3.8");
    expect(hitEdgePath).toBeTruthy();
    fireEvent.pointerDown(hitEdgePath!);
    await waitFor(() => {
      expect(visibleEdgePath?.getAttribute("stroke-width")).toBe("2.8");
    });
  });

  it("previews all workspace file categories: audio, video, PDF, HTML, code, nested canvas, binary, and locked notes", async () => {
    const audioNote: Note = {
      id: "note-aud-1",
      title: "podcast",
      fileName: "podcast.mp3",
      content: "data:audio/mpeg;base64,SUQz",
      fileType: "audio",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const videoNote: Note = {
      id: "note-vid-1",
      title: "demo",
      fileName: "demo.mp4",
      content: "data:video/mp4;base64,AAAAIGZ0eXBpc29t",
      fileType: "video",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const pdfNote: Note = {
      id: "note-pdf-1",
      title: "handbook",
      fileName: "handbook.pdf",
      content: "",
      fileType: "binary",
      fileSize: 20480,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const htmlNote: Note = {
      id: "note-html-1",
      title: "widget",
      fileName: "widget.html",
      content: "<!DOCTYPE html><html><body><p>Live Widget</p></body></html>",
      contentFormat: "html",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const jsonNote: Note = {
      id: "note-json-1",
      title: "package",
      fileName: "package.json",
      content: '{"name": "luno-demo", "version": 1}',
      contentFormat: "plain",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const subCanvasNote: Note = {
      id: "note-subcanvas-1",
      title: "sub-flow",
      fileName: "sub-flow.canvas",
      content: JSON.stringify({
        nodes: [{ id: "s1", type: "text", x: 10, y: 10, width: 160, height: 80, text: "Sub Node" }],
        edges: [],
      }),
      contentFormat: "canvas",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const zipNote: Note = {
      id: "note-zip-1",
      title: "backup",
      fileName: "backup.zip",
      content: "",
      fileType: "binary",
      fileSize: 4096,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const lockedNote: Note = {
      id: "note-lock-1",
      title: "secret",
      fileName: "secret.md",
      content: "LUNO_ENC_V2:encrypted",
      isLocked: true,
      isDecrypted: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const canvasContent = JSON.stringify({
      nodes: [
        { id: "f-aud", type: "file", x: 20, y: 20, width: 320, height: 48, file: "podcast.mp3" },
        { id: "f-vid", type: "file", x: 360, y: 20, width: 320, height: 220, file: "demo.mp4" },
        { id: "f-pdf", type: "file", x: 700, y: 20, width: 300, height: 220, file: "handbook.pdf" },
        { id: "f-html", type: "file", x: 20, y: 260, width: 300, height: 220, file: "widget.html" },
        { id: "f-json", type: "file", x: 340, y: 260, width: 300, height: 200, file: "package.json" },
        { id: "f-sub", type: "file", x: 660, y: 260, width: 300, height: 200, file: "sub-flow.canvas" },
        { id: "f-zip", type: "file", x: 20, y: 500, width: 240, height: 160, file: "backup.zip" },
        { id: "f-lock", type: "file", x: 280, y: 500, width: 240, height: 160, file: "secret.md" },
      ],
      edges: [],
    });

    const view = renderCanvas(makeCanvasNote(canvasContent, "canvas-all-types"), {
      notes: [audioNote, videoNote, pdfNote, htmlNote, jsonNote, subCanvasNote, zipNote, lockedNote],
    });

    await waitFor(() => {
      // Floating filename labels render cleanly above cards
      expect(screen.getByText("podcast")).toBeInTheDocument();
      // Audio & Video players mounted
      expect(view.container.querySelector('[data-audio-player="true"]')).toBeTruthy();
      expect(view.container.querySelector("video")).toBeTruthy();
      // PDF preview / metadata fallback shown cleanly
      expect(screen.getAllByText("handbook").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("PDF Document")).toBeInTheDocument();
      // HTML live preview iframe mounted
      const iframe = view.container.querySelector("iframe") as HTMLIFrameElement | null;
      expect(iframe).toBeTruthy();
      expect(iframe?.getAttribute("srcdoc")).toContain("Live Widget");
      // JSON syntax-highlighted code block rendered without Markdown distortion
      expect(screen.getByText(/luno-demo/)).toBeInTheDocument();
      // Nested canvas preview renders miniature SVG nodes
      expect(screen.getByText("Sub Node")).toBeInTheDocument();
      // Binary file & locked note rendered cleanly
      expect(screen.getByText("backup")).toBeInTheDocument();
      expect(screen.getByText("ZIP Archive")).toBeInTheDocument();
      expect(screen.getByText(/4\.0 KB/)).toBeInTheDocument();
      expect(screen.getByText("secret")).toBeInTheDocument();
    });
  });

  it("supports direct grid style changes via ref handle (lines, dots, none)", async () => {
    const ref = { current: null as import("./CanvasEditorView").CanvasEditorViewHandle | null };
    const onViewerStateChange = vi.fn();

    render(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              ref={ref}
              note={makeCanvasNote("", "canvas-grid-ref")}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
              onViewerStateChange={onViewerStateChange}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(ref.current).toBeTruthy();
    });

    ref.current?.setGridStyle("lines");
    await waitFor(() => {
      expect(onViewerStateChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ gridStyle: "lines" })
      );
    });

    ref.current?.setGridStyle("none");
    await waitFor(() => {
      expect(onViewerStateChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ gridStyle: "none" })
      );
    });

    ref.current?.setGridStyle("dots");
    await waitFor(() => {
      expect(onViewerStateChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ gridStyle: "dots" })
      );
    });
  });

  it("persists Mini Map open/closed preference across mounts and note switches", async () => {
    const refA = { current: null as import("./CanvasEditorView").CanvasEditorViewHandle | null };
    const onStateA = vi.fn();
    const richCanvas = JSON.stringify({
      nodes: [
        { id: "m1", type: "text", x: 0, y: 0, width: 220, height: 120, text: "Map One" },
      ],
      edges: [],
    });

    const viewA = render(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              ref={refA}
              note={makeCanvasNote(richCanvas, "canvas-map-a")}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
              onViewerStateChange={onStateA}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(onStateA).toHaveBeenLastCalledWith(
        expect.objectContaining({ showMinimap: true })
      );
    });
    expect(viewA.container.querySelector('[data-floating-window="true"]')).toBeTruthy();

    refA.current?.toggleMinimap();

    await waitFor(() => {
      expect(onStateA).toHaveBeenLastCalledWith(
        expect.objectContaining({ showMinimap: false })
      );
      expect(localStorage.getItem("luno-canvas-minimap-open")).toBe("false");
    });
    expect(viewA.container.querySelector('[data-floating-window="true"]')).toBeNull();
    viewA.unmount();

    const onStateB = vi.fn();
    const viewB = render(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              note={makeCanvasNote(richCanvas, "canvas-map-b")}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
              onViewerStateChange={onStateB}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(onStateB).toHaveBeenLastCalledWith(
        expect.objectContaining({ showMinimap: false })
      );
    });
    expect(viewB.container.querySelector('[data-floating-window="true"]')).toBeNull();
  });

  it("fits to screen every time a canvas opens instead of restoring stale viewport", async () => {
    localStorage.setItem(
      "luno-canvas-viewport:canvas-fit-open",
      JSON.stringify({ x: -9999, y: -9999, zoom: 0.25 })
    );
    const canvasWithSavedViewport = JSON.stringify({
      nodes: [
        { id: "n1", type: "text", x: 100, y: 100, width: 800, height: 600, text: "Big Board" },
      ],
      edges: [],
      luno: {
        version: 1,
        viewport: { x: -5000, y: -5000, zoom: 0.3 },
      },
    });
    const onViewerStateChange = vi.fn();

    renderCanvas(makeCanvasNote(canvasWithSavedViewport, "canvas-fit-open"), {
      onViewerStateChange,
    });

    await waitFor(() => {
      expect(onViewerStateChange).toHaveBeenCalled();
    });
    const lastState =
      onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
    // Fitted zoom (~0.93 for 800x600 inside 1000x700), not stale 0.25 or 0.3
    expect(lastState?.zoom).toBeGreaterThan(0.7);
  });

  it("renders inline #hashtag badges and Editor highlights identically inside both file and text cards", async () => {
    const mdNote: Note = {
      id: "note-review-1",
      title: "review",
      fileName: "review.md",
      tags: ["review", "fixed"],
      content:
        '---\ntags:\n  - review\n  - fixed\n---\n<span style="color: rgb(38, 162, 149);">ไฟล์</span>นี้สร้างขึ้นมาเพื่อทดสอบ #review และ ==highlight==',
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const canvasContent = JSON.stringify({
      nodes: [
        { id: "file-review", type: "file", x: 20, y: 20, width: 340, height: 240, file: "review.md" },
        {
          id: "text-review",
          type: "text",
          x: 400,
          y: 20,
          width: 320,
          height: 200,
          text: "ข้อความทดสอบ #inlineTag และ ==highlightText==",
        },
      ],
      edges: [],
    });

    const view = renderCanvas(makeCanvasNote(canvasContent, "canvas-editor-parity"), {
      notes: [mdNote],
    });

    await waitFor(() => {
      const inlineBadges = Array.from(view.container.querySelectorAll(".inline-tag-badge")).map(
        (el) => el.textContent
      );
      expect(inlineBadges).toContain("#review");
      expect(inlineBadges).toContain("#inlineTag");
      const marks = Array.from(view.container.querySelectorAll("mark.luno-highlight")).map(
        (el) => el.textContent
      );
      expect(marks).toContain("highlight");
      expect(marks).toContain("highlightText");
    });
  });

  it("renders live embedded web preview inside Canvas link cards", async () => {
    const canvasContent = JSON.stringify({
      nodes: [
        {
          id: "web-yt",
          type: "link",
          x: 40,
          y: 40,
          width: 440,
          height: 300,
          url: "https://www.youtube.com/",
          title: "Youtube",
        },
      ],
      edges: [],
    });

    const view = renderCanvas(makeCanvasNote(canvasContent, "canvas-web-card"));

    await waitFor(() => {
      expect(screen.getByText("Youtube")).toBeInTheDocument();
      const iframe = view.container.querySelector(
        'iframe[src="https://www.youtube.com/"]'
      ) as HTMLIFrameElement | null;
      expect(iframe).toBeTruthy();
    });
  });

  it("fits synchronously to real measured container dimensions and refits when revealed from hidden", async () => {
    const clientWidthSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    const clientHeightSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    try {
      const wideBoard = JSON.stringify({
        nodes: [
          { id: "w1", type: "text", x: 0, y: 0, width: 1600, height: 1000, text: "Wide Board" },
        ],
        edges: [],
      });
      const onViewerStateChange = vi.fn();

      const view = renderCanvas(makeCanvasNote(wideBoard, "canvas-sync-fit"), {
        isVisible: false,
        onViewerStateChange,
      });

      view.rerender(
        <AppSettingsProvider>
          <TooltipProvider delayDuration={0}>
            <div className="h-[600px] w-[800px] relative">
              <div id="breadcrumb-save-status-main" />
              <div id="breadcrumb-editor-actions-main" />
              <CanvasEditorView
                note={makeCanvasNote(wideBoard, "canvas-sync-fit")}
                notes={[]}
                paneId="main"
                isVisible={true}
                readOnly={false}
                saveStatus="saved"
                lastEditedTime={Date.now()}
                onContentChange={vi.fn()}
                onRequestSave={vi.fn()}
                onViewerStateChange={onViewerStateChange}
              />
            </div>
          </TooltipProvider>
        </AppSettingsProvider>
      );

      await waitFor(() => {
        const lastState =
          onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        // availW = 800 - 96 = 704 -> 704 / 1600 = 0.44
        expect(lastState?.zoom).toBeCloseTo(0.44, 2);
      });
    } finally {
      clientWidthSpy.mockRestore();
      clientHeightSpy.mockRestore();
    }
  });

  it("supports Ctrl+Z and Ctrl+Y undo/redo even when focus is on external toolbar buttons or Thai layout", async () => {
    const ref = { current: null as import("./CanvasEditorView").CanvasEditorViewHandle | null };
    const initialBoard = JSON.stringify({
      nodes: [{ id: "u1", type: "text", x: 40, y: 40, width: 200, height: 140, text: "Card One" }],
      edges: [],
    });
    const onContentChange = vi.fn();

    const view = render(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div data-editor-pane="main" className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main">
              <button type="button" data-testid="external-toolbar-btn">Action</button>
            </div>
            <CanvasEditorView
              ref={ref}
              note={makeCanvasNote(initialBoard, "canvas-undo-test")}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={onContentChange}
              onRequestSave={vi.fn()}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Card One")).toBeInTheDocument();
      expect(ref.current).toBeTruthy();
    });

    // Focus external toolbar button (outside Canvas surface)
    const extBtn = view.getByTestId("external-toolbar-btn");
    extBtn.focus();

    // Select all & duplicate via keyboard while focus stays on toolbar button
    fireEvent.keyDown(extBtn, { key: "a", code: "KeyA", ctrlKey: true });
    fireEvent.keyDown(extBtn, { key: "d", code: "KeyD", ctrlKey: true });

    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(2);
    });

    // Undo with Ctrl+Z (even with focus on external button)
    fireEvent.keyDown(extBtn, { key: "z", code: "KeyZ", ctrlKey: true });
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(1);
    });

    // Redo with Ctrl+Y using Thai layout key ("ั")
    fireEvent.keyDown(extBtn, { key: "ั", code: "KeyY", ctrlKey: true });
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(2);
    });

    // Undo with Thai layout key ("ผ")
    fireEvent.keyDown(extBtn, { key: "ผ", code: "KeyZ", ctrlKey: true });
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(1);
    });

    // Imperative ref undo/redo (used by Editor capture handler)
    act(() => {
      ref.current?.redo();
    });
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(2);
    });
    act(() => {
      ref.current?.undo();
    });
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-canvas-node-id]').length).toBe(1);
    });
  });

  it("keeps Canvas video mounted and fills card container across unstable parent callback renders", async () => {
    const firstResolve = vi.fn().mockResolvedValue("blob:mock-video-4k");
    const videoBoard = JSON.stringify({
      nodes: [
        {
          id: "vid-1",
          type: "file",
          x: 20,
          y: 20,
          width: 340,
          height: 191,
          file: "Testing Files/sample.mp4",
        },
      ],
      edges: [],
    });

    const noteObj = makeCanvasNote(videoBoard, "canvas-video-stable");
    const view = render(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              note={noteObj}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
              resolveAssetDataUrl={firstResolve}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      const videoEl = view.container.querySelector("video") as HTMLVideoElement | null;
      expect(videoEl).toBeTruthy();
      expect(videoEl?.getAttribute("src")).toBe("blob:mock-video-4k");
      expect(videoEl?.style.width).toBe("100%");
      expect(videoEl?.style.height).toBe("100%");
    });

    // Parent re-renders with a new resolveAssetDataUrl function reference -> should NOT reset video
    const secondResolve = vi.fn().mockResolvedValue("blob:should-not-reload");
    view.rerender(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              note={noteObj}
              notes={[]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="auto_saved"
              lastEditedTime={Date.now() + 1000}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
              resolveAssetDataUrl={secondResolve}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const videoAfter = view.container.querySelector("video") as HTMLVideoElement | null;
    expect(videoAfter).toBeTruthy();
    expect(videoAfter?.getAttribute("src")).toBe("blob:mock-video-4k");
    expect(secondResolve).not.toHaveBeenCalled();
  });

  it("adapts embedded webpage preview scale responsively when the link card size changes", async () => {
    expect(computeResponsiveWebScale(276, 264)).toBeCloseTo(276 / 500, 2);
    expect(computeResponsiveWebScale(720, 480)).toBeCloseTo(0.9, 2);

    const makeLinkBoard = (width: number, height: number) =>
      JSON.stringify({
        nodes: [
          {
            id: "link-resp",
            type: "link",
            x: 20,
            y: 20,
            width,
            height,
            url: "https://www.youtube.com/",
            title: "Youtube",
          },
        ],
        edges: [],
      });

    const narrowNote = makeCanvasNote(makeLinkBoard(276, 264), "canvas-web-narrow");
    const view = renderCanvas(narrowNote);

    await waitFor(() => {
      const container = view.container.querySelector("[data-responsive-scale]") as HTMLElement | null;
      expect(container).toBeTruthy();
      expect(container?.className).toContain("h-full");
      expect(Number(container?.getAttribute("data-responsive-scale"))).toBeLessThan(0.7);
      const iframeWrapper = container?.firstElementChild as HTMLElement | null;
      expect(iframeWrapper?.style.transform).toContain("scale(");
      const floatingLabel = view.container.querySelector(
        '[data-canvas-node-id="link-resp"] .bottom-full.left-0'
      );
      expect(floatingLabel?.textContent).toContain("Youtube");
      const floatingActions = view.container.querySelector(
        '[data-canvas-node-id="link-resp"] .bottom-full.right-0'
      );
      expect(floatingActions).toBeTruthy();
    });

    const wideNote = makeCanvasNote(makeLinkBoard(640, 480), "canvas-web-wide");
    view.rerender(
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              note={wideNote}
              notes={[wideNote]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={vi.fn()}
              onRequestSave={vi.fn()}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    await waitFor(() => {
      const container = view.container.querySelector("[data-responsive-scale]") as HTMLElement | null;
      expect(container?.getAttribute("data-responsive-scale")).toBe("0.900");
    });
  });

  it("renders Group nodes with solid tinted border and solid colored floating badge above top-left", async () => {
    const groupBoard = JSON.stringify({
      nodes: [
        {
          id: "grp-1",
          type: "group",
          x: 40,
          y: 80,
          width: 360,
          height: 280,
          label: "Test Group",
          color: "6",
        },
      ],
      edges: [],
    });

    const view = renderCanvas(makeCanvasNote(groupBoard, "canvas-group-style"));

    await waitFor(() => {
      const grpEl = view.container.querySelector('[data-canvas-node-id="grp-1"]') as HTMLElement | null;
      expect(grpEl).toBeTruthy();
      expect(grpEl?.className).toContain("border-solid");
      expect(grpEl?.className).not.toContain("border-dashed");
      const badge = grpEl?.querySelector(".bottom-full.left-0") as HTMLElement | null;
      expect(badge).toBeTruthy();
      expect(badge?.textContent).toBe("Test Group");
      expect(badge?.style.backgroundColor).toBe("rgb(139, 92, 246)");
      expect(badge?.style.color).toBe("rgb(255, 255, 255)");
    });
  });

  it("edits existing text card and group title on double-click without creating a duplicate text card", async () => {
    const captureSpy = vi.fn();
    HTMLElement.prototype.setPointerCapture = captureSpy;

    const board = JSON.stringify({
      nodes: [
        {
          id: "txt-1",
          type: "text",
          x: 40,
          y: 40,
          width: 240,
          height: 140,
          text: "",
        },
        {
          id: "grp-2",
          type: "group",
          x: 340,
          y: 80,
          width: 320,
          height: 220,
          label: "Test Group",
          color: "6",
        },
      ],
      edges: [],
    });

    const view = renderCanvas(makeCanvasNote(board, "canvas-dblclick-edit"));

    await waitFor(() => {
      expect(view.container.querySelectorAll("[data-canvas-node-id]").length).toBe(2);
    });

    // 1. PointerDown + DoubleClick on existing empty Text Card must NOT call setPointerCapture and MUST open textarea
    const textCardEl = view.container.querySelector('[data-canvas-node-id="txt-1"]') as HTMLElement;
    fireEvent.pointerDown(textCardEl, { button: 0, clientX: 80, clientY: 80, pointerId: 1 });
    fireEvent.pointerUp(textCardEl, { button: 0, clientX: 80, clientY: 80, pointerId: 1 });
    fireEvent.doubleClick(textCardEl, { clientX: 80, clientY: 80 });

    expect(captureSpy).not.toHaveBeenCalled();

    await waitFor(() => {
      const textarea = textCardEl.querySelector("textarea") as HTMLTextAreaElement | null;
      expect(textarea).toBeTruthy();
    });
    expect(view.container.querySelectorAll("[data-canvas-node-id]").length).toBe(2);

    const textarea = textCardEl.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Updated card text" } });
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });

    await waitFor(() => {
      expect(textCardEl.querySelector("textarea")).toBeFalsy();
      expect(textCardEl.textContent).toContain("Updated card text");
    });

    // 2. PointerDown + DoubleClick on Group title badge must open inline group input cleanly without creating new card
    const groupCardEl = view.container.querySelector('[data-canvas-node-id="grp-2"]') as HTMLElement;
    const groupBadge = groupCardEl.querySelector(".bottom-full.left-0") as HTMLElement;
    expect(groupBadge).toBeTruthy();

    fireEvent.pointerDown(groupBadge, { button: 0, clientX: 360, clientY: 60, pointerId: 2 });
    fireEvent.pointerUp(groupBadge, { button: 0, clientX: 360, clientY: 60, pointerId: 2 });
    fireEvent.doubleClick(groupBadge, { clientX: 360, clientY: 60 });

    expect(captureSpy).not.toHaveBeenCalled();

    await waitFor(() => {
      const groupInput = groupCardEl.querySelector("input") as HTMLInputElement | null;
      expect(groupInput).toBeTruthy();
      expect(groupInput?.value).toBe("Test Group");
    });
    expect(view.container.querySelectorAll("[data-canvas-node-id]").length).toBe(2);

    const groupInput = groupCardEl.querySelector("input") as HTMLInputElement;
    fireEvent.change(groupInput, { target: { value: "Renamed Group" } });
    fireEvent.keyDown(groupInput, { key: "Enter" });

    await waitFor(() => {
      expect(groupCardEl.querySelector("input")).toBeFalsy();
      expect(groupCardEl.textContent).toContain("Renamed Group");
    });

    HTMLElement.prototype.setPointerCapture = () => {};
  });

  it("defers document commits until drag pointerUp and isolates cards during hand pan and wheel zoom", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "drag-1",
          type: "text",
          x: 40,
          y: 40,
          width: 220,
          height: 140,
          text: "Draggable card",
        },
        {
          id: "static-2",
          type: "text",
          x: 340,
          y: 40,
          width: 220,
          height: 140,
          text: "Anchor card",
        },
      ],
      edges: [],
    });

    const onViewerStateChange = vi.fn();
    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-perf-drag"), {
      onViewerStateChange,
    });

    const viewportEl = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const cardEl = container.querySelector('[data-canvas-node-id="drag-1"]') as HTMLElement;
    expect(viewportEl).toBeTruthy();
    expect(cardEl).toBeTruthy();
    expect(cardEl.style.transform).toBe("translate3d(40px, 40px, 0)");
    expect(onContentChange).not.toHaveBeenCalled();

    // 1. Drag card across multiple pointerMove ticks -> visual transient update via rAF, ZERO document commits yet
    fireEvent.pointerDown(cardEl, { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(viewportEl, { clientX: 130, clientY: 110, pointerId: 1 });
    fireEvent.pointerMove(viewportEl, { clientX: 170, clientY: 120, pointerId: 1 });
    fireEvent.pointerMove(viewportEl, { clientX: 220, clientY: 130, pointerId: 1 });

    await waitFor(() => {
      expect(cardEl.style.transform).not.toBe("translate3d(40px, 40px, 0)");
    });
    expect(onContentChange).toHaveBeenCalledTimes(0);

    // 2. Release pointer -> single atomic document commit
    fireEvent.pointerUp(viewportEl, { clientX: 220, clientY: 130, pointerId: 1 });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalledTimes(1);
    });
    const savedDoc = JSON.parse(onContentChange.mock.calls[0]?.[1] as string);
    const savedDragged = savedDoc.nodes.find((n: { id: string }) => n.id === "drag-1");
    expect(savedDragged.x).toBeGreaterThan(40);

    // 3. Hand pan disables pointer events on cards wrapper and applies GPU translate3d transform
    fireEvent.click(screen.getByRole("button", { name: /Pan \(Hand\)|เลื่อนมุมมอง/ }));
    const cardsWrapper = cardEl.parentElement as HTMLElement;
    const worldLayer = cardsWrapper.parentElement as HTMLElement;
    expect(cardsWrapper.className).toContain("pointer-events-none");

    const beforePanTransform = worldLayer.style.transform;
    fireEvent.pointerDown(viewportEl, { button: 0, clientX: 200, clientY: 200, pointerId: 2 });
    fireEvent.pointerMove(viewportEl, { clientX: 290, clientY: 250, pointerId: 2 });
    fireEvent.pointerUp(viewportEl, { clientX: 290, clientY: 250, pointerId: 2 });

    await waitFor(() => {
      expect(worldLayer.style.transform).not.toBe(beforePanTransform);
      expect(worldLayer.style.transform).toContain("translate3d(");
    });
    expect(onContentChange).toHaveBeenCalledTimes(1);

    // 4. Wheel vertical/horizontal pan coalesce cleanly into GPU transform
    const beforeWheelTransform = worldLayer.style.transform;
    fireEvent.wheel(viewportEl, { deltaY: -120, clientX: 400, clientY: 300 });
    await waitFor(() => {
      expect(worldLayer.style.transform).not.toBe(beforeWheelTransform);
    });

    const beforeSwipeTransform = worldLayer.style.transform;
    fireEvent.wheel(viewportEl, { deltaX: 80, deltaY: 0, clientX: 400, clientY: 300 });
    await waitFor(() => {
      expect(worldLayer.style.transform).not.toBe(beforeSwipeTransform);
    });
    await waitFor(() => {
      expect(onViewerStateChange).toHaveBeenCalled();
    });
  });

  it("renders floating Zoom to Selection header button on all card types, centers clicked card, and uses enlarged connection dots", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "file-focus",
          type: "file",
          file: "Notes/Review.md",
          x: 500,
          y: 300,
          width: 280,
          height: 180,
        },
        {
          id: "text-far",
          type: "text",
          x: -800,
          y: -400,
          width: 240,
          height: 140,
          text: "Far note",
        },
        {
          id: "group-1",
          type: "group",
          x: 100,
          y: -200,
          width: 320,
          height: 220,
          label: "Sprint",
        },
        {
          id: "link-1",
          type: "link",
          x: -300,
          y: 300,
          width: 300,
          height: 220,
          url: "https://example.com",
          title: "Example",
        },
      ],
      edges: [],
    });

    const reviewNote: Note = {
      id: "note-review",
      title: "Review",
      fileName: "Review.md",
      folderPath: "Notes",
      content: "# Review",
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const canvasNote = makeCanvasNote(board, "canvas-zoom-sel");
    const onViewerStateChange = vi.fn();
    const { container } = renderCanvas(canvasNote, {
      notes: [canvasNote, reviewNote],
      onViewerStateChange,
    });

    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]").length).toBe(4);
    });

    // Verify cards with headers (file, group, link) keep Zoom to Selection in .bottom-full.right-0
    for (const id of ["file-focus", "group-1", "link-1"]) {
      const cardEl = container.querySelector(`[data-canvas-node-id="${id}"]`) as HTMLElement;
      expect(cardEl).toBeTruthy();
      const headerPill = cardEl.querySelector(".bottom-full.right-0") as HTMLElement | null;
      expect(headerPill).toBeTruthy();
      const zoomBtn = headerPill?.querySelector(
        'button[aria-label*="Zoom to Selection"], button[aria-label*="ซูมไปที่การ์ดนี้"]'
      ) as HTMLButtonElement | null;
      expect(zoomBtn).toBeTruthy();
      expect(zoomBtn?.querySelector("svg.lucide-scan")).toBeTruthy();
    }

    // Verify headerless text/sticky card places Zoom to Selection inline alongside the Edit button inside .right-2.top-2
    const textCardEl = container.querySelector('[data-canvas-node-id="text-far"]') as HTMLElement;
    expect(textCardEl).toBeTruthy();
    expect(textCardEl.querySelector(".bottom-full.right-0")).toBeNull();
    const inlineBar = textCardEl.querySelector(".right-2.top-2") as HTMLElement | null;
    expect(inlineBar).toBeTruthy();
    const inlineZoomBtn = inlineBar?.querySelector(
      'button[aria-label*="Zoom to Selection"], button[aria-label*="ซูมไปที่การ์ดนี้"]'
    ) as HTMLButtonElement | null;
    const inlineEditBtn = inlineBar?.querySelector(
      'button[aria-label*="Edit"], button[aria-label*="แก้ไข"]'
    ) as HTMLButtonElement | null;
    expect(inlineZoomBtn).toBeTruthy();
    expect(inlineZoomBtn?.querySelector("svg.lucide-scan")).toBeTruthy();
    expect(inlineEditBtn).toBeTruthy();

    // Verify enlarged connection dot indicator sizing (h-4 w-4) on card ports
    const fileCardEl = container.querySelector('[data-canvas-node-id="file-focus"]') as HTMLElement;
    const portButtons = Array.from(
      fileCardEl.querySelectorAll('button[aria-label*="Drag to connect"], button[aria-label*="ลากเพื่อเชื่อมโยง"]')
    );
    expect(portButtons).toHaveLength(4);
    for (const portBtn of portButtons) {
      const dot = portBtn.querySelector("span") as HTMLElement | null;
      expect(dot?.className).toContain("h-4 w-4");
    }

    // Click Zoom to Selection on file-focus -> centers card (640, 390) inside (1000, 700) capped at 100% (zoom 1)
    const fileZoomBtn = fileCardEl.querySelector(
      '.bottom-full.right-0 button[aria-label*="Zoom to Selection"], .bottom-full.right-0 button[aria-label*="ซูมไปที่การ์ดนี้"]'
    ) as HTMLButtonElement;
    fireEvent.click(fileZoomBtn);

    const worldLayer = fileCardEl.parentElement?.parentElement as HTMLElement;
    await waitFor(() => {
      expect(fileCardEl.getAttribute("aria-selected")).toBe("true");
      expect(worldLayer.style.transform).toBe("translate3d(-140px, -40px, 0) scale(1)");
    });
    const lastState = onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
    expect(lastState?.zoom).toBeCloseTo(1, 2);

    // Click Zoom to Selection on group-1 -> selects and centers group-1 (260, -90) capped at 100% (zoom 1)
    const groupEl = container.querySelector('[data-canvas-node-id="group-1"]') as HTMLElement;
    const groupZoomBtn = groupEl.querySelector(
      '.bottom-full.right-0 button[aria-label*="Zoom to Selection"], .bottom-full.right-0 button[aria-label*="ซูมไปที่การ์ดนี้"]'
    ) as HTMLButtonElement;
    fireEvent.click(groupZoomBtn);

    await waitFor(() => {
      expect(groupEl.getAttribute("aria-selected")).toBe("true");
      expect(worldLayer.style.transform).toBe("translate3d(240px, 440px, 0) scale(1)");
    });
  });

  it("recovers Canvas video preview automatically from stale cached blob URLs and uses preload=auto", async () => {
    const prevElectronAPI = window.electronAPI;
    videoLocalCache.set("Testing Files/clip.mp4", "blob:stale-revoked-url");

    try {
      window.electronAPI = {
        getSavedWorkspace: vi.fn().mockResolvedValue({ folderPath: "C:/Users/Demo/Workspace" }),
        fileExists: vi.fn().mockResolvedValue(true),
      };

      const board = JSON.stringify({
        nodes: [
          {
            id: "video-1",
            type: "file",
            file: "Testing Files/clip.mp4",
            x: 100,
            y: 100,
            width: 340,
            height: 191,
          },
        ],
        edges: [],
      });

      const videoNote: Note = {
        id: "note-vid-1",
        title: "clip",
        fileName: "clip.mp4",
        folderPath: "Testing Files",
        content: "",
        fileType: "binary",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      const canvasNote = makeCanvasNote(board, "canvas-video-recover");
      const { container } = renderCanvas(canvasNote, {
        notes: [canvasNote, videoNote],
      });

      let videoEl: HTMLVideoElement | null = null;
      await waitFor(() => {
        videoEl = container.querySelector("video") as HTMLVideoElement | null;
        expect(videoEl).toBeTruthy();
        expect(videoEl?.getAttribute("src")).toBe("blob:stale-revoked-url");
        expect(videoEl?.getAttribute("preload")).toBe("auto");
      });

      // Simulate browser media error caused by stale/revoked blob URL
      fireEvent.error(videoEl!);

      await waitFor(() => {
        const recoveredVideo = container.querySelector("video") as HTMLVideoElement | null;
        expect(recoveredVideo).toBeTruthy();
        expect(recoveredVideo?.getAttribute("src")).toBe(
          "luno-asset://local/C:/Users/Demo/Workspace/Testing%20Files/clip.mp4"
        );
        expect(recoveredVideo?.getAttribute("preload")).toBe("auto");
      });
    } finally {
      videoLocalCache.clear();
      window.electronAPI = prevElectronAPI;
    }
  });

  it("allows editing Weblink Card URL and title via floating header edit button, header double-click, and Enter", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "link-edit-1",
          type: "link",
          x: 120,
          y: 120,
          width: 440,
          height: 300,
          url: "https://example.com",
          title: "Initial Site",
        },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-link-edit"));

    const linkCardEl = await waitFor(() => {
      const el = container.querySelector('[data-canvas-node-id="link-edit-1"]') as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    });

    // 1. Click floating header Edit button -> opens Edit Web Link dialog pre-filled
    const editBtn = linkCardEl.querySelector(
      'button[aria-label*="Edit Web Link"], button[aria-label*="แก้ไขลิงก์เว็บ"]'
    ) as HTMLButtonElement | null;
    expect(editBtn).toBeTruthy();
    fireEvent.click(editBtn!);

    const urlInput = (await screen.findByLabelText("URL")) as HTMLInputElement;
    const titleInput = screen.getByLabelText(/Card Title|ชื่อการ์ด/) as HTMLInputElement;
    expect(urlInput.value).toBe("https://example.com/");
    expect(titleInput.value).toBe("Initial Site");

    fireEvent.change(urlInput, { target: { value: "docs.example.org/guide" } });
    fireEvent.change(titleInput, { target: { value: "Updated Docs" } });

    const saveBtn = screen.getByRole("button", { name: /^Save$|^บันทึก$/ });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText("Updated Docs")).toBeInTheDocument();
    });

    const firstPayload = JSON.parse(
      onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
    );
    expect(firstPayload.nodes[0].url).toBe("https://docs.example.org/guide");
    expect(firstPayload.nodes[0].title).toBe("Updated Docs");

    // 2. Double-click Weblink header title -> reopens dialog and clearing optional title drops node.title cleanly
    const headerTitleEl = screen.getByText("Updated Docs");
    fireEvent.doubleClick(headerTitleEl);

    const urlInput2 = (await screen.findByLabelText("URL")) as HTMLInputElement;
    const titleInput2 = screen.getByLabelText(/Card Title|ชื่อการ์ด/) as HTMLInputElement;
    expect(urlInput2.value).toBe("https://docs.example.org/guide");
    expect(titleInput2.value).toBe("Updated Docs");

    fireEvent.change(titleInput2, { target: { value: "" } });
    fireEvent.keyDown(titleInput2, { key: "Enter" });

    await waitFor(() => {
      expect(screen.queryByLabelText("URL")).toBeNull();
    });

    const secondPayload = JSON.parse(
      onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
    );
    expect(secondPayload.nodes[0].url).toBe("https://docs.example.org/guide");
    expect(secondPayload.nodes[0].title).toBeUndefined();

    // 3. Selecting link card and pressing Enter also opens Edit Web Link dialog
    fireEvent.pointerDown(linkCardEl, { button: 0, clientX: 150, clientY: 150 });
    fireEvent.keyDown(window, { key: "Enter" });
    const urlInput3 = (await screen.findByLabelText("URL")) as HTMLInputElement;
    expect(urlInput3.value).toBe("https://docs.example.org/guide");
  });

  it("uses slightly larger readable typography for connection labels, group titles, and card headers", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "grp-lbl", type: "group", x: 0, y: 0, width: 300, height: 200, label: "Phase Group" },
        { id: "file-lbl", type: "file", x: 40, y: 40, width: 240, height: 140, file: "Spec.md" },
        { id: "link-lbl", type: "link", x: 340, y: 40, width: 320, height: 220, url: "https://example.com", title: "Example Docs" },
      ],
      edges: [
        { id: "edge-lbl", fromNode: "file-lbl", fromSide: "right", toNode: "link-lbl", toSide: "left", label: "relates to" },
      ],
    });

    const specNote: Note = {
      id: "note-spec",
      title: "Spec",
      fileName: "Spec.md",
      content: "# Spec",
      contentFormat: "markdown",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const { container } = renderCanvas(makeCanvasNote(board, "canvas-typography"), {
      notes: [specNote],
    });

    await waitFor(() => {
      expect(screen.getByText("Phase Group")).toBeInTheDocument();
    });

    const groupBadge = screen.getByText("Phase Group").parentElement as HTMLElement;
    expect(groupBadge.className).toContain("text-[15px]");

    const fileHeader = container.querySelector('[data-canvas-node-id="file-lbl"] .bottom-full.left-0 span') as HTMLElement;
    expect(fileHeader).toBeTruthy();
    expect(fileHeader.textContent).toBe("Spec");
    expect(fileHeader.className).toContain("text-sm");

    const linkHeader = container.querySelector('[data-canvas-node-id="link-lbl"] .bottom-full.left-0 span') as HTMLElement;
    expect(linkHeader).toBeTruthy();
    expect(linkHeader.textContent).toBe("Example Docs");
    expect(linkHeader.className).toContain("text-sm");

    const edgeLabel = screen.getByText("relates to");
    expect(edgeLabel.getAttribute("data-canvas-edge-label")).toBe("true");
    expect(edgeLabel.className).toContain("text-[13px]");
    expect(edgeLabel.className).toContain("bg-background");
    expect(edgeLabel.className).not.toContain("border");
    expect(edgeLabel.className).not.toContain("shadow");
  });

  it("renders floating Edit button on Group header bar and auto-fits group edit input without overflow", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "grp-edit-1", type: "group", x: 60, y: 60, width: 240, height: 180, label: "Sprint" },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-group-edit"));
    const groupEl = await waitFor(() => {
      const el = container.querySelector('[data-canvas-node-id="grp-edit-1"]') as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    });

    const editBtn = groupEl.querySelector(
      '.bottom-full.right-0 button[aria-label*="Edit Group"], .bottom-full.right-0 button[aria-label*="แก้ไขชื่อกลุ่ม"]'
    ) as HTMLButtonElement | null;
    expect(editBtn).toBeTruthy();
    fireEvent.click(editBtn!);

    const groupInput = await waitFor(() => {
      const inp = groupEl.querySelector('input[value="Sprint"]') as HTMLInputElement | null;
      expect(inp).toBeTruthy();
      return inp!;
    });

    const editWrapper = groupInput.parentElement as HTMLElement;
    expect(editWrapper.className).toContain("w-max");
    expect(editWrapper.className).toContain("max-w-full");
    expect(editWrapper.className).toContain("overflow-hidden");
    expect(editWrapper.className).toContain("grid-cols-[minmax(0,1fr)]");
    expect(groupInput.getAttribute("size")).toBe("1");
    expect(groupInput.className).toContain("overflow-hidden");

    const longName = "Very Long Group Header Title Exceeding Group Box Width";
    fireEvent.change(groupInput, { target: { value: longName } });
    expect(editWrapper.getAttribute("data-value")).toBe(longName);

    fireEvent.keyDown(groupInput, { key: "Enter" });
    await waitFor(() => {
      expect(screen.getByText(longName)).toBeInTheDocument();
    });

    const payload = JSON.parse(
      onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
    );
    expect(payload.nodes[0].label).toBe(longName);
  });

  it("omits Reading mode toggle and renders Share action button in Canvas breadcrumb actions", async () => {
    const onRequestShare = vi.fn();
    renderCanvas(makeCanvasNote("", "canvas-share-btn"), {
      onRequestShare,
    });

    await waitFor(() => {
      const actionsHost = document.getElementById("breadcrumb-editor-actions-main");
      expect(actionsHost?.querySelector("button")).toBeTruthy();
    });

    expect(
      screen.queryByRole("button", { name: /Reading mode|Edit mode|โหมดอ่าน|โหมดแก้ไข/i })
    ).toBeNull();

    const shareBtn = screen.getByRole("button", { name: /Share|แชร์/i });
    expect(shareBtn).toBeInTheDocument();
    fireEvent.click(shareBtn);
    expect(onRequestShare).toHaveBeenCalledTimes(1);
  });

  it("copies and pastes selected cards with internal edges via Ctrl+C / Ctrl+V and toolbar Paste button", async () => {
    const initialBoard = JSON.stringify({
      nodes: [
        { id: "c1", type: "text", x: 100, y: 100, width: 220, height: 60, text: "Alpha", color: "2" },
        { id: "c2", type: "text", x: 400, y: 100, width: 220, height: 60, text: "Beta", color: "4" },
        { id: "c3", type: "text", x: 750, y: 100, width: 220, height: 60, text: "Gamma" },
      ],
      edges: [
        { id: "e-in", fromNode: "c1", toNode: "c2", label: "inside" },
        { id: "e-out", fromNode: "c2", toNode: "c3", label: "outside" },
      ],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(initialBoard, "canvas-copy-paste"));

    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(3);
    });

    const nodeC1 = container.querySelector('[data-canvas-node-id="c1"]') as HTMLElement;
    const nodeC2 = container.querySelector('[data-canvas-node-id="c2"]') as HTMLElement;
    fireEvent.pointerDown(nodeC1, { button: 0, clientX: 120, clientY: 120 });
    fireEvent.pointerUp(nodeC1, { button: 0, clientX: 120, clientY: 120 });
    fireEvent.pointerDown(nodeC2, { button: 0, shiftKey: true, clientX: 420, clientY: 120 });
    fireEvent.pointerUp(nodeC2, { button: 0, shiftKey: true, clientX: 420, clientY: 120 });

    // Paste button should not exist until something is copied
    expect(screen.queryByRole("button", { name: /^(Paste|วาง)$/ })).toBeNull();

    // Copy via Ctrl+C
    fireEvent.keyDown(nodeC1, { key: "c", code: "KeyC", ctrlKey: true });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^(Paste|วาง)$/ })).toBeInTheDocument();
    });

    // Paste via Ctrl+V
    fireEvent.keyDown(nodeC1, { key: "v", code: "KeyV", ctrlKey: true });

    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(5);
    });

    const lastPayload = JSON.parse(
      onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
    ) as {
      nodes: Array<{ id: string; text?: string; x: number; y: number }>;
      edges: Array<{ id: string; fromNode: string; toNode: string; label?: string }>;
    };
    expect(lastPayload.nodes).toHaveLength(5);
    expect(lastPayload.edges).toHaveLength(3);

    const pastedAlpha = lastPayload.nodes.find((n) => n.id !== "c1" && n.text === "Alpha");
    const pastedBeta = lastPayload.nodes.find((n) => n.id !== "c2" && n.text === "Beta");
    expect(pastedAlpha).toBeTruthy();
    expect(pastedBeta).toBeTruthy();
    expect(pastedAlpha!.x).toBe(128);
    expect(pastedAlpha!.y).toBe(128);

    const clonedEdge = lastPayload.edges.find(
      (e) => e.fromNode === pastedAlpha!.id && e.toNode === pastedBeta!.id
    );
    expect(clonedEdge).toBeTruthy();
    expect(clonedEdge.label).toBe("inside");

    // Clicking toolbar Paste button pastes a second cascaded copy
    fireEvent.click(screen.getByRole("button", { name: /^(Paste|วาง)$/ }));
    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(7);
    });
  });

  it("cuts and pastes cards with Thai layout keys and respects active card textarea editing", async () => {
    const initialBoard = JSON.stringify({
      nodes: [{ id: "cut-1", type: "text", x: 80, y: 90, width: 240, height: 60, text: "Portable Card" }],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(initialBoard, "canvas-cut-paste"));
    await waitFor(() => {
      expect(container.querySelector('[data-canvas-node-id="cut-1"]')).toBeTruthy();
    });

    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const card = container.querySelector('[data-canvas-node-id="cut-1"]') as HTMLElement;
    fireEvent.pointerDown(card, { button: 0 });
    fireEvent.pointerUp(card, { button: 0 });

    // Cut using Thai keyboard layout character ("ป" on KeyX)
    fireEvent.keyDown(viewport, { key: "ป", code: "KeyX", ctrlKey: true });
    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(0);
    });

    // Paste using Thai keyboard layout character ("อ" on KeyV)
    fireEvent.keyDown(viewport, { key: "อ", code: "KeyV", ctrlKey: true });
    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(1);
      expect(screen.getByText("Portable Card")).toBeInTheDocument();
    });

    // Double-click to edit text inside textarea: Ctrl+V inside textarea must NOT spawn a new card
    const pastedCard = container.querySelector("[data-canvas-node-id]") as HTMLElement;
    fireEvent.doubleClick(pastedCard);
    const textarea = await waitFor(() => {
      const ta = pastedCard.querySelector("textarea") as HTMLTextAreaElement | null;
      expect(ta).toBeTruthy();
      return ta!;
    });
    textarea.focus();
    fireEvent.keyDown(textarea, { key: "v", code: "KeyV", ctrlKey: true });
    expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(1);
  });

  it("supports Copy, Cut, and Paste from Canvas ContextMenu and external paste events", async () => {
    const initialBoard = JSON.stringify({
      nodes: [{ id: "ctx-1", type: "link", x: 100, y: 120, width: 440, height: 300, url: "https://example.org", title: "Spec" }],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(initialBoard, "canvas-ctx-copy"));
    await waitFor(() => {
      expect(container.querySelector('[data-canvas-node-id="ctx-1"]')).toBeTruthy();
    });

    const linkCard = container.querySelector('[data-canvas-node-id="ctx-1"]') as HTMLElement;
    fireEvent.pointerDown(linkCard, { button: 2 });
    fireEvent.contextMenu(linkCard, { clientX: 200, clientY: 200 });

    const copyMenuItem = await waitFor(() =>
      screen.getByRole("menuitem", { name: /Copy|คัดลอก/i })
    );
    fireEvent.click(copyMenuItem);

    // Trigger native paste event with fresh external plain text to verify external paste card creation
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    fireEvent.paste(viewport, {
      clipboardData: {
        getData: (mime: string) => (mime === "text/plain" ? "External Clipboard Note" : ""),
      },
    });

    await waitFor(() => {
      expect(container.querySelectorAll("[data-canvas-node-id]")).toHaveLength(2);
      expect(screen.getByText("External Clipboard Note")).toBeInTheDocument();
    });
  });

  it("always auto-fits Canvas to screen when opening or closing the sidebar even after manual zoom", async () => {
    let mockWidth = 800;
    const clientWidthSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => mockWidth);
    const clientHeightSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);

    try {
      const wideBoard = JSON.stringify({
        nodes: [
          { id: "n1", type: "text", x: 0, y: 0, width: 240, height: 120, text: "Board Left" },
          { id: "n2", type: "text", x: 1360, y: 0, width: 240, height: 120, text: "Board Right" },
        ],
        edges: [],
      });
      const note = makeCanvasNote(wideBoard, "canvas-sidebar-autofit");
      const onViewerStateChange = vi.fn();

      const view = render(
        <AppSettingsProvider>
          <TooltipProvider delayDuration={0}>
            <div className="h-[600px] w-[800px] relative">
              <div id="breadcrumb-save-status-main" />
              <div id="breadcrumb-editor-actions-main" />
              <CanvasEditorView
                note={note}
                notes={[]}
                paneId="main"
                isVisible={true}
                isSidebarOpen={true}
                readOnly={false}
                saveStatus="saved"
                lastEditedTime={Date.now()}
                onContentChange={vi.fn()}
                onRequestSave={vi.fn()}
                onViewerStateChange={onViewerStateChange}
              />
            </div>
          </TooltipProvider>
        </AppSettingsProvider>
      );

      // Initial open fit with sidebar open (width 800): availW = 704 -> 704 / 1600 = 0.44
      await waitFor(() => {
        const lastState = onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.44, 2);
      });

      // Simulate manual user zoom in (Zoom to Selection / Zoom In -> sets hasUserAdjustedViewportRef)
      const cardEl = view.container.querySelector('[data-canvas-node-id="n1"]') as HTMLElement;
      const zoomToBtn = cardEl.querySelector(
        '.right-2.top-2 button[aria-label*="Zoom to Selection"], .right-2.top-2 button[aria-label*="ซูมไปที่การ์ดนี้"]'
      ) as HTMLButtonElement | null;
      expect(zoomToBtn).toBeTruthy();
      fireEvent.click(zoomToBtn!);

      await waitFor(() => {
        const lastState = onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(1, 2);
      });

      // Close sidebar -> container widens to 1080 -> must auto-fit cleanly (availW = 984 -> 984 / 1600 = 0.615)
      mockWidth = 1080;
      view.rerender(
        <AppSettingsProvider>
          <TooltipProvider delayDuration={0}>
            <div className="h-[600px] w-[1080px] relative">
              <div id="breadcrumb-save-status-main" />
              <div id="breadcrumb-editor-actions-main" />
              <CanvasEditorView
                note={note}
                notes={[]}
                paneId="main"
                isVisible={true}
                isSidebarOpen={false}
                readOnly={false}
                saveStatus="saved"
                lastEditedTime={Date.now()}
                onContentChange={vi.fn()}
                onRequestSave={vi.fn()}
                onViewerStateChange={onViewerStateChange}
              />
            </div>
          </TooltipProvider>
        </AppSettingsProvider>
      );

      await waitFor(() => {
        const lastState = onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.615, 2);
      });

      // Open sidebar again after another manual zoom -> narrows to 800 -> must auto-fit back to 0.44
      const viewport = view.container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
      fireEvent.wheel(viewport, { deltaY: -300, ctrlKey: true, clientX: 400, clientY: 300 });
      mockWidth = 800;
      view.rerender(
        <AppSettingsProvider>
          <TooltipProvider delayDuration={0}>
            <div className="h-[600px] w-[800px] relative">
              <div id="breadcrumb-save-status-main" />
              <div id="breadcrumb-editor-actions-main" />
              <CanvasEditorView
                note={note}
                notes={[]}
                paneId="main"
                isVisible={true}
                isSidebarOpen={true}
                readOnly={false}
                saveStatus="saved"
                lastEditedTime={Date.now()}
                onContentChange={vi.fn()}
                onRequestSave={vi.fn()}
                onViewerStateChange={onViewerStateChange}
              />
            </div>
          </TooltipProvider>
        </AppSettingsProvider>
      );

      await waitFor(() => {
        const lastState = onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.44, 2);
      });
    } finally {
      clientWidthSpy.mockRestore();
      clientHeightSpy.mockRestore();
    }
  });

  it("lets user insert flowchart and diagram shapes with inline editable text from the shape picker", async () => {
    const { container, onContentChange } = renderCanvas(makeCanvasNote("", "canvas-shapes-insert"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    const insertShapeBtn = screen.getByRole("button", { name: /Insert Shape|แทรกรูปทรง/ });
    fireEvent.click(insertShapeBtn);

    expect(await screen.findByText(/Flowchart|ผังงาน/)).toBeInTheDocument();
    expect(screen.getByText(/Basic & Diagram|พื้นฐานและไดอะแกรม/)).toBeInTheDocument();

    const diamondBtn = screen.getByRole("button", { name: /Diamond|สี่เหลี่ยมขนมเปียกปูน/ });
    expect(diamondBtn.getAttribute("title")).toBeNull();
    expect(diamondBtn.querySelector("svg")?.getAttribute("class") || "").not.toContain("text-foreground");
    fireEvent.click(diamondBtn);

    expect(insertShapeBtn).toHaveAttribute("data-active", "true");
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 300, clientY: 220, pointerId: 1 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 300, clientY: 220, pointerId: 1 });

    const textarea = await screen.findByPlaceholderText(/Write Markdown|พิมพ์ข้อความ/);
    fireEvent.change(textarea, { target: { value: "Decision Gate" } });
    fireEvent.blur(textarea);

    await waitFor(() => {
      const diamondNode = container.querySelector('[data-canvas-node-shape="diamond"]');
      expect(diamondNode).not.toBeNull();
      expect(diamondNode?.querySelectorAll('[data-canvas-shape-svg="true"] path').length).toBe(1);
      expect(screen.getByText("Decision Gate")).toBeInTheDocument();
    });

    const lastPayload = onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1];
    const parsedAfterDiamond = JSON.parse(lastPayload);
    expect(parsedAfterDiamond.nodes[0]).toMatchObject({
      type: "text",
      shape: "diamond",
      width: 200,
      height: 132,
      text: "Decision Gate",
    });

    // Also insert Cylinder and verify top rim detail path + text
    fireEvent.click(screen.getByRole("button", { name: /Insert Shape|แทรกรูปทรง/ }));
    const cylinderBtn = await screen.findByRole("button", { name: /Cylinder|ทรงกระบอก/ });
    fireEvent.click(cylinderBtn);

    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 520, clientY: 260, pointerId: 2 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 520, clientY: 260, pointerId: 2 });

    const cylTextarea = await screen.findByPlaceholderText(/Write Markdown|พิมพ์ข้อความ/);
    fireEvent.change(cylTextarea, { target: { value: "Users DB" } });
    fireEvent.blur(cylTextarea);

    await waitFor(() => {
      const cylinderNode = container.querySelector('[data-canvas-node-shape="cylinder"]');
      expect(cylinderNode).not.toBeNull();
      expect(cylinderNode?.querySelectorAll('[data-canvas-shape-svg="true"] path').length).toBe(2);
    });
    expect(screen.getByText("Users DB")).toBeInTheDocument();
  });

  it("converts an existing flat card to a flowchart diamond via the shape switcher with comfortable height", async () => {
    const initialDoc = JSON.stringify({
      nodes: [
        {
          id: "flat-1",
          type: "text",
          x: 60,
          y: 80,
          width: 280,
          height: 56,
          text: "Approve Request",
        },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(initialDoc, "canvas-shape-convert"));
    const flatNode = container.querySelector('[data-canvas-node-id="flat-1"]') as HTMLElement;
    expect(flatNode).not.toBeNull();

    fireEvent.pointerDown(flatNode, { button: 0, clientX: 100, clientY: 100 });

    const switcherTrigger = await screen.findByRole("button", { name: /^Card$|^การ์ด$/ });
    fireEvent.pointerDown(switcherTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(switcherTrigger);

    const diamondItem = await screen.findByRole("menuitem", { name: /Diamond|สี่เหลี่ยมขนมเปียกปูน/ });
    fireEvent.click(diamondItem);

    await waitFor(() => {
      expect(container.querySelector('[data-canvas-node-shape="diamond"]')).not.toBeNull();
    });
    expect(screen.getByText("Approve Request")).toBeInTheDocument();

    const convertedDoc = JSON.parse(onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1]);
    expect(convertedDoc.nodes[0]).toMatchObject({
      id: "flat-1",
      shape: "diamond",
      text: "Approve Request",
    });
    expect(convertedDoc.nodes[0].height).toBeGreaterThanOrEqual(112);
  });

  it("keeps link preview non-interactive between pointerDown and pointerUp so clicking does not make the link card stick to the cursor", () => {
    const canvasContent = JSON.stringify({
      nodes: [
        {
          id: "link-sticky-1",
          type: "link",
          x: 100,
          y: 100,
          width: 320,
          height: 220,
          url: "https://example.com",
          title: "Example Link",
        },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(canvasContent, "canvas-link-no-stick"));
    const linkNode = container.querySelector('[data-canvas-node-id="link-sticky-1"]') as HTMLElement;
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const iframe = linkNode.querySelector("iframe") as HTMLIFrameElement;

    expect(linkNode).not.toBeNull();
    expect(iframe).not.toBeNull();
    expect(iframe.className).toContain("pointer-events-none");

    // 1. Click down on unselected Link Card: selects card immediately, yet iframe MUST remain pointer-events-none until pointerUp
    fireEvent.pointerDown(linkNode, { button: 0, buttons: 1, pointerType: "mouse", clientX: 180, clientY: 180, pointerId: 10 });
    expect(linkNode.getAttribute("aria-selected")).toBe("true");
    expect(iframe.className).toContain("pointer-events-none");

    // 2. Release mouse button -> iframe becomes interactive again and card must NOT follow subsequent mouse moves
    fireEvent.pointerUp(window, { button: 0, buttons: 0, pointerType: "mouse", clientX: 180, clientY: 180, pointerId: 10 });
    expect(iframe.className).not.toContain("pointer-events-none");

    fireEvent.pointerMove(viewport, { pointerType: "mouse", buttons: 0, clientX: 420, clientY: 360, pointerId: 10 });
    expect(linkNode.style.transform).toContain("translate3d(100px, 100px, 0)");
    expect(onContentChange).not.toHaveBeenCalled();
  });

  it("cancels or drops stale card drag immediately on pointerMove when mouse buttons are released (e.g. missed pointerUp in Electron webview) or dropped on a connector port", async () => {
    const canvasContent = JSON.stringify({
      nodes: [
        {
          id: "link-2",
          type: "link",
          x: 80,
          y: 80,
          width: 300,
          height: 200,
          url: "https://example.com",
          title: "Web Card",
        },
        {
          id: "card-target",
          type: "text",
          x: 450,
          y: 120,
          width: 220,
          height: 90,
          text: "Target Card",
        },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(canvasContent, "canvas-sticky-safeguard"));
    const linkNode = container.querySelector('[data-canvas-node-id="link-2"]') as HTMLElement;
    const targetNode = container.querySelector('[data-canvas-node-id="card-target"]') as HTMLElement;
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;

    // 1. Simulate mouse down with buttons: 1 followed by missed pointerUp, then pointerMove with buttons: 0
    const linkIframe = linkNode.querySelector("iframe") as HTMLIFrameElement;
    fireEvent.pointerDown(linkNode, { button: 0, buttons: 1, pointerType: "mouse", clientX: 140, clientY: 140, pointerId: 11 });
    expect(linkIframe.className).toContain("pointer-events-none");
    fireEvent.pointerMove(viewport, { pointerType: "mouse", buttons: 0, clientX: 320, clientY: 280, pointerId: 11 });
    fireEvent.pointerMove(viewport, { pointerType: "mouse", buttons: 0, clientX: 380, clientY: 320, pointerId: 11 });

    // Card must remain at its original position, release interaction cleanly, and not stick to cursor
    expect(linkNode.style.transform).toContain("translate3d(80px, 80px, 0)");
    expect(linkIframe.className).not.toContain("pointer-events-none");
    expect(onContentChange).not.toHaveBeenCalled();

    // 2. Drag target card and release directly over its connector port hitbox -> must cleanly drop & commit without getting stuck
    const portBtn = linkNode.querySelector('button[aria-label*="right"]') as HTMLElement;
    expect(portBtn).not.toBeNull();

    fireEvent.pointerDown(targetNode, { button: 0, buttons: 1, pointerType: "mouse", clientX: 480, clientY: 150, pointerId: 12 });
    fireEvent.pointerMove(viewport, { pointerType: "mouse", buttons: 1, clientX: 540, clientY: 200, pointerId: 12 });
    fireEvent.pointerUp(portBtn, { button: 0, buttons: 0, pointerType: "mouse", clientX: 540, clientY: 200, pointerId: 12 });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalled();
    });
    const afterDrop = JSON.parse(onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1]);
    const movedTarget = afterDrop.nodes.find((n: { id: string }) => n.id === "card-target");
    expect(movedTarget.x).toBeGreaterThan(450);

    // Further hover motion without holding mouse button must NOT move the dropped card
    fireEvent.pointerMove(viewport, { pointerType: "mouse", buttons: 0, clientX: 700, clientY: 400, pointerId: 12 });
    const afterHover = container.querySelector('[data-canvas-node-id="card-target"]') as HTMLElement;
    expect(afterHover.style.transform).toContain(`translate3d(${movedTarget.x}px, ${movedTarget.y}px, 0)`);
  });

  it("exposes theme hooks on search box, card actions, connector ports, and active toolbar buttons", async () => {
    const doc = JSON.stringify({
      nodes: [
        {
          id: "link-card",
          type: "link",
          x: 60,
          y: 60,
          width: 300,
          height: 220,
          url: "https://example.com",
          title: "Example Site",
        },
        {
          id: "text-card",
          type: "text",
          x: 420,
          y: 60,
          width: 240,
          height: 140,
          text: "Findable note text",
        },
      ],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(doc, "canvas-theme-hooks"));

    expect(container.querySelector('[data-canvas-view="true"]')).not.toBeNull();
    expect(container.querySelector('[data-canvas-card-actions="true"]')).not.toBeNull();

    const port = container.querySelector('[data-canvas-connector-port="true"]');
    expect(port?.className).toContain("bg-background");
    expect(port?.className).not.toContain("bg-card");

    const selectTool = container.querySelector('[data-canvas-toolbar="true"] button[aria-pressed="true"]');
    expect(selectTool?.getAttribute("data-active")).toBe("true");

    const searchToggle = screen.getByRole("button", { name: "Search" });
    fireEvent.click(searchToggle);

    const searchBox = await waitFor(() => {
      const el = document.querySelector('[data-search-box="true"]');
      expect(el).not.toBeNull();
      return el!;
    });
    const searchInput = searchBox.querySelector("input") as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "Findable" } });

    expect(await screen.findByRole("button", { name: /clear search/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /previous match/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next match/i })).toBeInTheDocument();
  });

  it("aligns Pen, Highlighter, and Eraser tools with PDF Editor (independent settings, presets, eraser size)", async () => {
    const { onContentChange } = renderCanvas(makeCanvasNote("", "canvas-pdf-parity"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    // 1. Pen tool uses PDF-aligned defaults (#000000, 3px) and 16 stroke presets + custom hex input
    fireEvent.click(screen.getByRole("button", { name: /^Pen$|^ปากกา$/ }));
    const penOptionsBtn = screen.getByRole("button", { name: /Stroke Color & Width|สีและความหนาเส้น/ });
    fireEvent.click(penOptionsBtn);

    const penBlueSwatch = await screen.findByRole("button", { name: "#3b82f6" });
    fireEvent.click(penBlueSwatch);
    fireEvent.click(penOptionsBtn); // close popover

    // Draw a pen stroke
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 200, clientY: 200, pointerId: 21 });
    fireEvent.pointerMove(viewport, { button: 0, buttons: 1, clientX: 260, clientY: 220, pointerId: 21 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 260, clientY: 220, pointerId: 21 });

    // 2. Switch to Highlighter: maintains independent yellow #facc15 & 16px width (not clobbered by Pen)
    fireEvent.click(screen.getByRole("button", { name: /^Highlighter$|^ปากกาไฮไลต์$/ }));
    const hlOptionsBtn = screen.getByRole("button", { name: /Highlight Color & Size|สีและความหนาไฮไลต์/ });
    fireEvent.click(hlOptionsBtn);
    expect(await screen.findByText("16px")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "#4ade80" })).toBeInTheDocument();
    fireEvent.click(hlOptionsBtn);

    // Draw a highlighter stroke
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 300, clientY: 300, pointerId: 22 });
    fireEvent.pointerMove(viewport, { button: 0, buttons: 1, clientX: 360, clientY: 310, pointerId: 22 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 360, clientY: 310, pointerId: 22 });

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.luno?.strokes).toHaveLength(2);
      expect(latest.luno.strokes[0]).toMatchObject({ tool: "pen", color: "#3b82f6", width: 3 });
      expect(latest.luno.strokes[1]).toMatchObject({ tool: "highlighter", color: "#facc15", width: 16 });
    });

    // 3. Switch to Eraser: shows PDF-aligned Eraser Size control (default 20px) and erases stroke on click
    fireEvent.click(screen.getByRole("button", { name: /^Eraser$|^ยางลบ$/ }));
    const eraserSizeBtn = screen.getByRole("button", { name: /Eraser Size|ขนาดยางลบ/ });
    expect(eraserSizeBtn).toHaveTextContent("20");
    fireEvent.click(eraserSizeBtn);
    expect(await screen.findByText("20px")).toBeInTheDocument();
  });

  it("allows selecting, recoloring, and deleting freehand strokes with Select tool and supports Thai tool shortcuts", async () => {
    const strokeBoard = JSON.stringify({
      nodes: [],
      edges: [],
      luno: {
        version: 1,
        strokes: [
          {
            id: "stroke-1",
            tool: "pen",
            color: "#000000",
            width: 4,
            points: [
              { x: 0, y: 0 },
              { x: 100, y: 0 },
            ],
          },
        ],
      },
    });

    const { onContentChange } = renderCanvas(makeCanvasNote(strokeBoard, "canvas-stroke-select"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;

    // Thai keyboard layout tool shortcuts (ย -> pen, ท -> highlighter, ำ -> eraser, อ -> select)
    fireEvent.keyDown(viewport, { key: "ย", code: "" });
    expect(screen.getByRole("button", { name: /^Pen$|^ปากกา$/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(viewport, { key: "ท", code: "" });
    expect(screen.getByRole("button", { name: /^Highlighter$|^ปากกาไฮไลต์$/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(viewport, { key: "ำ", code: "" });
    expect(screen.getByRole("button", { name: /^Eraser$|^ยางลบ$/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(viewport, { key: "อ", code: "" });
    expect(screen.getByRole("button", { name: /^Select$|^เลือก$/ })).toHaveAttribute("aria-pressed", "true");

    // Click center of fitted viewport where stroke-1 sits (center of 1000x700 viewport = 500, 350)
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 500, clientY: 350, pointerId: 30 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 500, clientY: 350, pointerId: 30 });

    // Contextual stroke options & Delete button become active for the selected pen stroke
    const strokeOptionsBtn = await screen.findByRole("button", { name: /Stroke Color & Width|สีและความหนาเส้น/ });
    fireEvent.click(strokeOptionsBtn);
    fireEvent.click(await screen.findByRole("button", { name: "#f43f5e" }));

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.luno.strokes[0].color).toBe("#f43f5e");
    });

    // Delete selected stroke via toolbar Delete button
    const deleteBtn = screen.getByRole("button", { name: /Delete Selection|ลบสิ่งที่เลือก/ });
    expect(deleteBtn).not.toBeDisabled();
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.luno?.strokes ?? []).toHaveLength(0);
    });
  });

  it("shows PDF-aligned Font Size control for Text tool and selected text cards", async () => {
    const textBoard = JSON.stringify({
      nodes: [
        { id: "txt-1", type: "text", x: 100, y: 100, width: 260, height: 120, text: "Editable Card" },
      ],
      edges: [],
    });

    const { onContentChange } = renderCanvas(makeCanvasNote(textBoard, "canvas-font-size"));

    // Select the text card
    const card = screen.getByText("Editable Card").closest("[data-canvas-node-id]") as HTMLElement;
    fireEvent.pointerDown(card, { button: 0, clientX: 120, clientY: 120 });

    const fontSizeTrigger = await screen.findByRole("button", { name: /Font Size|ขนาดตัวอักษร/ });
    expect(fontSizeTrigger).toBeInTheDocument();

    // Open Font Size dropdown via pointerDown (Radix DropdownMenu trigger)
    fireEvent.pointerDown(fontSizeTrigger, { button: 0, ctrlKey: false });
    const size24 = await screen.findByText("24px");
    fireEvent.click(size24);

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.nodes[0].fontScale).toBeCloseTo(24 / 15, 2);
    });
  });

  it("does not revert deleted or inserted nodes when container resizes before debounced note.content updates", async () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const OriginalResizeObserver = globalThis.ResizeObserver;
    let currentWidth = 900;
    let currentHeight = 650;
    const clientWidthSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => currentWidth);
    const clientHeightSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => currentHeight);

    globalThis.ResizeObserver = class MockResizeObserver {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        resizeCallbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;

    try {
      const initialBoard = JSON.stringify({
        nodes: [
          { id: "n-keep", type: "text", x: 100, y: 100, width: 220, height: 120, text: "Keep Me" },
          { id: "n-gone", type: "text", x: 420, y: 100, width: 220, height: 120, text: "Delete Without Ghost" },
        ],
        edges: [],
      });

      const { onContentChange } = renderCanvas(makeCanvasNote(initialBoard, "canvas-resize-no-revert"));

      // Select and delete the second node while parent note.content is still stale (debounced)
      const targetCard = screen.getByText("Delete Without Ghost").closest("[data-canvas-node-id]") as HTMLElement;
      fireEvent.pointerDown(targetCard, { button: 0, clientX: 460, clientY: 140 });
      fireEvent.pointerUp(targetCard, { button: 0, clientX: 460, clientY: 140 });

      const deleteBtn = screen.getByRole("button", { name: /Delete Selection|ลบสิ่งที่เลือก/ });
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(screen.queryByText("Delete Without Ghost")).not.toBeInTheDocument();
        expect(onContentChange).toHaveBeenCalled();
      });

      // Trigger a container resize while note.content prop still contains initialBoard
      currentWidth = 1040;
      currentHeight = 720;
      act(() => {
        for (const cb of resizeCallbacks) {
          cb([], {} as ResizeObserver);
        }
      });

      // The deleted node must NOT reappear during the debounce window
      expect(screen.queryByText("Delete Without Ghost")).not.toBeInTheDocument();
      expect(screen.getByText("Keep Me")).toBeInTheDocument();
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
      clientWidthSpy.mockRestore();
      clientHeightSpy.mockRestore();
    }
  });

  it("ignores stale delayed note.content echoes and CRLF normalization while still applying genuine external restores", async () => {
    const initialBoard = JSON.stringify({
      nodes: [
        { id: "n-1", type: "text", x: 100, y: 100, width: 220, height: 120, text: "Card One" },
      ],
      edges: [],
    });

    const onContentChange = vi.fn();
    const onRequestSave = vi.fn();
    const noteId = "canvas-stale-echo";
    const renderWithContent = (content: string) => (
      <AppSettingsProvider>
        <TooltipProvider delayDuration={0}>
          <div className="h-[720px] w-[1080px] relative">
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <CanvasEditorView
              note={makeCanvasNote(content, noteId)}
              notes={[makeCanvasNote(content, noteId)]}
              paneId="main"
              isVisible={true}
              readOnly={false}
              saveStatus="saved"
              lastEditedTime={Date.now()}
              onContentChange={onContentChange}
              onRequestSave={onRequestSave}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const view = render(renderWithContent(initialBoard));

    // Edit 1: Insert a new text card (emits payload1)
    const addCardBtn = screen.getByRole("button", { name: /Add Text Card|เพิ่มการ์ดข้อความ/ });
    fireEvent.click(addCardBtn);
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 320, clientY: 240, pointerId: 1 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 320, clientY: 240, pointerId: 1 });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalledTimes(1);
    });
    const payload1 = onContentChange.mock.calls[0]?.[1] as string;
    expect(JSON.parse(payload1).nodes).toHaveLength(2);

    // Exit inline editing of the newly added card and delete Card One -> Edit 2 (emits payload2)
    fireEvent.keyDown(document.activeElement || window, { key: "Escape" });
    const cardOne = screen.getByText("Card One").closest("[data-canvas-node-id]") as HTMLElement;
    fireEvent.pointerDown(cardOne, { button: 0, clientX: 120, clientY: 120 });
    fireEvent.pointerUp(cardOne, { button: 0, clientX: 120, clientY: 120 });
    fireEvent.click(screen.getByRole("button", { name: /Delete Selection|ลบสิ่งที่เลือก/ }));

    await waitFor(() => {
      expect(screen.queryByText("Card One")).not.toBeInTheDocument();
      expect(onContentChange.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
    const payload2 = onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string;
    expect(JSON.parse(payload2).nodes).toHaveLength(1);

    // Delayed stale echo of Edit 1 arrives via note.content prop — must NOT resurrect Card One
    view.rerender(renderWithContent(payload1));
    expect(screen.queryByText("Card One")).not.toBeInTheDocument();

    // Latest Edit 2 arrives with Windows CRLF line endings — must preserve Undo history without resetting
    const payload2Crlf = payload2.replace(/\n/g, "\r\n");
    view.rerender(renderWithContent(payload2Crlf));
    expect(screen.queryByText("Card One")).not.toBeInTheDocument();
    const undoBtn = screen.getByRole("button", { name: /Undo|เลิกทำ/ });
    expect(undoBtn).not.toBeDisabled();

    // Genuine external update (e.g. Version History restore) after edits settled MUST still apply
    const restoredBoard = JSON.stringify({
      nodes: [
        { id: "n-restored", type: "text", x: 50, y: 50, width: 220, height: 120, text: "Restored Snapshot" },
      ],
      edges: [],
    });
    view.rerender(renderWithContent(restoredBoard));
    expect(screen.getByText("Restored Snapshot")).toBeInTheDocument();
  });

  it("uses drag-to-draw workflow with border/fill controls on Insert Shape, removes PDF Shapes dropdown, and renders actual shapes in Mini Map", async () => {
    localStorage.setItem("luno-canvas-minimap-open", "true");
    const { container, onContentChange } = renderCanvas(makeCanvasNote("", "canvas-insert-shape-drag"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    // PDF Editor's separate Shapes ("รูปร่าง") dropdown must NOT be present in Canvas toolbar
    expect(screen.queryByRole("button", { name: /^Shapes$|^รูปร่าง$/ })).toBeNull();

    // 1. Open Insert Shape ("แทรกรูปทรง"), choose Diamond, configure Fill Color & drag-to-draw
    const insertShapeBtn = screen.getByRole("button", { name: /Insert Shape|แทรกรูปทรง/ });
    fireEvent.click(insertShapeBtn);
    fireEvent.click(await screen.findByRole("button", { name: /Diamond|สี่เหลี่ยมขนมเปียกปูน/ }));
    expect(insertShapeBtn).toHaveAttribute("data-active", "true");

    const fillBtn = await screen.findByRole("button", { name: /Shape Fill Color|สีภายในรูปร่าง/ });
    fireEvent.click(fillBtn);
    fireEvent.click(await screen.findByRole("button", { name: "#3b82f6" }));
    fireEvent.click(fillBtn); // close popover

    fireEvent.pointerDown(viewport, { button: 0, buttons: 1, clientX: 200, clientY: 200, pointerId: 40 });
    fireEvent.pointerMove(viewport, { button: 0, buttons: 1, clientX: 380, clientY: 320, pointerId: 40 });
    fireEvent.pointerUp(viewport, { button: 0, buttons: 0, clientX: 380, clientY: 320, pointerId: 40 });

    await waitFor(() => {
      const doc = JSON.parse(onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string);
      expect(doc.nodes).toHaveLength(1);
      expect(doc.nodes[0]).toMatchObject({
        type: "text",
        shape: "diamond",
        width: 180,
        height: 120,
        fillColor: "#3b82f6",
      });
    });

    // 2. Verify Mini Map renders the diamond as a vector <path> (not a plain <rect>)
    const minimapSvg = container.querySelector('[data-canvas-minimap-svg="true"]');
    expect(minimapSvg).not.toBeNull();
    const minimapDiamondGroup = minimapSvg?.querySelector('g[data-minimap-node-shape="diamond"]');
    expect(minimapDiamondGroup).not.toBeNull();
    expect(minimapDiamondGroup?.querySelector("path")?.getAttribute("d")).toContain("Z");
    expect(minimapDiamondGroup?.querySelector("path")?.getAttribute("fill")).toMatch(
      /rgb\(59,\s*130,\s*246\)|#3b82f6/i
    );

    // 3. Nudge the selected shape node with Shift+ArrowRight (+10px)
    const beforeDoc = JSON.parse(onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string);
    const xBefore = beforeDoc.nodes[0].x;
    fireEvent.keyDown(viewport, { key: "ArrowRight", code: "ArrowRight", shiftKey: true });

    await waitFor(() => {
      const afterDoc = JSON.parse(onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string);
      expect(afterDoc.nodes[0].x).toBe(xBefore + 10);
    });
  });

  it("renders vector paths, cylinder details, and pill radii accurately in CanvasMinimap", () => {
    localStorage.setItem("luno-canvas-minimap-open", "true");
    const shapeBoard = JSON.stringify({
      nodes: [
        { id: "n-circle", type: "text", shape: "circle", x: 0, y: 0, width: 150, height: 150, text: "O" },
        { id: "n-cyl", type: "text", shape: "cylinder", x: 220, y: 0, width: 180, height: 128, text: "DB" },
        { id: "n-pill", type: "text", shape: "pill", x: 460, y: 0, width: 200, height: 68, text: "Start" },
        { id: "n-card", type: "text", x: 0, y: 220, width: 220, height: 100, text: "Card" },
      ],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(shapeBoard, "canvas-minimap-shapes"));
    const minimapSvg = container.querySelector('[data-canvas-minimap-svg="true"]');
    expect(minimapSvg).not.toBeNull();

    expect(minimapSvg?.querySelectorAll('g[data-minimap-node-shape="circle"] path').length).toBe(1);
    expect(minimapSvg?.querySelectorAll('g[data-minimap-node-shape="cylinder"] path').length).toBe(2);

    const pillRect = minimapSvg?.querySelector('rect[data-minimap-node-shape="pill"]');
    expect(pillRect).not.toBeNull();
    const pillH = Number(pillRect?.getAttribute("height") || 0);
    const pillRx = Number(pillRect?.getAttribute("rx") || 0);
    expect(pillRx).toBeCloseTo(pillH / 2, 1);

    const cardRect = minimapSvg?.querySelector('rect[data-minimap-node-shape="card"]');
    expect(cardRect?.getAttribute("rx")).toBe("2");
  });

  it("shows a distinct sticky note placement cursor when the Sticky Note tool is active", () => {
    renderCanvas(makeCanvasNote("", "canvas-sticky-cursor"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Sticky Note|โน้ตแปะ/ }));
    expect(viewport.className).toContain("cursor-crosshair");
    expect(viewport.style.cursor).toContain("data:image/svg+xml");
    expect(viewport.style.cursor).toContain("crosshair");
  });

  it("shows a distinct group placement cursor when the Group tool is active", () => {
    renderCanvas(makeCanvasNote("", "canvas-group-cursor"));
    const viewport = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Add Group|เพิ่มกลุ่ม/ }));
    expect(viewport.className).toContain("cursor-crosshair");
    expect(viewport.style.cursor).toContain("data:image/svg+xml");
    expect(viewport.style.cursor).toContain("crosshair");
  });

  it("defaults text and shape cards to Center Middle alignment and lets user change horizontal & vertical alignment", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "txt-align", type: "text", x: 100, y: 100, width: 240, height: 140, text: "Align Me" },
        { id: "shp-align", type: "text", shape: "diamond", x: 400, y: 100, width: 200, height: 140, text: "Diamond" },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-text-align"));

    // Both text card and shape card default to center + middle
    const txtCard = container.querySelector('[data-canvas-node-id="txt-align"]') as HTMLElement;
    const shpCard = container.querySelector('[data-canvas-node-id="shp-align"]') as HTMLElement;
    expect(txtCard.querySelector('[data-canvas-text-align="center"][data-canvas-vertical-align="middle"]')).not.toBeNull();
    expect(shpCard.querySelector('[data-canvas-text-align="center"][data-canvas-vertical-align="middle"]')).not.toBeNull();

    // Select text card and open Text Align popover
    fireEvent.pointerDown(txtCard, { button: 0, clientX: 140, clientY: 140 });
    fireEvent.pointerUp(txtCard, { button: 0, clientX: 140, clientY: 140 });

    const alignTrigger = await screen.findByRole("button", { name: /Text Align|จัดตำแหน่งข้อความ/ });
    fireEvent.click(alignTrigger);

    // Change horizontal to Right and vertical to Bottom
    fireEvent.click(await screen.findByRole("button", { name: /Align Right|ชิดขวา/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Align Bottom|ชิดล่าง/ }));

    await waitFor(() => {
      expect(txtCard.querySelector('[data-canvas-text-align="right"][data-canvas-vertical-align="bottom"]')).not.toBeNull();
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.nodes[0]).toMatchObject({
        id: "txt-align",
        textAlign: "right",
        verticalAlign: "bottom",
      });
    });
  });

  it("shows Group Arrange popover when a group is selected and arranges children inside it", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "grp-1", type: "group", x: 0, y: 0, width: 460, height: 360, label: "My Group" },
        { id: "child-1", type: "text", x: 40, y: 40, width: 120, height: 60, text: "First" },
        { id: "child-2", type: "text", x: 260, y: 180, width: 120, height: 60, text: "Second" },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-group-arrange"));

    const groupEl = container.querySelector('[data-canvas-node-id="grp-1"]') as HTMLElement;
    fireEvent.pointerDown(groupEl, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(groupEl, { button: 0, clientX: 20, clientY: 20 });

    const groupArrangeTrigger = await screen.findByRole("button", {
      name: /Arrange items in group|จัดเรียงวัตถุในกลุ่ม/,
    });
    fireEvent.click(groupArrangeTrigger);

    // Click Arrange in a column
    fireEvent.click(await screen.findByRole("button", { name: /Arrange in a column|จัดเรียงเป็นคอลัมน์แนวตั้ง/ }));

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      const c1 = latest.nodes.find((n: { id: string }) => n.id === "child-1");
      const c2 = latest.nodes.find((n: { id: string }) => n.id === "child-2");
      expect(c1.x).toBe(c2.x);
      expect(c2.y).toBe(c1.y + c1.height + 20);
    });
  });

  it("applies custom text color and font family directly onto Canvas card ProseMirror content", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "styled-1", type: "text", x: 100, y: 100, width: 260, height: 120, text: "Styled Text" },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-color-font"));
    const card = container.querySelector('[data-canvas-node-id="styled-1"]') as HTMLElement;
    fireEvent.pointerDown(card, { button: 0, clientX: 140, clientY: 140 });
    fireEvent.pointerUp(card, { button: 0, clientX: 140, clientY: 140 });

    // 1. Change Text Color -> #f43f5e
    const textColorTrigger = await screen.findByRole("button", { name: /Text Color|สีตัวอักษร/ });
    fireEvent.click(textColorTrigger);
    fireEvent.click(await screen.findByRole("button", { name: "#f43f5e" }));
    fireEvent.click(textColorTrigger);

    // 2. Change Font Family -> Prompt
    const fontFamilyTrigger = await screen.findByRole("button", { name: /Font Family|แบบอักษร/ });
    fireEvent.pointerDown(fontFamilyTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByText(/Prompt/));

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.nodes[0]).toMatchObject({
        id: "styled-1",
        textColor: "#f43f5e",
        fontFamily: "prompt",
      });
      const proseMirror = card.querySelector(".ProseMirror") as HTMLElement | null;
      expect(proseMirror).not.toBeNull();
      expect(proseMirror?.style.color).toMatch(/rgb\(244,\s*63,\s*94\)|#f43f5e/i);
      expect(proseMirror?.style.fontFamily).toContain("Prompt");
    });
  });

  it("renders icons in the Edge Style dropdown and edits connection labels inline on the edge", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "n1", type: "text", x: 60, y: 120, width: 160, height: 80, text: "Start" },
        { id: "n2", type: "text", x: 380, y: 120, width: 160, height: 80, text: "End" },
      ],
      edges: [
        { id: "e1", fromNode: "n1", fromSide: "right", toNode: "n2", toSide: "left", label: "ผ่าน" },
      ],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-edge-inline"));

    // Select the edge by clicking its hit path
    const hitEdgePath = container.querySelector('svg path[stroke="transparent"]') as SVGPathElement;
    expect(hitEdgePath).not.toBeNull();
    fireEvent.pointerDown(hitEdgePath);

    // 1. Open Edge Style dropdown and verify leading SVG icons exist on all 3 options
    const edgeStyleTrigger = await screen.findByRole("button", { name: /Curved|เส้นโค้ง/ });
    expect(edgeStyleTrigger.querySelector("svg")).not.toBeNull();
    fireEvent.pointerDown(edgeStyleTrigger, { button: 0, ctrlKey: false });
    const orthogonalItem = await screen.findByText(/Orthogonal|เส้นหักมุม/);
    expect(orthogonalItem.closest('[role="menuitem"]')?.querySelector("svg")).not.toBeNull();
    fireEvent.click(orthogonalItem);

    // 2. Click Edit Edge Label button -> opens inline editor directly on the connection (no modal dialog)
    const editLabelBtn = screen.getByRole("button", { name: /Edit Connection Label|แก้ไขข้อความบนเส้นเชื่อม/ });
    fireEvent.click(editLabelBtn);

    const inlineEditorWrap = await waitFor(() => {
      const el = container.querySelector('[data-canvas-edge-label-editor="true"]');
      expect(el).not.toBeNull();
      return el!;
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    const inlineInput = inlineEditorWrap.querySelector("input") as HTMLInputElement;
    expect(inlineInput.value).toBe("ผ่าน");
    fireEvent.change(inlineInput, { target: { value: "อนุมัติแล้ว" } });
    fireEvent.keyDown(inlineInput, { key: "Enter" });

    await waitFor(() => {
      expect(container.querySelector('[data-canvas-edge-label-editor="true"]')).toBeNull();
      expect(screen.getByText("อนุมัติแล้ว")).toBeInTheDocument();
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.edges[0]).toMatchObject({
        id: "e1",
        style: "step",
        label: "อนุมัติแล้ว",
      });
    });
  });

  it("preserves Undo and Redo history when unmounting/switching away to another tab and returning", async () => {
    const noteId = "canvas-undo-persist";
    const view1 = renderCanvas(makeCanvasNote("", noteId));
    const viewport1 = document.querySelector('[data-canvas-viewport="true"]') as HTMLElement;

    // Add a text card so Undo stack has 1 entry
    fireEvent.click(screen.getByRole("button", { name: /Add Text Card|เพิ่มการ์ดข้อความ/ }));
    fireEvent.pointerDown(viewport1, { button: 0, buttons: 1, clientX: 300, clientY: 220, pointerId: 1 });
    fireEvent.pointerUp(viewport1, { button: 0, buttons: 0, clientX: 300, clientY: 220, pointerId: 1 });

    await waitFor(() => {
      expect(view1.onContentChange).toHaveBeenCalled();
    });
    const savedContent = view1.onContentChange.mock.calls[view1.onContentChange.mock.calls.length - 1]?.[1] as string;
    expect(JSON.parse(savedContent).nodes).toHaveLength(1);

    // Simulate switching away to another tab (unmount CanvasEditorView)
    view1.unmount();

    // Simulate switching back to the same Canvas tab with its saved content
    const view2 = renderCanvas(makeCanvasNote(savedContent, noteId));
    const undoBtn = screen.getByRole("button", { name: /Undo|เลิกทำ/ });
    expect(undoBtn).not.toBeDisabled();

    // Undo should remove the card and enable Redo
    fireEvent.click(undoBtn);
    await waitFor(() => {
      expect(view2.onContentChange).toHaveBeenCalled();
      const afterUndo = JSON.parse(
        view2.onContentChange.mock.calls[view2.onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(afterUndo.nodes).toHaveLength(0);
    });
    const redoBtn = screen.getByRole("button", { name: /Redo|ทำซ้ำ/ });
    expect(redoBtn).not.toBeDisabled();
  });

  it("allows toggling task checkboxes directly on non-editing Canvas cards", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "task-card-1",
          type: "text",
          x: 100,
          y: 100,
          width: 260,
          height: 160,
          textAlign: "left",
          verticalAlign: "top",
          text: "### Tasks\n- [x] Done item\n- [ ] Pending item",
        },
      ],
      edges: [],
    });

    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-checkbox-toggle"));

    const checkboxes = await waitFor(() => {
      const inputs = Array.from(
        container.querySelectorAll('[data-canvas-node-id="task-card-1"] input[type="checkbox"]')
      ) as HTMLInputElement[];
      expect(inputs).toHaveLength(2);
      return inputs;
    });

    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);

    // Click the unchecked checkbox without entering edit mode
    fireEvent.pointerDown(checkboxes[1], { button: 0, buttons: 1 });
    fireEvent.click(checkboxes[1]);

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalled();
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.nodes[0].text).toBe("### Tasks\n- [x] Done item\n- [x] Pending item");
    });

    // Card should remain in preview mode (no textarea edit mode opened)
    expect(container.querySelector('[data-canvas-node-id="task-card-1"] textarea')).toBeNull();
  });

  it("pans vertically on wheel scroll, horizontally on Shift+Wheel, 2D on trackpad scroll, and zooms on Ctrl/Meta+Wheel", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "wheel-card-1",
          type: "text",
          x: 100,
          y: 100,
          width: 240,
          height: 140,
          text: "Wheel pan test",
        },
      ],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(board, "canvas-wheel-pan-zoom"));
    const viewportEl = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const cardEl = container.querySelector('[data-canvas-node-id="wheel-card-1"]') as HTMLElement;
    const worldLayer = cardEl.parentElement?.parentElement as HTMLElement;

    const parseTransform = (transform: string) => {
      const match = transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*0(?:px)?\)\s*scale\(([-\d.]+)\)/);
      expect(match).not.toBeNull();
      return {
        x: Number(match![1]),
        y: Number(match![2]),
        zoom: Number(match![3]),
      };
    };

    await waitFor(() => {
      expect(worldLayer.style.transform).toContain("translate3d(");
    });
    const initial = parseTransform(worldLayer.style.transform);

    // 1. Plain vertical scroll pans up/down without changing zoom
    fireEvent.wheel(viewportEl, { deltaX: 0, deltaY: 120, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.x).toBeCloseTo(initial.x, 2);
      expect(next.y).toBeCloseTo(initial.y - 120, 2);
      expect(next.zoom).toBeCloseTo(initial.zoom, 4);
    });

    const afterVertical = parseTransform(worldLayer.style.transform);

    // 2. 2D trackpad scroll pans both X and Y without changing zoom
    fireEvent.wheel(viewportEl, { deltaX: 45, deltaY: -30, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.x).toBeCloseTo(afterVertical.x - 45, 2);
      expect(next.y).toBeCloseTo(afterVertical.y + 30, 2);
      expect(next.zoom).toBeCloseTo(afterVertical.zoom, 4);
    });

    const afterTrackpad = parseTransform(worldLayer.style.transform);

    // 3. Shift + Wheel pans horizontally (Windows deltaY and macOS pre-swapped deltaX)
    fireEvent.wheel(viewportEl, { deltaX: 0, deltaY: 100, shiftKey: true, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.x).toBeCloseTo(afterTrackpad.x - 100, 2);
      expect(next.y).toBeCloseTo(afterTrackpad.y, 2);
      expect(next.zoom).toBeCloseTo(afterTrackpad.zoom, 4);
    });

    const afterShiftWin = parseTransform(worldLayer.style.transform);
    fireEvent.wheel(viewportEl, { deltaX: -60, deltaY: 0, shiftKey: true, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.x).toBeCloseTo(afterShiftWin.x + 60, 2);
      expect(next.y).toBeCloseTo(afterShiftWin.y, 2);
      expect(next.zoom).toBeCloseTo(afterShiftWin.zoom, 4);
    });

    const beforeZoom = parseTransform(worldLayer.style.transform);

    // 4. Ctrl + Wheel zooms in
    fireEvent.wheel(viewportEl, { deltaY: -120, ctrlKey: true, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.zoom).toBeGreaterThan(beforeZoom.zoom);
    });

    const afterCtrlZoom = parseTransform(worldLayer.style.transform);

    // 5. Meta (Cmd) + Wheel zooms out
    fireEvent.wheel(viewportEl, { deltaY: 120, metaKey: true, clientX: 400, clientY: 300 });
    await waitFor(() => {
      const next = parseTransform(worldLayer.style.transform);
      expect(next.zoom).toBeLessThan(afterCtrlZoom.zoom);
    });
  });

  it("floats canvas toolbar over full-bleed transparent canvas viewport so grid and theme backgrounds blend seamlessly", () => {
    const { container } = renderCanvas(makeCanvasNote("", "canvas-floating-toolbar-blend"));

    const canvasView = container.querySelector('[data-canvas-view="true"]') as HTMLElement | null;
    const toolbarWrapper = container.querySelector('[data-canvas-toolbar-wrapper="true"]') as HTMLElement | null;
    const toolbarCapsule = container.querySelector('[data-canvas-toolbar="true"]') as HTMLElement | null;

    expect(canvasView).toBeInTheDocument();
    expect(canvasView?.className).toContain("bg-transparent");
    expect(canvasView?.className).not.toContain("bg-background");

    expect(toolbarWrapper).toBeInTheDocument();
    expect(toolbarWrapper?.className).toContain("absolute");
    expect(toolbarWrapper?.className).toContain("top-0");
    expect(toolbarWrapper?.className).toContain("pointer-events-none");
    expect(toolbarWrapper?.className).toContain("z-20");

    expect(toolbarCapsule).toBeInTheDocument();
    expect(toolbarCapsule?.className).toContain("pointer-events-auto");
  });

  it("supports stylus pen writing with touch-action:none, pressure sensitivity, coalesced samples, palm rejection, and hardware tail eraser", async () => {
    const { container, onContentChange } = renderCanvas(makeCanvasNote("", "canvas-stylus-pen"));
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    expect(viewport).toBeTruthy();

    // 1. Viewport disables native touch-scroll/gesture hijacking so stylus strokes never pointercancel
    expect(viewport.className).toContain("touch-none");
    expect(viewport.className).toContain("select-none");
    expect(viewport.style.touchAction).toBe("none");

    // 2. Switch to Pen tool and draw with real stylus pointerType="pen" + varying pressure + coalesced samples
    fireEvent.click(screen.getByRole("button", { name: /^Pen$|^ปากกา$/ }));

    fireEvent.pointerDown(viewport, {
      pointerId: 50,
      pointerType: "pen",
      isPrimary: true,
      button: 0,
      buttons: 1,
      pressure: 0.2,
      clientX: 200,
      clientY: 200,
    });

    // Stray palm landing on the touchscreen mid-stroke MUST be ignored and must NOT corrupt or end the pen stroke
    fireEvent.pointerDown(viewport, {
      pointerId: 51,
      pointerType: "touch",
      isPrimary: false,
      button: 0,
      buttons: 1,
      width: 48,
      height: 48,
      clientX: 700,
      clientY: 500,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 51,
      pointerType: "touch",
      isPrimary: false,
      buttons: 1,
      clientX: 740,
      clientY: 520,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 51,
      pointerType: "touch",
      isPrimary: false,
      buttons: 0,
      clientX: 740,
      clientY: 520,
    });

    // High-frequency coalesced pen samples with rising pressure
    const c1 = new PointerEvent("pointermove", {
      pointerId: 50,
      pointerType: "pen",
      buttons: 1,
      pressure: 0.55,
      clientX: 230,
      clientY: 205,
    });
    const c2 = new PointerEvent("pointermove", {
      pointerId: 50,
      pointerType: "pen",
      buttons: 1,
      pressure: 0.92,
      clientX: 260,
      clientY: 210,
    });
    const moveEv = new PointerEvent("pointermove", {
      bubbles: true,
      cancelable: true,
      pointerId: 50,
      pointerType: "pen",
      buttons: 1,
      pressure: 0.92,
      clientX: 260,
      clientY: 210,
    });
    Object.defineProperty(moveEv, "getCoalescedEvents", { value: () => [c1, c2] });
    fireEvent(viewport, moveEv);

    fireEvent.pointerUp(viewport, {
      pointerId: 50,
      pointerType: "pen",
      isPrimary: true,
      button: 0,
      buttons: 0,
      pressure: 0,
      clientX: 260,
      clientY: 210,
    });

    await waitFor(() => {
      expect(onContentChange).toHaveBeenCalled();
    });
    const afterPenDoc = JSON.parse(
      onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
    );
    expect(afterPenDoc.luno.strokes).toHaveLength(1);
    const penStroke = afterPenDoc.luno.strokes[0];
    expect(penStroke.tool).toBe("pen");
    // Coalesced samples captured (start + c1 + c2 = 3 points) and ZERO points from rejected palm at x=700
    expect(penStroke.points).toHaveLength(3);
    expect(penStroke.points[0].p).toBeCloseTo(0.2, 2);
    expect(penStroke.points[2].p).toBeGreaterThan(0.7);
    expect(penStroke.points.every((pt: { x: number }) => pt.x < 400)).toBe(true);

    // 3. Stray touch right after pen lift (palm grace window) must NOT create a stray dot/stroke
    const callsBeforePalm = onContentChange.mock.calls.length;
    fireEvent.pointerDown(viewport, {
      pointerId: 52,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: 400,
      clientY: 400,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 52,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 0,
      clientX: 400,
      clientY: 400,
    });
    expect(onContentChange.mock.calls.length).toBe(callsBeforePalm);

    // 4. Hardware stylus tail eraser (button=5 / buttons=32) erases stroke directly while still in Pen tool
    fireEvent.pointerDown(viewport, {
      pointerId: 53,
      pointerType: "pen",
      isPrimary: true,
      button: 5,
      buttons: 32,
      clientX: 195,
      clientY: 200,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 53,
      pointerType: "pen",
      isPrimary: true,
      buttons: 32,
      clientX: 265,
      clientY: 210,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 53,
      pointerType: "pen",
      isPrimary: true,
      button: 5,
      buttons: 0,
      clientX: 265,
      clientY: 210,
    });

    await waitFor(() => {
      const latest = JSON.parse(
        onContentChange.mock.calls[onContentChange.mock.calls.length - 1]?.[1] as string
      );
      expect(latest.luno?.strokes ?? []).toHaveLength(0);
    });
  });

  it("supports 2-finger pinch-zoom on touchscreen and discards accidental 1-finger touch ink before pinch", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "pinch-card", type: "text", x: 100, y: 100, width: 220, height: 120, text: "Pinch target" },
      ],
      edges: [],
    });
    const { container, onContentChange } = renderCanvas(makeCanvasNote(board, "canvas-pinch-zoom"));
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const cardEl = container.querySelector('[data-canvas-node-id="pinch-card"]') as HTMLElement;
    const worldLayer = cardEl.parentElement?.parentElement as HTMLElement;

    const getZoom = () => {
      const m = worldLayer.style.transform.match(/scale\(([-\d.]+)\)/);
      return m ? Number(m[1]) : 1;
    };

    const initialZoom = getZoom();
    fireEvent.click(screen.getByRole("button", { name: /^Pen$|^ปากกา$/ }));

    // 1st finger touches down, then 2nd finger lands -> transitions to pinch and discards accidental touch dot
    fireEvent.pointerDown(viewport, {
      pointerId: 70,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: 300,
      clientY: 300,
    });
    fireEvent.pointerDown(viewport, {
      pointerId: 71,
      pointerType: "touch",
      isPrimary: false,
      button: 0,
      buttons: 1,
      clientX: 400,
      clientY: 300,
    });
    // Spread fingers from 100px apart to 200px apart
    fireEvent.pointerMove(viewport, {
      pointerId: 70,
      pointerType: "touch",
      buttons: 1,
      clientX: 250,
      clientY: 300,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 71,
      pointerType: "touch",
      buttons: 1,
      clientX: 450,
      clientY: 300,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 70,
      pointerType: "touch",
      buttons: 0,
      clientX: 250,
      clientY: 300,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 71,
      pointerType: "touch",
      buttons: 0,
      clientX: 450,
      clientY: 300,
    });

    await waitFor(() => {
      expect(getZoom()).toBeGreaterThan(initialZoom);
    });
    // Zero accidental strokes committed from the 1st finger touch before the 2nd finger landed
    expect(onContentChange).not.toHaveBeenCalled();
  });

  it("changes cursor to grabbing while panning with the middle mouse button and restores it on release", async () => {
    const board = JSON.stringify({
      nodes: [
        { id: "mid-1", type: "text", x: 80, y: 80, width: 200, height: 120, text: "Card A" },
        { id: "mid-2", type: "text", x: 380, y: 80, width: 200, height: 120, text: "Card B" },
      ],
      edges: [
        { id: "edge-mid", fromNode: "mid-1", fromSide: "right", toNode: "mid-2", toSide: "left" },
      ],
    });
    const { container } = renderCanvas(makeCanvasNote(board, "canvas-middle-pan-cursor"));
    const viewport = container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
    const cardEl = container.querySelector('[data-canvas-node-id="mid-1"]') as HTMLElement;
    const cardsWrapper = cardEl.parentElement as HTMLElement;
    const worldLayer = cardsWrapper.parentElement as HTMLElement;

    expect(viewport.className).toContain("cursor-default");
    expect(viewport.className).not.toContain("cursor-grabbing");
    expect(document.body.style.cursor).toBe("");

    // Suppress native middle-click autoscroll on mousedown
    const middleMouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 1 });
    viewport.dispatchEvent(middleMouseDown);
    expect(middleMouseDown.defaultPrevented).toBe(true);

    // 1. Middle mouse drag in Select tool activates grabbing cursor and pans viewport
    const beforePanTransform = worldLayer.style.transform;
    fireEvent.pointerDown(viewport, {
      pointerId: 80,
      pointerType: "mouse",
      button: 1,
      buttons: 4,
      clientX: 200,
      clientY: 200,
    });

    expect(viewport.className).toContain("cursor-grabbing");
    expect(viewport.style.cursor).toBe("grabbing");
    expect(document.body.style.cursor).toBe("grabbing");
    expect(cardsWrapper.className).toContain("pointer-events-none");

    fireEvent.pointerMove(viewport, {
      pointerId: 80,
      pointerType: "mouse",
      buttons: 4,
      clientX: 310,
      clientY: 260,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 80,
      pointerType: "mouse",
      button: 1,
      buttons: 0,
      clientX: 310,
      clientY: 260,
    });

    await waitFor(() => {
      expect(worldLayer.style.transform).not.toBe(beforePanTransform);
    });
    expect(viewport.className).toContain("cursor-default");
    expect(viewport.className).not.toContain("cursor-grabbing");
    expect(viewport.style.cursor).toBe("");
    expect(document.body.style.cursor).toBe("");

    // 2. Middle mouse drag temporarily overrides custom SVG tool cursors (e.g. Sticky Note) and restores them
    fireEvent.click(screen.getByRole("button", { name: /Sticky Note|โน้ตแปะ/ }));
    expect(viewport.style.cursor).toContain("data:image/svg+xml");

    fireEvent.pointerDown(viewport, {
      pointerId: 81,
      pointerType: "mouse",
      button: 1,
      buttons: 4,
      clientX: 240,
      clientY: 240,
    });
    expect(viewport.className).toContain("cursor-grabbing");
    expect(viewport.style.cursor).toBe("grabbing");
    expect(document.body.style.cursor).toBe("grabbing");

    fireEvent.pointerUp(viewport, {
      pointerId: 81,
      pointerType: "mouse",
      button: 1,
      buttons: 0,
      clientX: 240,
      clientY: 240,
    });
    expect(viewport.className).toContain("cursor-crosshair");
    expect(viewport.style.cursor).toContain("data:image/svg+xml");
    expect(document.body.style.cursor).toBe("");
  });

  it("unmounts the docked sticker panel cleanly when closed and hides the Color control when selecting a sticker", async () => {
    const board = JSON.stringify({
      nodes: [
        {
          id: "sticker-1",
          type: "file",
          x: 100,
          y: 100,
          width: 128,
          height: 128,
          file: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
          subpath: "#sticker",
        },
        {
          id: "card-1",
          type: "text",
          x: 320,
          y: 100,
          width: 220,
          height: 120,
          text: "Regular Card",
        },
      ],
      edges: [],
    });

    const { container } = renderCanvas(makeCanvasNote(board, "canvas-sticker-panel-and-color"));

    // 1. Open Sticker panel via toolbar button -> docked sibling inside [data-canvas-view] (not overlaying canvas)
    const stickerBtn = screen.getByRole("button", { name: /Insert Sticker|แทรกสติกเกอร์/i });
    fireEvent.click(stickerBtn);

    const panel = await waitFor(() => {
      const el = container.querySelector('[data-sticker-panel="true"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    expect(panel.className).not.toContain("absolute");
    expect(panel.className).not.toContain("fixed");

    // 2. Close Sticker panel -> panel must unmount completely (no invisible 268px right gap left behind)
    const closeBtn = panel.querySelector('button[aria-label="Close"], button[aria-label="ปิด"]') as HTMLElement;
    expect(closeBtn).not.toBeNull();
    fireEvent.click(closeBtn);

    await waitFor(
      () => {
        expect(container.querySelector('[data-sticker-panel="true"]')).toBeNull();
      },
      { timeout: 1500 }
    );

    // 3. Selecting a sticker must NOT display the Color button in CanvasToolbar
    const stickerEl = container.querySelector('[data-canvas-node-id="sticker-1"]') as HTMLElement;
    expect(stickerEl).not.toBeNull();
    fireEvent.pointerDown(stickerEl, { button: 0, clientX: 160, clientY: 160 });
    fireEvent.pointerUp(stickerEl, { button: 0, clientX: 160, clientY: 160 });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Delete Selection|ลบสิ่งที่เลือก/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /^Color$|^สี$/i })).toBeNull();

    // 4. Selecting a regular card still displays the Color button
    const cardEl = container.querySelector('[data-canvas-node-id="card-1"]') as HTMLElement;
    fireEvent.pointerDown(cardEl, { button: 0, clientX: 380, clientY: 150 });
    fireEvent.pointerUp(cardEl, { button: 0, clientX: 380, clientY: 150 });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Color$|^สี$/i })).toBeInTheDocument();
    });
  });

  it("always re-fits Canvas when opening and closing the Sticker panel even after dropping a sticker", async () => {
    let mockWidth = 1080;
    const clientWidthSpy = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockImplementation(() => mockWidth);
    const clientHeightSpy = vi
      .spyOn(HTMLElement.prototype, "clientHeight", "get")
      .mockReturnValue(600);

    try {
      const wideBoard = JSON.stringify({
        nodes: [
          { id: "n1", type: "text", x: 0, y: 0, width: 240, height: 120, text: "Left Card" },
          { id: "n2", type: "text", x: 1360, y: 0, width: 240, height: 120, text: "Right Card" },
        ],
        edges: [],
      });
      const note = makeCanvasNote(wideBoard, "canvas-sticker-panel-refit");
      const onViewerStateChange = vi.fn();

      const renderControlled = (stickerOpen: boolean) => (
        <AppSettingsProvider>
          <TooltipProvider delayDuration={0}>
            <div className="h-[600px] w-[1080px] relative">
              <div id="breadcrumb-save-status-main" />
              <div id="breadcrumb-editor-actions-main" />
              <CanvasEditorView
                note={note}
                notes={[]}
                paneId="main"
                isVisible={true}
                isSidebarOpen={false}
                externalStickerPanelOpen={stickerOpen}
                onToggleExternalStickerPanel={vi.fn()}
                readOnly={false}
                saveStatus="saved"
                lastEditedTime={Date.now()}
                onContentChange={vi.fn()}
                onRequestSave={vi.fn()}
                onViewerStateChange={onViewerStateChange}
              />
            </div>
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const view = render(renderControlled(false));

      // Initial open fit at width 1080: (1080 - 96) / 1600 = 0.615
      await waitFor(() => {
        const lastState =
          onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.615, 2);
      });

      // 1. Open Sticker panel -> width narrows by 268px to 812 -> Canvas squeezes/re-fits cleanly: (812 - 96) / 1600 = 0.4475
      mockWidth = 812;
      view.rerender(renderControlled(true));
      await waitFor(() => {
        const lastState =
          onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.4475, 2);
      });

      // 2. Drop a sticker onto Canvas (sets hasUserAdjustedViewportRef = true)
      const viewportEl = view.container.querySelector('[data-canvas-viewport="true"]') as HTMLElement;
      fireEvent.drop(viewportEl, {
        clientX: 400,
        clientY: 250,
        dataTransfer: {
          types: ["application/x-luno-sticker"],
          getData: (type: string) =>
            type === "application/x-luno-sticker"
              ? JSON.stringify({
                  id: "fluent-3d:1f525",
                  label: "Fire",
                  packId: "fluent-3d",
                  url: "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets/1f525.webp",
                })
              : "",
        },
      });

      await waitFor(() => {
        expect(view.container.querySelectorAll('[data-canvas-node-id^="sticker-"]').length).toBe(1);
      });

      // 3. Close Sticker panel AFTER dropping sticker -> width widens back to 1080 -> MUST re-fit to 0.615 (no right gap!)
      mockWidth = 1080;
      view.rerender(renderControlled(false));
      await waitFor(() => {
        const lastState =
          onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.615, 2);
      });

      // 4. Open Sticker panel a 2nd time -> width narrows to 812 -> MUST squeeze/re-fit back to 0.4475 (never float over Canvas!)
      mockWidth = 812;
      view.rerender(renderControlled(true));
      await waitFor(() => {
        const lastState =
          onViewerStateChange.mock.calls[onViewerStateChange.mock.calls.length - 1]?.[0];
        expect(lastState?.zoom).toBeCloseTo(0.4475, 2);
      });
    } finally {
      clientWidthSpy.mockRestore();
      clientHeightSpy.mockRestore();
    }
  });
});
