import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { StatusZoomControl } from "./StatusZoomControl";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import Editor from "@/components/Editor";
import RelationsView from "@/components/RelationsView";
import BrowserRightPanel from "@/components/BrowserRightPanel";
import type { Note } from "@/hooks/useNotes";

describe("StatusZoomControl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("renders PDF/Canvas-style zoom controls and opens preset dropdown with active check and top action", () => {
    const onZoomOut = vi.fn();
    const onZoomIn = vi.fn();
    const onSelectPreset = vi.fn();
    const onFitWidth = vi.fn();

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <StatusZoomControl
            displayLabel="100%"
            activePercent={100}
            presets={[50, 75, 100, 125, 150, 200]}
            onZoomOut={onZoomOut}
            onZoomIn={onZoomIn}
            onSelectPreset={onSelectPreset}
            topAction={{ label: "Fit to Width", onSelect: onFitWidth }}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const zoomOutBtn = screen.getByRole("button", { name: /Zoom out|ย่อ/i });
    const zoomInBtn = screen.getByRole("button", { name: /Zoom in|ขยาย/i });
    fireEvent.click(zoomOutBtn);
    fireEvent.click(zoomInBtn);
    expect(onZoomOut).toHaveBeenCalledTimes(1);
    expect(onZoomIn).toHaveBeenCalledTimes(1);

    const triggerBtn = screen.getByRole("button", { name: "100%" });
    fireEvent.keyDown(triggerBtn, { key: "Enter", code: "Enter" });

    expect(screen.getByText("Fit to Width")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("200%")).toBeInTheDocument();

    fireEvent.click(screen.getByText("150%"));
    expect(onSelectPreset).toHaveBeenCalledWith(150);

    fireEvent.keyDown(triggerBtn, { key: "Enter", code: "Enter" });
    fireEvent.click(screen.getByText("Fit to Width"));
    expect(onFitWidth).toHaveBeenCalledTimes(1);
  });

  it("provides PDF/Canvas-style zoom preset dropdown in Markdown Note Editor status bar", async () => {
    const mdNote: Note = {
      id: "note-zoom-md",
      title: "Zoom Note",
      content: "Hello zoom",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      fileName: "zoom.md",
      contentFormat: "markdown",
    };

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor
            note={mdNote}
            notes={[mdNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const zoomTrigger = await screen.findByTestId("status-zoom-trigger");
    expect(zoomTrigger).toHaveTextContent("100%");
    fireEvent.keyDown(zoomTrigger, { key: "Enter", code: "Enter" });

    expect(screen.getByText("120%")).toBeInTheDocument();
    fireEvent.click(screen.getByText("120%"));
    expect(zoomTrigger).toHaveTextContent("120%");

    fireEvent.keyDown(zoomTrigger, { key: "Enter", code: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: /Reset zoom|รีเซ็ตการซูม/i }));
    expect(zoomTrigger).toHaveTextContent("100%");
  }, 15000);

  it("provides PDF/Canvas-style zoom preset dropdown in Image Viewer status bar", async () => {
    const imgNote: Note = {
      id: "note-zoom-img",
      title: "photo.png",
      content: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      fileName: "photo.png",
      fileType: "image",
    };

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <Editor
            note={imgNote}
            notes={[imgNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const fitTrigger = await screen.findByTestId("status-zoom-trigger");
    expect(fitTrigger).toHaveTextContent(/Fit to Window|พอดีหน้าต่าง/i);
    fireEvent.keyDown(fitTrigger, { key: "Enter", code: "Enter" });

    expect(screen.getByRole("menuitem", { name: "150%" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "150%" }));
    expect(fitTrigger).toHaveTextContent("150%");

    fireEvent.keyDown(fitTrigger, { key: "Enter", code: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: /Fit to Window|พอดีหน้าต่าง/i }));
    expect(fitTrigger).toHaveTextContent(/Fit to Window|พอดีหน้าต่าง/i);
  }, 15000);

  it("provides PDF/Canvas-style zoom preset dropdown in BrowserRightPanel", () => {
    const onZoomChange = vi.fn();

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <BrowserRightPanel
            isOpen
            onClose={vi.fn()}
            currentUrl="https://example.com"
            zoomFactor={0.9}
            onZoomChange={onZoomChange}
            onNavigate={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Privacy|ความเป็นส่วนตัว/i }));

    const trigger = screen.getByTestId("status-zoom-trigger");
    expect(trigger).toHaveTextContent("100%");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter" });

    fireEvent.click(screen.getByRole("menuitem", { name: "125%" }));
    expect(onZoomChange).toHaveBeenCalledWith(1.13);

    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: /Reset Zoom|รีเซ็ตการซูม/i }));
    expect(onZoomChange).toHaveBeenCalledWith(0.9);
  });

  it("provides PDF/Canvas-style zoom preset dropdown in RelationsView status bar", () => {
    const sampleNotes: Note[] = [
      {
        id: "rel-1",
        title: "Alpha",
        fileName: "Alpha.md",
        content: "Link [[Beta]]",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: "rel-2",
        title: "Beta",
        fileName: "Beta.md",
        content: "Body",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <RelationsView notes={sampleNotes} />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const trigger = screen.getByRole("button", { name: "100%" });
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter" });

    expect(screen.getByRole("menuitem", { name: /Reset Zoom|จัดกึ่งกลาง/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "150%" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: "150%" }));
    expect(screen.getByRole("button", { name: "150%" })).toBeInTheDocument();
  });
});
