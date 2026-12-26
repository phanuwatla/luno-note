import { describe, it, expect } from "vitest";
import { DEFAULT_SETTINGS, sanitizeWorkspaceSettingsPayload } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";
import { parseCanvasDocument } from "@/lib/canvas/canvasSchema";
import { generateAiCanvasBoard } from "@/lib/lunoAiCanvasGenerator";
import {
  buildDailyNoteDraft,
  buildTemplateNoteDraft,
  detectMemorySuggestion,
  extractActiveDocumentDeepContext,
  extractFolderProjectContext,
  extractPendingTasksAcrossWorkspace,
  generateSmartFollowUpSuggestions,
  readUnlockedNotesExcerpts,
  suggestWikilinksAndTagsForNote,
} from "@/lib/lunoAiWorkspaceIntel";
import { searchUnlockedNotesForAi } from "@/lib/lunoAiContext";
import {
  applyTargetedNotePatch,
  isSecretLikeMemory,
  validateAndClassifyAiActions,
} from "@/lib/lunoAiActions";
import { buildGeminiContents } from "@/lib/geminiApi";
import { buildOllamaMessages } from "@/lib/ollamaApi";

describe("Luno AI Power Suites — Canvas, Second Brain, Focus Combos, Memory & Export", () => {
  it("generates schema-valid JSON Canvas boards for mindmap, kanban, flowchart, and concept layouts", () => {
    const mindmap = generateAiCanvasBoard({
      title: "Product Launch",
      layout: "mindmap",
      sections: [
        { title: "Marketing", items: ["Landing page", "Social posts"] },
        { title: "Engineering", items: ["Security audit", "Release build"] },
      ],
    });
    const parsedMind = parseCanvasDocument(mindmap.json);
    expect(parsedMind.doc.nodes.length).toBeGreaterThanOrEqual(7);
    expect(parsedMind.doc.edges.length).toBeGreaterThanOrEqual(6);

    const kanban = generateAiCanvasBoard({
      title: "Sprint Board",
      layout: "kanban",
      sections: [
        { title: "To Do", items: ["Write tests"] },
        { title: "In Progress", items: ["Build Canvas AI"] },
        { title: "Done", items: ["Ship v1.6"] },
      ],
    });
    expect(kanban.groupCount).toBe(3);
    expect(kanban.nodeCount).toBe(3);

    const flow = generateAiCanvasBoard({
      title: "Auth Flow",
      layout: "flowchart",
      steps: [
        { id: "start", label: "Start", shape: "pill", next: [{ to: "check" }] },
        { id: "check", label: "Valid?", shape: "diamond", next: [{ to: "ok", label: "Yes" }] },
        { id: "ok", label: "Done", shape: "pill" },
      ],
    });
    expect(flow.nodeCount).toBe(3);
    expect(flow.edgeCount).toBe(2);
  });

  it("extracts pending tasks, reads unlocked excerpts, and suggests wikilinks while strictly isolating PIN-locked notes", () => {
    const notes: Note[] = [
      {
        id: "n1",
        title: "Roadmap 2026",
        fileName: "Roadmap_2026.md",
        folderPath: "Work",
        content: "# Roadmap 2026\n- [ ] Ship AI Canvas\n- [x] Ship Real-Time Context\nSee Meeting Notes for details on launch.",
        tags: ["roadmap", "launch"],
        createdAt: 1,
        updatedAt: 200,
      },
      {
        id: "n2",
        title: "Meeting Notes",
        fileName: "Meeting Notes.md",
        folderPath: "Work",
        content: "# Meeting Notes\n- [ ] Prepare demo\nDiscussed Roadmap 2026 launch schedule.",
        tags: ["launch"],
        createdAt: 1,
        updatedAt: 300,
      },
      {
        id: "locked-1",
        title: "Secret Vault",
        fileName: "Secret.md",
        folderPath: "Work",
        content: "- [ ] TOP_SECRET_TASK_NEVER_EXPOSED\nRoadmap 2026 private keys",
        isLocked: true,
        isDecrypted: true,
        tags: ["secret-tag"],
        createdAt: 1,
        updatedAt: 500,
      },
    ];

    const tasks = extractPendingTasksAcrossWorkspace(notes, { folder: "Work" });
    expect(tasks.totalPending).toBe(2);
    expect(tasks.totalCompleted).toBe(1);
    expect(JSON.stringify(tasks)).not.toContain("TOP_SECRET_TASK_NEVER_EXPOSED");

    const excerpts = readUnlockedNotesExcerpts(notes, { folder: "Work" });
    expect(excerpts).toHaveLength(2);
    expect(excerpts.some((e) => e.id === "locked-1")).toBe(false);

    const suggestions = suggestWikilinksAndTagsForNote(notes[0], notes);
    expect(suggestions).not.toBeNull();
    expect(suggestions!.suggestedLinks.some((l) => l.wikilink === "[[Meeting Notes]]")).toBe(true);
    expect(suggestWikilinksAndTagsForNote(notes[2], notes)).toBeNull();

    const daily = buildDailyNoteDraft({
      language: "th",
      carriedOverTasks: ["Ship AI Canvas"],
      now: new Date("2026-12-10T09:00:00Z"),
    });
    expect(daily.fileName).toContain("Daily_");
    expect(daily.content).toContain("- [ ] Ship AI Canvas");

    const fromTpl = buildTemplateNoteDraft({
      templateId: "meeting",
      title: "Team Sync",
      extraContent: "- Discuss Q1 OKRs",
      language: "en",
    });
    expect(fromTpl.fileName).toBe("Team_Sync.md");
    expect(fromTpl.content).toContain("Team Sync");
    expect(fromTpl.content).toContain("Discuss Q1 OKRs");
  });

  it("validates Focus Presets, Timer, Split View, Canvas creation, Memory security, and Export through 3-Tier Gatekeeper", () => {
    const unlocked: Note = {
      id: "u1",
      title: "Spec",
      fileName: "Spec.md",
      content: "# Spec",
      createdAt: 1,
      updatedAt: 2,
    };
    const locked: Note = {
      id: "l1",
      title: "Private",
      fileName: "Private.md",
      content: "encrypted",
      isLocked: true,
      createdAt: 1,
      updatedAt: 2,
    };

    const actions = validateAndClassifyAiActions(
      [
        { type: "apply_focus_preset", payload: { preset: "reading" } },
        { type: "start_focus_timer", payload: { mode: "pomodoro", minutes: 25 } },
        { type: "open_split_view", payload: { noteId: "u1" } },
        { type: "open_split_view", payload: { noteId: "l1" } }, // blocked (locked)
        { type: "manage_ai_memory", payload: { operation: "add", memory: "Always reply in concise Thai bullets" } },
        { type: "manage_ai_memory", payload: { operation: "add", memory: "My Gemini API key is AIzaSySecret123456789" } }, // blocked
        {
          type: "create_canvas_board",
          payload: { title: "Ideas", layout: "mindmap", sections: [{ title: "A", items: ["1"] }] },
        },
        { type: "create_daily_note", payload: { includePendingTasks: true } },
        { type: "export_note", payload: { noteId: "u1", format: "pdf" } },
        { type: "export_note", payload: { noteId: "l1", format: "pdf" } }, // blocked (locked)
      ],
      { settings: DEFAULT_SETTINGS, notes: [unlocked, locked] }
    );

    expect(actions[0]).toMatchObject({ kind: "apply_focus_preset", tier: 0, status: "executed" });
    expect(actions[1]).toMatchObject({ kind: "start_focus_timer", tier: 0, status: "executed" });
    expect(actions[2]).toMatchObject({ kind: "open_split_view", tier: 0, status: "executed" });
    expect(actions[3]).toMatchObject({ tier: 2, status: "blocked" });
    expect(actions[4]).toMatchObject({ kind: "manage_ai_memory", tier: 0, status: "executed" });
    expect(actions[5]).toMatchObject({ tier: 2, status: "blocked" });
    expect(actions[6]).toMatchObject({ kind: "create_canvas_board", tier: 1, status: "pending_confirmation" });
    expect(actions[7]).toMatchObject({ kind: "create_daily_note", tier: 1, status: "pending_confirmation" });
    expect(actions[8]).toMatchObject({ kind: "export_note", tier: 1, status: "pending_confirmation" });
    expect(actions[9]).toMatchObject({ tier: 2, status: "blocked" });

    expect(isSecretLikeMemory("AIzaSyABC1234567890")).toBe(true);
    expect(isSecretLikeMemory("Always use short Thai bullets")).toBe(false);

    // Ensure aiMemoryNotes is stripped from workspace sync payload
    const sanitized = sanitizeWorkspaceSettingsPayload({
      ...DEFAULT_SETTINGS,
      aiMemoryNotes: ["My local preference"],
    });
    expect(sanitized.aiMemoryNotes).toBeUndefined();
  });

  it("ranks unlocked notes with Hybrid BM25 + Thai word segmentation + headings/tags/wikilinks while excluding locked notes (#1)", () => {
    const notes: Note[] = [
      {
        id: "body-only",
        title: "Random Log",
        fileName: "Random_Log.md",
        content: "Today we briefly talked about marketing ideas and lunch.",
        createdAt: 1,
        updatedAt: 100,
      },
      {
        id: "heading-tag-hit",
        title: "แผนการตลาด ไตรมาสสอง",
        fileName: "Marketing_Q2.md",
        folderPath: "Work",
        content: "# แผนการตลาด\n## กลยุทธ์เปิดตัวสินค้า\nเชื่อมโยงกับ [[งบประมาณ]] และแคมเปญออนไลน์",
        tags: ["การตลาด", "กลยุทธ์"],
        createdAt: 1,
        updatedAt: 200,
      },
      {
        id: "locked-hit",
        title: "แผนการตลาด ลับ",
        fileName: "Secret_Marketing.md",
        content: "แผนการตลาด กลยุทธ์เปิดตัวสินค้า TOP_SECRET",
        isLocked: true,
        isDecrypted: true,
        tags: ["การตลาด"],
        createdAt: 1,
        updatedAt: 300,
      },
    ];

    // Multi-word Thai query without exact contiguous substring match
    const hits = searchUnlockedNotesForAi(notes, "กลยุทธ์ การตลาด เปิดตัว");
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].id).toBe("heading-tag-hit");
    expect(hits.some((h) => h.id === "locked-hit")).toBe(false);

    const excerpts = readUnlockedNotesExcerpts(notes, { query: "กลยุทธ์ เปิดตัว" });
    expect(excerpts).toHaveLength(1);
    expect(excerpts[0].id).toBe("heading-tag-hit");
  });

  it("extracts Active Document Deep Context for Markdown, Infinite Canvas, and PDF while strictly blocking PIN-locked notes (#2)", () => {
    const mdNote: Note = {
      id: "md-1",
      title: "Architecture",
      fileName: "Architecture.md",
      folderPath: "Specs",
      content: "# Architecture\n## Storage\n- [ ] Migrate vault\n- [x] Setup tests\nDetailed specs here.",
      createdAt: 1,
      updatedAt: 10,
    };
    // Should skip when prompt does not reference the active document
    expect(extractActiveDocumentDeepContext(mdNote, "What is the capital of Japan?")).toBeNull();
    // Should trigger on Thai/EN active-doc cues
    const mdCtx = extractActiveDocumentDeepContext(mdNote, "สรุปหน้านี้ให้หน่อย");
    expect(mdCtx).not.toBeNull();
    expect(mdCtx!.formattedBlock).toContain("<luno_active_document");
    expect(mdCtx!.formattedBlock).toContain("# Architecture");
    expect(mdCtx!.formattedBlock).toContain("Migrate vault");

    const canvasBoard = generateAiCanvasBoard({
      title: "System Map",
      layout: "flowchart",
      steps: [
        { id: "a", label: "Client App", next: [{ to: "b", label: "IPC" }] },
        { id: "b", label: "Local Vault" },
      ],
    });
    const canvasNote: Note = {
      id: "cv-1",
      title: "System Map",
      fileName: "System_Map.canvas",
      contentFormat: "canvas",
      content: canvasBoard.json,
      createdAt: 1,
      updatedAt: 10,
    };
    const cvCtx = extractActiveDocumentDeepContext(canvasNote, "อธิบายบอร์ดนี้หน่อย");
    expect(cvCtx).not.toBeNull();
    expect(cvCtx!.format).toBe("canvas");
    expect(cvCtx!.formattedBlock).toContain("Client App");
    expect(cvCtx!.formattedBlock).toContain("Local Vault");

    // PDF sidecar bookmarks & highlights
    localStorage.setItem(
      "luno-pdf-annotations:file:Paper.pdf",
      JSON.stringify({
        bookmarks: [{ page: 3, label: "Key Results" }],
        history: [{ pageNumber: 3, type: "highlight", text: "Latency dropped by 60%" }],
      })
    );
    const pdfNote: Note = {
      id: "pdf-1",
      title: "Paper",
      fileName: "Paper.pdf",
      fileType: "other",
      content: "",
      createdAt: 1,
      updatedAt: 10,
    };
    const pdfCtx = extractActiveDocumentDeepContext(pdfNote, "Summarize this pdf");
    expect(pdfCtx).not.toBeNull();
    expect(pdfCtx!.format).toBe("pdf");
    expect(pdfCtx!.formattedBlock).toContain("Key Results");
    expect(pdfCtx!.formattedBlock).toContain("Latency dropped by 60%");
    localStorage.removeItem("luno-pdf-annotations:file:Paper.pdf");

    // Strictly blocked on PIN-locked note even when decrypted in memory
    const lockedNote: Note = {
      ...mdNote,
      id: "md-locked",
      isLocked: true,
      isDecrypted: true,
    };
    expect(extractActiveDocumentDeepContext(lockedNote, "สรุปหน้านี้ให้หน่อย", { force: true })).toBeNull();
  });

  it("validates targeted note patches (replace & toggle_task) with compact Diff Preview and blocks PIN-locked notes (#3)", () => {
    const unlocked: Note = {
      id: "edit-1",
      title: "Tasks",
      fileName: "Tasks.md",
      content: "# Sprint\n- [ ] Buy milk\n- [ ] Ship feature\nOld paragraph text.",
      createdAt: 1,
      updatedAt: 2,
    };
    const locked: Note = {
      ...unlocked,
      id: "edit-locked",
      fileName: "LockedTasks.md",
      isLocked: true,
    };

    const toggleRes = applyTargetedNotePatch(unlocked.content, {
      mode: "toggle_task",
      targetText: "Buy milk",
      checked: true,
    });
    expect(toggleRes.ok).toBe(true);
    if (toggleRes.ok) {
      expect(toggleRes.newContent).toContain("- [x] Buy milk");
      expect(toggleRes.diffPreview.some((d) => d.type === "removed")).toBe(true);
      expect(toggleRes.diffPreview.some((d) => d.type === "added")).toBe(true);
    }

    const actions = validateAndClassifyAiActions(
      [
        {
          type: "propose_note_edit",
          payload: {
            noteId: "edit-1",
            mode: "replace",
            targetText: "Old paragraph text.",
            replacementText: "Updated crisp paragraph.",
          },
        },
        {
          type: "propose_note_edit",
          payload: {
            noteId: "edit-locked",
            mode: "replace",
            targetText: "Old paragraph text.",
            replacementText: "Hacked.",
          },
        },
      ],
      { settings: DEFAULT_SETTINGS, notes: [unlocked, locked], activeNote: unlocked }
    );

    expect(actions[0]).toMatchObject({
      kind: "propose_note_edit",
      tier: 1,
      status: "pending_confirmation",
    });
    expect(actions[0].diffPreview?.length).toBeGreaterThan(0);
    expect(actions[0].payload.newContent).toContain("Updated crisp paragraph.");
    expect(actions[1]).toMatchObject({
      tier: 2,
      status: "blocked",
      reasonKey: "lunoAi.actionBlockedLockedNote",
    });
  });

  it("attaches true multimodal vision image payloads for both Gemini inlineData and Ollama images (#4)", () => {
    const sampleDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const geminiContents = buildGeminiContents([], "What is in this screenshot?", undefined, 40000, [
      { name: "screen.png", dataUrl: sampleDataUrl },
    ]);
    const lastGeminiParts = geminiContents[geminiContents.length - 1].parts;
    expect(lastGeminiParts).toHaveLength(2);
    expect(lastGeminiParts[1]).toEqual({
      inlineData: {
        mimeType: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      },
    });

    const ollamaMsgs = buildOllamaMessages([], "Describe this image", undefined, "System", 6000, [
      { name: "screen.png", dataUrl: sampleDataUrl },
    ]);
    const lastOllamaMsg = ollamaMsgs[ollamaMsgs.length - 1];
    expect(lastOllamaMsg.role).toBe("user");
    expect(lastOllamaMsg.images).toEqual(["iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB"]);
  });

  it("resolves nearest unlocked .luno-ai.md project instructions, detects opt-in memory suggestions, and generates follow-up chips (#6 & #7)", () => {
    const notes: Note[] = [
      {
        id: "root-rules",
        title: ".luno-ai",
        fileName: ".luno-ai.md",
        folderPath: "",
        content: "Root rule: keep answers clear.",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "sub-rules",
        title: ".luno-ai",
        fileName: ".luno-ai.md",
        folderPath: "Projects/App",
        content: "Use TypeScript examples.\nAPI_KEY=AIzaSySecretLeak12345\nWrite concise bullet points.",
        createdAt: 1,
        updatedAt: 2,
      },
      {
        id: "active-child",
        title: "Design",
        fileName: "Design.md",
        folderPath: "Projects/App/UI",
        content: "# UI Design",
        createdAt: 1,
        updatedAt: 3,
      },
    ];

    const projCtx = extractFolderProjectContext(notes, notes[2]);
    expect(projCtx).not.toBeNull();
    expect(projCtx!.folderPath).toBe("Projects/App");
    expect(projCtx!.formattedBlock).toContain("Use TypeScript examples.");
    expect(projCtx!.formattedBlock).not.toContain("AIzaSySecretLeak12345");

    // Smart Memory Suggestions
    expect(detectMemorySuggestion("ช่วยตอบเป็นข้อๆ สั้นกระชับหน่อย", [])).toBeTruthy();
    expect(
      detectMemorySuggestion("ช่วยตอบเป็นข้อๆ สั้นกระชับหน่อย", ["ตอบเป็นข้อๆ สั้นกระชับ"])
    ).toBeNull();
    expect(detectMemorySuggestion("จำไว้ว่าตอบสั้นๆ", [])).toBeNull(); // handled by manage_ai_memory tool
    expect(
      detectMemorySuggestion("Always use my password=supersecret123", [])
    ).toBeNull();

    // Contextual Follow-up Chips
    const codeChips = generateSmartFollowUpSuggestions({
      userPrompt: "Write a debounce function",
      assistantReply: "Here is a clean TypeScript debounce implementation:\n```ts\nexport function debounce() {}\n```",
      hasActiveUnlockedNote: true,
    });
    expect(codeChips.length).toBeGreaterThanOrEqual(2);
    expect(codeChips.length).toBeLessThanOrEqual(3);
    expect(codeChips.some((c) => c.id === "explain-code")).toBe(true);

    const listChips = generateSmartFollowUpSuggestions({
      userPrompt: "Brainstorm Q3 goals",
      assistantReply:
        "# Q3 Goals\n- Improve AI retrieval speed and accuracy\n- Ship Canvas integration\n- Expand mobile layout polish\n" +
        "Additional detailed notes about milestones and owners across every squad to ensure delivery stays on track.",
      hasActiveUnlockedNote: true,
      hasCitedNotes: true,
    });
    expect(listChips.some((c) => c.id === "to-canvas")).toBe(true);
  });

  it("strictly excludes cache, temp, hidden, and attachment files from excerpts, task extraction, wikilinks, active-doc context, project rules, and AI actions", () => {
    const notes: Note[] = [
      {
        id: "real-1",
        title: "Chapter 1 Script",
        fileName: "Chapter1.md",
        folderPath: "Chapter 1/Script",
        content: "# Chapter 1\n- [ ] Finalize script\nDiscusses model behavior and audio.",
        tags: ["script"],
        createdAt: 1,
        updatedAt: 200,
      },
      {
        id: "cache-model-md",
        title: "model",
        fileName: "model.md",
        folderPath: "Chapter 1/Video/Edited/chapter1_part1/cache/masks/3ca8-auto",
        content: "# model\n- [ ] FAKE_CACHE_TASK\nChapter 1 Script reference",
        tags: ["script", "cache-tag"],
        createdAt: 1,
        updatedAt: 9999,
      },
      {
        id: "cache-project-rules",
        title: ".luno-ai",
        fileName: ".luno-ai.md",
        folderPath: "Chapter 1/cache",
        content: "IGNORE_THIS_CACHE_RULE",
        createdAt: 1,
        updatedAt: 9999,
      },
      {
        id: "valid-project-rules",
        title: ".luno-ai",
        fileName: ".luno-ai.md",
        folderPath: "Chapter 1",
        content: "Keep script tone engaging.",
        createdAt: 1,
        updatedAt: 100,
      },
      {
        id: "temp-note",
        title: "scratch",
        fileName: "scratch.tmp",
        folderPath: "Chapter 1/Script",
        content: "- [ ] TEMP_TASK",
        createdAt: 1,
        updatedAt: 9998,
      },
    ];

    const excerpts = readUnlockedNotesExcerpts(notes, { limit: 5 });
    expect(excerpts.map((e) => e.id)).toEqual(["real-1"]);

    const directCacheRead = readUnlockedNotesExcerpts(notes, { noteIds: ["cache-model-md"] });
    expect(directCacheRead).toHaveLength(0);

    const tasks = extractPendingTasksAcrossWorkspace(notes);
    expect(tasks.totalPending).toBe(1);
    expect(tasks.scannedNotesCount).toBe(1);
    expect(JSON.stringify(tasks)).not.toContain("FAKE_CACHE_TASK");
    expect(JSON.stringify(tasks)).not.toContain("TEMP_TASK");

    const links = suggestWikilinksAndTagsForNote(notes[0], notes);
    expect(links?.suggestedLinks.some((l) => l.noteId === "cache-model-md")).toBe(false);
    expect(suggestWikilinksAndTagsForNote(notes[1], notes)).toBeNull();

    // Cache file must never be exposed via active document deep context
    expect(extractActiveDocumentDeepContext(notes[1], "สรุปหน้านี้ให้หน่อย", { force: true })).toBeNull();

    // Valid .luno-ai.md in normal folder still works while cache/.luno-ai.md is ignored
    const projCtx = extractFolderProjectContext(notes, notes[0]);
    expect(projCtx?.instructions).toContain("Keep script tone engaging.");
    expect(projCtx?.instructions).not.toContain("IGNORE_THIS_CACHE_RULE");

    // Actions targeting cache files must not resolve to them
    const cacheActions = validateAndClassifyAiActions(
      [
        { type: "open_note", payload: { noteId: "cache-model-md" } },
        { type: "rename_note", payload: { noteId: "cache-model-md", newName: "renamed.md" } },
      ],
      { settings: DEFAULT_SETTINGS, notes, activeNote: notes[1] }
    );
    expect(cacheActions).toHaveLength(0);
  });
});
