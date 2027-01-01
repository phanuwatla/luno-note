import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LunoAiActionCard } from "./LunoAiActionCard";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ValidatedAiAction } from "@/lib/lunoAiActions";

function renderCard(ui: React.ReactElement) {
  return render(
    <TooltipProvider>
      <AppSettingsProvider>{ui}</AppSettingsProvider>
    </TooltipProvider>
  );
}

describe("LunoAiActionCard (Document Artifact Card)", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  beforeEach(() => {
    storageMap.clear();
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({ language: "en", showFileExtensions: false })
    );
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
  });

  it("renders a Document Artifact Card with formatted Markdown preview, expand toggle, and contextual Create note CTA", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const fullMarkdown = [
      "# ประวัติสมเด็จพระเจ้าตากสินมหาราช",
      "",
      "## 1. ข้อมูลส่วนพระองค์",
      "* **พระนามเดิม:** สิน",
      "* **พระราชสมภพ:** วันอาทิตย์ที่ 23 มีนาคม พ.ศ. 2277",
      "",
      "## 2. พระราชกรณียกิจสำคัญ",
      "* ทรงกอบกู้เอกราชของชาติไทยหลังการเสียกรุงศรีอยุธยาครั้งที่ 2",
      "* ทรงสถาปนากรุงธนบุรีเป็นราชธานีใหม่",
    ].join("\n");

    const action: ValidatedAiAction = {
      id: "act-create-1",
      kind: "create_note",
      tier: 1,
      status: "pending_confirmation",
      payload: {
        fileName: "ประวัติสมเด็จพระเจ้าตากสินมหาราช.md",
        content: fullMarkdown,
        folderPath: "History",
      },
      summaryKey: "lunoAi.actionSummaryCreateNoteInFolder",
      summaryVars: {
        name: "ประวัติสมเด็จพระเจ้าตากสินมหาราช.md",
        folder: "History",
      },
      previewText: fullMarkdown.slice(0, 120),
    };

    const { container } = renderCard(
      <LunoAiActionCard
        action={action}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    // Hero filename (respects showFileExtensions = false) & plain file format label (not a pill badge)
    const heading = screen.getByRole("heading", { level: 4 });
    expect(heading).toHaveTextContent("ประวัติสมเด็จพระเจ้าตากสินมหาราช");
    expect(heading.textContent).not.toContain(".md");
    const formatLabel = screen.getByText("Markdown");
    expect(formatLabel).toBeInTheDocument();
    expect(formatLabel.className).not.toContain("rounded-full");
    expect(formatLabel.className).not.toContain("bg-primary");

    // Leading icon renders bare without tinted background box wrapper
    const headerLeft = heading.parentElement;
    const headerIcon = headerLeft?.querySelector("svg");
    expect(headerIcon).not.toBeNull();
    expect(headerIcon?.parentElement).toBe(headerLeft);

    // Rendered Markdown preview (HTML headings & bold instead of raw # and **)
    const previewContainer = container.querySelector('[data-luno-ai-doc-preview="true"]');
    expect(previewContainer).not.toBeNull();
    expect(previewContainer?.querySelector("h1")?.textContent).toContain(
      "ประวัติสมเด็จพระเจ้าตากสินมหาราช"
    );
    expect(previewContainer?.querySelector("strong")?.textContent).toBe("พระนามเดิม:");
    expect(previewContainer?.textContent).not.toContain("## 1.");
    expect(previewContainer?.textContent).not.toContain("**พระนามเดิม:**");

    // Destination folder metadata
    expect(screen.getByText(/Folder: History/)).toBeInTheDocument();

    // Expand / Collapse full preview toggle
    const expandBtn = screen.getByRole("button", { name: "Show full preview" });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandBtn);
    const collapseBtn = screen.getByRole("button", { name: "Collapse preview" });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    // Contextual Confirm & Cancel buttons
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create note" }));
    });
    expect(onConfirm).toHaveBeenCalledWith(action);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledWith(action);
  });

  it("uses human-readable previewText instead of raw JSON for create_canvas_board", () => {
    const action: ValidatedAiAction = {
      id: "act-canvas-1",
      kind: "create_canvas_board",
      tier: 1,
      status: "pending_confirmation",
      payload: {
        fileName: "Roadmap.canvas",
        content: '{"nodes":[{"id":"1","text":"secret-raw-json"}]}',
        folderPath: "",
      },
      summaryKey: "lunoAi.actionSummaryCreateCanvas",
      summaryVars: { name: "Roadmap.canvas", layout: "mindmap" },
      previewText: "Mindmap with 5 nodes and 4 edges",
    };

    const { container } = renderCard(<LunoAiActionCard action={action} />);

    expect(screen.getByText("Canvas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create canvas" })).toBeInTheDocument();
    expect(container.textContent).toContain("Mindmap with 5 nodes and 4 edges");
    expect(container.textContent).not.toContain("secret-raw-json");
  });

  it("renders integrated diff preview for propose_note_edit", () => {
    const action: ValidatedAiAction = {
      id: "act-diff-1",
      kind: "propose_note_edit",
      tier: 1,
      status: "pending_confirmation",
      payload: {
        noteId: "n-1",
        fileName: "tasks.md",
        newContent: "- [x] Ship UI",
      },
      summaryKey: "lunoAi.actionSummaryProposeEdit",
      summaryVars: { name: "tasks.md", added: 1, removed: 1 },
      diffPreview: [
        { type: "removed", text: "- [ ] Ship UI" },
        { type: "added", text: "- [x] Ship UI" },
      ],
    };

    const { container } = renderCard(<LunoAiActionCard action={action} />);

    expect(container.querySelector('[data-luno-ai-diff-preview="true"]')).not.toBeNull();
    expect(screen.getByText("Markdown")).toBeInTheDocument();
    expect(screen.getByText("Version snapshot saved before applying")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply changes" })).toBeInTheDocument();
  });

  it("renders destructive card styling and Move to Trash CTA for move_note_to_trash", async () => {
    const onConfirm = vi.fn();
    const action: ValidatedAiAction = {
      id: "act-trash-1",
      kind: "move_note_to_trash",
      tier: 1,
      status: "pending_confirmation",
      payload: { noteId: "n-2", fileName: "old-draft.md" },
      summaryKey: "lunoAi.actionSummaryMoveToTrash",
      summaryVars: { name: "old-draft.md" },
    };

    renderCard(<LunoAiActionCard action={action} onConfirm={onConfirm} />);

    expect(screen.getByRole("heading", { level: 4 })).toHaveTextContent("old-draft");
    expect(screen.getByText("Markdown")).toBeInTheDocument();
    const deleteBtn = screen.getByRole("button", { name: "Move to Trash" });
    await act(async () => {
      fireEvent.click(deleteBtn);
    });
    expect(onConfirm).toHaveBeenCalledWith(action);
  });

  it("renders Thai localization and displays file extension when showFileExtensions is enabled", () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({ language: "th", showFileExtensions: true })
    );

    const action: ValidatedAiAction = {
      id: "act-th-1",
      kind: "create_note",
      tier: 1,
      status: "pending_confirmation",
      payload: {
        fileName: "สรุปการประชุม.md",
        content: "# สรุปการประชุม\n- รายการที่ 1",
        folderPath: "",
      },
      summaryKey: "lunoAi.actionSummaryCreateNote",
      summaryVars: { name: "สรุปการประชุม.md" },
      previewText: "# สรุปการประชุม\n- รายการที่ 1",
    };

    renderCard(<LunoAiActionCard action={action} />);

    expect(screen.getByRole("heading", { level: 4 })).toHaveTextContent("สรุปการประชุม.md");
    expect(screen.getByText("มาร์กดาวน์")).toBeInTheDocument();
    expect(screen.getByText(/โฟลเดอร์หลัก/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "สร้างโน้ต" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ยกเลิก" })).toBeInTheDocument();
  });

  it("renders compact receipt strip with 1-click Undo for executed actions", async () => {
    const onUndo = vi.fn();
    const action: ValidatedAiAction = {
      id: "act-done-1",
      kind: "update_settings",
      tier: 0,
      status: "executed",
      payload: { colorScheme: "dark" },
      undoSnapshot: { colorScheme: "light" },
      summaryKey: "lunoAi.actionSummaryUpdateSettings",
      summaryVars: { changes: "Dark mode" },
    };

    renderCard(<LunoAiActionCard action={action} onUndo={onUndo} />);

    expect(screen.getByText("Applied in Luno Note")).toBeInTheDocument();
    const undoBtn = screen.getByRole("button", { name: "Undo" });
    await act(async () => {
      fireEvent.click(undoBtn);
    });
    expect(onUndo).toHaveBeenCalledWith(action);
  });

  it("renders task list checkboxes, nested subtasks, wikilinks, hashtags, and strips YAML frontmatter in document previews", () => {
    const taskMarkdown = [
      "---",
      "icon: lucide:CheckSquare",
      "tags:",
      "  - tasks",
      "---",
      "# สรุปงานที่ยังไม่ทำ",
      "",
      "### 1. งานพัฒนาโปรแกรม Luno Note (จาก `review.md`)",
      "- [ ] แก้ไขปัญหาไฟล์หายชั่วคราว #bug",
      "- [x] พัฒนาระบบ Comments",
      "  - [ ] รองรับการแก้ไขคอมเมนต์",
      "- [ ] เชื่อมโยงกับ [[Roadmap]]",
    ].join("\n");

    const action: ValidatedAiAction = {
      id: "act-tasks-1",
      kind: "create_note",
      tier: 1,
      status: "pending_confirmation",
      payload: {
        fileName: "สรุปงานที่ยังไม่ทำ.md",
        content: taskMarkdown,
        folderPath: "",
      },
      summaryKey: "lunoAi.actionSummaryCreateNote",
      summaryVars: { name: "สรุปงานที่ยังไม่ทำ.md" },
      previewText: taskMarkdown.slice(0, 120),
    };

    const { container } = renderCard(<LunoAiActionCard action={action} />);
    const previewContainer = container.querySelector('[data-luno-ai-doc-preview="true"]');
    expect(previewContainer).not.toBeNull();

    // Frontmatter is stripped from body preview
    expect(previewContainer?.textContent).not.toContain("lucide:CheckSquare");

    // Checkboxes rendered for all top-level and nested task items
    const checkboxes = Array.from(
      previewContainer?.querySelectorAll('ul[data-type="taskList"] li[data-type="taskItem"] label.task-checkbox-label input[type="checkbox"]') || []
    ) as HTMLInputElement[];
    expect(checkboxes).toHaveLength(4);
    expect(checkboxes.map((cb) => cb.checked)).toEqual([false, true, false, false]);
    expect(checkboxes.every((cb) => cb.disabled)).toBe(true);

    // Inline hashtag badge & wikilink match Editor rendering
    expect(previewContainer?.querySelector(".inline-tag-badge")?.textContent).toBe("#bug");
    expect(previewContainer?.querySelector('a[data-wikilink="Roadmap"]')?.textContent).toBe("Roadmap");

    // Regression guard: Luno AI borderless input reset in src/index.css must exclude type="checkbox"
    const cssContent = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    expect(cssContent).not.toMatch(/\[data-luno-ai-view="true"\]\s+input\s*,/);
    expect(cssContent).not.toMatch(/\[data-luno-ai-view="true"\]\s+input:(?:focus|focus-visible|hover)/);
    expect(cssContent).toContain('[data-luno-ai-view="true"] input:not([type="checkbox"])');
    expect(cssContent).toContain(".editor-markdown-content .task-checkbox-label input[type=\"checkbox\"]");
  });
});
