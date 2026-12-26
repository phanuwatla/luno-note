import { describe, expect, it, beforeEach } from "vitest";
import { agentCursorController } from "@/hooks/useAgentCursor";
import {
  lunoAgentRunner,
  MAX_AGENT_STEPS,
  patchMarkdownSection,
  resolveAgentCursorTargetForAction,
  toggleMarkdownTaskItem,
} from "@/lib/lunoAgentRunner";
import { validateAndClassifyAiActions } from "@/lib/lunoAiActions";
import { DEFAULT_SETTINGS } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";

describe("lunoAgentRunner & non-intrusive cursor", () => {
  beforeEach(() => {
    lunoAgentRunner.reset();
    agentCursorController.setAgentModeEnabled(false);
    agentCursorController.hide();
  });

  it("patchMarkdownSection updates only the targeted heading body", () => {
    const md = [
      "# Project Plan",
      "",
      "## Tasks",
      "- [ ] Old task",
      "",
      "## Notes",
      "Keep this intact.",
    ].join("\n");

    const res = patchMarkdownSection(md, "Tasks", "- [x] Done task\n- [ ] Next task");
    expect(res.matched).toBe(true);
    expect(res.updated).toContain("- [x] Done task");
    expect(res.updated).toContain("## Notes\nKeep this intact.");
    expect(res.updated).not.toContain("- [ ] Old task");

    const missing = patchMarkdownSection(md, "Nonexistent", "abc");
    expect(missing.matched).toBe(false);
    expect(missing.updated).toBe(md);
  });

  it("toggleMarkdownTaskItem toggles or sets checklist items cleanly", () => {
    const md = "- [ ] Buy milk\n- [x] Send email";
    const toggled = toggleMarkdownTaskItem(md, "buy milk");
    expect(toggled.matched).toBe(true);
    expect(toggled.updated).toBe("- [x] Buy milk\n- [x] Send email");

    const unchecked = toggleMarkdownTaskItem(toggled.updated, "send email", false);
    expect(unchecked.matched).toBe(true);
    expect(unchecked.updated).toBe("- [x] Buy milk\n- [ ] Send email");
  });

  it("resolveAgentCursorTargetForAction respects split-only, follow-active, and minimal policies", () => {
    const sampleNote: Note = {
      id: "note-1",
      title: "Demo",
      fileName: "Demo.md",
      content: "# Demo\nHello",
      folderPath: "",
      tags: [],
      isFavorite: false,
      createdAt: 1,
      updatedAt: 1,
    };

    const [openAction] = validateAndClassifyAiActions(
      [{ type: "open_note", payload: { noteId: "note-1" } }],
      { settings: DEFAULT_SETTINGS, notes: [sampleNote], activeNote: sampleNote }
    );
    expect(openAction).toBeDefined();

    expect(resolveAgentCursorTargetForAction(openAction, "minimal")).toBeNull();
    expect(resolveAgentCursorTargetForAction(openAction, "split-only")?.scope).toBe("split");

    const [editAction] = validateAndClassifyAiActions(
      [{ type: "patch_note_section", payload: { noteId: "note-1", section: "Demo", content: "Updated" } }],
      { settings: DEFAULT_SETTINGS, notes: [sampleNote], activeNote: sampleNote }
    );
    expect(editAction.kind).toBe("patch_note_section");
    expect(editAction.tier).toBe(1);
    expect(resolveAgentCursorTargetForAction(editAction, "follow-active")?.scope).toBe("main");
  });

  it("lunoAgentRunner enforces MAX_AGENT_STEPS and aborts cleanly", () => {
    const signal = lunoAgentRunner.startRun(MAX_AGENT_STEPS);
    expect(signal.aborted).toBe(false);

    for (let i = 0; i < MAX_AGENT_STEPS; i++) {
      const step = lunoAgentRunner.pushStep("test", `Step ${i + 1}`);
      expect(step).not.toBeNull();
    }
    expect(lunoAgentRunner.pushStep("test", "Overflow")).toBeNull();

    agentCursorController.moveToPoint({ x: 40, y: 50, label: "Working", scope: "split" });
    expect(agentCursorController.getState().visible).toBe(true);

    lunoAgentRunner.abort();
    expect(signal.aborted).toBe(true);
    expect(lunoAgentRunner.getState().phase).toBe("aborted");
    expect(agentCursorController.getState().visible).toBe(false);
  });

  it("agentCursorController yields immediately on user activity", () => {
    agentCursorController.moveToPoint({ x: 100, y: 120, label: "Reading", scope: "main" });
    expect(agentCursorController.getState().visible).toBe(true);
    expect(agentCursorController.getState().yielded).toBe(false);

    agentCursorController.notifyUserActivity();
    expect(agentCursorController.getState().yielded).toBe(true);
  });

  it("keeps cursor visible after lunoAgentRunner.complete() so auto-fade can run, and falls back from split to main when Split View is closed", () => {
    lunoAgentRunner.startRun();
    agentCursorController.moveToPoint({ x: 60, y: 70, label: "Applying", scope: "main", click: true });
    lunoAgentRunner.complete();
    expect(agentCursorController.getState().visible).toBe(true);

    const mainPane = document.createElement("div");
    mainPane.setAttribute("data-agent-scope", "main");
    mainPane.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    document.body.appendChild(mainPane);

    try {
      const moved = agentCursorController.moveToSelector({
        selector: '[data-agent-scope="split"]',
        scope: "split",
        label: "Fallback test",
        click: true,
      });
      expect(moved).toBe(true);
      expect(agentCursorController.getState().visible).toBe(true);
      expect(agentCursorController.getState().scope).toBe("main");
      expect(agentCursorController.getState().label).toBe("Fallback test");
    } finally {
      mainPane.remove();
    }
  });

  it("disables and immediately hides cursor when Agent mode is off", () => {
    agentCursorController.setAgentModeEnabled(true);
    agentCursorController.moveToPoint({ x: 50, y: 60, label: "Working", scope: "main" });
    expect(agentCursorController.getState().agentModeEnabled).toBe(true);
    expect(agentCursorController.getState().visible).toBe(true);

    agentCursorController.setAgentModeEnabled(false);
    expect(agentCursorController.getState().agentModeEnabled).toBe(false);
    expect(agentCursorController.getState().visible).toBe(false);
  });

  it("supports turn-scoped auto-agent cursor activation without overriding manual mode", () => {
    // Manual mode is OFF initially
    expect(agentCursorController.isAgentModeEnabled()).toBe(false);

    // Auto-agent turn activates cursor temporarily
    const release = agentCursorController.beginAutoAgentTurn();
    expect(agentCursorController.isAgentModeEnabled()).toBe(true);

    agentCursorController.moveToPoint({ x: 80, y: 90, label: "Auto Agent", scope: "split", click: true });
    expect(agentCursorController.getState().visible).toBe(true);

    // Releasing while visible preserves brief auto-fade hold until hide/fade finishes
    release();
    release(); // idempotent
    expect(agentCursorController.getState().visible).toBe(true);
    expect(agentCursorController.isAgentModeEnabled()).toBe(true);

    // Explicit hide clears hold and returns agentModeEnabled to manual (false)
    agentCursorController.hide();
    expect(agentCursorController.isAgentModeEnabled()).toBe(false);
    expect(agentCursorController.getState().visible).toBe(false);

    // If manual Agent mode is enabled during an auto turn, releasing must NOT disable manual mode
    const release2 = agentCursorController.beginAutoAgentTurn();
    agentCursorController.setAgentModeEnabled(true);
    release2();
    expect(agentCursorController.isAgentModeEnabled()).toBe(true);
  });
});
