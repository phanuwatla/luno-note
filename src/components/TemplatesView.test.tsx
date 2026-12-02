import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import TemplatesView from "./TemplatesView";
import { AppSettingsProvider } from "@/hooks/useAppSettings";

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

describe("TemplatesView Component", () => {
  it("renders catalog and navigates into template preview on click", () => {
    const onCreate = vi.fn();
    const { container } = render(
      <AppSettingsProvider>
        <TemplatesView onCreateWithTemplate={onCreate} notes={[]} />
      </AppSettingsProvider>
    );

    // Initial catalog header
    expect(screen.getAllByText(/All Templates|เทมเพลตทั้งหมด/i).length).toBeGreaterThanOrEqual(1);

    // Click on a markdown template card, e.g. "Meeting Notes" or "บันทึกการประชุม"
    const meetingCard = screen.getAllByText(/Meeting Notes|บันทึกการประชุม/i)[0];
    fireEvent.click(meetingCard);

    // In-tab preview opens
    expect(screen.getByText(/Use this template|ใช้เทมเพลตนี้/i)).toBeInTheDocument();

    // Verify NoteEditorPreview rendered the markdown content in TipTap
    const editorContent = container.querySelector(".luno-reading-view");
    expect(editorContent).toBeInTheDocument();

    // Verify tag badges are rendered
    expect(screen.getByText("#meeting")).toBeInTheDocument();
  });

  it("renders plain text templates using NoteEditorPreview with TipTap", () => {
    const onCreate = vi.fn();
    const { container } = render(
      <AppSettingsProvider>
        <TemplatesView onCreateWithTemplate={onCreate} notes={[]} />
      </AppSettingsProvider>
    );

    // Switch to Text (.txt) tab or find a .txt template
    const txtFilterBtn = screen.getAllByText(/Plain Text|ข้อความธรรมดา|\.txt/i)[0];
    if (txtFilterBtn) fireEvent.click(txtFilterBtn);

    // Click on a text template card
    const txtCard = screen.getAllByText(/Quick Notes|โน้ตบันทึก|Todo List/i)[0];
    fireEvent.click(txtCard);

    // Verify NoteEditorPreview rendered with TipTap editor classes (not raw monospace div)
    const editorView = container.querySelector(".luno-reading-view");
    expect(editorView).toBeInTheDocument();
  });

  it("renders catalog and template preview page headings without inline icons", () => {
    render(
      <AppSettingsProvider>
        <TemplatesView onCreateWithTemplate={vi.fn()} notes={[]} />
      </AppSettingsProvider>
    );

    const catalogHeading = screen.getByRole("heading", { level: 1 });
    expect(catalogHeading.parentElement?.querySelector("svg")).toBeNull();

    const meetingCard = screen.getAllByText(/Meeting Notes|บันทึกการประชุม/i)[0];
    fireEvent.click(meetingCard);

    const previewHeading = screen.getByRole("heading", { level: 1, name: /Meeting Notes|บันทึกการประชุม/i });
    expect(previewHeading.parentElement?.querySelector("svg")).toBeNull();
  });

  it("renders Canvas templates with live Editor-matching layers instead of static SVG images", async () => {
    const onCreate = vi.fn();
    const { container } = render(
      <AppSettingsProvider>
        <TemplatesView onCreateWithTemplate={onCreate} notes={[]} />
      </AppSettingsProvider>
    );

    // Filter to Canvas templates
    const canvasFilterBtn = screen.getAllByRole("button", { name: /Canvas|แคนวาส/i })[0];
    fireEvent.click(canvasFilterBtn);

    // Click on Process Flowchart template (has pill/rect shapes, formatted markdown, step edges & labels)
    const flowchartCard = screen.getAllByText(/Process Flowchart|ผังกระบวนการ/i)[0];
    fireEvent.click(flowchartCard);

    await waitFor(() => {
      // Uses live CanvasEditorPreview with Editor-matching data attributes (never a static data:image/svg+xml <img>)
      const canvasPreview = container.querySelector('[data-canvas-preview="true"]');
      expect(canvasPreview).toBeInTheDocument();
      expect(canvasPreview?.getAttribute("data-canvas-view")).toBe("true");
      expect(container.querySelector('[data-canvas-viewport="true"]')).toBeInTheDocument();
      expect(container.querySelector('img[src^="data:image/svg+xml"]')).toBeNull();

      // Renders real CanvasNodeCard nodes with TipTap formatted Markdown and vector flowchart shapes
      const nodes = container.querySelectorAll('[data-canvas-node="true"]');
      expect(nodes.length).toBe(7);
      expect(container.querySelectorAll('[data-canvas-shape-svg="true"]').length).toBeGreaterThanOrEqual(4);
      expect(container.querySelectorAll(".luno-reading-view").length).toBeGreaterThanOrEqual(7);
      expect(container.querySelector(".luno-reading-view strong")).toBeTruthy();

      // Renders real CanvasEdgeLayer connectors and edge labels
      const edgeLabels = Array.from(container.querySelectorAll('[data-canvas-edge-label="true"]')).map(
        (el) => el.textContent
      );
      expect(edgeLabels.length).toBe(2);
      expect(container.querySelectorAll("svg g.pointer-events-none > path").length).toBe(7);

      // Keeps preview surface clean without an embedded bottom status bar
      expect(container.querySelector('[data-editor-statusbar="true"]')).toBeNull();
    });

    // Can still switch to Source Code view and inspect JSON Canvas payload
    const codeBtn = screen.getByRole("button", { name: /Source Code|โค้ดต้นฉบับ/i });
    fireEvent.click(codeBtn);
    expect(container.querySelector('[data-canvas-preview="true"]')).toBeNull();
    expect(screen.getByText(/"fromNode": "fc-start"/)).toBeInTheDocument();
  }, 15000);
});
