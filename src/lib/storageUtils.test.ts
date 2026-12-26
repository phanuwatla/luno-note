import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  APP_SETTINGS_STORAGE_KEY,
  CHAT_SESSIONS_STORAGE_KEY,
  MAX_NOTE_BACKUP_CHARS,
  MAX_NOTE_BACKUP_KEYS,
  NOTES_DATA_STORAGE_KEY,
  clearNoteRecoveryBackup,
  isQuotaExceededError,
  pruneEvictableLocalStorage,
  safeSetLocalStorageItem,
  saveNoteRecoveryBackup,
  trimSnapshotListForLocalStorage,
} from "./storageUtils";
import { savePdfAnnotationSidecar } from "./inkoPdfBridge";

const originalLocalStorage = window.localStorage;

function createQuotaLimitedStorage(maxChars: number): Storage {
  const data = new Map<string, string>();
  const getTotalChars = () => {
    let total = 0;
    for (const [k, v] of data.entries()) {
      total += k.length + v.length;
    }
    return total;
  };

  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      const prevLen = data.has(key) ? key.length + data.get(key)!.length : 0;
      const nextTotal = getTotalChars() - prevLen + key.length + String(value).length;
      if (nextTotal > maxChars) {
        const err = new DOMException(
          `Failed to execute 'setItem' on 'Storage': Setting the value of '${key}' exceeded the quota.`,
          "QuotaExceededError",
        );
        throw err;
      }
      data.set(key, String(value));
    },
  };
}

