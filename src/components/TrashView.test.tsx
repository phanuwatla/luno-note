import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import TrashView from "./TrashView";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import type { TrashedNote } from "@/hooks/useTrash";

describe("TrashView Component", () => {
  const lockedNote: TrashedNote = {
    id: "locked-1",
    title: "review-copy",
    fileName: "review-copy.md",
    content: "U2FsdGVkX1+encrypted",
    isLocked: true,
    isDecrypted: false,
    deletedAt: Date.now(),
    createdAt: Date.now() - 10000,
    updatedAt: Date.now() - 5000,
  };

  it("renders locked content description instead of pin dots for locked items", () => {
    render(
      <AppSettingsProvider>
        <TrashView
          trashedNotes={[lockedNote]}
          onRestore={vi.fn()}
          onDeletePermanently={vi.fn()}
          onEmptyTrash={vi.fn()}
        />
      </AppSettingsProvider>
    );

    // Should display note title
    expect(screen.getByText("review-copy")).toBeInTheDocument();

    // Should NOT display 6 pin dots
    expect(screen.queryByText("••••••")).toBeNull();

    // Should display locked content description
    expect(screen.getByText(/This content is locked|เนื้อหานี้ถูกล็อกไว้/i)).toBeInTheDocument();

    // Page heading should not include an inline icon
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.parentElement?.querySelector("svg")).toBeNull();
  });

  it("renders custom folder and file icons with colors in Original Location and file column", () => {
    window.localStorage.setItem(
      "notes-app-settings",
      JSON.stringify({
        showFileIcons: true,
        fileIcons: {
          "Comsan Choice/Draft.md": { icon: "emoji:🚀", color: "#ef4444" },
        },
        folderIcons: {
          "Comsan Choice": { icon: "emoji:📱", color: "#8b5cf6" },
        },
      })
    );

    const trashedWithFolder: TrashedNote = {
      id: "trashed-custom-1",
      title: "Draft",
      fileName: "Draft.md",
      originalFileName: "Draft.md",
      originalFolderPath: "Comsan Choice",
      content: "Sample",
      deletedAt: Date.now(),
      createdAt: Date.now() - 10000,
      updatedAt: Date.now() - 5000,
    };

    render(
      <AppSettingsProvider>
        <TrashView
          trashedNotes={[trashedWithFolder]}
          onRestore={vi.fn()}
          onDeletePermanently={vi.fn()}
          onEmptyTrash={vi.fn()}
        />
      </AppSettingsProvider>
    );

    const fileIcon = screen.getByText("🚀");
    expect(fileIcon).toBeInTheDocument();
    expect(fileIcon).toHaveStyle({ color: "#ef4444" });

    const folderIcon = screen.getByText("📱");
    expect(folderIcon).toBeInTheDocument();
    expect(folderIcon).toHaveStyle({ color: "#8b5cf6" });

    window.localStorage.removeItem("notes-app-settings");
  });
});
