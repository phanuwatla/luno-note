import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import {
  TOOLBAR_PRESETS,
  useAppSettings,
  useCustomFonts,
  type AppSettings,
  type ToolbarPresetId,
} from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";
import {
  buildLunoAiLiveContext,
  isNoteStrictlyLockedForAi,
  searchUnlockedNotesForAi,
  type LunoAiLiveContextSnapshot,
  type UnlockedNoteSearchHit,
} from "@/lib/lunoAiContext";
import {
  validateAndClassifyAiActions,
  validateSafeWebUrl,
  type LunoAiFloatingToolTarget,
  type LunoAiSystemTabTarget,
  type RawAiActionProposal,
  type ValidatedAiAction,
} from "@/lib/lunoAiActions";
import type { SettingsCategory } from "@/types/settingsCategory";

export interface LunoAiBridgeHandlers {
  getNotes: () => Note[];
  getActiveNote: () => Note | null;
  getOpenedFolderName: () => string | null;
  getOpenTabIds: () => string[];
  getSplitTabId: () => string | null;
  getSidebarOpen: () => boolean;
  getTrashCount: () => number;
  getIsGoogleDriveConnected: () => boolean;
  openTab: (tabId: string) => void;
  openSettings: (category?: SettingsCategory) => void;
  openWebTab: (url: string) => void;
  setSidebarOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  createNote: (fileName: string, content: string, folderPath?: string) => Promise<void> | void;
  createFolder: (parentFolderPath: string, folderName: string) => Promise<void> | void;
  appendToNote: (note: Note, content: string) => Promise<void> | void;
  renameNote: (note: Note, newName: string) => Promise<void> | void;
  updateNoteMetadata: (noteId: string, patch: Partial<Note>) => Promise<void> | void;
  moveNoteToTrash: (noteId: string) => boolean;
}

export interface LunoAiBridgeContextValue {
  isConnected: boolean;
  getLiveContextSnapshot: () => LunoAiLiveContextSnapshot | null;
  getCustomFontNames: () => string[];
  searchUnlockedNotes: (params: {
    query?: string;
    folder?: string;
    tag?: string;
    favoritesOnly?: boolean;
  }) => UnlockedNoteSearchHit[];
  classifyProposals: (proposals: RawAiActionProposal[]) => ValidatedAiAction[];
  executeAction: (action: ValidatedAiAction) => Promise<ValidatedAiAction>;
  undoAction: (action: ValidatedAiAction) => Promise<ValidatedAiAction>;
}

const LunoAiBridgeContext = createContext<LunoAiBridgeContextValue | null>(null);

function dispatchFloatingToolEvent(tool: LunoAiFloatingToolTarget): void {
  if (typeof window === "undefined") return;
  const eventMap: Record<LunoAiFloatingToolTarget, string> = {
    calculator: "app:toggle-calculator",
    clock: "app:toggle-clock",
    translator: "app:toggle-translator",
    "audio-recorder": "app:toggle-audio-recorder",
  };
  const eventName = eventMap[tool];
  if (eventName) {
    window.dispatchEvent(new CustomEvent(eventName));
  }
}