describe("storageUtils", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, "localStorage", {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
    window.localStorage.clear();
  });

  it("identifies QuotaExceededError across browser shapes", () => {
    expect(
      isQuotaExceededError(new DOMException("Setting the value exceeded the quota.", "QuotaExceededError")),
    ).toBe(true);
    expect(isQuotaExceededError({ name: "NS_ERROR_DOM_QUOTA_REACHED", code: 1014 })).toBe(true);
    expect(isQuotaExceededError({ message: "Quota has been exceeded" })).toBe(true);
    expect(isQuotaExceededError(new Error("Network error"))).toBe(false);
    expect(isQuotaExceededError(null)).toBe(false);
  });

  it("reclaims Tier 1 backups and caches cleanly while preserving critical auth & settings keys", () => {
    const quotaStorage = createQuotaLimitedStorage(1200);
    Object.defineProperty(window, "localStorage", { value: quotaStorage, configurable: true, writable: true });

    quotaStorage.setItem("luno_gdrive_token_info", JSON.stringify({ access_token: "secret" }));
    quotaStorage.setItem("luno_pin_lockout_n1", JSON.stringify({ failedAttempts: 1, lockoutUntil: 0, lastAttemptAt: 1 }));
    quotaStorage.setItem("luno_backup_old1", "x".repeat(450));
    quotaStorage.setItem("luno_backup_fn_old.md", "y".repeat(450));

    const settingsPayload = JSON.stringify({ theme: "cyan", editorFontSize: 16, padding: "z".repeat(250) });
    const ok = safeSetLocalStorageItem(APP_SETTINGS_STORAGE_KEY, settingsPayload, { critical: true });

    expect(ok).toBe(true);
    expect(quotaStorage.getItem(APP_SETTINGS_STORAGE_KEY)).toBe(settingsPayload);
    expect(quotaStorage.getItem("luno_gdrive_token_info")).not.toBeNull();
    expect(quotaStorage.getItem("luno_pin_lockout_n1")).not.toBeNull();
    expect(quotaStorage.getItem("luno_backup_old1")).toBeNull();
  });

  it("evicts Tier 2 mirrors and compacts disk-linked bodies inside notes-app-data when critical settings still exceed quota", () => {
    const quotaStorage = createQuotaLimitedStorage(1750);
    Object.defineProperty(window, "localStorage", { value: quotaStorage, configurable: true, writable: true });

    const notesPayload = JSON.stringify([
      { id: "disk-1", title: "Disk Note", isLinkedFile: true, content: "a".repeat(1000) },
      { id: "web-1", title: "Web Note", isLinkedFile: false, content: "keep me intact" },
    ]);
    quotaStorage.setItem(NOTES_DATA_STORAGE_KEY, notesPayload);
    quotaStorage.setItem("luno_vhist_path_note.md", JSON.stringify([{ id: "v1", content: "b".repeat(400) }]));
    quotaStorage.setItem("luno-pdf-bookmarks:doc.pdf", JSON.stringify([{ page: 1 }]));

    const newSettings = JSON.stringify({ theme: "emerald", userName: "Alice", pad: "c".repeat(600) });
    const ok = safeSetLocalStorageItem(APP_SETTINGS_STORAGE_KEY, newSettings, { critical: true });

    expect(ok).toBe(true);
    expect(quotaStorage.getItem(APP_SETTINGS_STORAGE_KEY)).toBe(newSettings);
    expect(quotaStorage.getItem("luno_vhist_path_note.md")).toBeNull();
    const compactedNotes = JSON.parse(quotaStorage.getItem(NOTES_DATA_STORAGE_KEY) || "[]");
    expect(compactedNotes[0].content).toBe("");
    expect(compactedNotes[1].content).toBe("keep me intact");
    // Bookmarks preserved unless Tier 4 becomes necessary
    expect(quotaStorage.getItem("luno-pdf-bookmarks:doc.pdf")).not.toBeNull();
  });

  it("never throws even when single value exceeds entire origin quota", () => {
    const quotaStorage = createQuotaLimitedStorage(100);
    Object.defineProperty(window, "localStorage", { value: quotaStorage, configurable: true, writable: true });

    expect(() =>
      safeSetLocalStorageItem(APP_SETTINGS_STORAGE_KEY, "x".repeat(500), { critical: true }),
    ).not.toThrow();
    expect(safeSetLocalStorageItem(APP_SETTINGS_STORAGE_KEY, "x".repeat(500), { critical: true })).toBe(false);
  });

  it("saveNoteRecoveryBackup blocks locked/encrypted payloads, caps size, and bounds key count", () => {
    // Restore standard mock/jsdom localStorage
    const store = new Map<string, string>();
    const standardStorage: Storage = {
      get length() { return store.size; },
      clear() { store.clear(); },
      getItem(k) { return store.get(k) ?? null; },
      key(i) { return Array.from(store.keys())[i] ?? null; },
      removeItem(k) { store.delete(k); },
      setItem(k, v) { store.set(k, String(v)); },
    };
    Object.defineProperty(window, "localStorage", { value: standardStorage, configurable: true, writable: true });

    // Locked note must clear pre-existing backup and refuse to persist
    standardStorage.setItem("luno_backup_locked-1", "stale plaintext");
    expect(saveNoteRecoveryBackup({ id: "locked-1", fileName: "secret.md", isLocked: true }, "secret body")).toBe(false);
    expect(standardStorage.getItem("luno_backup_locked-1")).toBeNull();

    // Oversized note clears stale backup and skips writing
    standardStorage.setItem("luno_backup_big-1", "small stale");
    expect(
      saveNoteRecoveryBackup({ id: "big-1", fileName: "big.md" }, "x".repeat(MAX_NOTE_BACKUP_CHARS + 10)),
    ).toBe(false);
    expect(standardStorage.getItem("luno_backup_big-1")).toBeNull();

    // Writing many distinct notes stays bounded around MAX_NOTE_BACKUP_KEYS
    for (let i = 0; i < 25; i++) {
      saveNoteRecoveryBackup({ id: `note-${i}`, fileName: `note-${i}.md` }, `content-${i}`);
    }
    const backupKeys = Array.from(store.keys()).filter(
      (k) => k.startsWith("luno_backup_") || k.startsWith("luno_backup_fn_"),
    );
    expect(backupKeys.length).toBeLessThanOrEqual(MAX_NOTE_BACKUP_KEYS + 2);

    clearNoteRecoveryBackup("note-24", "note-24.md");
    expect(standardStorage.getItem("luno_backup_note-24")).toBeNull();
    expect(standardStorage.getItem("luno_backup_fn_note-24.md")).toBeNull();
  });

  it("trimSnapshotListForLocalStorage prefers dropping oldest auto snapshots before manual snapshots and protects pinned snapshots longest", () => {
    const snaps = [
      { id: "m-new", trigger: "manual", content: "a".repeat(200) },
      { id: "a-mid", trigger: "auto", content: "b".repeat(200) },
      { id: "a-old", trigger: "auto", content: "c".repeat(200) },
      { id: "m-old", trigger: "manual", content: "d".repeat(200) },
      { id: "p-oldest", trigger: "auto", isPinned: true, content: "e".repeat(200) },
    ];
    const trimmed = trimSnapshotListForLocalStorage(snaps, 820);
    const ids = trimmed.map((s) => s.id);
    expect(ids).toContain("m-new");
    expect(ids).toContain("m-old");
    expect(ids).toContain("p-oldest");
    expect(ids).not.toContain("a-old");
  });

  it("savePdfAnnotationSidecar avoids multi-key localStorage duplication", async () => {
    const store = new Map<string, string>();
    const standardStorage: Storage = {
      get length() { return store.size; },
      clear() { store.clear(); },
      getItem(k) { return store.get(k) ?? null; },
      key(i) { return Array.from(store.keys())[i] ?? null; },
      removeItem(k) { store.delete(k); },
      setItem(k, v) { store.set(k, String(v)); },
    };
    Object.defineProperty(window, "localStorage", { value: standardStorage, configurable: true, writable: true });

    await savePdfAnnotationSidecar({
      noteId: "pdf-1",
      fileName: "slides.pdf",
      folderPath: "Lectures/Week1",
      filePath: "C:\\Workspace\\Lectures\\Week1\\slides.pdf",
      canvasData: JSON.stringify({ pages: { "1": { strokes: [] } } }),
      bookmarks: [{ id: "bm1", page: 1, title: "Cover", createdAt: new Date().toISOString() }],
    });

    const allKeys = Array.from(store.keys());
    const annotationKeys = allKeys.filter((k) => k.startsWith("luno-pdf-annotations:"));
    const bookmarkKeys = allKeys.filter((k) => k.startsWith("luno-pdf-bookmarks:"));
    expect(annotationKeys).toHaveLength(1);
    expect(bookmarkKeys).toHaveLength(1);
    expect(pruneEvictableLocalStorage({ reserveKey: APP_SETTINGS_STORAGE_KEY, maxTier: 1 })).toBeGreaterThanOrEqual(0);
  });

  it("prioritizes keeping pinned AI chat sessions when Tier 4 compaction trims excess chat sessions", () => {
    const store = new Map<string, string>();
    const standardStorage: Storage = {
      get length() { return store.size; },
      clear() { store.clear(); },
      getItem(k) { return store.get(k) ?? null; },
      key(i) { return Array.from(store.keys())[i] ?? null; },
      removeItem(k) { store.delete(k); },
      setItem(k, v) { store.set(k, String(v)); },
    };

    const sessions = Array.from({ length: 12 }, (_, idx) => ({
      id: `chat-${idx}`,
      title: `Chat ${idx}`,
      isPinned: idx === 10 || idx === 11,
      pinnedAt: idx === 10 || idx === 11 ? 10_000 + idx : undefined,
      messages: [{ id: `m-${idx}`, role: "user", content: "x".repeat(250) }],
    }));
    standardStorage.setItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));

    const freed = pruneEvictableLocalStorage({
      reserveKey: APP_SETTINGS_STORAGE_KEY,
      maxTier: 4,
      targetFreeChars: 1000,
      storage: standardStorage,
    });

    expect(freed).toBeGreaterThan(0);
    const kept = JSON.parse(standardStorage.getItem(CHAT_SESSIONS_STORAGE_KEY) || "[]") as Array<{
      id: string;
      isPinned?: boolean;
    }>;
    expect(kept).toHaveLength(8);
    expect(kept.map((s) => s.id)).toContain("chat-10");
    expect(kept.map((s) => s.id)).toContain("chat-11");
  });
});
