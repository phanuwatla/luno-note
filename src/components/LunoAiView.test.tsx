import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import fs from "fs";
import path from "path";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import LunoAiView, {
  WorkspaceFolderTree,
  WorkspaceNoteIcon,
  WorkspaceFolderIcon,
  AttachedFileChipIcon,
  getSessionLastModified,
  compareChatSessions,
  type ChatSession,
} from "./LunoAiView";
import AiAssistantPanel from "./AiAssistantPanel";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toast, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import type { Note } from "@/hooks/useNotes";
import {
  LUNO_AI_CLICK_ANIMATIONS,
  clearLunoAiClickAnimationCache,
  isLunoAiClickAnimationLoaded,
  type LunoAiClickAnimationId,
} from "@/lib/lunoAiClickAnimations";
import {
  GINO_SNEAK_PEEK_DURATION_MS,
  hasPlayedGinoSneakPeekInSession,
  isGinoSneakPeekLoaded,
  markGinoSneakPeekAutoPlayed,
  resetGinoSneakPeekState,
} from "@/lib/ginoSneakPeek";

describe("LunoAiView Workspace Note and Folder Icons", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => { storageMap.set(key, String(value)); },
    removeItem: (key: string) => { storageMap.delete(key); },
    clear: () => { storageMap.clear(); },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() { return storageMap.size; },
  };

  beforeEach(() => {
    storageMap.clear();
    resetGinoSneakPeekState();
    markGinoSneakPeekAutoPlayed();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
  });

  it("renders custom note emoji icon in WorkspaceNoteIcon", () => {
    const note: Note = {
      id: "note-1",
      title: "Review",
      fileName: "review.md",
      content: "",
      icon: "🚀",
      iconColor: "#ef4444",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceNoteIcon note={note} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("🚀")).toBeInTheDocument();
  });

  it("renders custom file icon from settings.fileIcons in WorkspaceNoteIcon", () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        fileIcons: {
          "sample.mp3": { icon: "🎵", color: "#3b82f6" },
        },
      })
    );

    const note: Note = {
      id: "note-audio",
      title: "Audio",
      fileName: "sample.mp3",
      content: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceNoteIcon note={note} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("🎵")).toBeInTheDocument();
  });

  it("renders custom folder icon from settings.folderIcons in WorkspaceFolderIcon", () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        folderIcons: {
          "Chapter 1": { icon: "🎨", color: "#f59e0b" },
        },
      })
    );

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceFolderIcon path="Chapter 1" isOpen={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("🎨")).toBeInTheDocument();
  });

  it("renders custom note and folder icons inside WorkspaceFolderTree", () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        folderIcons: {
          "Chapter 1": { icon: "📁✨", color: "#10b981" },
        },
      })
    );

    const testNotes: Note[] = [
      {
        id: "n1",
        title: "My Note",
        fileName: "review.md",
        content: "",
        icon: "📝⭐",
        folderPath: "Chapter 1",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: "n2",
        title: "Audio File",
        fileName: "Sample MP3 audio files.mp3",
        content: "",
        folderPath: "Chapter 1",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceFolderTree
            notes={testNotes}
            actionType="attach"
            onSelectNote={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Custom folder icon
    expect(screen.getByText("📁✨")).toBeInTheDocument();
    // Folder name
    expect(screen.getByText("Chapter 1")).toBeInTheDocument();

    // Click folder to expand
    fireEvent.click(screen.getByText("Chapter 1"));

    // Custom note icon
    expect(screen.getByText("📝⭐")).toBeInTheDocument();
    // Note filename
    expect(screen.getByText("review")).toBeInTheDocument();
  });

  it("remembers expanded/collapsed folder state in localStorage across modal re-renders", () => {
    const testNotes: Note[] = [
      {
        id: "n1",
        title: "Test Note",
        fileName: "notes.md",
        content: "",
        folderPath: "Docs",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    // First render: Docs is collapsed by default
    const { unmount } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceFolderTree
            notes={testNotes}
            actionType="attach"
            openedFolderName="workspace-a"
            onSelectNote={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("Docs")).toBeInTheDocument();
    expect(screen.queryByText("notes")).not.toBeInTheDocument();

    // Click Docs to expand
    fireEvent.click(screen.getByText("Docs"));
    expect(screen.getByText("notes")).toBeInTheDocument();

    // Verify localStorage has saved the open folder
    const saved = JSON.parse(storageMap.get("luno_open_folders_workspace-a") || "[]");
    expect(saved).toContain("Docs");

    // Close / unmount modal (simulating closing dialog)
    unmount();

    // Reopen modal: Should restore open folder state from localStorage
    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceFolderTree
            notes={testNotes}
            actionType="attach"
            openedFolderName="workspace-a"
            onSelectNote={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // It should already be expanded!
    expect(screen.getByText("notes")).toBeInTheDocument();

    // Click Docs again to collapse
    fireEvent.click(screen.getByText("Docs"));
    expect(screen.queryByText("notes")).not.toBeInTheDocument();

    // Verify collapsed state is saved
    const savedAfterCollapse = JSON.parse(storageMap.get("luno_open_folders_workspace-a") || "[]");
    expect(savedAfterCollapse).not.toContain("Docs");
  });

  it("syncs open folders when luno:open-folders-changed event is fired", () => {
    const testNotes: Note[] = [
      {
        id: "n1",
        title: "Sync Note",
        fileName: "sync.md",
        content: "",
        folderPath: "Projects",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <WorkspaceFolderTree
            notes={testNotes}
            actionType="attach"
            openedFolderName="workspace-sync"
            onSelectNote={() => {}}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.queryByText("sync")).not.toBeInTheDocument();

    // Dispatch external folder change event (e.g. from Sidebar)
    act(() => {
      window.dispatchEvent(
        new CustomEvent("luno:open-folders-changed", {
          detail: {
            workspace: "workspace-sync",
            openFolders: ["__opened_root__", "Projects"],
          },
        })
      );
    });

    expect(screen.getByText("sync")).toBeInTheDocument();
  });

  it("renders custom note icon inside AttachedFileChipIcon", () => {
    const testNotes: Note[] = [
      {
        id: "n1",
        title: "Attached Note",
        fileName: "attached.md",
        content: "",
        icon: "🔥",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <AttachedFileChipIcon fileName="attached.md" notes={testNotes} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(screen.getByText("🔥")).toBeInTheDocument();
  });

  it("does not render attached file names in the top header bar when files are uploaded", async () => {
    const originalFileReader = window.FileReader;
    class MockFileReader {
      onload: ((event: any) => void) | null = null;
      readAsText(_file: any) {
        setTimeout(() => {
          if (this.onload) {
            this.onload({ target: { result: "dummy content" } });
          }
        }, 0);
      }
      readAsDataURL(_file: any) {}
    }
    (window as any).FileReader = MockFileReader;

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      expect(fileInput).not.toBeNull();

      const testFile = new File(["dummy content"], "my-attached-doc.pdf", { type: "text/plain" });
      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [testFile] } });
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      // The attached file chip should be visible in the prompt input area
      expect(await screen.findByText("my-attached-doc")).toBeInTheDocument();

      // Top header bar should NOT contain the attached file name
      const topHeader = container.querySelector('[data-luno-ai-header="true"]');
      expect(topHeader).not.toBeNull();
      expect(topHeader?.textContent).not.toContain("my-attached-doc.pdf");
    } finally {
      window.FileReader = originalFileReader;
    }
  });

  it("renders markdown and code blocks consistent with Editor, and supports copying code block", async () => {
    let clipboardText = "";
    Object.assign(navigator, {
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t;
        },
      },
    });

    const sessionId = "session-test-md";
    storageMap.set(
      "luno-ai-chat-sessions-v2",
      JSON.stringify([
        {
          id: sessionId,
          title: "Markdown Test",
          createdAt: Date.now(),
          messages: [
            {
              id: "msg-ai-1",
              role: "assistant",
              content:
                "## Calculation\n```javascript\nconst result = 42;\n```\n- [ ] Task to do\n| Header A | Header B |\n| --- | --- |\n| 1 | 2 |",
              timestamp: Date.now(),
            },
          ],
        },
      ])
    );
    storageMap.set("luno-ai-last-active-session-id", sessionId);

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Verify code block wrapper and header
    const codeWrapper = container.querySelector(".code-block-wrapper");
    expect(codeWrapper).not.toBeNull();

    const codeHeader = container.querySelector(".code-block-header");
    expect(codeHeader).not.toBeNull();
    expect(screen.getByText("JavaScript")).toBeInTheDocument();

    // Verify syntax highlighting
    const keyword = container.querySelector(".hljs-keyword");
    expect(keyword).not.toBeNull();
    expect(keyword?.textContent).toBe("const");

    // Verify tableWrapper structure
    const tableWrapper = container.querySelector(".tableWrapper");
    expect(tableWrapper).not.toBeNull();

    // Verify task item structure
    const taskItem = container.querySelector('[data-type="taskItem"]');
    expect(taskItem).not.toBeNull();

    // Test clicking copy-code button
    const copyCodeBtn = container.querySelector('[data-copy-code="true"]') as HTMLButtonElement;
    expect(copyCodeBtn).not.toBeNull();

    fireEvent.click(copyCodeBtn);
    expect(clipboardText).toBe("const result = 42;");
  });

  it("copies user message and AI response to clipboard when copy button is clicked", async () => {
    let clipboardText = "";
    Object.assign(navigator, {
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t;
        },
      },
    });

    const sessionId = "session-test-copy";
    storageMap.set(
      "luno-ai-chat-sessions-v2",
      JSON.stringify([
        {
          id: sessionId,
          title: "Copy Test Chat",
          createdAt: 1000,
          messages: [
            {
              id: "msg-user-1",
              role: "user",
              content: "Hello from user!",
              timestamp: 1000,
            },
            {
              id: "msg-assistant-1",
              role: "assistant",
              content: "Hello from assistant!",
              timestamp: 1010,
            },
          ],
        },
      ])
    );
    storageMap.set("luno-ai-last-active-session-id", sessionId);

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // 1. User message copy button
    const userCopyBtn = screen.getByRole("button", { name: /copy message|คัดลอกข้อความ/i });
    expect(userCopyBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(userCopyBtn);
    });
    expect(clipboardText).toBe("Hello from user!");

    // 2. AI response copy button
    const assistantCopyBtn = screen.getByRole("button", { name: /copy response|คัดลอกคำตอบ/i });
    expect(assistantCopyBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(assistantCopyBtn);
    });
    expect(clipboardText).toBe("Hello from assistant!");
  });

  it("orders chat history sessions descending by last modified date (updatedAt or latest message)", () => {
    // Session 1: Old creation (1000), but updated recently (5000)
    // Session 2: Created at 3000, no updatedAt, last message at 3500
    // Session 3: Created at 2000, no messages, no updatedAt
    const s1: ChatSession = {
      id: "s1",
      title: "Chat 1 - Recently Edited",
      createdAt: 1000,
      updatedAt: 5000,
      messages: [{ id: "m1", role: "user", content: "Hi", timestamp: 1000 }],
    };
    const s2: ChatSession = {
      id: "s2",
      title: "Chat 2 - Mid Activity",
      createdAt: 3000,
      messages: [{ id: "m2", role: "user", content: "Mid", timestamp: 3500 }],
    };
    const s3: ChatSession = {
      id: "s3",
      title: "Chat 3 - Oldest",
      createdAt: 2000,
      messages: [],
    };

    // Stored in arbitrary order
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([s3, s1, s2]));
    // Open history panel by default
    storageMap.set("luno-ai-history-panel-open", "true");

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Check sessions rendered in right panel
    const sessionTitles = screen.getAllByText(/Chat \d -/i);
    expect(sessionTitles.length).toBe(3);
    // Ordered descending by last modified: s1 (5000) -> s2 (3500) -> s3 (2000)
    expect(sessionTitles[0]).toHaveTextContent("Chat 1 - Recently Edited");
    expect(sessionTitles[1]).toHaveTextContent("Chat 2 - Mid Activity");
    expect(sessionTitles[2]).toHaveTextContent("Chat 3 - Oldest");
  });

  it("computes getSessionLastModified correctly for all session variations", () => {
    expect(getSessionLastModified({
      id: "100",
      title: "With updatedAt",
      createdAt: 200,
      updatedAt: 500,
      messages: [],
    })).toBe(500);

    expect(getSessionLastModified({
      id: "100",
      title: "With message timestamp",
      createdAt: 200,
      messages: [
        { id: "m1", role: "user", content: "first", timestamp: 300 },
        { id: "m2", role: "assistant", content: "second", timestamp: 450 },
      ],
    })).toBe(450);

    expect(getSessionLastModified({
      id: "100",
      title: "Only createdAt",
      createdAt: 250,
      messages: [],
    })).toBe(250);

    expect(getSessionLastModified({
      id: "999",
      title: "Only numeric id",
      createdAt: 0,
      messages: [],
    })).toBe(999);
  });

  it("generates an image in Image Mode and allows inserting it into a selected note or creating a new note", async () => {
    const tinyPngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: "Generated cozy desk scene." },
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: tinyPngBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const testNotes: Note[] = [
      {
        id: "note-target-1",
        title: "Design Ideas",
        fileName: "Design Ideas.md",
        content: "# Design Ideas",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];
    const onInsertToSelectedNote = vi.fn();
    const onCreateNewNote = vi.fn();

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView
              isSidebar={false}
              notes={testNotes}
              activeNote={testNotes[0]}
              onInsertToSelectedNote={onInsertToSelectedNote}
              onCreateNewNote={onCreateNewNote}
            />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Activate Image Mode via toolbar button
      const imageModeBtn = container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement;
      expect(imageModeBtn).not.toBeNull();
      fireEvent.click(imageModeBtn);

      // Aspect ratio selector should appear
      expect(container.querySelector('[data-luno-ai-aspect-ratio="true"]')).not.toBeNull();

      // Enter prompt and send
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      expect(textarea).not.toBeNull();
      fireEvent.change(textarea, { target: { value: "Cozy minimalist desk at sunset" } });

      const sendBtn = screen.getByRole("button", { name: /^send$/i });
      await act(async () => {
        fireEvent.click(sendBtn);
      });

      // Generated image should appear in chat stream
      const generatedImg = await screen.findByAltText("Cozy minimalist desk at sunset");
      expect(generatedImg).toBeInTheDocument();
      expect(generatedImg.getAttribute("src")).toContain("data:image/png;base64,");
      expect(screen.getByText("Generated cozy desk scene.")).toBeInTheDocument();

      // Click image to open fullscreen MediaLightbox
      fireEvent.click(generatedImg);
      expect(screen.getByRole("dialog", { name: "Cozy minimalist desk at sunset" })).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });

      // Click Insert image into note button
      const insertBtn = screen.getByRole("button", { name: /insert image into note/i });
      fireEvent.click(insertBtn);

      // Select target note in modal
      const targetNoteBtn = await screen.findByText("Design Ideas");
      await act(async () => {
        fireEvent.click(targetNoteBtn);
      });

      await waitFor(() => {
        expect(onInsertToSelectedNote).toHaveBeenCalledTimes(1);
      });
      const [calledNoteId, calledMarkdown, calledPayload] = onInsertToSelectedNote.mock.calls[0];
      expect(calledNoteId).toBe("note-target-1");
      expect(calledMarkdown).toContain("![Cozy minimalist desk at sunset](");
      expect(calledMarkdown).toContain("Generated cozy desk scene.");
      expect(calledPayload?.images).toHaveLength(1);
      expect(calledPayload?.images[0]?.alt).toBe("Cozy minimalist desk at sunset");

      // Click Create as new note button
      const createNoteBtn = screen.getByRole("button", { name: /create as new note/i });
      fireEvent.click(createNoteBtn);

      const confirmCreateBtn = await screen.findByRole("button", { name: /^create$/i });
      await act(async () => {
        fireEvent.click(confirmCreateBtn);
      });

      await waitFor(() => {
        expect(onCreateNewNote).toHaveBeenCalledTimes(1);
      });
      const [createdName, createdContent] = onCreateNewNote.mock.calls[0];
      expect(createdName).toMatch(/\.md$/);
      expect(createdContent).toContain("![Cozy minimalist desk at sunset](");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows a direct Free Tier unsupported notice with Settings shortcut and manual Pollinations action when auto-fallback is disabled", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
        autoFallbackImageToPollinations: false,
        language: "en",
      })
    );

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("image.pollinations.ai")) {
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "image/jpeg",
            "x-model-used": "sana",
          }),
          arrayBuffer: async () => bytes.buffer,
        };
      }
      return {
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        json: async () => ({
          error: {
            message:
              "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const onOpenSettings = vi.fn();

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} onOpenSettings={onOpenSettings} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      fireEvent.click(container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement);
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "A watercolor cat" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      });

      expect(await screen.findByText(/Image generation requires a paid API key/i)).toBeInTheDocument();
      const settingsBtn = screen.getByRole("button", { name: /ai settings/i });
      fireEvent.click(settingsBtn);
      expect(onOpenSettings).toHaveBeenCalledWith("ai");

      const tryPollinationsBtn = screen.getByRole("button", { name: /generate with pollinations ai/i });
      await act(async () => {
        fireEvent.click(tryPollinationsBtn);
      });

      const generatedImg = await screen.findByAltText("A watercolor cat");
      expect(generatedImg.getAttribute("src")).toContain("data:image/jpeg;base64,");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("automatically falls back to gen.pollinations.ai when Gemini Free Tier blocks image generation", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_test_pollinations_key",
        autoFallbackImageToPollinations: true,
        language: "en",
      })
    );

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/image/")) {
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "image/jpeg",
            "x-model-used": "tongyi-mai/z-image-turbo",
          }),
          arrayBuffer: async () => bytes.buffer,
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      fireEvent.click(container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement);
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Cozy sunlit bookstore" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      });

      const generatedImg = await screen.findByAltText("Cozy sunlit bookstore");
      expect(generatedImg.getAttribute("src")).toContain("data:image/jpeg;base64,");
      expect(await screen.findByText(/Pollinations \(Z-Image Turbo\)/i)).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("remembers previous image subject on multi-turn follow-up ('ขอสมจริง') and uses AI-generated image titles in Lightbox", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_test_pollinations_key",
        autoFallbackImageToPollinations: true,
        language: "th",
      })
    );

    const pollinationsUrls: string[] = [];
    const pollinationsEditPayloads: Array<{ prompt?: string; image?: Array<{ image_url?: string }> }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com") && url.includes("-image")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        const bodyStr = String(init?.body || "");
        if (bodyStr.includes("imagePrompt") && bodyStr.includes("imageTitle")) {
          if (bodyStr.includes("ขอสมจริง") && bodyStr.includes("Cute tabby cat illustration")) {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            mode: "edit",
                            imagePrompt:
                              "Photorealistic DSLR photograph of a cute tabby cat, sharp fur detail, natural lighting",
                            editPrompt:
                              "Transform the cute tabby cat in this image into a photorealistic DSLR photograph with natural fur detail and soft daylight",
                            imageTitle: "ภาพถ่ายแมวลายสลิดสมจริง",
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
            };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          mode: "generate",
                          imagePrompt: "Cute tabby cat illustration, pastel pink background",
                          editPrompt: "",
                          imageTitle: "แมวลายสลิดน่ารัก",
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "สร้างภาพแมวน่ารัก" }] } }],
          }),
        };
      }
      if (url === "https://gen.pollinations.ai/v1/images/edits") {
        pollinationsEditPayloads.push(
          JSON.parse(String(init?.body || "{}")) as {
            prompt?: string;
            image?: Array<{ image_url?: string }>;
          }
        );
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "application/json",
            "x-model-used": "black-forest-labs/flux.2-klein-4b",
          }),
          json: async () => ({
            data: [{ b64_json: "iVBORw0KGgo=", media_type: "image/jpeg" }],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/image/")) {
        pollinationsUrls.push(url);
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "image/jpeg",
            "x-model-used": "tongyi-mai/z-image-turbo",
          }),
          arrayBuffer: async () => bytes.buffer,
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Turn 1: สร้างภาพแมว -> fresh T2I generation
      fireEvent.click(container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement);
      let textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "สร้างภาพแมว" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^ส่ง$/i }));
      });

      const firstImg = await screen.findByAltText("แมวลายสลิดน่ารัก");
      expect(firstImg).toBeInTheDocument();

      // Open lightbox -> should show AI title, not raw command "สร้างภาพแมว"
      fireEvent.click(firstImg);
      expect(screen.getByRole("dialog", { name: "แมวลายสลิดน่ารัก" })).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });

      // Turn 2: ขอสมจริง -> edits directly from Turn 1 image pixels via /v1/images/edits
      textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "ขอสมจริง" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^ส่ง$/i }));
      });

      const secondImg = await screen.findByAltText("ภาพถ่ายแมวลายสลิดสมจริง");
      expect(secondImg).toBeInTheDocument();
      expect(pollinationsUrls).toHaveLength(1);
      expect(pollinationsEditPayloads).toHaveLength(1);
      expect(pollinationsEditPayloads[0].image?.[0]?.image_url).toMatch(/^data:image\/jpeg;base64,/);
      expect(pollinationsEditPayloads[0].prompt).toContain("photorealistic DSLR photograph");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("streams Ollama tokens live and supports stopping mid-generation without showing an error", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        aiProvider: "ollama",
        ollamaBaseUrl: "http://localhost:11434",
        ollamaModel: "qwen2.5:1.5b",
        language: "en",
      })
    );

    const encoder = new TextEncoder();
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/__luno_ollama/stream") {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            streamController = controller;
            controller.enqueue(encoder.encode('{"delta":"Hello "}\n'));
          },
        });
        init?.signal?.addEventListener("abort", () => {
          try {
            streamController?.error(new DOMException("Aborted", "AbortError"));
          } catch {
            /* ignore */
          }
        });
        return {
          ok: true,
          status: 200,
          body,
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ message: { content: "" } }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Say hello" } });

      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));

      // First streamed token appears immediately while still generating
      expect(await screen.findByText(/Hello/)).toBeInTheDocument();
      const stopBtn = await screen.findByRole("button", { name: /^stop$/i });
      expect(stopBtn).toBeInTheDocument();

      // Stopping generation cleanly ends loading and preserves partial streamed content
      await act(async () => {
        fireEvent.click(stopBtn);
      });

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /^send$/i })).toBeInTheDocument();
      });
      expect(screen.getByText(/Hello/)).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses app interface font for Luno AI chat/sidebar responses while preserving editor font in AiAssistantPanel and monospace code blocks", () => {
    const sessionId = "session-font-scope";
    storageMap.set(
      "luno-ai-chat-sessions-v2",
      JSON.stringify([
        {
          id: sessionId,
          title: "Font Scope Chat",
          createdAt: Date.now(),
          messages: [
            {
              id: "msg-ai-font-1",
              role: "assistant",
              content: "Normal response text\n\n```ts\nconst x = 1;\n```",
              timestamp: Date.now(),
            },
          ],
        },
      ])
    );
    storageMap.set("luno-ai-last-active-session-id", sessionId);

    const { container, rerender } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(container.querySelector('[data-luno-ai-view="true"] .editor-markdown-content')).not.toBeNull();

    rerender(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={true} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(container.querySelector('[data-luno-ai-view="true"] .editor-markdown-content')).not.toBeNull();

    const { container: panelContainer } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <AiAssistantPanel
            isOpen={true}
            onClose={vi.fn()}
            diffState={{
              from: 0,
              to: 5,
              originalText: "Hello",
              proposedText: "Hello world",
              action: "improve",
            }}
            onAccept={vi.fn()}
            onReject={vi.fn()}
            onInsertBelow={vi.fn()}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    expect(panelContainer.querySelector('[data-ai-panel="true"] .editor-markdown-content')).not.toBeNull();
    expect(panelContainer.querySelector('[data-luno-ai-view="true"]')).toBeNull();

    const cssPath = path.resolve(process.cwd(), "src/index.css");
    const cssContent = fs.readFileSync(cssPath, "utf8");

    const editorMarkdownRuleIdx = cssContent.indexOf(
      "font-family: var(--editor-font-family, var(--app-font-family, inherit));"
    );
    const lunoAiRuleMatch = cssContent.match(
      /\[data-luno-ai-view="true"\]\s+\.editor-markdown-content\s*\{\s*font-family:\s*var\(--app-font-family,\s*inherit\);/
    );

    expect(editorMarkdownRuleIdx).toBeGreaterThan(-1);
    expect(lunoAiRuleMatch).not.toBeNull();
    expect(lunoAiRuleMatch!.index!).toBeGreaterThan(editorMarkdownRuleIdx);
    expect(cssContent).toContain(".editor-markdown-content code:not(pre code)");
    expect(cssContent).toContain(".code-block-wrapper pre code");
  });

  it("keeps the Luno AI top header bar transparent without duplicate theme background layers so the page background blends seamlessly", () => {
    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView notes={[]} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const header = container.querySelector('[data-luno-ai-header="true"]');
    expect(header).not.toBeNull();
    expect(header?.className).toContain("bg-transparent");
    expect(header?.className).not.toContain("bg-background");

    const cssPath = path.resolve(process.cwd(), "src/index.css");
    const cssContent = fs.readFileSync(cssPath, "utf8");
    expect(cssContent).not.toMatch(/\[data-luno-ai-header="true"\]/);
  });

  it("isolates thinking indicator and AI response per chat session when switching chats mid-generation", async () => {
    const existingSession: ChatSession = {
      id: "session-existing",
      title: "Existing Chat",
      createdAt: 1000,
      updatedAt: 1000,
      messages: [
        { id: "ex-u1", role: "user", content: "Existing question", timestamp: 1000 },
        { id: "ex-a1", role: "assistant", content: "Existing answer", timestamp: 1001 },
      ],
    };

    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([existingSession]));
    storageMap.set("luno-ai-last-active-session-id", "new");
    storageMap.set("luno-ai-history-panel-open", "true");

    let resolveFetch!: (value: unknown) => void;
    let fetchCalls = 0;
    const fetchMock = vi.fn(() => {
      fetchCalls += 1;
      if (fetchCalls === 1) {
        return new Promise((resolve) => {
          resolveFetch = resolve;
        });
      }
      // Keep background title generation pending during this test
      return new Promise(() => {});
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Start a new chat prompt so it enters "Thinking..." state
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      expect(textarea).not.toBeNull();
      fireEvent.change(textarea, { target: { value: "New chat question" } });

      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));

      expect(await screen.findByText("Thinking...")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^stop$/i })).toBeInTheDocument();

      // Switch to the existing chat while the new chat is still thinking
      const existingChatCard = screen
        .getAllByText("Existing Chat")
        .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
      expect(existingChatCard).toBeDefined();
      fireEvent.click(existingChatCard!.closest('[data-luno-ai-history-card="true"]')!);

      // Existing chat must NOT show "Thinking..." or Stop button or disabled Regenerate
      expect(container.querySelector(".editor-markdown-content")?.textContent).toContain("Existing answer");
      expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^stop$/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /regenerate/i })).not.toBeDisabled();

      // Switching back to the pending chat should still show "Thinking..."
      const newChatCard = screen
        .getAllByText("New chat question")
        .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
      expect(newChatCard).toBeDefined();
      fireEvent.click(newChatCard!.closest('[data-luno-ai-history-card="true"]')!);
      expect(screen.getByText("Thinking...")).toBeInTheDocument();

      // Switch back to Existing Chat again before resolving the response
      fireEvent.click(existingChatCard!.closest('[data-luno-ai-history-card="true"]')!);
      expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();

      // Resolve the AI response while viewing Existing Chat
      await act(async () => {
        resolveFetch({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: "Answer meant only for new chat" }],
                },
              },
            ],
          }),
        });
      });

      // Existing Chat must NOT receive the new chat's AI response
      expect(container.querySelector(".editor-markdown-content")?.textContent).toContain("Existing answer");
      expect(container.querySelector(".editor-markdown-content")?.textContent).not.toContain(
        "Answer meant only for new chat"
      );

      // Switching back to the new chat displays its completed AI response cleanly
      const updatedNewChatCard = screen
        .getAllByText("New chat question")
        .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
      fireEvent.click(updatedNewChatCard!.closest('[data-luno-ai-history-card="true"]')!);
      await waitFor(() => {
        expect(container.querySelector(".editor-markdown-content")?.textContent).toContain(
          "Answer meant only for new chat"
        );
      });
      expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the first user question as chat title while waiting and updates to the AI-generated title even across chat switches", async () => {
    const otherSession: ChatSession = {
      id: "session-other",
      title: "Other Saved Chat",
      isAiTitleGenerated: true,
      createdAt: 1000,
      updatedAt: 1000,
      messages: [
        { id: "o-u1", role: "user", content: "Other question", timestamp: 1000 },
        { id: "o-a1", role: "assistant", content: "Other answer", timestamp: 1001 },
      ],
    };

    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([otherSession]));
    storageMap.set("luno-ai-last-active-session-id", "new");
    storageMap.set("luno-ai-history-panel-open", "true");

    let resolveChatFetch!: (value: unknown) => void;
    let resolveTitleFetch!: (value: unknown) => void;
    let fetchCount = 0;

    const fetchMock = vi.fn(() => {
      fetchCount += 1;
      if (fetchCount === 1) {
        return new Promise((resolve) => {
          resolveChatFetch = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveTitleFetch = resolve;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "How do I organize my study notes?" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));

      // Both chat generation and title generation start immediately in parallel
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      // While waiting for AI title generation, header and history card show the full first user question
      const header = container.querySelector('[data-luno-ai-header="true"]');
      expect(header?.textContent).toContain("How do I organize my study notes?");
      expect(
        screen
          .getAllByText("How do I organize my study notes?")
          .some((el) => Boolean(el.closest('[data-luno-ai-history-card="true"]')))
      ).toBe(true);

      // Switch to Other Saved Chat while AI title and main reply are still generating
      const otherCard = screen
        .getAllByText("Other Saved Chat")
        .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
      fireEvent.click(otherCard!.closest('[data-luno-ai-history-card="true"]')!);
      expect(header?.textContent).toContain("Other Saved Chat");

      // Resolve AI title generation BEFORE the main AI reply finishes, while viewing Other Saved Chat
      await act(async () => {
        resolveTitleFetch({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: '"Study Notes Organization"' }],
                },
              },
            ],
          }),
        });
      });

      // Other Saved Chat keeps its own title, while the first chat card updates to the AI-generated title BEFORE output arrives
      expect(header?.textContent).toContain("Other Saved Chat");
      const generatedCard = await waitFor(() => {
        const cardTitle = screen
          .getAllByText("Study Notes Organization")
          .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
        expect(cardTitle).toBeDefined();
        return cardTitle!;
      });

      // Switching back to the first chat shows the AI-generated title in the header while still Thinking...
      fireEvent.click(generatedCard.closest('[data-luno-ai-history-card="true"]')!);
      expect(header?.textContent).toContain("Study Notes Organization");
      expect(screen.getByText("Thinking...")).toBeInTheDocument();

      // Now resolve the main AI reply
      await act(async () => {
        resolveChatFetch({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: "Use folders and tags for study notes." }],
                },
              },
            ],
          }),
        });
      });

      await waitFor(() => {
        expect(container.querySelector(".editor-markdown-content")?.textContent).toContain(
          "Use folders and tags for study notes."
        );
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders a compact docked composer in chat mode while keeping the standard composer in new chat mode", () => {
    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // New chat (hero) mode: balanced medium composer without compact attribute
    const heroComposer = container.querySelector('[data-luno-ai-composer="true"]');
    expect(heroComposer).not.toBeNull();
    expect(heroComposer?.getAttribute("data-luno-ai-composer-compact")).toBeNull();
    const heroTextarea = heroComposer?.querySelector("textarea");
    expect(heroTextarea?.getAttribute("rows")).toBe("1");
    expect(heroTextarea?.className).toContain("min-h-[36px]");

    // Switch to an existing chat session (chat mode): compact docked composer with single-row textarea
    const existingSession: ChatSession = {
      id: "session-compact-check",
      title: "Compact Check",
      isAiTitleGenerated: true,
      createdAt: 1000,
      updatedAt: 1000,
      messages: [
        { id: "c-u1", role: "user", content: "Hello", timestamp: 1000 },
        { id: "c-a1", role: "assistant", content: "Hi!", timestamp: 1001 },
      ],
    };
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([existingSession]));
    storageMap.set("luno-ai-last-active-session-id", existingSession.id);

    const { container: chatContainer } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const chatComposer = chatContainer.querySelector('[data-luno-ai-composer="true"]');
    expect(chatComposer).not.toBeNull();
    expect(chatComposer?.getAttribute("data-luno-ai-composer-compact")).toBe("true");
    const chatTextarea = chatComposer?.querySelector("textarea");
    expect(chatTextarea?.getAttribute("rows")).toBe("1");
  });

  it("passes existing chat titles to AI and guarantees generated titles do not duplicate existing chats", async () => {
    const existingSession: ChatSession = {
      id: "session-existing-horror",
      title: "University Horror Story",
      isAiTitleGenerated: true,
      createdAt: 1000,
      updatedAt: 1000,
      messages: [
        { id: "eh-u1", role: "user", content: "Write a campus horror story", timestamp: 1000 },
        { id: "eh-a1", role: "assistant", content: "Here is a story.", timestamp: 1001 },
      ],
    };

    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([existingSession]));
    storageMap.set("luno-ai-last-active-session-id", "new");
    storageMap.set("luno-ai-history-panel-open", "true");

    let callIndex = 0;
    const fetchMock = vi.fn(async () => {
      callIndex += 1;
      if (callIndex === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Another campus ghost tale." }] } }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "University Horror Story" }] } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Write another haunted dorm story" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      const titleReqBody = JSON.parse(String((fetchMock.mock.calls[1] as unknown[] | undefined)?.[1] ? ((fetchMock.mock.calls[1] as unknown[])[1] as RequestInit).body : "{}"));
      expect(titleReqBody?.contents?.[0]?.parts?.[0]?.text).toContain('"University Horror Story"');

      await waitFor(() => {
        const header = container.querySelector('[data-luno-ai-header="true"]');
        expect(header?.textContent).toContain("University Horror Story (2)");
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows confirmation modal before clearing all chat history and only deletes on confirm", async () => {
    const existingSessions: ChatSession[] = [
      {
        id: "session-confirm-1",
        title: "Alpha Session",
        createdAt: 1000,
        updatedAt: 1000,
        messages: [{ id: "m1", role: "user", content: "Hello Alpha", timestamp: 1000 }],
      },
      {
        id: "session-confirm-2",
        title: "Beta Session",
        createdAt: 2000,
        updatedAt: 2000,
        messages: [{ id: "m2", role: "user", content: "Hello Beta", timestamp: 2000 }],
      },
    ];

    storageMap.set("notes-app-settings", JSON.stringify({ language: "en" }));
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify(existingSessions));
    storageMap.set("luno-ai-last-active-session-id", "session-confirm-1");
    storageMap.set("luno-ai-history-panel-open", "true");

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const clearAllBtn = screen.getByRole("button", { name: /^Clear all history$/i });
    fireEvent.click(clearAllBtn);

    // Confirmation modal should appear and sessions must still exist
    expect(await screen.findByText("Clear all chat history?")).toBeInTheDocument();
    expect(screen.getAllByText("Alpha Session").length).toBeGreaterThan(0);

    // Clicking Cancel keeps sessions intact
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByText("Clear all chat history?")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("Alpha Session").length).toBeGreaterThan(0);

    // Triggering via window event also opens confirmation modal
    act(() => {
      window.dispatchEvent(new CustomEvent("luno-ai:clear-history"));
    });
    expect(await screen.findByText("Clear all chat history?")).toBeInTheDocument();

    // Confirming clears all history
    const confirmButtons = screen.getAllByRole("button", { name: /^Clear all history$/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.queryByText("Alpha Session")).not.toBeInTheDocument();
      expect(screen.queryByText("Beta Session")).not.toBeInTheDocument();
    });
  });

  it("shows confirmation modal before deleting a single chat session", async () => {
    const existingSessions: ChatSession[] = [
      {
        id: "session-del-1",
        title: "Keep Me Chat",
        createdAt: 1000,
        updatedAt: 1000,
        messages: [{ id: "m1", role: "user", content: "Keep me", timestamp: 1000 }],
      },
      {
        id: "session-del-2",
        title: "Delete Me Chat",
        createdAt: 2000,
        updatedAt: 2000,
        messages: [{ id: "m2", role: "user", content: "Delete me", timestamp: 2000 }],
      },
    ];

    storageMap.set("notes-app-settings", JSON.stringify({ language: "en" }));
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify(existingSessions));
    storageMap.set("luno-ai-last-active-session-id", "session-del-1");
    storageMap.set("luno-ai-history-panel-open", "true");

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const openHistoryActionMenu = (trigger: HTMLElement) => {
      fireEvent(
        trigger,
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          ctrlKey: false,
        })
      );
    };

    const menuButtons = screen.getAllByRole("button", { name: /^More options$/i });
    openHistoryActionMenu(menuButtons[0]);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Delete chat$/i }));

    expect(await screen.findByText("Delete this chat?")).toBeInTheDocument();
    expect(
      screen.getByText(/Are you sure you want to permanently delete "Delete Me Chat"\?/i)
    ).toBeInTheDocument();

    // Cancel preserves the session
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByText("Delete this chat?")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Delete Me Chat")).toBeInTheDocument();

    // Re-open 3-dot menu and confirm deletes only that session
    const menuButtonsAgain = screen.getAllByRole("button", { name: /^More options$/i });
    openHistoryActionMenu(menuButtonsAgain[0]);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Delete chat$/i }));
    expect(await screen.findByText("Delete this chat?")).toBeInTheDocument();
    const confirmDeleteBtns = screen.getAllByRole("button", { name: /^Delete chat$/i });
    fireEvent.click(confirmDeleteBtns[confirmDeleteBtns.length - 1]);

    await waitFor(() => {
      expect(screen.queryByText("Delete Me Chat")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("Keep Me Chat").length).toBeGreaterThan(0);
  });

  it("displays real-time AI activity status details alongside Thinking while executing tools", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-last-active-session-id", "new");

    let resolveRound1!: (value: unknown) => void;
    let resolveRound2!: (value: unknown) => void;
    let chatFetchCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        const bodyStr = String(init?.body || "");
        // Resolve parallel title generation immediately
        if (bodyStr.includes("Generate a clear, descriptive, natural chat title")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [{ content: { parts: [{ text: "Theme Switch" }] } }],
            }),
          });
        }
        chatFetchCount += 1;
        if (chatFetchCount === 1) {
          return new Promise((resolve) => {
            resolveRound1 = resolve;
          });
        }
        return new Promise((resolve) => {
          resolveRound2 = resolve;
        });
      })
    );

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Switch theme to cyberpunk" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));

      // Shows both "Thinking..." and live activity detail immediately
      expect(await screen.findByText("Thinking...")).toBeInTheDocument();
      await waitFor(() => {
        expect(container.querySelector('[data-luno-ai-status-detail="true"]')?.textContent).toContain(
          "Analyzing app context and request..."
        );
      });

      // Round 1 returns a tool call -> live status records completed tool step & transitions to drafting response
      await act(async () => {
        resolveRound1({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "update_app_settings",
                        args: { updates: { appearanceStyle: "cyberpunk" } },
                      },
                    },
                  ],
                },
              },
            ],
          }),
        });
      });

      await waitFor(() => {
        const statusBlock = container.querySelector('[data-luno-ai-live-status="true"]')?.textContent || "";
        expect(statusBlock).toContain("Updating app settings...");
        expect(statusBlock).toContain("Drafting response...");
      });

      // Resolve Round 2 final reply
      await act(async () => {
        resolveRound2({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: "Switched to Cyberpunk style." }],
                },
              },
            ],
          }),
        });
      });

      await waitFor(() => {
        expect(container.querySelector(".editor-markdown-content")?.textContent).toContain(
          "Switched to Cyberpunk style."
        );
      });
      expect(container.querySelector('[data-luno-ai-live-status="true"]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("notifies with an Open chat action only when user is away from the asked AI chat (other chat or other tab)", async () => {
    const TestToastHarness = () => {
      const { toasts } = useToast();
      return (
        <ToastProvider>
          {toasts.map(({ id, title, description, action, ...props }) => (
            <Toast key={id} {...props}>
              <div>
                {title && <ToastTitle>{title}</ToastTitle>}
                {description && <ToastDescription>{description}</ToastDescription>}
              </div>
              {action}
            </Toast>
          ))}
          <ToastViewport />
        </ToastProvider>
      );
    };

    const existingSession: ChatSession = {
      id: "session-other-notify",
      title: "Other Chat",
      isAiTitleGenerated: true,
      createdAt: 1000,
      updatedAt: 1000,
      messages: [
        { id: "n-u1", role: "user", content: "Old question", timestamp: 1000 },
        { id: "n-a1", role: "assistant", content: "Old answer", timestamp: 1001 },
      ],
    };

    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([existingSession]));
    storageMap.set("luno-ai-last-active-session-id", "new");
    storageMap.set("luno-ai-history-panel-open", "true");

    let resolveChat1!: (value: unknown) => void;
    let resolveChat2!: (value: unknown) => void;
    let resolveChat3!: (value: unknown) => void;
    let chatTurn = 0;

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      const bodyStr = String(init?.body || "");
      if (bodyStr.includes("Generate a clear, descriptive, natural chat title")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Background AI Summary" }] } }],
          }),
        });
      }
      chatTurn += 1;
      if (chatTurn === 1) {
        return new Promise((resolve) => {
          resolveChat1 = resolve;
        });
      }
      if (chatTurn === 2) {
        return new Promise((resolve) => {
          resolveChat2 = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveChat3 = resolve;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const onFocusAiView = vi.fn();

    try {
      const { container, rerender } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} onFocusAiView={onFocusAiView} />
            <TestToastHarness />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Case 1: Staying on the same AI chat -> must NOT show "Luno AI finished replying" notification
      const textarea1 = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea1, { target: { value: "Stay on this chat" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      expect(await screen.findByText("Thinking...")).toBeInTheDocument();

      await act(async () => {
        resolveChat1({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Foreground answer ready." }] } }],
          }),
        });
      });

      await waitFor(() => {
        expect(container.querySelector(".editor-markdown-content")?.textContent).toContain(
          "Foreground answer ready."
        );
      });
      expect(screen.queryByText("Luno AI finished replying")).not.toBeInTheDocument();

      // Case 2: Ask in a new chat, then switch to "Other Chat" before reply arrives -> MUST notify and jump back on click
      const newChatBtn = screen.getByRole("button", { name: /new chat/i });
      fireEvent.click(newChatBtn);
      const textarea2 = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea2, { target: { value: "Summarize my week" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      expect(await screen.findByText("Thinking...")).toBeInTheDocument();

      const otherCard = screen
        .getAllByText("Other Chat")
        .find((el) => el.closest('[data-luno-ai-history-card="true"]'));
      fireEvent.click(otherCard!.closest('[data-luno-ai-history-card="true"]')!);

      await act(async () => {
        resolveChat2({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Weekly summary completed." }] } }],
          }),
        });
      });

      expect(await screen.findByText("Luno AI finished replying")).toBeInTheDocument();
      const openChatBtn = screen.getByRole("button", { name: /open chat/i });
      fireEvent.click(openChatBtn);

      await waitFor(() => {
        expect(container.querySelector(".editor-markdown-content")?.textContent).toContain(
          "Weekly summary completed."
        );
      });
      expect(onFocusAiView).toHaveBeenCalledTimes(1);

      // Case 3: Ask while on AI tab, then switch to another app tab (isVisible=false) -> MUST notify and focus AI tab on click
      const textarea3 = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea3, { target: { value: "Follow up while on another tab" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      expect(await screen.findByText("Thinking...")).toBeInTheDocument();

      rerender(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={false} onFocusAiView={onFocusAiView} />
            <TestToastHarness />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      await act(async () => {
        resolveChat3({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Replied while you were in another tab." }] } }],
          }),
        });
      });

      expect(await screen.findByText("Luno AI finished replying")).toBeInTheDocument();
      const openTabChatBtn = screen.getByRole("button", { name: /open chat/i });
      fireEvent.click(openTabChatBtn);
      expect(onFocusAiView).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("switches the hero Luno AI logo animation from idle to thinking whenever any chat is processing in the background", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-api-key",
        language: "en",
      })
    );
    storageMap.set("luno-ai-last-active-session-id", "new");
    storageMap.set("luno-ai-history-panel-open", "true");

    let resolveChat!: (value: unknown) => void;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      const bodyStr = String(init?.body || "");
      if (bodyStr.includes("Generate a clear, descriptive, natural chat title")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Background Task Chat" }] } }],
          }),
        });
      }
      return new Promise((resolve) => {
        resolveChat = resolve;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Initially idle on hero screen
      expect(
        container.querySelector('svg[data-luno-ai-logo-animation="idle"]')?.classList.contains("luno-ai-idle")
      ).toBe(true);

      // Start generating a reply, then switch back to New Chat (hero view) while it is still processing
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Process something long" } });
      fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      expect(await screen.findByText("Thinking...")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /new chat/i }));

      // Hero logo must now use the thinking SVG animation while the background chat is processing
      await waitFor(() => {
        const heroLogo = container.querySelector('svg[data-luno-ai-logo-animation="thinking"]');
        expect(heroLogo).not.toBeNull();
        expect(heroLogo?.classList.contains("luno-ai-thinking")).toBe(true);
      });

      // Once the background chat completes, hero logo switches back to idle
      await act(async () => {
        resolveChat({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "All done!" }] } }],
          }),
        });
      });

      await waitFor(() => {
        const heroLogo = container.querySelector('svg[data-luno-ai-logo-animation="idle"]');
        expect(heroLogo).not.toBeNull();
        expect(heroLogo?.classList.contains("luno-ai-idle")).toBe(true);
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("plays the idle-play hero SVG animation every 20s of not typing and resets cleanly when typing", () => {
    vi.useFakeTimers();
    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          geminiApiKey: "test-api-key",
          language: "en",
          enableAnimations: true,
        })
      );
      storageMap.set("luno-ai-last-active-session-id", "new");

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Starts in idle
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();

      // Still idle at 19.5s
      act(() => {
        vi.advanceTimersByTime(19_500);
      });
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();

      // At 20s of inactivity -> switches to idle-play (luno-play)
      act(() => {
        vi.advanceTimersByTime(500);
      });
      const playLogo = container.querySelector('svg[data-luno-ai-logo-animation="idle-play"]');
      expect(playLogo).not.toBeNull();
      expect(playLogo?.classList.contains("luno-play")).toBe(true);

      // After 3.2s playback finishes -> returns to idle
      act(() => {
        vi.advanceTimersByTime(3_200);
      });
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();

      // Typing at 10s resets the 20s inactivity countdown
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "H" } });

      // 15s after typing (25s total since previous play) -> still idle because typing reset the timer
      act(() => {
        vi.advanceTimersByTime(15_000);
      });
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();

      // Full 20s after last keystroke -> triggers idle-play again
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle-play"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("lazy-loads a random click SVG animation when the hero mascot is clicked, plays once, and returns to idle", async () => {
    clearLunoAiClickAnimationCache();
    const realSetTimeout = globalThis.setTimeout;
    const waitForDom = async (predicate: () => boolean, timeoutMs = 3_000) => {
      const start = Date.now();
      while (!predicate()) {
        if (Date.now() - start > timeoutMs) {
          throw new Error("Timed out waiting for lazy click animation to render");
        }
        await act(async () => {
          await new Promise<void>((resolve) => realSetTimeout(resolve, 10));
        });
      }
    };
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    const randomSpy = vi.spyOn(Math, "random").mockReturnValueOnce(0.4).mockReturnValueOnce(0.9);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:luno-click-1")
      .mockReturnValueOnce("blob:luno-click-2");
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          geminiApiKey: "test-api-key",
          language: "en",
          theme: "lime",
          enableAnimations: true,
        })
      );
      storageMap.set("luno-ai-last-active-session-id", "new");

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Before clicking, NO click-animation SVG is loaded
      expect(isLunoAiClickAnimationLoaded("spin-360")).toBe(false);
      expect(isLunoAiClickAnimationLoaded("double-bounce")).toBe(false);
      expect(isLunoAiClickAnimationLoaded("star-toss")).toBe(false);

      const mascotBtn = container.querySelector('button[data-luno-ai-hero-mascot="true"]') as HTMLButtonElement;
      expect(mascotBtn).not.toBeNull();
      expect(mascotBtn.getAttribute("aria-label")).toBe("Play Luno AI animation");
      expect(mascotBtn.hasAttribute("title")).toBe(false);

      // First click (Math.random -> 0.4 => "double-bounce", 1320ms)
      fireEvent.click(mascotBtn);
      await waitForDom(() => Boolean(container.querySelector('img[data-luno-ai-click-animation="double-bounce"]')));

      const firstImg = container.querySelector('img[data-luno-ai-click-animation="double-bounce"]') as HTMLImageElement;
      expect(firstImg).not.toBeNull();
      expect(firstImg.getAttribute("src")).toBe("blob:luno-click-1");
      expect(isLunoAiClickAnimationLoaded("double-bounce")).toBe(true);
      expect(isLunoAiClickAnimationLoaded("spin-360")).toBe(false);
      expect(isLunoAiClickAnimationLoaded("star-toss")).toBe(false);

      // Simulate browser finishing SVG image decode -> swaps smoothly to visible <img> and runs once for 1320ms
      act(() => {
        fireEvent.load(firstImg);
      });
      expect(container.querySelector("svg[data-luno-ai-logo-animation]")).toBeNull();

      const bounceDuration = LUNO_AI_CLICK_ANIMATIONS.find((a) => a.id === "double-bounce")!.durationMs;
      act(() => {
        vi.advanceTimersByTime(bounceDuration - 50);
      });
      expect(container.querySelector('img[data-luno-ai-click-animation="double-bounce"]')).not.toBeNull();

      // Once duration completes, playback stops (does not loop), revokes Blob URL, and returns to idle
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(container.querySelector("img[data-luno-ai-click-animation]")).toBeNull();
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:luno-click-1");

      // Second click picks another animation from the remaining pool ("star-toss", 1750ms)
      fireEvent.click(mascotBtn);
      await waitForDom(() => Boolean(container.querySelector('img[data-luno-ai-click-animation="star-toss"]')));

      const secondImg = container.querySelector("img[data-luno-ai-click-animation]") as HTMLImageElement;
      expect(secondImg).not.toBeNull();
      const secondId = secondImg.getAttribute("data-luno-ai-click-animation") as LunoAiClickAnimationId;
      expect(secondId).toBe("star-toss");
      expect(isLunoAiClickAnimationLoaded("star-toss")).toBe(true);
      expect(isLunoAiClickAnimationLoaded("spin-360")).toBe(false);

      act(() => {
        fireEvent.load(secondImg);
      });
      const tossDuration = LUNO_AI_CLICK_ANIMATIONS.find((a) => a.id === "star-toss")!.durationMs;
      act(() => {
        vi.advanceTimersByTime(tossDuration);
      });
      expect(container.querySelector("img[data-luno-ai-click-animation]")).toBeNull();
      expect(container.querySelector('svg[data-luno-ai-logo-animation="idle"]')).not.toBeNull();
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:luno-click-2");
    } finally {
      randomSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      clearLunoAiClickAnimationCache();
      vi.useRealTimers();
    }
  });

  it("orders pinned chat sessions above unpinned sessions via compareChatSessions", () => {
    const recentUnpinned: ChatSession = {
      id: "unpinned-new",
      title: "Recent Unpinned",
      createdAt: 5000,
      updatedAt: 5000,
      messages: [],
    };
    const oldPinnedFirst: ChatSession = {
      id: "pinned-old",
      title: "Old Pinned First",
      isPinned: true,
      pinnedAt: 10000,
      createdAt: 1000,
      updatedAt: 1000,
      messages: [],
    };
    const oldPinnedSecond: ChatSession = {
      id: "pinned-new",
      title: "Old Pinned Second",
      isPinned: true,
      pinnedAt: 12000,
      createdAt: 500,
      updatedAt: 500,
      messages: [],
    };
    const olderUnpinned: ChatSession = {
      id: "unpinned-old",
      title: "Older Unpinned",
      createdAt: 2000,
      updatedAt: 2000,
      messages: [],
    };

    const sorted = [olderUnpinned, oldPinnedFirst, recentUnpinned, oldPinnedSecond].sort(
      compareChatSessions
    );
    expect(sorted.map((s) => s.id)).toEqual([
      "pinned-new",
      "pinned-old",
      "unpinned-new",
      "unpinned-old",
    ]);
  });

  it("allows pinning and unpinning AI chat history sessions in full-tab panel, persists to localStorage, and preserves original timestamp", async () => {
    const existingSessions: ChatSession[] = [
      {
        id: "pin-s1",
        title: "Newest Chat",
        createdAt: 3000,
        updatedAt: 3000,
        messages: [{ id: "m1", role: "user", content: "React hooks", timestamp: 3000 }],
      },
      {
        id: "pin-s2",
        title: "Middle Chat",
        createdAt: 2000,
        updatedAt: 2000,
        messages: [{ id: "m2", role: "user", content: "TypeScript types", timestamp: 2000 }],
      },
      {
        id: "pin-s3",
        title: "Oldest Chat",
        createdAt: 1000,
        updatedAt: 1000,
        messages: [{ id: "m3", role: "user", content: "React router", timestamp: 1000 }],
      },
    ];

    storageMap.set("notes-app-settings", JSON.stringify({ language: "en" }));
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify(existingSessions));
    storageMap.set("luno-ai-last-active-session-id", "pin-s1");
    storageMap.set("luno-ai-history-panel-open", "true");

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Initially no Pinned section is shown
    expect(container.querySelector('[data-luno-ai-history-section="pinned"]')).toBeNull();
    expect(container.querySelector('[data-luno-ai-history-section="recent"]')).not.toBeNull();

    // Pin "Oldest Chat" (currently 3rd item) via 3-dot action menu
    const initialCards = Array.from(
      container.querySelectorAll('[data-luno-ai-history-card="true"]')
    );
    expect(initialCards).toHaveLength(3);
    const oldestMenuBtn = initialCards[2].querySelector(
      'button[data-luno-ai-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    expect(oldestMenuBtn).not.toBeNull();
    expect(oldestMenuBtn.getAttribute("aria-label")).toBe("More options");
    expect(oldestMenuBtn.hasAttribute("title")).toBe(false);

    fireEvent(
      oldestMenuBtn,
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        ctrlKey: false,
      })
    );
    const pinMenuItem = await screen.findByRole("menuitem", { name: /^Pin chat$/i });
    fireEvent.click(pinMenuItem);

    // "Oldest Chat" moves to Pinned Chats at top without switching active session ("pin-s1")
    const pinnedSection = container.querySelector('[data-luno-ai-history-section="pinned"]');
    expect(pinnedSection).not.toBeNull();
    expect(pinnedSection?.textContent).toContain("Pinned Chats");
    expect(pinnedSection?.textContent).toContain("Oldest Chat");
    expect(storageMap.get("luno-ai-last-active-session-id")).toBe("pin-s1");

    // Verify localStorage persistence and untouched updatedAt
    await waitFor(() => {
      const saved = JSON.parse(
        storageMap.get("luno-ai-chat-sessions-v2") || "[]"
      ) as ChatSession[];
      const savedOldest = saved.find((s) => s.id === "pin-s3");
      expect(savedOldest?.isPinned).toBe(true);
      expect(typeof savedOldest?.pinnedAt).toBe("number");
      expect(savedOldest?.updatedAt).toBe(1000);
    });

    // Search filters both Pinned and Recent sections while keeping Pinned first
    const searchInput = container.querySelector(
      'input[data-luno-ai-history-search="true"]'
    ) as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "React" } });
    const filteredCards = Array.from(
      container.querySelectorAll('[data-luno-ai-history-card="true"]')
    );
    expect(filteredCards).toHaveLength(2);
    expect(filteredCards[0].textContent).toContain("Oldest Chat");
    expect(filteredCards[0].getAttribute("data-luno-ai-history-pinned")).toBe("true");
    expect(filteredCards[1].textContent).toContain("Newest Chat");
    expect(filteredCards[1].getAttribute("data-luno-ai-history-pinned")).toBe("false");

    // Clear search and unpin "Oldest Chat" via 3-dot menu -> returns to 3rd position and hides Pinned section
    fireEvent.change(searchInput, { target: { value: "" } });
    const pinnedMenuBtn = container.querySelector(
      '[data-luno-ai-history-section="pinned"] button[data-luno-ai-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    fireEvent(
      pinnedMenuBtn,
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        ctrlKey: false,
      })
    );
    const unpinMenuItem = await screen.findByRole("menuitem", { name: /^Unpin chat$/i });
    fireEvent.click(unpinMenuItem);

    expect(container.querySelector('[data-luno-ai-history-section="pinned"]')).toBeNull();
    const cardsAfterUnpin = Array.from(
      container.querySelectorAll('[data-luno-ai-history-card="true"]')
    );
    expect(cardsAfterUnpin[0].textContent).toContain("Newest Chat");
    expect(cardsAfterUnpin[1].textContent).toContain("Middle Chat");
    expect(cardsAfterUnpin[2].textContent).toContain("Oldest Chat");
  });

  it("pins chat sessions in sidebar history mode via 3-dot menu without closing the history view or switching active session", async () => {
    const existingSessions: ChatSession[] = [
      {
        id: "sb-1",
        title: "Active Sidebar Chat",
        createdAt: 2000,
        updatedAt: 2000,
        messages: [{ id: "m1", role: "user", content: "Hello", timestamp: 2000 }],
      },
      {
        id: "sb-2",
        title: "Older Sidebar Chat",
        createdAt: 1000,
        updatedAt: 1000,
        messages: [{ id: "m2", role: "user", content: "Archive", timestamp: 1000 }],
      },
    ];

    storageMap.set("notes-app-settings", JSON.stringify({ language: "th" }));
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify(existingSessions));
    storageMap.set("luno-ai-last-active-session-id", "sb-1");
    storageMap.set("luno-ai-history-panel-open", "true");

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={true} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const cards = Array.from(container.querySelectorAll('[data-luno-ai-history-card="true"]'));
    expect(cards).toHaveLength(2);
    const menuBtn = cards[1].querySelector('button[data-luno-ai-history-menu-btn="true"]') as HTMLButtonElement;
    expect(menuBtn.getAttribute("aria-label")).toBe("ตัวเลือกเพิ่มเติม");

    fireEvent(
      menuBtn,
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        ctrlKey: false,
      })
    );
    const pinMenuItem = await screen.findByRole("menuitem", { name: /^ปักหมุดแชต$/i });
    fireEvent.click(pinMenuItem);

    // Sidebar history stays open, shows Thai Pinned section, and keeps active session untouched
    const pinnedSection = container.querySelector('[data-luno-ai-history-section="pinned"]');
    expect(pinnedSection).not.toBeNull();
    expect(pinnedSection?.textContent).toContain("แชตที่ปักหมุด");
    expect(pinnedSection?.textContent).toContain("Older Sidebar Chat");
    expect(storageMap.get("luno-ai-last-active-session-id")).toBe("sb-1");
  });

  it("toggles Video Mode with aspect ratio & duration pickers and shows Paid Key notice without paid keys", async () => {
    const onOpenSettings = vi.fn();
    storageMap.set("notes-app-settings", JSON.stringify({ language: "en", aiProvider: "gemini", geminiApiKey: "" }));

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} onOpenSettings={onOpenSettings} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const videoToggle = container.querySelector(
      'button[data-luno-ai-video-mode-toggle="true"]'
    ) as HTMLButtonElement;
    expect(videoToggle).not.toBeNull();
    expect(videoToggle.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector('[data-luno-ai-video-aspect-ratio="true"]')).toBeNull();

    fireEvent.click(videoToggle);
    expect(videoToggle.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('[data-luno-ai-video-aspect-ratio="true"]')).not.toBeNull();
    expect(container.querySelector('[data-luno-ai-video-duration="true"]')).not.toBeNull();

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    fireEvent.change(textarea, { target: { value: "Ocean waves at sunset" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    // Without a paid key, Paid Key notice card appears with AI Settings CTA
    const paidNotice = await waitFor(() => {
      const el = container.querySelector('[data-luno-ai-video-paid-notice="true"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(paidNotice.textContent).toContain("Video generation requires a paid API key");

    const settingsBtn = Array.from(paidNotice.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("AI Settings")
    );
    expect(settingsBtn).toBeDefined();
    fireEvent.click(settingsBtn!);
    expect(onOpenSettings).toHaveBeenCalledWith("ai");
  });

  it("generates and displays a real video card when a Paid Pollinations API key is configured", async () => {
    const tinyMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("gen.pollinations.ai/video/")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "video/mp4",
            "x-model-used": "alibaba/wan-2.2-fast",
          }),
          arrayBuffer: async () =>
            tinyMp4.buffer.slice(tinyMp4.byteOffset, tinyMp4.byteOffset + tinyMp4.byteLength),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "en",
          aiProvider: "gemini",
          geminiApiKey: "",
          pollinationsApiKey: "sk_paid_pollen_demo",
        })
      );

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const videoToggle = container.querySelector(
        'button[data-luno-ai-video-mode-toggle="true"]'
      ) as HTMLButtonElement;
      fireEvent.click(videoToggle);

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Calm mountain river" } });
      fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

      await waitFor(() => {
        const videoGrid = container.querySelector('[data-luno-ai-generated-videos="true"]');
        expect(videoGrid).not.toBeNull();
        expect(videoGrid?.querySelector("video")).not.toBeNull();
      });
      expect(container.textContent).toContain("Pollinations (Wan 2.2)");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows the inline Paid Key notice card when both Free Gemini key (429) and Free Pollinations key (403) reject paid video", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predictLongRunning")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message: "You exceeded your current quota, please check your plan and billing details.",
            },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Video title" }] } }],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/video/")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            error: {
              code: "FORBIDDEN",
              message: "Access denied! You don't have the required permissions for this resource or model.",
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const onOpenSettings = vi.fn();
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "en",
          aiProvider: "gemini",
          geminiApiKey: "free-gemini-key",
          pollinationsApiKey: "sk_free_pollen",
          autoFallbackImageToPollinations: true,
        })
      );

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} onOpenSettings={onOpenSettings} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const videoToggle = container.querySelector(
        'button[data-luno-ai-video-mode-toggle="true"]'
      ) as HTMLButtonElement;
      fireEvent.click(videoToggle);

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Waves crashing at sunset" } });
      fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

      const notice = await waitFor(() => {
        const el = container.querySelector('[data-luno-ai-video-paid-notice="true"]');
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(notice.textContent).toContain("Video generation requires a paid API key");
      // Pollinations was already tried and returned 403 -> do not show redundant Pollinations retry button
      expect(notice.querySelector('[data-luno-ai-try-pollinations-video="true"]')).toBeNull();
      const settingsBtn = Array.from(notice.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("AI Settings")
      );
      expect(settingsBtn).toBeDefined();
      fireEvent.click(settingsBtn!);
      expect(onOpenSettings).toHaveBeenCalledWith("ai");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows manual Pollinations Video button on Paid Key notice when auto-fallback is disabled and allows retrying with Pollinations", async () => {
    const tinyMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predictLongRunning")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          json: async () => ({
            error: { message: "Veo requires billing enabled." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Mountain stream" }] } }],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/video/")) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "video/mp4",
            "x-model-used": "alibaba/wan-2.2-fast",
          }),
          arrayBuffer: async () =>
            tinyMp4.buffer.slice(tinyMp4.byteOffset, tinyMp4.byteOffset + tinyMp4.byteLength),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "en",
          aiProvider: "gemini",
          geminiApiKey: "free-gemini-key",
          pollinationsApiKey: "sk_paid_pollen",
          autoFallbackImageToPollinations: false,
        })
      );

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} onOpenSettings={() => {}} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const videoToggle = container.querySelector(
        'button[data-luno-ai-video-mode-toggle="true"]'
      ) as HTMLButtonElement;
      fireEvent.click(videoToggle);

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Mountain stream" } });
      fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

      const notice = await waitFor(() => {
        const el = container.querySelector('[data-luno-ai-video-paid-notice="true"]');
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      const retryPollinationsBtn = notice.querySelector(
        'button[data-luno-ai-try-pollinations-video="true"]'
      ) as HTMLButtonElement;
      expect(retryPollinationsBtn).not.toBeNull();
      expect(retryPollinationsBtn.textContent).toContain("Generate with Pollinations AI");

      fireEvent.click(retryPollinationsBtn);

      await waitFor(() => {
        const videoGrid = container.querySelector('[data-luno-ai-generated-videos="true"]');
        expect(videoGrid?.querySelector("video")).not.toBeNull();
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders Editor-style compact broken-media pills when generated images or videos fail to load", async () => {
    const brokenSession: ChatSession = {
      id: "broken-media-session",
      title: "Broken Media Check",
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        {
          id: "bm-u1",
          role: "user",
          content: "Show media",
          timestamp: 1000,
        },
        {
          id: "bm-a1",
          role: "assistant",
          content: "",
          timestamp: 1500,
          isImageGeneration: true,
          generatedImages: [
            {
              id: "missing-img-1",
              mimeType: "image/png",
              alt: "Missing Cat Artwork",
            },
            {
              id: "errored-img-2",
              mimeType: "image/png",
              dataUrl: "data:image/png;base64,BROKEN",
              alt: "Corrupt Sunset Artwork",
            },
          ],
        },
        {
          id: "bm-a2",
          role: "assistant",
          content: "",
          timestamp: 2000,
          isVideoGeneration: true,
          generatedVideos: [
            {
              id: "missing-vid-1",
              mimeType: "video/mp4",
              title: "Missing Ocean Clip",
            },
            {
              id: "errored-vid-2",
              mimeType: "video/mp4",
              dataUrl: "data:video/mp4;base64,BROKEN",
              title: "Golden Sunset Ocean Waves",
            },
          ],
        },
      ],
    };

    storageMap.set("notes-app-settings", JSON.stringify({ language: "en" }));
    storageMap.set("luno-ai-chat-sessions-v2", JSON.stringify([brokenSession]));
    storageMap.set("luno-ai-last-active-session-id", brokenSession.id);

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isSidebar={false} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Missing image & missing video immediately render Editor-style compact dashed pills
    await waitFor(() => {
      const imgErrs = container.querySelectorAll('[data-luno-ai-image-error="true"]');
      const vidErrs = container.querySelectorAll('[data-luno-ai-video-error="true"]');
      expect(imgErrs).toHaveLength(1);
      expect(vidErrs).toHaveLength(1);
      expect(imgErrs[0].className).toContain("border-dashed");
      expect(imgErrs[0].textContent).toContain("Missing Cat Artwork");
      expect(vidErrs[0].className).toContain("border-dashed");
      expect(vidErrs[0].textContent).toContain("Missing Ocean Clip");
    });

    // Trigger runtime <img onError> -> switches to Editor-style broken image pill
    const liveImg = container.querySelector(
      '[data-luno-ai-generated-images="true"] img'
    ) as HTMLImageElement;
    expect(liveImg).not.toBeNull();
    fireEvent.error(liveImg);

    await waitFor(() => {
      const imgErrs = container.querySelectorAll('[data-luno-ai-image-error="true"]');
      expect(imgErrs).toHaveLength(2);
      expect(imgErrs[1].textContent).toContain("Corrupt Sunset Artwork");
    });

    // Trigger runtime <video onError> inside VideoPlayer -> switches to Editor-style broken video pill
    const liveVideo = container.querySelector(
      '[data-luno-ai-generated-videos="true"] video'
    ) as HTMLVideoElement;
    expect(liveVideo).not.toBeNull();
    fireEvent.error(liveVideo);

    await waitFor(() => {
      const vidErrs = container.querySelectorAll('[data-luno-ai-video-error="true"]');
      expect(vidErrs).toHaveLength(2);
      expect(vidErrs[1].className).toContain("border-dashed");
      expect(vidErrs[1].textContent).toContain("Golden Sunset Ocean Waves");
      // Never shows VideoPlayer's tall unsupported error box inside the chat bubble
      expect(container.textContent).not.toContain("cannot be previewed in the browser");
    });
  });

  it("auto-activates Image Generation with extracted aspect ratio from prompt even when Image Mode is NOT toggled", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_test_pollinations_key",
        autoFallbackImageToPollinations: true,
        language: "th",
      })
    );

    const pollinationsUrls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/image/")) {
        pollinationsUrls.push(url);
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "image/jpeg",
            "x-model-used": "tongyi-mai/z-image-turbo",
          }),
          arrayBuffer: async () => bytes.buffer,
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Do NOT click Image mode toggle! Ensure it is OFF
      const imageToggle = container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement;
      expect(imageToggle.getAttribute("aria-pressed")).toBe("false");

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "สร้างภาพแมวส้มน่ารักๆ 16:9" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^ส่ง$/i }));
      });

      await waitFor(() => {
        expect(pollinationsUrls).toHaveLength(1);
      });
      // 16:9 Pollinations dimensions are 1024x576
      expect(pollinationsUrls[0]).toContain("width=1024");
      expect(pollinationsUrls[0]).toContain("height=576");
      expect(container.querySelector('[data-luno-ai-generated-images="true"] img')).not.toBeNull();
      // Image Mode UI toggle remains OFF so subsequent text prompts aren't trapped in image mode
      expect(imageToggle.getAttribute("aria-pressed")).toBe("false");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("auto-activates Video Generation with extracted ratio & duration even when Video Mode is NOT toggled", async () => {
    const tinyMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const videoUrls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("gen.pollinations.ai/video/")) {
        videoUrls.push(url);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "video/mp4",
            "x-model-used": "alibaba/wan-2.2-fast",
          }),
          arrayBuffer: async () =>
            tinyMp4.buffer.slice(tinyMp4.byteOffset, tinyMp4.byteOffset + tinyMp4.byteLength),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "th",
          aiProvider: "gemini",
          geminiApiKey: "",
          pollinationsApiKey: "sk_paid_pollen_demo",
        })
      );

      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Do NOT click Video mode toggle! Ensure it is OFF
      const videoToggle = container.querySelector(
        'button[data-luno-ai-video-mode-toggle="true"]'
      ) as HTMLButtonElement;
      expect(videoToggle.getAttribute("aria-pressed")).toBe("false");

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "สร้างวิดีโอคลื่นทะเลตอนพระอาทิตย์ตก 9:16 8 วินาที" } });
      fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

      await waitFor(() => {
        const videoGrid = container.querySelector('[data-luno-ai-generated-videos="true"]');
        expect(videoGrid).not.toBeNull();
        expect(videoGrid?.querySelector("video")).not.toBeNull();
      });
      expect(videoUrls).toHaveLength(1);
      expect(videoUrls[0]).toContain("aspectRatio=9%3A16");
      expect(videoUrls[0]).toContain("duration=8");
      // Video Mode UI toggle remains OFF afterward
      expect(videoToggle.getAttribute("aria-pressed")).toBe("false");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("auto-activates Agent Mode on interactive browser prompts even when Agent toggle is OFF", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "test-gemini-key",
        language: "th",
      })
    );

    const capturedBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("generativelanguage.googleapis.com")) {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        // Ignore background chat title generation calls (which omit systemInstruction)
        if (!parsed.systemInstruction) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              candidates: [{ content: { role: "model", parts: [{ text: "ฟังเพลงนาฬิกาทรายบนยูทูป" }] } }],
            }),
          };
        }
        capturedBodies.push(parsed);
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { role: "model", parts: [{ text: "กำลังเปิดยูทูปให้ครับ" }] } }],
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      // Do NOT click Agent mode toggle! Ensure it is OFF
      const agentToggle = container.querySelector('[data-luno-ai-agent-mode-toggle="true"]') as HTMLButtonElement;
      expect(agentToggle.getAttribute("aria-pressed")).toBe("false");

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "เปิดยูทูปเพื่อฟังเพลงนาฬิกาทราย" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^ส่ง$/i }));
      });

      await screen.findByText("กำลังเปิดยูทูปให้ครับ");
      expect(capturedBodies.length).toBeGreaterThanOrEqual(1);
      // System instruction must have been elevated to AGENT MODE ON automatically
      const systemText = JSON.stringify(capturedBodies[0].systemInstruction || {});
      expect(systemText).toContain("AGENT MODE ON");
      // Full tool declarations (including browser_click) must have been supplied
      const toolsText = JSON.stringify(capturedBodies[0].tools || []);
      expect(toolsText).toContain("browser_click");
      // Agent UI toggle stays OFF afterward so normal chat resumes cleanly
      expect(agentToggle.getAttribute("aria-pressed")).toBe("false");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("handles compound text+image prompts without Image Mode by rendering both text and inline tool-generated image", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_test_pollinations_key",
        autoFallbackImageToPollinations: true,
        language: "th",
      })
    );

    let chatRound = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/image/")) {
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "image/jpeg",
            "x-model-used": "tongyi-mai/z-image-turbo",
          }),
          arrayBuffer: async () => bytes.buffer,
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        if (!parsed.systemInstruction) {
          // Utility calls: title generation or image planner or Gemini image model attempt
          if (url.includes("image")) {
            return {
              ok: false,
              status: 429,
              statusText: "Too Many Requests",
              json: async () => ({
                error: {
                  message:
                    "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
                },
              }),
            };
          }
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              candidates: [{ content: { role: "model", parts: [{ text: "บทความกาแฟดริป" }] } }],
            }),
          };
        }

        chatRound += 1;
        if (chatRound === 1) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              candidates: [
                {
                  content: {
                    role: "model",
                    parts: [
                      {
                        functionCall: {
                          name: "generate_image",
                          args: { prompt: "Warm watercolor pour-over coffee illustration", aspectRatio: "16:9" },
                        },
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: "กาแฟดริปเป็นศิลปะการชงที่เน้นความหอมละมุนของเมล็ดกาแฟครับ" }],
                },
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const imageToggle = container.querySelector('[data-luno-ai-image-mode-toggle="true"]') as HTMLButtonElement;
      expect(imageToggle.getAttribute("aria-pressed")).toBe("false");

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, {
        target: { value: "ช่วยเขียนบทความสั้นๆ เรื่องกาแฟแล้วสร้างภาพประกอบให้ด้วย" },
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^ส่ง$/i }));
      });

      await screen.findByText(/กาแฟดริปเป็นศิลปะการชง/);
      expect(container.querySelector('[data-luno-ai-generated-images="true"] img')).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("plays the Gino sneak peek once per app session on New Chat, reveals the top-left GINO button after passing, and replays on click", async () => {
    resetGinoSneakPeekState();
    const realSetTimeout = globalThis.setTimeout;
    const waitForDom = async (predicate: () => boolean, timeoutMs = 3_000) => {
      const start = Date.now();
      while (!predicate()) {
        if (Date.now() - start > timeoutMs) {
          throw new Error("Timed out waiting for Gino sneak peek overlay");
        }
        await act(async () => {
          await new Promise<void>((resolve) => realSetTimeout(resolve, 10));
        });
      }
    };
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "th",
          enableAnimations: true,
        })
      );

      expect(isGinoSneakPeekLoaded()).toBe(false);
      expect(hasPlayedGinoSneakPeekInSession()).toBe(false);

      const { container, unmount } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      await waitForDom(() => Boolean(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')));

      const overlay = container.querySelector('[data-luno-ai-gino-sneak-peek="true"]') as HTMLDivElement;
      const mainArea = container.querySelector('[data-luno-ai-main-area="true"]') as HTMLDivElement;
      const img = container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]') as HTMLImageElement;
      expect(overlay).not.toBeNull();
      expect(mainArea).not.toBeNull();
      expect(mainArea.contains(overlay)).toBe(true);
      expect(mainArea.className).toContain("overflow-hidden");
      expect(mainArea.className).toContain("relative");
      expect(img).not.toBeNull();
      expect(overlay.className).toContain("pointer-events-none");
      expect(overlay.className).toContain("bottom-0");
      expect(overlay.className).toContain("inset-x-0");
      expect(overlay.getAttribute("aria-hidden")).toBe("true");
      expect(img.getAttribute("alt")).toBe("");
      expect(isGinoSneakPeekLoaded()).toBe(true);

      // Opening Chat History panel keeps the overlay strictly inside mainArea (never overlapping the history panel)
      fireEvent.click(screen.getByRole("button", { name: /ประวัติการสนทนา|chat history/i }));
      const historyPanel = container.querySelector('[data-luno-ai-history-panel="true"]') as HTMLElement;
      expect(historyPanel).not.toBeNull();
      expect(mainArea.contains(overlay)).toBe(true);
      expect(historyPanel.contains(overlay)).toBe(false);
      expect(mainArea.contains(historyPanel)).toBe(false);

      // GINO replay button is NOT visible while the initial walk is still running
      expect(container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();

      act(() => {
        fireEvent.load(img);
      });
      expect(hasPlayedGinoSneakPeekInSession()).toBe(true);
      expect(img.className).toContain("opacity-100");
      expect(container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();

      // Remains mounted through the 9.6s run
      act(() => {
        vi.advanceTimersByTime(GINO_SNEAK_PEEK_DURATION_MS - 100);
      });
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).not.toBeNull();
      expect(container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();

      // After finishing the walk, overlay unmounts and GINO replay button appears right before Chat History
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();

      const header = container.querySelector('[data-luno-ai-header="true"]') as HTMLDivElement;
      const ginoBtn = header.querySelector('button[data-luno-ai-gino-replay-btn="true"]') as HTMLButtonElement;
      const headerButtons = Array.from(header.querySelectorAll("button"));
      expect(ginoBtn).not.toBeNull();
      expect(headerButtons).toHaveLength(2);
      expect(headerButtons[0]).toBe(ginoBtn);
      expect(headerButtons[1].textContent).toMatch(/ประวัติการสนทนา|chat history/i);
      expect(ginoBtn.nextElementSibling).toBe(headerButtons[1]);
      expect(ginoBtn.getAttribute("aria-label")).toBe("เล่นตัวอย่าง Gino ซ้ำ");
      expect(ginoBtn.hasAttribute("title")).toBe(false);
      expect(ginoBtn.className).toContain("px-2.5");
      expect(ginoBtn.className).toContain("py-1.5");
      expect(ginoBtn.className).toContain("rounded-lg");
      expect(ginoBtn.querySelector("svg")).not.toBeNull();

      // Clicking the GINO button replays the sneak peek animation from the start
      fireEvent.click(ginoBtn);
      await waitForDom(() => Boolean(container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]')));

      const replayImg = container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]') as HTMLImageElement;
      expect(replayImg).not.toBeNull();
      if (!/^(data|blob):/i.test(replayImg.getAttribute("src") || "")) {
        expect(replayImg.getAttribute("src")).toContain("play=2");
      }

      act(() => {
        fireEvent.load(replayImg);
      });
      act(() => {
        vi.advanceTimersByTime(GINO_SNEAK_PEEK_DURATION_MS);
      });
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();

      unmount();

      // Re-opening Luno AI within the SAME app session does NOT auto-play again,
      // and keeps the top-left GINO replay button ready on New Chat
      const secondRender = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 40));
      });
      expect(secondRender.container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();
      expect(secondRender.container.querySelector('button[data-luno-ai-gino-replay-btn="true"]')).not.toBeNull();
      secondRender.unmount();

      // Simulating a fresh app relaunch resets session state so it auto-plays once again
      resetGinoSneakPeekState();
      const freshLaunchRender = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await waitForDom(() =>
        Boolean(freshLaunchRender.container.querySelector('[data-luno-ai-gino-sneak-peek="true"]'))
      );
      expect(freshLaunchRender.container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();
      freshLaunchRender.unmount();
    } finally {
      resetGinoSneakPeekState();
      vi.useRealTimers();
    }
  });

  it("restricts the Gino sneak peek and replay button to New Chat only and defers when hidden, in sidebar mode, or with animations disabled", async () => {
    resetGinoSneakPeekState();
    const realSetTimeout = globalThis.setTimeout;
    const waitForDom = async (predicate: () => boolean, timeoutMs = 3_000) => {
      const start = Date.now();
      while (!predicate()) {
        if (Date.now() - start > timeoutMs) {
          throw new Error("Timed out waiting for deferred Gino sneak peek overlay");
        }
        await act(async () => {
          await new Promise<void>((resolve) => realSetTimeout(resolve, 10));
        });
      }
    };

    try {
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "th",
          enableAnimations: true,
        })
      );

      // 1. Opening directly onto an existing chat session (not New Chat) must NOT play or show the GINO button
      const existingSessionId = "existing-chat-gino-test";
      storageMap.set(
        "luno-ai-chat-sessions-v2",
        JSON.stringify([
          {
            id: existingSessionId,
            title: "Existing Chat",
            createdAt: Date.now(),
            messages: [{ id: "m1", role: "user", content: "Hello", timestamp: Date.now() }],
          },
        ])
      );
      storageMap.set("luno-ai-last-active-session-id", existingSessionId);

      const existingChatRender = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 40));
      });
      expect(isGinoSneakPeekLoaded()).toBe(false);
      expect(existingChatRender.container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();
      expect(existingChatRender.container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();

      // Clicking "New Chat" transitions to messages.length === 0 -> triggers first-open sneak peek!
      fireEvent.click(screen.getByRole("button", { name: /แชตใหม่|new chat/i }));
      await waitForDom(() =>
        Boolean(existingChatRender.container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]'))
      );
      const firstImg = existingChatRender.container.querySelector(
        'img[data-luno-ai-gino-sneak-peek-img="true"]'
      ) as HTMLImageElement;
      act(() => {
        fireEvent.load(firstImg);
      });
      existingChatRender.unmount();

      // 2. Sidebar mode does not trigger or consume the desktop Luno AI page sneak peek
      resetGinoSneakPeekState();
      storageMap.set("luno-ai-last-active-session-id", "new");

      const sidebarRender = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={true} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 30));
      });
      expect(isGinoSneakPeekLoaded()).toBe(false);
      expect(hasPlayedGinoSneakPeekInSession()).toBe(false);
      sidebarRender.unmount();

      // 3. Hidden Luno AI page defers until it actually becomes visible
      const { container, rerender, unmount } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 30));
      });
      expect(isGinoSneakPeekLoaded()).toBe(false);
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();

      // Becoming visible for the first time triggers the sneak peek
      rerender(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await waitForDom(() => Boolean(container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]')));
      const img = container.querySelector('img[data-luno-ai-gino-sneak-peek-img="true"]') as HTMLImageElement;
      act(() => {
        fireEvent.load(img);
      });
      expect(hasPlayedGinoSneakPeekInSession()).toBe(true);

      // Switching away mid-animation cleanly unmounts the overlay, reveals the replay button, and does not auto-replay on return
      rerender(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={false} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();

      rerender(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 30));
      });
      expect(container.querySelector('[data-luno-ai-gino-sneak-peek="true"]')).toBeNull();
      expect(container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).not.toBeNull();
      unmount();

      // 4. Disabled animations setting skips loading and hides the replay button
      storageMap.set(
        "notes-app-settings",
        JSON.stringify({
          language: "th",
          enableAnimations: false,
        })
      );
      resetGinoSneakPeekState();
      const disabledRender = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );
      await act(async () => {
        await new Promise<void>((resolve) => realSetTimeout(resolve, 30));
      });
      expect(isGinoSneakPeekLoaded()).toBe(false);
      expect(disabledRender.container.querySelector('[data-luno-ai-gino-replay-btn="true"]')).toBeNull();
      disabledRender.unmount();
    } finally {
      resetGinoSneakPeekState();
    }
  });
});