export function LunoAiBridgeProvider({
  handlers,
  children,
}: {
  handlers: LunoAiBridgeHandlers;
  children: ReactNode;
}) {
  const { settings, updateSettings } = useAppSettings();
  const { customFonts } = useCustomFonts();

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const customFontsRef = useRef(customFonts);
  customFontsRef.current = customFonts;

  const getCustomFontNames = useCallback(() => {
    return (customFontsRef.current || []).map((f) => f.name).filter(Boolean);
  }, []);

  const getLiveContextSnapshot = useCallback((): LunoAiLiveContextSnapshot | null => {
    const currentSettings = settingsRef.current;
    if (currentSettings.aiLiveContextAwareness === false) {
      return null;
    }
    const h = handlersRef.current;
    return buildLunoAiLiveContext({
      settings: currentSettings,
      notes: h.getNotes(),
      activeNote: h.getActiveNote(),
      openedFolderName: h.getOpenedFolderName(),
      openTabIds: h.getOpenTabIds(),
      splitTabId: h.getSplitTabId(),
      sidebarOpen: h.getSidebarOpen(),
      trashCount: h.getTrashCount(),
      isGoogleDriveConnected: h.getIsGoogleDriveConnected(),
      customFontNames: getCustomFontNames(),
    });
  }, [getCustomFontNames]);

  const searchUnlockedNotes = useCallback(
    (params: { query?: string; folder?: string; tag?: string; favoritesOnly?: boolean }) => {
      return searchUnlockedNotesForAi(handlersRef.current.getNotes(), params.query || "", {
        folder: params.folder,
        tag: params.tag,
        favoritesOnly: params.favoritesOnly,
      });
    },
    []
  );

  const classifyProposals = useCallback(
    (proposals: RawAiActionProposal[]): ValidatedAiAction[] => {
      const h = handlersRef.current;
      return validateAndClassifyAiActions(proposals, {
        settings: settingsRef.current,
        notes: h.getNotes(),
        activeNote: h.getActiveNote(),
        customFontNames: getCustomFontNames(),
      });
    },
    [getCustomFontNames]
  );

  const executeAction = useCallback(
    async (action: ValidatedAiAction): Promise<ValidatedAiAction> => {
      if (action.tier === 2 || action.status === "blocked") {
        return { ...action, status: "blocked" };
      }

      const h = handlersRef.current;
      const liveNotes = h.getNotes();

      try {
        switch (action.kind) {
          case "update_settings":
          case "update_sensitive_settings": {
            const updates = action.payload.updates as Partial<AppSettings> | undefined;
            if (!updates || typeof updates !== "object" || Object.keys(updates).length === 0) {
              return { ...action, status: "failed" };
            }
            const undoSnapshot: Record<string, unknown> = { ...(action.undoSnapshot || {}) };
            const currentSettingsRec = settingsRef.current as unknown as Record<string, unknown>;
            for (const key of Object.keys(updates)) {
              if (!(key in undoSnapshot)) {
                undoSnapshot[key] = currentSettingsRec[key];
              }
            }
            updateSettings(updates);
            return { ...action, status: "executed", undoSnapshot };
          }

          case "apply_toolbar_preset": {
            const presetId = action.payload.presetId as ToolbarPresetId;
            const preset = TOOLBAR_PRESETS.find((p) => p.id === presetId);
            if (!preset) return { ...action, status: "failed" };
            const undoSnapshot = action.undoSnapshot || {
              toolbarItemsOrder: [...settingsRef.current.toolbarItemsOrder],
              hiddenToolbarItems: [...settingsRef.current.hiddenToolbarItems],
            };
            updateSettings({
              toolbarItemsOrder: [...preset.order],
              hiddenToolbarItems: [...preset.hidden],
            });
            return { ...action, status: "executed", undoSnapshot };
          }

          case "open_system_tab": {
            const tab = action.payload.tab as LunoAiSystemTabTarget;
            if (!tab) return { ...action, status: "failed" };
            h.openTab(tab);
            return { ...action, status: "executed" };
          }

          case "open_settings_category": {
            const category = action.payload.category as SettingsCategory;
            h.openSettings(category || "general");
            return { ...action, status: "executed" };
          }

          case "toggle_floating_tool": {
            const tool = action.payload.tool as LunoAiFloatingToolTarget;
            if (!tool) return { ...action, status: "failed" };
            dispatchFloatingToolEvent(tool);
            return { ...action, status: "executed" };
          }

          case "toggle_sidebar": {
            if (typeof action.payload.open === "boolean") {
              h.setSidebarOpen(action.payload.open);
            } else {
              h.setSidebarOpen((prev) => !prev);
            }
            return { ...action, status: "executed" };
          }

          case "focus_search": {
            h.setSidebarOpen(true);
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("luno:focus-sidebar-search"));
            }
            return { ...action, status: "executed" };
          }

          case "open_note": {
            const noteId = String(action.payload.noteId || "");
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            // TOCTOU guard: re-verify note was not PIN-locked since proposal
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            h.openTab(target.id);
            return { ...action, status: "executed" };
          }

          case "toggle_favorite": {
            const noteId = String(action.payload.noteId || "");
            const favorite = Boolean(action.payload.favorite);
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            const undoSnapshot = action.undoSnapshot || {
              noteId: target.id,
              favorite: Boolean(target.isFavorite),
            };
            await h.updateNoteMetadata(target.id, { isFavorite: favorite });
            return { ...action, status: "executed", undoSnapshot };
          }

          case "create_note": {
            const fileName = String(action.payload.fileName || "").trim();
            const content = typeof action.payload.content === "string" ? action.payload.content : "";
            const folderPath = typeof action.payload.folderPath === "string" ? action.payload.folderPath : "";
            if (!fileName) return { ...action, status: "failed" };
            await h.createNote(fileName, content, folderPath);
            return { ...action, status: "executed" };
          }

          case "create_folder": {
            const folderName = String(action.payload.folderName || "").trim();
            const parentFolderPath =
              typeof action.payload.parentFolderPath === "string" ? action.payload.parentFolderPath : "";
            if (!folderName) return { ...action, status: "failed" };
            await h.createFolder(parentFolderPath, folderName);
            return { ...action, status: "executed" };
          }

          case "append_to_note": {
            const noteId = String(action.payload.noteId || "");
            const content = typeof action.payload.content === "string" ? action.payload.content : "";
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target || !content) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            await h.appendToNote(target, content);
            return { ...action, status: "executed" };
          }

          case "rename_note": {
            const noteId = String(action.payload.noteId || "");
            const newName = String(action.payload.newName || "").trim();
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target || !newName) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            await h.renameNote(target, newName);
            return { ...action, status: "executed" };
          }

          case "update_note_tags": {
            const noteId = String(action.payload.noteId || "");
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            const addTags = Array.isArray(action.payload.addTags) ? (action.payload.addTags as string[]) : [];
            const removeSet = new Set(
              (Array.isArray(action.payload.removeTags) ? (action.payload.removeTags as string[]) : []).map((t) =>
                t.toLowerCase()
              )
            );
            const existing = Array.isArray(target.tags) ? [...target.tags] : [];
            const filtered = existing.filter((t) => !removeSet.has(t.toLowerCase()));
            const existingLower = new Set(filtered.map((t) => t.toLowerCase()));
            for (const tag of addTags) {
              if (!existingLower.has(tag.toLowerCase())) {
                filtered.push(tag);
                existingLower.add(tag.toLowerCase());
              }
            }
            await h.updateNoteMetadata(target.id, { tags: filtered });
            return { ...action, status: "executed" };
          }

          case "move_note_to_trash": {
            const noteId = String(action.payload.noteId || "");
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            const deleted = h.moveNoteToTrash(target.id);
            return { ...action, status: deleted ? "executed" : "failed" };
          }

          case "open_web_url": {
            const safeUrl = validateSafeWebUrl(action.payload.url);
            if (!safeUrl) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedUnsafeUrl" };
            }
            h.openWebTab(safeUrl);
            return { ...action, status: "executed" };
          }

          default:
            return { ...action, status: "blocked" };
        }
      } catch {
        return { ...action, status: "failed" };
      }
    },
    [updateSettings]
  );

  const undoAction = useCallback(
    async (action: ValidatedAiAction): Promise<ValidatedAiAction> => {
      if (action.status !== "executed" || !action.undoSnapshot) {
        return action;
      }

      try {
        if (
          action.kind === "update_settings" ||
          action.kind === "update_sensitive_settings" ||
          action.kind === "apply_toolbar_preset"
        ) {
          updateSettings(action.undoSnapshot as Partial<AppSettings>);
          return { ...action, status: "undone" };
        }

        if (action.kind === "toggle_favorite") {
          const noteId = String(action.undoSnapshot.noteId || "");
          const prevFav = Boolean(action.undoSnapshot.favorite);
          const target = handlersRef.current.getNotes().find((n) => n.id === noteId);
          if (!target || isNoteStrictlyLockedForAi(target)) {
            return { ...action, status: "failed" };
          }
          await handlersRef.current.updateNoteMetadata(target.id, { isFavorite: prevFav });
          return { ...action, status: "undone" };
        }
      } catch {
        return { ...action, status: "failed" };
      }

      return action;
    },
    [updateSettings]
  );

  const value = useMemo<LunoAiBridgeContextValue>(
    () => ({
      isConnected: true,
      getLiveContextSnapshot,
      getCustomFontNames,
      searchUnlockedNotes,
      classifyProposals,
      executeAction,
      undoAction,
    }),
    [
      getLiveContextSnapshot,
      getCustomFontNames,
      searchUnlockedNotes,
      classifyProposals,
      executeAction,
      undoAction,
    ]
  );

  return <LunoAiBridgeContext.Provider value={value}>{children}</LunoAiBridgeContext.Provider>;
}

