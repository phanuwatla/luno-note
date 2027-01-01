import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { act, render, fireEvent } from "@testing-library/react";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import tailwindConfig from "../../tailwind.config";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import TemplatesView from "@/components/TemplatesView";
import HomeView from "@/components/HomeView";
import FavoritesTabView from "@/components/FavoritesTabView";
import TagsTabView from "@/components/TagsTabView";
import TrashView from "@/components/TrashView";
import SettingsTabView from "@/components/SettingsTabView";
import HelpTabView from "@/components/HelpTabView";
import WhatsNewView from "@/components/WhatsNewView";
import Breadcrumb from "@/components/Breadcrumb";
import Editor from "@/components/Editor";
import { CanvasMinimap } from "@/components/canvas/CanvasMinimap";
import type { Note } from "@/hooks/useNotes";

vi.mock("@/components/PdfEditorView", () => ({
  PdfEditorView: React.forwardRef(() => <div data-testid="mock-pdf-editor" />),
  clearPdfEditorDraft: vi.fn(),
  pdfDraftBookmarksMap: new Map(),
  pdfSessionCleanBase64Map: new Map(),
}));

describe("Split-pane container-query responsiveness", () => {
  it("compiles @container utility and @xs/@sm/@md/@lg container queries in strictly ascending width order", async () => {
    const sampleClasses = [
      "@container",
      "grid-cols-1",
      "@xs:grid-cols-2",
      "@[460px]:grid-cols-2",
      "@[480px]:grid-cols-2",
      "@sm:grid-cols-3",
      "@md:grid-cols-4",
      "@md:flex-row",
      "@lg:grid-cols-6",
    ].join(" ");

    const result = await postcss([
      tailwindcss({
        ...tailwindConfig,
        content: [{ raw: sampleClasses, extension: "html" }],
      }),
    ]).process("@tailwind utilities;", { from: undefined });

    const css = result.css;
    expect(css).toContain("container-type: inline-size");

    const widths = [380, 460, 480, 640, 768, 1024];
    const positions = widths.map((w) => {
      const idx = css.indexOf(`@container (min-width: ${w}px)`);
      expect(idx, `Missing @container (min-width: ${w}px)`).toBeGreaterThan(-1);
      return idx;
    });

    for (let i = 1; i < positions.length; i++) {
      expect(
        positions[i],
        `@container ${widths[i]}px must appear after ${widths[i - 1]}px so wider breakpoints win in CSS cascade`
      ).toBeGreaterThan(positions[i - 1]);
    }
  });

  it("renders TemplatesView with @container root and container-responsive header and grids", () => {
    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TemplatesView onCreateWithTemplate={vi.fn()} notes={[]} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const root = container.querySelector('[data-templates-view="true"]');
    expect(root?.className).toContain("@container");

    const grids = Array.from(container.querySelectorAll('[data-templates-grid="true"]'));
    expect(grids.length).toBeGreaterThanOrEqual(4);
    for (const grid of grids) {
      expect(grid.className).toContain("@xs:grid-cols-2");
      expect(grid.className).toContain("@sm:grid-cols-3");
      expect(grid.className).toContain("@md:grid-cols-4");
      expect(grid.className).toContain("@lg:grid-cols-5");
      expect(grid.className).not.toMatch(/(?<![@A-Za-z0-9_-])(?:sm|md|lg):grid-cols-/);
    }

    const searchBox = container.querySelector('[data-search-box="true"]');
    expect(searchBox?.className).toContain("@md:w-64");
    expect(searchBox?.className).not.toMatch(/(?<![@A-Za-z0-9_-])md:w-64/);
  });

  it("renders HomeView, FavoritesTabView, TagsTabView, TrashView, WhatsNewView with @container responsiveness", () => {
    const { container: homeContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <HomeView notes={[]} onOpenNote={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    expect(homeContainer.querySelector('[data-home-view="true"]')?.className).toContain("@container");
    expect(homeContainer.innerHTML).toContain("@xs:grid-cols-2");
    expect(homeContainer.innerHTML).toContain("@md:grid-cols-2");

    const { container: favContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <FavoritesTabView notes={[]} onOpenNote={vi.fn()} onToggleFavorite={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    expect(favContainer.querySelector('[data-favorites-view="true"]')?.className).toContain("@container");
    expect(favContainer.innerHTML).toContain("@md:flex-row");

    const { container: tagsContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TagsTabView notes={[]} onOpenNote={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    expect(tagsContainer.querySelector('[data-tags-view="true"]')?.className).toContain("@container");
    expect(tagsContainer.innerHTML).toContain("@md:flex-row");

    const { container: trashContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TrashView trashedNotes={[]} onRestore={vi.fn()} onDeletePermanently={vi.fn()} onEmptyTrash={vi.fn()} />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    expect(trashContainer.querySelector('[data-trash-view="true"]')?.className).toContain("@container");
    expect(trashContainer.innerHTML).toContain("@sm:grid-cols-3");

    const { container: whatsNewContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <WhatsNewView />
        </TooltipProvider>
      </AppSettingsProvider>
    );
    expect(whatsNewContainer.querySelector('[data-whats-new-view="true"]')?.className).toContain("@container");
    expect(whatsNewContainer.innerHTML).toContain("@md:grid-cols-2");
  });

  it("renders nested @container on both outer shell and <main> in SettingsTabView and HelpTabView", () => {
    const { container: settingsContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <SettingsTabView initialCategory="appearance" />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(settingsContainer.querySelector('[data-settings-view="true"]')?.className).toContain("@container");
    expect(settingsContainer.querySelector('[data-settings-main="true"]')?.className).toContain("@container");
    expect(settingsContainer.querySelector('[data-settings-nav="true"]')?.className).toContain("@md:w-56");

    const { container: helpContainer } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <HelpTabView initialCategory="features" />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(helpContainer.querySelector('[data-help-view="true"]')?.className).toContain("@container");
    expect(helpContainer.querySelector('[data-help-main="true"]')?.className).toContain("@container");
    expect(helpContainer.querySelector('[data-help-nav="true"]')?.className).toContain("@md:w-56");

    // Verify both horizontal category nav strips support mouse-wheel horizontal scrolling and visible slim scrollbar
    const settingsNavScroll = settingsContainer.querySelector('[data-settings-nav-scroll="true"]') as HTMLElement;
    const helpNavScroll = helpContainer.querySelector('[data-help-nav-scroll="true"]') as HTMLElement;
    expect(settingsNavScroll?.className).toContain("nav-strip-scrollbar");
    expect(helpNavScroll?.className).toContain("nav-strip-scrollbar");

    for (const el of [settingsNavScroll, helpNavScroll]) {
      Object.defineProperty(el, "scrollWidth", { value: 900, configurable: true });
      Object.defineProperty(el, "clientWidth", { value: 420, configurable: true });
      el.scrollLeft = 0;
      fireEvent.wheel(el, { deltaY: 120, deltaX: 0 });
      expect(el.scrollLeft).toBe(120);
    }
  });

  it("hides CanvasMinimap when pane container width is narrower than 640px and renders when >= 640px", () => {
    const sampleNodes = [
      { id: "n1", type: "text" as const, x: 0, y: 0, width: 200, height: 120, text: "Card" },
    ];
    const viewport = { x: 0, y: 0, zoom: 1 };

    const narrow = render(
      <CanvasMinimap
        nodes={sampleNodes}
        viewport={viewport}
        containerSize={{ width: 520, height: 700 }}
        isDark={false}
        open={true}
        onPanToWorld={vi.fn()}
      />
    );
    expect(narrow.container.querySelector('[data-canvas-minimap="true"]')).toBeNull();

    const wide = render(
      <CanvasMinimap
        nodes={sampleNodes}
        viewport={viewport}
        containerSize={{ width: 840, height: 700 }}
        isDark={false}
        open={true}
        onPanToWorld={vi.fn()}
      />
    );
    expect(wide.container.querySelector('[data-canvas-minimap="true"]')).not.toBeNull();
  });

  it("prevents viewport-locked breakpoints from leaking back into pane views while keeping fixed overlays safe", () => {
    const paneViews = [
      "src/components/TemplatesView.tsx",
      "src/components/HomeView.tsx",
      "src/components/FavoritesTabView.tsx",
      "src/components/TagsTabView.tsx",
      "src/components/TrashView.tsx",
      "src/components/WhatsNewView.tsx",
      "src/components/SettingsTabView.tsx",
      "src/components/HelpTabView.tsx",
      "src/components/LunoAiView.tsx",
      "src/components/WorkspaceLauncher.tsx",
      "src/components/Breadcrumb.tsx",
      "src/components/VersionHistorySplitDiffView.tsx",
      "src/components/NoteEditorPreview.tsx",
      "src/components/WebViewerView.tsx",
    ];

    const viewportBreakpointRe = /(?<![@A-Za-z0-9_-])(?:sm|md|lg|xl|2xl):(?:grid-cols-|flex-row|flex-col|hidden|block|inline|flex|w-56|w-64)/;

    for (const relPath of paneViews) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
      const lines = content.split(/\r?\n/);
      const offendingLines = lines
        .map((line, i) => ({ line, num: i + 1 }))
        .filter(({ line }) => {
          if (!viewportBreakpointRe.test(line)) return false;
          // Radix portals mount directly on document.body and must use viewport breakpoints
          if (/<(?:DialogContent|AlertDialogContent|PopoverContent|DialogFooter)\b/.test(line)) {
            return false;
          }
          return true;
        });

      expect(
        offendingLines,
        `${relPath} has viewport-locked layout breakpoints that ignore split-pane width: ${offendingLines
          .map((o) => `L${o.num}`)
          .join(", ")}`
      ).toEqual([]);
    }

    // Ensure @container is NOT placed on LunoAiView's root div (which wraps position:fixed slash menu & tooltip)
    const lunoAiSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/LunoAiView.tsx"), "utf8");
    const lunoAiRootLine = lunoAiSrc.split(/\r?\n/).find((l) => l.includes('data-luno-ai-view="true"')) || "";
    expect(lunoAiRootLine).not.toContain("@container");

    // Ensure @container is NOT placed on Editor's root pane div (which wraps TableInteractiveOverlay & VideoPlayer fullscreen)
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/Editor.tsx"), "utf8");
    const editorPaneLine = editorSrc.split(/\r?\n/).find((l) => l.includes("data-editor-pane={paneId}")) || "";
    expect(editorPaneLine).not.toContain("@container");
  });

  it("attaches ResizeObserver after Editor transitions from null note to an active note and matches right split pane toolbar overflow identically", () => {
    const OriginalResizeObserver = globalThis.ResizeObserver;
    const observedMap = new Map<Element, ResizeObserverCallback>();

    globalThis.ResizeObserver = class MockResizeObserver {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe(target: Element) {
        observedMap.set(target, this.cb);
      }
      unobserve(target: Element) {
        observedMap.delete(target);
      }
      disconnect() {
        for (const [el, cb] of Array.from(observedMap.entries())) {
          if (cb === this.cb) observedMap.delete(el);
        }
      }
    } as unknown as typeof ResizeObserver;

    const triggerResize = (el: Element, width: number) => {
      Object.defineProperty(el, "clientWidth", { value: width, configurable: true });
      const cb = observedMap.get(el);
      expect(cb, "Expected ResizeObserver to be observing toolbar container").toBeDefined();
      act(() => {
        cb?.([{ target: el, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry], {} as ResizeObserver);
      });
    };

    try {
      const leftNote: Note = {
        id: "left-md-note",
        title: "Left Split Note",
        fileName: "left-split.md",
        folderPath: "Docs",
        content: "# Left Split Note\n\nBody text",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        contentFormat: "markdown",
      };
      const rightNote: Note = {
        id: "right-md-note",
        title: "Right Split Note",
        fileName: "right-split.md",
        folderPath: "Docs",
        content: "# Right Split Note\n\nBody text",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        contentFormat: "markdown",
      };

      // 1. Mount main (left) pane initially with note={null} (matching app startup on Home/System tab)
      const leftPane = render(
        <AppSettingsProvider>
          <TooltipProvider>
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <Editor
              note={null}
              notes={[leftNote, rightNote]}
              paneId="main"
              isVisible={false}
              onUpdate={vi.fn()}
              onDelete={vi.fn()}
              onOpenSidebar={vi.fn()}
              onOpenSettings={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      // 2. Open a note in the left pane (same Editor instance updates from null -> note)
      leftPane.rerender(
        <AppSettingsProvider>
          <TooltipProvider>
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <Editor
              note={leftNote}
              notes={[leftNote, rightNote]}
              paneId="main"
              isVisible={true}
              onUpdate={vi.fn()}
              onDelete={vi.fn()}
              onOpenSidebar={vi.fn()}
              onOpenSettings={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      // 3. Mount right split pane fresh with note already present
      const rightPane = render(
        <AppSettingsProvider>
          <TooltipProvider>
            <div id="breadcrumb-save-status-right" />
            <div id="breadcrumb-editor-actions-right" />
            <Editor
              note={rightNote}
              notes={[leftNote, rightNote]}
              paneId="right"
              isVisible={true}
              onUpdate={vi.fn()}
              onDelete={vi.fn()}
              onOpenSidebar={vi.fn()}
              onOpenSettings={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const leftArea = leftPane.container.querySelector('[data-editor-toolbar-area="true"]') as HTMLElement;
      const rightArea = rightPane.container.querySelector('[data-editor-toolbar-area="true"]') as HTMLElement;
      expect(leftArea).not.toBeNull();
      expect(rightArea).not.toBeNull();

      // Both panes receive the exact same split-pane width (560px)
      triggerResize(leftArea, 560);
      triggerResize(rightArea, 560);

      const leftToolbar = leftPane.container.querySelector('[data-editor-toolbar="true"]') as HTMLElement;
      const rightToolbar = rightPane.container.querySelector('[data-editor-toolbar="true"]') as HTMLElement;
      expect(leftToolbar).not.toBeNull();
      expect(rightToolbar).not.toBeNull();

      // Buttons must never be squished by flex-shrink
      expect(leftToolbar.className).toContain("[&>button]:shrink-0");
      expect(rightToolbar.className).toContain("[&>button]:shrink-0");

      // Both panes must collapse into the overflow "..." menu with identical visible button count
      const leftButtons = leftToolbar.querySelectorAll("button");
      const rightButtons = rightToolbar.querySelectorAll("button");
      expect(leftButtons.length).toBe(rightButtons.length);
      expect(leftButtons.length).toBeLessThan(20);
      expect(leftToolbar.textContent).toContain("More");
      expect(rightToolbar.textContent).toContain("More");

      // Both panes must render identical @container-responsive save status markup (no paneId !== "main" hardcoding)
      const leftStatus = document.getElementById("breadcrumb-save-status-main");
      const rightStatus = document.getElementById("breadcrumb-save-status-right");
      expect(leftStatus?.innerHTML).toContain("@sm:inline");
      expect(rightStatus?.innerHTML).toContain("@sm:inline");
      expect(leftStatus?.innerHTML).toContain("@md:inline");
      expect(rightStatus?.innerHTML).toContain("@md:inline");

      // 4. Close all notes in left pane (note -> null) and reopen: observer must re-attach cleanly
      leftPane.rerender(
        <AppSettingsProvider>
          <TooltipProvider>
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <Editor
              note={null}
              notes={[leftNote, rightNote]}
              paneId="main"
              isVisible={false}
              onUpdate={vi.fn()}
              onDelete={vi.fn()}
              onOpenSidebar={vi.fn()}
              onOpenSettings={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );
      leftPane.rerender(
        <AppSettingsProvider>
          <TooltipProvider>
            <div id="breadcrumb-save-status-main" />
            <div id="breadcrumb-editor-actions-main" />
            <Editor
              note={leftNote}
              notes={[leftNote, rightNote]}
              paneId="main"
              isVisible={true}
              onUpdate={vi.fn()}
              onDelete={vi.fn()}
              onOpenSidebar={vi.fn()}
              onOpenSettings={vi.fn()}
            />
          </TooltipProvider>
        </AppSettingsProvider>
      );

      const reattachedLeftArea = leftPane.container.querySelector('[data-editor-toolbar-area="true"]') as HTMLElement;
      expect(reattachedLeftArea).not.toBeNull();
      triggerResize(reattachedLeftArea, 440);
      const narrowerButtons = leftPane.container.querySelectorAll('[data-editor-toolbar="true"] button');
      expect(narrowerButtons.length).toBeLessThan(rightButtons.length);

      leftPane.unmount();
      rightPane.unmount();
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });

  it("renders symmetric @container-responsive Breadcrumb layout for both main and right split panes", () => {
    const sampleNote: Note = {
      id: "bc-note-1",
      title: "Split Guide",
      fileName: "split-guide.md",
      folderPath: "Projects/Luno",
      content: "# Split Guide",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      contentFormat: "markdown",
    };

    const mainBreadcrumb = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Breadcrumb
            note={sampleNote}
            rootFolderName="Workspace"
            notes={[sampleNote]}
            paneId="main"
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const rightBreadcrumb = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Breadcrumb
            note={sampleNote}
            rootFolderName="Workspace"
            notes={[sampleNote]}
            paneId="right"
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    for (const rendered of [mainBreadcrumb, rightBreadcrumb]) {
      const root = rendered.container.querySelector('[data-breadcrumb="true"]');
      expect(root?.className).toContain("@container");
      // Both panes must expose both the compact (@sm:hidden) and full path (hidden @sm:flex) responsive layers
      expect(rendered.container.innerHTML).toContain("@sm:hidden");
      expect(rendered.container.innerHTML).toContain("hidden @sm:flex");
      expect(rendered.container.textContent).toContain("Workspace");
      expect(rendered.container.textContent).toContain("Projects");
    }

    mainBreadcrumb.unmount();
    rightBreadcrumb.unmount();
  });

  it("keeps SettingsTabView dropdown triggers identically sized and non-shrinking on narrow containers", () => {
    const { container, unmount } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <SettingsTabView initialCategory="appearance" />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const settingIds = [
      "appearance-interface-font",
      "appearance-editor-font",
      "appearance-editor-font-size",
      "appearance-interface-scale",
      "appearance-editor-width",
      "appearance-line-height",
      "appearance-sidebar-density",
      "appearance-app-layout",
    ];

    const triggerClasses = settingIds.map((id) => {
      const row = container.querySelector(`[data-setting-id="${id}"]`);
      expect(row, `Missing setting row ${id}`).not.toBeNull();
      const labelCol = row?.firstElementChild;
      expect(labelCol?.className).toContain("min-w-0");
      expect(labelCol?.className).toContain("flex-1");
      const trigger = row?.querySelector('button[role="combobox"]');
      expect(trigger, `Missing SelectTrigger in ${id}`).not.toBeNull();
      expect(trigger?.className).toContain("shrink-0");
      expect(trigger?.className).toContain("w-36");
      expect(trigger?.className).toContain("@xs:w-44");
      expect(trigger?.className).toContain("@sm:w-52");
      return trigger?.className;
    });

    expect(new Set(triggerClasses).size).toBe(1);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/SettingsTabView.tsx"), "utf8");
    expect(settingsSrc).not.toMatch(/<SelectTrigger[^>]*\bw-52\b/);

    unmount();
  });
});
