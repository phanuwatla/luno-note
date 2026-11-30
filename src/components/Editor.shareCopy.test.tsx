import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Editor from "./Editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  toast: (...args: unknown[]) => mockToast(...args),
  useToast: () => ({
    toast: (...args: unknown[]) => mockToast(...args),
    toasts: [],
    dismiss: vi.fn(),
  }),
}));

const mockGetDriveFileShareLink = vi.fn();
vi.mock("@/lib/googleDriveApi", async () => {
  const actual = await vi.importActual<typeof import("@/lib/googleDriveApi")>("@/lib/googleDriveApi");
  return {
    ...actual,
    getDriveFileShareLink: (...args: unknown[]) => mockGetDriveFileShareLink(...args),
  };
});

const mockIsGoogleDriveConnected = vi.fn();
const mockGetValidAccessToken = vi.fn();
vi.mock("@/lib/googleDriveAuth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/googleDriveAuth")>("@/lib/googleDriveAuth");
  return {
    ...actual,
    isGoogleDriveConnected: (...args: unknown[]) => mockIsGoogleDriveConnected(...args),
    getValidAccessToken: (...args: unknown[]) => mockGetValidAccessToken(...args),
  };
});

const sharedDriveNote: Note = {
  id: "test-note-share",
  title: "Shared Note",
  content: "Hello share link",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  fileName: "shared.md",
  contentFormat: "markdown",
  driveFileId: "drive-file-123",
};

describe("Editor Share Link Copy Button", () => {
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    delete window.electronAPI;
    mockIsGoogleDriveConnected.mockReturnValue(true);
    mockGetValidAccessToken.mockResolvedValue("mock-access-token");
    mockGetDriveFileShareLink.mockResolvedValue("https://drive.google.com/file/d/drive-file-123/view?usp=sharing");
  });

  afterEach(() => {
    delete window.electronAPI;
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
  });

  it("copies share link via Electron clipboard even when navigator.clipboard.writeText denies permission", async () => {
    const writeClipboardText = vi.fn().mockResolvedValue(true);
    window.electronAPI = { writeClipboardText };

    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockRejectedValue(new DOMException("Write permission denied.", "NotAllowedError")),
      },
      configurable: true,
    });

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <div id="breadcrumb-editor-actions-main" />
          <Editor
            note={sharedDriveNote}
            notes={[sharedDriveNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const shareButtons = await screen.findAllByRole("button", { name: /^(Share|แชร์)$/i });
    fireEvent.click(shareButtons[0]);

    const expectedLink = "https://drive.google.com/file/d/drive-file-123/view?usp=sharing";
    await waitFor(() => {
      expect(screen.getByDisplayValue(expectedLink)).toBeInTheDocument();
    });
    expect(writeClipboardText).toHaveBeenCalledWith(expectedLink);

    // Wait for button label or click it directly even while showing Copied / Copy Link
    writeClipboardText.mockClear();
    const copyDialogBtn = screen.getByRole("button", { name: /Copied|Copy Link|คัดลอกแล้ว|คัดลอกลิงก์/i });
    fireEvent.click(copyDialogBtn);

    await waitFor(() => {
      expect(writeClipboardText).toHaveBeenCalledWith(expectedLink);
    });
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: expect.stringMatching(/Google Drive/i),
        description: expect.stringMatching(/Copied|คัดลอกแล้ว/i),
      })
    );
  }, 15000);

  it("shows destructive failure toast when all clipboard mechanisms fail on clicking Copy Link", async () => {
    window.electronAPI = {
      writeClipboardText: vi.fn().mockResolvedValue(false),
    };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("Denied")),
      },
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(false);

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <div id="breadcrumb-editor-actions-main" />
          <Editor
            note={sharedDriveNote}
            notes={[sharedDriveNote]}
            onUpdate={vi.fn()}
            onDelete={vi.fn()}
            onOpenSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const shareButtons = await screen.findAllByRole("button", { name: /^(Share|แชร์)$/i });
    fireEvent.click(shareButtons[0]);

    await waitFor(() => {
      expect(screen.getByDisplayValue("https://drive.google.com/file/d/drive-file-123/view?usp=sharing")).toBeInTheDocument();
    });

    mockToast.mockClear();
    const copyBtn = screen.getByRole("button", { name: /Copy Link|คัดลอกลิงก์/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
        })
      );
    });
  }, 15000);
});