describe("LunoAiView Image Paste Support", () => {
  const SAMPLE_PNG_BASE64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;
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
  const originalElectronAPI = window.electronAPI;
  const originalFetch = global.fetch;

  beforeEach(() => {
    storageMap.clear();
    resetGinoSneakPeekState();
    markGinoSneakPeekAutoPlayed();
    delete window.electronAPI;
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        language: "en",
        aiProvider: "gemini",
        geminiApiKey: "AIza-test-key",
        geminiModel: "gemini-2.5-flash",
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
    if (originalElectronAPI !== undefined) {
      window.electronAPI = originalElectronAPI;
    } else {
      delete window.electronAPI;
    }
  });

  it("pastes screenshot images via clipboardData.items in welcome composer, assigns unique names, and sends inlineData to Gemini", async () => {
    let capturedChatBody: any = null;
    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(":streamGenerateContent")) {
        capturedChatBody = JSON.parse(String(init?.body || "{}"));
        const sseChunk = `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: "This image shows a 1x1 pixel." }] } }],
        })}\n\n`;
        return new Response(sseChunk, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Image Analysis" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isVisible={true} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute("data-luno-accept-image-paste")).toBe("true");

    const file1 = new File([Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0))], "image.png", {
      type: "image/png",
    });
    const file2 = new File([Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0))], "image.png", {
      type: "image/png",
    });

    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => "",
        files: [],
        items: [{ kind: "file", type: "image/png", getAsFile: () => file1 }],
      },
    });

    expect(await screen.findByText("Pasted image 1")).toBeInTheDocument();

    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => "",
        files: [],
        items: [{ kind: "file", type: "image/png", getAsFile: () => file2 }],
      },
    });

    expect(await screen.findByText("Pasted image 2")).toBeInTheDocument();

    // Send button is enabled even without typing text when images are pasted
    const sendBtn = screen.getByRole("button", { name: /^send$/i });
    expect(sendBtn).not.toBeDisabled();

    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(capturedChatBody).not.toBeNull();
    });

    const userParts = capturedChatBody.contents[capturedChatBody.contents.length - 1].parts;
    const inlineParts = userParts.filter((p: any) => Boolean(p.inlineData));
    expect(inlineParts).toHaveLength(2);
    expect(inlineParts[0].inlineData.mimeType).toBe("image/png");
    expect(await screen.findByText("This image shows a 1x1 pixel.")).toBeInTheDocument();
  });

  it("pastes Electron native clipboard images with preserved filename and supports pasting in active chat mode", async () => {
    storageMap.set(
      "luno-ai-chat-sessions-v2",
      JSON.stringify([
        {
          id: "session-chat-paste",
          title: "Existing Chat",
          createdAt: Date.now() - 1000,
          updatedAt: Date.now() - 1000,
          messages: [
            { id: "m1", role: "user", content: "Hello", timestamp: Date.now() - 1000 },
            { id: "m2", role: "assistant", content: "Hi there!", timestamp: Date.now() - 500 },
          ],
        },
      ])
    );
    storageMap.set("luno-ai-last-active-session-id", "session-chat-paste");

    window.electronAPI = {
      readClipboardImageSync: vi.fn().mockReturnValue({
        hasImage: true,
        dataUrl: SAMPLE_PNG_DATA_URL,
        fileName: "architecture-diagram.png",
      }),
    };

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView isVisible={true} />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const chatTextarea = container.querySelector(
      '[data-luno-ai-composer-compact="true"] textarea'
    ) as HTMLTextAreaElement;
    expect(chatTextarea).not.toBeNull();

    fireEvent.paste(chatTextarea, {
      clipboardData: {
        getData: () => "",
        files: [],
        items: [],
      },
    });

    expect(await screen.findByText("architecture-diagram")).toBeInTheDocument();

    // Right-click context menu paste-image custom event also attaches images cleanly
    act(() => {
      chatTextarea.dispatchEvent(
        new CustomEvent("luno:text-context-paste-image", {
          bubbles: true,
          cancelable: true,
          detail: {
            dataUrl: SAMPLE_PNG_DATA_URL,
            mimeType: "image/png",
          },
        })
      );
    });

    expect(await screen.findByText("Pasted image 1")).toBeInTheDocument();
  });

  it("preserves normal text paste when clipboard contains substantive text alongside an image preview and enforces the 4-image limit", async () => {
    function ToasterHarness() {
      const { toasts } = useToast();
      return (
        <ToastProvider>
          <LunoAiView isVisible={true} />
          {toasts.map(({ id, title, description }) => (
            <Toast key={id} open>
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </Toast>
          ))}
          <ToastViewport />
        </ToastProvider>
      );
    }

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <ToasterHarness />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    const bitmapFile = new File([Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0))], "image.png", {
      type: "image/png",
    });

    // 1. Excel/Word mixed text + bitmap should NOT hijack as an attached image
    const textPasteEvt = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(textPasteEvt, "clipboardData", {
      value: {
        getData: (type: string) =>
          type === "text/plain"
            ? "Quarterly Revenue\t1200"
            : type === "text/html"
              ? "<table><tr><td>Quarterly Revenue</td><td>1200</td></tr></table>"
              : "",
        files: [],
        items: [{ kind: "file", type: "image/png", getAsFile: () => bitmapFile }],
      },
    });
    act(() => {
      textarea.dispatchEvent(textPasteEvt);
    });
    expect(textPasteEvt.defaultPrevented).toBe(false);
    expect(screen.queryByText("Pasted image 1")).not.toBeInTheDocument();

    // 2. Pasting 5 image files at once attaches up to 4 and shows localized limit notice
    const fiveImages = Array.from({ length: 5 }, (_, idx) =>
      new File([Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0))], `shot-${idx + 1}.png`, {
        type: "image/png",
      })
    );

    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => "",
        files: fiveImages,
        items: [],
      },
    });

    expect(await screen.findByText("shot-1")).toBeInTheDocument();
    expect(await screen.findByText("shot-4")).toBeInTheDocument();
    expect(screen.queryByText("shot-5")).not.toBeInTheDocument();
    expect(await screen.findByText("Image attachment limit reached")).toBeInTheDocument();
    expect(screen.getByText("You can attach up to 4 images per message.")).toBeInTheDocument();
  });

  it("opens Split View preview when clicking attached files in both the composer and sent messages", async () => {
    const onPreviewAttachmentInSplit = vi.fn();
    const workspaceNotes: Note[] = [
      {
        id: "note-spec-1",
        title: "Product Spec",
        fileName: "product-spec.md",
        content: "# Product Spec\nDetails here",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes(":streamGenerateContent")) {
        const sseChunk = `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Reviewed both attachments." }] } }],
        })}\n\n`;
        return new Response(sseChunk, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Attachment Review" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <LunoAiView
            isVisible={true}
            notes={workspaceNotes}
            onPreviewAttachmentInSplit={onPreviewAttachmentInSplit}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    // 1. Paste an image and upload a computer text file
    const pastedShot = new File(
      [Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0))],
      "image.png",
      { type: "image/png" }
    );
    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => "",
        files: [],
        items: [{ kind: "file", type: "image/png", getAsFile: () => pastedShot }],
      },
    });
    expect(await screen.findByText("Pasted image 1")).toBeInTheDocument();

    const uploadedTextFile = new File(["const answer = 42;"], "snippet.js", {
      type: "text/javascript",
    });
    fireEvent.change(fileInput, { target: { files: [uploadedTextFile] } });
    expect(await screen.findByText("snippet")).toBeInTheDocument();

    // 2. Click composer pasted image chip -> opens split preview with dataUrl
    const pastedChipBtn = screen.getByRole("button", {
      name: /Preview Pasted image 1 in Split View/i,
    });
    fireEvent.click(pastedChipBtn);
    expect(onPreviewAttachmentInSplit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Pasted image 1.png",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/),
      })
    );

    // 3. Click composer uploaded text chip -> opens split preview with text content
    const textChipBtn = screen.getByRole("button", {
      name: /Preview snippet in Split View/i,
    });
    fireEvent.click(textChipBtn);
    expect(onPreviewAttachmentInSplit).toHaveBeenLastCalledWith({
      name: "snippet.js",
      content: "const answer = 42;",
    });

    // 4. Send message, then click both the sent image thumbnail and sent file chip
    onPreviewAttachmentInSplit.mockClear();
    fireEvent.change(textarea, { target: { value: "Review these files" } });
    fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
    expect(await screen.findByText("Reviewed both attachments.")).toBeInTheDocument();

    const sentThumbBtn = container.querySelector(
      '[data-luno-ai-user-image-preview-trigger="true"]'
    ) as HTMLButtonElement;
    expect(sentThumbBtn).not.toBeNull();
    fireEvent.click(sentThumbBtn);
    expect(onPreviewAttachmentInSplit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Pasted image 1.png",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/),
      })
    );

    const sentTextChipBtn = screen.getByRole("button", {
      name: /Preview snippet in Split View/i,
    });
    fireEvent.click(sentTextChipBtn);
    expect(onPreviewAttachmentInSplit).toHaveBeenLastCalledWith({
      name: "snippet.js",
      content: "const answer = 42;",
    });
  });

  it("resolves workspace note IDs when clicking sent workspace attachment chips and shows calm notice if temporary attachment is unavailable", async () => {
    const onPreviewAttachmentInSplit = vi.fn();
    const workspaceNotes: Note[] = [
      {
        id: "note-ws-99",
        title: "Roadmap",
        fileName: "roadmap.md",
        content: "# Roadmap",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    storageMap.set(
      "luno-ai-chat-sessions-v2",
      JSON.stringify([
        {
          id: "session-sent-attach",
          title: "Previous Session",
          createdAt: Date.now() - 5000,
          updatedAt: Date.now() - 5000,
          messages: [
            {
              id: "m-user-1",
              role: "user",
              content: "Summarize these",
              timestamp: Date.now() - 5000,
              attachedFileNames: ["roadmap.md", "old-pasted-shot.png"],
            },
            {
              id: "m-ai-1",
              role: "assistant",
              content: "Done.",
              timestamp: Date.now() - 4000,
            },
          ],
        },
      ])
    );
    storageMap.set("luno-ai-last-active-session-id", "session-sent-attach");

    function Harness() {
      const { toasts } = useToast();
      return (
        <ToastProvider>
          <LunoAiView
            isVisible={true}
            notes={workspaceNotes}
            onPreviewAttachmentInSplit={onPreviewAttachmentInSplit}
          />
          {toasts.map(({ id, title, description }) => (
            <Toast key={id} open>
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </Toast>
          ))}
          <ToastViewport />
        </ToastProvider>
      );
    }

    render(
      <TooltipProvider>
        <AppSettingsProvider>
          <Harness />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Clicking a workspace note attachment resolves its noteId even from persisted history
    fireEvent.click(screen.getByRole("button", { name: /Preview roadmap in Split View/i }));
    expect(onPreviewAttachmentInSplit).toHaveBeenCalledWith({
      name: "roadmap.md",
      noteId: "note-ws-99",
    });

    // Clicking an old temporary attachment without in-memory data shows calm localized notice
    onPreviewAttachmentInSplit.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Preview old-pasted-shot in Split View/i }));
    expect(onPreviewAttachmentInSplit).not.toHaveBeenCalled();
    expect(await screen.findByText("Preview unavailable")).toBeInTheDocument();
    expect(
      screen.getByText("This temporary attachment is no longer available from an earlier session.")
    ).toBeInTheDocument();
  });

  it("renders AI-generated content-specific follow-up recommendations without leaking hidden tags and sends them on click", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        language: "en",
        aiProvider: "gemini",
        geminiApiKey: "test-gemini-key",
        aiModel: "gemini-2.5-flash",
        enableAnimations: false,
      })
    );

    const capturedPrompts: string[] = [];
    let chatTurn = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        if (!parsed.systemInstruction) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              candidates: [{ content: { role: "model", parts: [{ text: "Cognitive Dissonance Guide" }] } }],
            }),
          };
        }
        const contents = (parsed.contents as Array<{ parts?: Array<{ text?: string }> }>) || [];
        const lastParts = contents[contents.length - 1]?.parts || [];
        capturedPrompts.push(lastParts.map((p) => p.text || "").join(""));
        chatTurn += 1;
        const replyText =
          chatTurn === 1
            ? [
                "Cognitive dissonance happens when beliefs and actions conflict.",
                "",
                "<<<LUNO_FOLLOWUPS>>>",
                JSON.stringify([
                  "Compare with confirmation bias",
                  "Real-world workplace examples",
                ]),
                "<<<END_LUNO_FOLLOWUPS>>>",
              ].join("\n")
            : "Confirmation bias focuses on seeking confirming evidence, whereas cognitive dissonance is discomfort from conflicting beliefs and actions.";
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { role: "model", parts: [{ text: replyText }] } }],
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { container } = render(
        <TooltipProvider>
          <AppSettingsProvider>
            <LunoAiView isSidebar={false} isVisible={true} />
          </AppSettingsProvider>
        </TooltipProvider>
      );

      const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "Explain cognitive dissonance" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^send$/i }));
      });

      const followUpChip = await screen.findByRole("button", {
        name: "Compare with confirmation bias",
      });
      expect(followUpChip).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Real-world workplace examples" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Turn into Canvas" })).not.toBeInTheDocument();
      expect(container.textContent).not.toContain("LUNO_FOLLOWUPS");

      await act(async () => {
        fireEvent.click(followUpChip);
      });

      await waitFor(() => {
        expect(capturedPrompts).toContain("Compare with confirmation bias");
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});