/**
 * Consumes the unified Luno AI App Bridge. When rendered outside `LunoAiBridgeProvider`
 * (for example in isolated component tests), falls back safely to `useAppSettings()`.
 */
export function useLunoAiBridge(fallbackProps?: {
  notes?: Note[];
  activeNote?: Note | null;
  openedFolderName?: string | null;
  onOpenSettings?: (category?: string) => void;
  onOpenWebTab?: (url: string) => void;
  onCreateNewNote?: (fileName: string, content: string, folderPath?: string) => void;
  onInsertToSelectedNote?: (noteId: string, text: string) => void;
}): LunoAiBridgeContextValue {
  const ctx = useContext(LunoAiBridgeContext);
  const { settings, updateSettings } = useAppSettings();

  const fallbackRef = useRef(fallbackProps);
  fallbackRef.current = fallbackProps;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const fallbackBridge = useMemo<LunoAiBridgeContextValue>(
    () => ({
      isConnected: false,
      getLiveContextSnapshot: () => {
        if (settingsRef.current.aiLiveContextAwareness === false) return null;
        return buildLunoAiLiveContext({
          settings: settingsRef.current,
          notes: fallbackRef.current?.notes,
          activeNote: fallbackRef.current?.activeNote,
          openedFolderName: fallbackRef.current?.openedFolderName,
        });
      },
      getCustomFontNames: () => [],
      searchUnlockedNotes: (params) =>
        searchUnlockedNotesForAi(fallbackRef.current?.notes || [], params.query || "", {
          folder: params.folder,
          tag: params.tag,
          favoritesOnly: params.favoritesOnly,
        }),
      classifyProposals: (proposals) =>
        validateAndClassifyAiActions(proposals, {
          settings: settingsRef.current,
          notes: fallbackRef.current?.notes,
          activeNote: fallbackRef.current?.activeNote,
        }),
      executeAction: async (action) => {
        if (action.tier === 2 || action.status === "blocked") {
          return { ...action, status: "blocked" };
        }
        if (action.kind === "update_settings" || action.kind === "update_sensitive_settings") {
          const updates = action.payload.updates as Partial<AppSettings> | undefined;
          if (!updates) return { ...action, status: "failed" };
          updateSettings(updates);
          return { ...action, status: "executed" };
        }
        if (action.kind === "apply_toolbar_preset") {
          const preset = TOOLBAR_PRESETS.find((p) => p.id === action.payload.presetId);
          if (!preset) return { ...action, status: "failed" };
          updateSettings({
            toolbarItemsOrder: [...preset.order],
            hiddenToolbarItems: [...preset.hidden],
          });
          return { ...action, status: "executed" };
        }
        if (action.kind === "open_settings_category") {
          fallbackRef.current?.onOpenSettings?.(String(action.payload.category || "general"));
          return { ...action, status: "executed" };
        }
        if (action.kind === "toggle_floating_tool") {
          dispatchFloatingToolEvent(action.payload.tool as LunoAiFloatingToolTarget);
          return { ...action, status: "executed" };
        }
        if (action.kind === "create_note" && fallbackRef.current?.onCreateNewNote) {
          fallbackRef.current.onCreateNewNote(
            String(action.payload.fileName || "Untitled.md"),
            String(action.payload.content || ""),
            String(action.payload.folderPath || "")
          );
          return { ...action, status: "executed" };
        }
        if (action.kind === "append_to_note" && fallbackRef.current?.onInsertToSelectedNote) {
          fallbackRef.current.onInsertToSelectedNote(
            String(action.payload.noteId || ""),
            String(action.payload.content || "")
          );
          return { ...action, status: "executed" };
        }
        if (action.kind === "open_web_url" && fallbackRef.current?.onOpenWebTab) {
          const safeUrl = validateSafeWebUrl(action.payload.url);
          if (!safeUrl) return { ...action, status: "blocked" };
          fallbackRef.current.onOpenWebTab(safeUrl);
          return { ...action, status: "executed" };
        }
        return { ...action, status: "failed" };
      },
      undoAction: async (action) => {
        if (
          action.status === "executed" &&
          action.undoSnapshot &&
          (action.kind === "update_settings" ||
            action.kind === "update_sensitive_settings" ||
            action.kind === "apply_toolbar_preset")
        ) {
          updateSettings(action.undoSnapshot as Partial<AppSettings>);
          return { ...action, status: "undone" };
        }
        return action;
      },
    }),
    [updateSettings]
  );

  return ctx ?? fallbackBridge;
}
