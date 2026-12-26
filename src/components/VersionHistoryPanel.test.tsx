import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import VersionHistoryPanel from "./VersionHistoryPanel";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";
import { saveVersionSnapshot, getNoteVersionHistory } from "@/lib/versionHistoryStorage";

function openActionMenu(trigger: HTMLElement) {
  fireEvent(
    trigger,
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: false,
    })
  );
}

describe("VersionHistoryPanel redesign, pinning & 3-dot menu", () => {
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

  const baseNote: Note = {
    id: "vh-panel-note-1",
    fileName: "design-doc.md",
    title: "Design Doc",
    content: "Current live note content",
    createdAt: Date.now() - 60_000,
    updatedAt: Date.now(),
  };

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
  });

  it("renders simple sidebar-style rows, highlights active version, and supports pinning, unpinning, restoring, and deleting via the 3-dot menu", async () => {
    storageMap.set("notes-app-settings", JSON.stringify({ language: "en" }));

    const olderSnap = saveVersionSnapshot(
      { ...baseNote, content: "First draft content" },
      "manual",
      "Draft v1",
      true
    )!;
    const newerSnap = saveVersionSnapshot(
      { ...baseNote, content: "Second draft content" },
      "manual",
      "Draft v2",
      true
    )!;

    const onCompareVersion = vi.fn();
    const onRestoreVersion = vi.fn();
    const onClose = vi.fn();

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <VersionHistoryPanel
            isOpen={true}
            onClose={onClose}
            note={baseNote}
            activeVersionId={newerSnap.id}
            onCompareVersion={onCompareVersion}
            onRestoreVersion={onRestoreVersion}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    // Initially no Pinned Versions section
    expect(container.querySelector('[data-version-history-section="pinned"]')).toBeNull();

    const cards = Array.from(container.querySelectorAll('[data-version-card="true"]'));
    expect(cards).toHaveLength(2);

    // Active version uses Sidebar workspace active style, inactive uses Sidebar hover style
    expect(cards[0].className).toContain("bg-sidebar-accent");
    expect(cards[1].className).toContain("hover:bg-sidebar-accent/50");

    // Open 3-dot menu on older snapshot ("Draft v1") and pin it without triggering onCompareVersion
    const olderMenuBtn = cards[1].querySelector(
      'button[data-version-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    expect(olderMenuBtn).not.toBeNull();
    expect(olderMenuBtn.getAttribute("aria-label")).toBe("More options");
    expect(olderMenuBtn.hasAttribute("title")).toBe(false);

    openActionMenu(olderMenuBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Pin version$/i }));

    expect(onCompareVersion).not.toHaveBeenCalled();

    const pinnedSection = container.querySelector('[data-version-history-section="pinned"]');
    expect(pinnedSection).not.toBeNull();
    expect(pinnedSection?.textContent).toContain("Pinned Versions");
    expect(pinnedSection?.textContent).toContain("Draft v1");

    // Persisted in versionHistoryStorage
    const saved = getNoteVersionHistory(baseNote);
    expect(saved.find((v) => v.id === olderSnap.id)?.isPinned).toBe(true);

    // Unpin via 3-dot menu -> removes Pinned Versions section
    const pinnedMenuBtn = pinnedSection!.querySelector(
      'button[data-version-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    openActionMenu(pinnedMenuBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Unpin version$/i }));

    expect(container.querySelector('[data-version-history-section="pinned"]')).toBeNull();

    // Restore via 3-dot menu opens confirmation AlertDialog and calls onRestoreVersion
    const latestCards = Array.from(container.querySelectorAll('[data-version-card="true"]'));
    const firstMenuBtn = latestCards[0].querySelector(
      'button[data-version-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    openActionMenu(firstMenuBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Restore$/i }));

    expect(await screen.findByText("Restore this version?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Restore$/i }));
    expect(onRestoreVersion).toHaveBeenCalledTimes(1);

    // Delete via 3-dot menu opens confirmation AlertDialog and removes snapshot on confirm
    const deleteTargetBtn = container
      .querySelectorAll('[data-version-card="true"]')[0]
      .querySelector('button[data-version-history-menu-btn="true"]') as HTMLButtonElement;
    openActionMenu(deleteTargetBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Delete version$/i }));

    expect(await screen.findByText("Delete this snapshot?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/i }));

    await waitFor(() => {
      expect(container.querySelectorAll('[data-version-card="true"]')).toHaveLength(1);
    });
  });

  it("renders localized Thai section headings and 3-dot menu labels cleanly", async () => {
    storageMap.set("notes-app-settings", JSON.stringify({ language: "th" }));
    saveVersionSnapshot({ ...baseNote, content: "เนื้อหาเวอร์ชัน 1" }, "manual", "ฉบับร่าง 1", true);

    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <VersionHistoryPanel
            isOpen={true}
            onClose={vi.fn()}
            note={baseNote}
            onCompareVersion={vi.fn()}
            onRestoreVersion={vi.fn()}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const menuBtn = container.querySelector(
      'button[data-version-history-menu-btn="true"]'
    ) as HTMLButtonElement;
    expect(menuBtn.getAttribute("aria-label")).toBe("ตัวเลือกเพิ่มเติม");

    openActionMenu(menuBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^ปักหมุดเวอร์ชัน$/i }));

    const pinnedSection = container.querySelector('[data-version-history-section="pinned"]');
    expect(pinnedSection).not.toBeNull();
    expect(pinnedSection?.textContent).toContain("เวอร์ชันที่ปักหมุด");
  });
});
