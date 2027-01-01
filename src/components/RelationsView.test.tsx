import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import RelationsView from "./RelationsView";
import { AppSettingsProvider, FONT_FAMILY_CSS } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";

const mockNotes: Note[] = [
  {
    id: "note-1",
    title: "review",
    fileName: "review.md",
    content: "Content with image: ![Diagram](attachments/diagram.png)",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: "note-2",
    title: "Part 1 Asylum",
    fileName: "Part 1 Asylum.md",
    content: "Link to [[review]] and image ![[photo.jpg]]",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: "note-3",
    title: "Ancient Philosophy",
    fileName: "Ancient Philosophy.md",
    content: "Connected to [[review]]",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: "note-4",
    title: "Room 13",
    fileName: "Room 13.md",
    content: "Orphan note without links",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
];

describe("RelationsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute("data-app-font");
    document.documentElement.removeAttribute("data-editor-font");
    document.documentElement.removeAttribute("data-app-theme");
    document.documentElement.removeAttribute("data-custom-accent-color");
    document.documentElement.style.removeProperty("--app-font-family");
    document.documentElement.style.removeProperty("--primary");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute("data-app-font");
    document.documentElement.removeAttribute("data-editor-font");
    document.documentElement.removeAttribute("data-app-theme");
    document.documentElement.removeAttribute("data-custom-accent-color");
    document.documentElement.style.removeProperty("--app-font-family");
    document.documentElement.style.removeProperty("--primary");
  });

  it("renders status bar with note count, image count, and links count", () => {
    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    // 4 notes
    expect(screen.getByText(/4 โน้ต|4 notes/i)).toBeInTheDocument();
    // 2 images (diagram.png, photo.jpg)
    expect(screen.getByText(/2 รูปภาพ|2 images/i)).toBeInTheDocument();
    // Zoom 100% indicator
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("resets fit to 100% when clicking 100% button", () => {
    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    const zoom100Button = screen.getByText("100%");
    expect(zoom100Button).toBeInTheDocument();
    fireEvent.click(zoom100Button);
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("toggles image nodes visibility when clicking the image toggle button", () => {
    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    // Initially images are shown
    expect(screen.getByText(/2 รูปภาพ|2 images/i)).toBeInTheDocument();

    // Find and click the toggle media button
    const toggleButton = screen.getByRole("button", { name: /ซ่อนไฟล์มีเดีย|ซ่อนรูปภาพ|hide media|hide images/i });
    expect(toggleButton).toBeInTheDocument();

    fireEvent.click(toggleButton);

    // After toggling off, image count badge in status bar is hidden
    expect(screen.queryByText(/2 รูปภาพ|2 images/i)).not.toBeInTheDocument();

    // Click again to show images
    fireEvent.click(toggleButton);
    expect(screen.getByText(/2 รูปภาพ|2 images/i)).toBeInTheDocument();
  });

  it("rearranges graph layout and maintains 100% zoom when clicking rearrange button", () => {
    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    const rearrangeButton = screen.getByRole("button", { name: /จัดเรียงกราฟใหม่|rearrange graph/i });
    expect(rearrangeButton).toBeInTheDocument();

    fireEvent.click(rearrangeButton);
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("renders status bar with video, audio, and image counts and toggles them", () => {
    const multimediaNotes: Note[] = [
      {
        id: "note-media-1",
        title: "Video & Audio Note",
        fileName: "media.md",
        content: "Here is a video: ![[attachments/sample.mp4|640]] and an audio: ![[voice.mp3]] and image: ![pic](pic.png)",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <AppSettingsProvider>
        <RelationsView notes={multimediaNotes} />
      </AppSettingsProvider>
    );

    expect(screen.getByText(/1 โน้ต|1 notes/i)).toBeInTheDocument();
    expect(screen.getByText(/1 รูปภาพ|1 images/i)).toBeInTheDocument();
    expect(screen.getByText(/1 วิดีโอ|1 videos/i)).toBeInTheDocument();
    expect(screen.getByText(/1 เสียง|1 audio/i)).toBeInTheDocument();

    // Toggle off
    const toggleButton = screen.getByRole("button", { name: /ซ่อนไฟล์มีเดีย|ซ่อนรูปภาพ|hide media|hide images/i });
    fireEvent.click(toggleButton);

    expect(screen.queryByText(/1 รูปภาพ|1 images/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/1 วิดีโอ|1 videos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/1 เสียง|1 audio/i)).not.toBeInTheDocument();
  });

  it("renders canvas node labels using the active interface font rather than editor font", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        fontFamily: "prompt",
        editorFontFamily: "serif",
        enableAnimations: false,
      })
    );

    const drawnFonts: string[] = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
      fillText: vi.fn(function (this: { font: string }) {
        drawnFonts.push(this.font);
      }),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      textAlign: "left",
      textBaseline: "alphabetic",
    };

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(mockCtx as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    act(() => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    });

    expect(getContextSpy).toHaveBeenCalledWith("2d");
    expect(drawnFonts.length).toBeGreaterThan(0);
    expect(drawnFonts.every((font) => font.includes(FONT_FAMILY_CSS.prompt))).toBe(true);
    expect(drawnFonts.some((font) => font.includes("Noto Serif Thai"))).toBe(false);
  });

  it("updates canvas node labels when a custom interface font is applied via --app-font-family", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        fontFamily: "custom-luno-ui",
        editorFontFamily: "mono",
        enableAnimations: false,
      })
    );
    document.documentElement.style.setProperty("--app-font-family", "'My Custom UI Font', sans-serif");

    const drawnFonts: string[] = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
      fillText: vi.fn(function (this: { font: string }) {
        drawnFonts.push(this.font);
      }),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      textAlign: "left",
      textBaseline: "alphabetic",
    };

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    act(() => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    });

    expect(drawnFonts.length).toBeGreaterThan(0);
    expect(drawnFonts.every((font) => font.includes("'My Custom UI Font', sans-serif"))).toBe(true);

    // Simulate custom font rename / reload event
    drawnFonts.length = 0;
    document.documentElement.style.setProperty("--app-font-family", "'Renamed UI Font', sans-serif");

    act(() => {
      window.dispatchEvent(new CustomEvent("luno:custom-fonts-changed"));
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    });

    expect(drawnFonts.length).toBeGreaterThan(0);
    expect(drawnFonts.every((font) => font.includes("'Renamed UI Font', sans-serif"))).toBe(true);
  });

  it("harmonizes note and media node colors with the active primary theme instead of hardcoding emerald", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        theme: "rose",
        colorScheme: "light",
        enableAnimations: false,
      })
    );

    const mediaNotes: Note[] = [
      {
        id: "note-harmony-1",
        title: "Gallery",
        fileName: "Gallery.md",
        content:
          "![Pic](pic.png) ![[clip.mp4]] ![[voice.mp3]] ![[spec.pdf]]",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    const filledColors: string[] = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(function (this: { fillStyle: string }) {
        filledColors.push(this.fillStyle);
      }),
      measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
      fillText: vi.fn(),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      textAlign: "left",
      textBaseline: "alphabetic",
    };

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    render(
      <AppSettingsProvider>
        <RelationsView notes={mediaNotes} />
      </AppSettingsProvider>
    );

    act(() => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    });

    // Exclude canvas background mask fills (#ffffff / #090d16)
    const nodeColors = filledColors.filter((c) => c.startsWith("hsl("));
    expect(nodeColors.length).toBeGreaterThanOrEqual(5);

    // None of the nodes should be hardcoded to Emerald (174), Violet (262), or Sky (199)
    expect(nodeColors.some((c) => c.startsWith("hsl(174 "))).toBe(false);
    expect(nodeColors.some((c) => c.startsWith("hsl(262 "))).toBe(false);
    expect(nodeColors.some((c) => c.startsWith("hsl(199 "))).toBe(false);

    // Rose primary (hue 347) anchors note & image nodes, with analogous companions (315, 13, 43)
    expect(nodeColors.some((c) => c.startsWith("hsl(347 "))).toBe(true);
    expect(nodeColors.some((c) => c.startsWith("hsl(315 "))).toBe(true);
    expect(nodeColors.some((c) => c.startsWith("hsl(13 "))).toBe(true);
    expect(nodeColors.some((c) => c.startsWith("hsl(43 "))).toBe(true);
  });

  it("harmonizes node colors with a custom primary accent color", () => {
    localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        theme: "custom",
        customAccentColor: "#2563EB",
        colorScheme: "light",
        enableAnimations: false,
      })
    );

    const filledColors: string[] = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(function (this: { fillStyle: string }) {
        filledColors.push(this.fillStyle);
      }),
      measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
      fillText: vi.fn(),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      textAlign: "left",
      textBaseline: "alphabetic",
    };

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    act(() => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    });

    const nodeColors = filledColors.filter((c) => c.startsWith("hsl("));
    expect(nodeColors.length).toBeGreaterThan(0);
    // Custom blue #2563EB has hue ~221; must not fall back to Emerald (hue 174)
    expect(nodeColors.some((c) => c.startsWith("hsl(174 "))).toBe(false);
    expect(nodeColors.some((c) => c.startsWith("hsl(221 "))).toBe(true);
  });

  it("keeps relations header and canvas container transparent so theme backgrounds blend seamlessly with tab and page", () => {
    const { container } = render(
      <AppSettingsProvider>
        <RelationsView notes={mockNotes} />
      </AppSettingsProvider>
    );

    const header = container.querySelector('[data-relations-header="true"]');
    const canvas = container.querySelector("canvas");
    const canvasContainer = canvas?.parentElement;

    expect(header).toBeInTheDocument();
    expect(header?.className).toContain("bg-transparent");
    expect(header?.className).not.toContain("bg-background");
    expect(header?.className).toContain("border-b");
    expect(header?.className).toContain("border-border/40");

    expect(canvasContainer).toBeTruthy();
    expect(canvasContainer?.className).toContain("bg-transparent");
    expect(canvasContainer?.className).not.toContain("bg-background");
  });

  it("recomputes visible link counts and effective orphan status when media is hidden", () => {
    const notesWithMediaOnlyLink: Note[] = [
      {
        id: "note-a",
        title: "Alpha",
        fileName: "Alpha.md",
        content: "Links to [[Beta]]",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: "note-b",
        title: "Beta",
        fileName: "Beta.md",
        content: "Target note",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: "note-media-only",
        title: "Gallery Only",
        fileName: "Gallery Only.md",
        content: "Only embeds ![Pic](attachments/pic.png)",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <AppSettingsProvider>
        <RelationsView notes={notesWithMediaOnlyLink} />
      </AppSettingsProvider>
    );

    // Initially: 3 notes, 1 image, 2 links (Alpha<->Beta + Gallery Only<->pic.png)
    expect(screen.getByText(/3 โน้ต|3 notes/i)).toBeInTheDocument();
    expect(screen.getByText(/1 รูปภาพ|1 images/i)).toBeInTheDocument();
    expect(screen.getByText(/2 ความสัมพันธ์|2 links/i)).toBeInTheDocument();

    // Hide media: link count drops to 1 (Alpha<->Beta only)
    const toggleMediaButton = screen.getByRole("button", { name: /ซ่อนไฟล์มีเดีย|ซ่อนรูปภาพ|hide media|hide images/i });
    fireEvent.click(toggleMediaButton);
    expect(screen.getByText(/1 ความสัมพันธ์|1 links/i)).toBeInTheDocument();

    // Hide unlinked notes: Gallery Only now has effective degree 0 and is hidden, leaving 2 notes
    const toggleOrphansButton = screen.getByRole("button", { name: /ซ่อนโน้ตที่ไม่มีลิงก์|hide unlinked notes/i });
    fireEvent.click(toggleOrphansButton);
    expect(screen.getByText(/2 โน้ต|2 notes/i)).toBeInTheDocument();
  });
});
