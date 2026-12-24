import { describe, it, expect, beforeEach, vi } from "vitest";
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
  type ChatSession,
} from "./LunoAiView";
import AiAssistantPanel from "./AiAssistantPanel";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";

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
      const topHeader = container.querySelector(".h-10.shrink-0.px-4.bg-background");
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

  it("shows a direct Free Tier unsupported notice with Settings shortcut when Gemini Free Tier blocks image generation", async () => {
    storageMap.set(
      "notes-app-settings",
      JSON.stringify({
        geminiApiKey: "free-tier-key",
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

    const deleteButtons = screen.getAllByRole("button", { name: /^Delete chat$/i });
    fireEvent.click(deleteButtons[0]);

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

    // Re-open and confirm deletes only that session
    fireEvent.click(screen.getAllByRole("button", { name: /^Delete chat$/i })[0]);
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
});

