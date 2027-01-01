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
  extractActiveDocumentDeepContext,
  extractFolderProjectContext,
  extractPendingTasksAcrossWorkspace,
  readUnlockedNotesExcerpts,
  suggestWikilinksAndTagsForNote,
  summarizeNoteVersionDiff,
  type ActiveDocumentDeepContext,
  type FolderProjectContext,
  type NoteLinksAndTagsSuggestion,
  type NoteVersionDiffSummary,
  type PendingTasksSummary,
  type UnlockedNoteExcerpt,
} from "@/lib/lunoAiWorkspaceIntel";
import {
  isSecretLikeMemory,
  validateAndClassifyAiActions,
  validateSafeWebUrl,
  type LunoAiFloatingToolTarget,
  type LunoAiSystemTabTarget,
  type RawAiActionProposal,
  type ValidatedAiAction,
} from "@/lib/lunoAiActions";
import { agentCursorController } from "@/hooks/useAgentCursor";
import { resolveAgentCursorTargetForAction } from "@/lib/lunoAgentRunner";
import {
  buildSafeBrowserSearchUrl,
  buildSiteFallbackSearchUrl,
  captureCompactPageResults,
  clickBrowserElement,
  navigateActiveBrowser,
  readActiveBrowserPage,
  resolveNamedSiteSearch,
  scrollActiveBrowser,
  typeInBrowserElement,
  waitAndClickBrowserElement,
  waitForActiveBrowserReady,
  waitForActiveBrowserView,
  type BrowserActionResult,
  type BrowserPageSnapshot,
} from "@/lib/lunoBrowserBridge";
import { getActiveAppLanguage, translate } from "@/translation/translate";
import { isAiEligibleWorkspaceNote } from "@/lib/workspaceVisibility";
import type { SettingsCategory } from "@/types/settingsCategory";

import {
  LunoAiBridgeHandlersProvider,
  useLunoAiBridgeHandlers,
  type LunoAiBridgeHandlers,
} from "@/hooks/lunoAiBridgeHandlersContext";
export { LunoAiBridgeHandlersProvider, type LunoAiBridgeHandlers };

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
  readUnlockedNotes: (params: {
    noteIds?: string[];
    folder?: string;
    tag?: string;
    query?: string;
    limit?: number;
  }) => UnlockedNoteExcerpt[];
  extractPendingTasks: (params: { folder?: string; noteId?: string }) => PendingTasksSummary;
  suggestNoteLinksAndTags: (params: {
    noteId?: string;
    query?: string;
  }) => NoteLinksAndTagsSuggestion | null;
  getNoteVersionDiff: (params: {
    noteId?: string;
    query?: string;
    revisionOffset?: number;
  }) => NoteVersionDiffSummary | null;
  getActiveDocumentContext: (prompt: string) => ActiveDocumentDeepContext | null;
  getFolderProjectContext: () => FolderProjectContext | null;
  openNoteById: (noteId: string) => boolean;
  openBrowserSearchOrUrl: (params: {
    url?: string;
    query?: string;
    engine?: "google" | "duckduckgo" | "bing";
    agentMode?: boolean;
  }) => Promise<BrowserActionResult & { openedInSplit?: boolean }>;
  readBrowserPage: () => Promise<BrowserPageSnapshot>;
  clickBrowserElement: (params: { ref?: string; text?: string }) => Promise<BrowserActionResult>;
  waitAndClickBrowserElement: (params: {
    text?: string;
    mode?: "skip_ad" | "button";
    timeoutMs?: number;
    signal?: AbortSignal;
  }) => Promise<BrowserActionResult>;
  typeInBrowser: (params: { ref?: string; text: string; pressEnter?: boolean }) => Promise<BrowserActionResult>;
  scrollBrowser: (direction: "down" | "up" | "top" | "bottom") => Promise<BrowserActionResult>;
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

const NOOP_LUNO_AI_BRIDGE_HANDLERS: LunoAiBridgeHandlers = {
  getNotes: () => [],
  getActiveNote: () => null,
  getOpenedFolderName: () => null,
  getOpenTabIds: () => [],
  getSplitTabId: () => null,
  getSidebarOpen: () => false,
  getTrashCount: () => 0,
  getIsGoogleDriveConnected: () => false,
  openTab: () => {},
  setSplitTabId: () => {},
  openSettings: () => {},
  openWebTab: () => {},
  setSidebarOpen: () => {},
  createNote: () => {},
  createFolder: () => {},
  appendToNote: () => {},
  renameNote: () => {},
  updateNoteMetadata: () => {},
  moveNoteToTrash: () => false,
};

function useConnectedLunoAiBridge(
  handlers: LunoAiBridgeHandlers | null
): LunoAiBridgeContextValue | null {
  const { settings, updateSettings } = useAppSettings();
  const { customFonts } = useCustomFonts();

  const handlersRef = useRef<LunoAiBridgeHandlers>(handlers ?? NOOP_LUNO_AI_BRIDGE_HANDLERS);
  handlersRef.current = handlers ?? NOOP_LUNO_AI_BRIDGE_HANDLERS;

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

  const resolveUnlockedTargetNote = useCallback((params: { noteId?: string; query?: string }): Note | null => {
    const h = handlersRef.current;
    const notes = h.getNotes().filter(isAiEligibleWorkspaceNote);
    let target: Note | null = null;
    if (params.noteId) {
      target = notes.find((n) => n.id === params.noteId) ?? null;
    } else if (params.query) {
      const q = params.query.trim().toLowerCase();
      target =
        notes.find(
          (n) => (n.fileName || "").toLowerCase() === q || (n.title || "").toLowerCase() === q
        ) ??
        notes.find(
          (n) => (n.fileName || "").toLowerCase().includes(q) || (n.title || "").toLowerCase().includes(q)
        ) ??
        null;
    } else {
      const active = h.getActiveNote();
      target = active && isAiEligibleWorkspaceNote(active) ? active : null;
    }
    if (!target || isNoteStrictlyLockedForAi(target)) return null;
    return target;
  }, []);

  const readUnlockedNotes = useCallback(
    (params: { noteIds?: string[]; folder?: string; tag?: string; query?: string; limit?: number }) => {
      return readUnlockedNotesExcerpts(handlersRef.current.getNotes(), params);
    },
    []
  );

  const extractPendingTasks = useCallback(
    (params: { folder?: string; noteId?: string }) => {
      return extractPendingTasksAcrossWorkspace(handlersRef.current.getNotes(), params);
    },
    []
  );

  const suggestNoteLinksAndTags = useCallback(
    (params: { noteId?: string; query?: string }) => {
      const target = resolveUnlockedTargetNote(params);
      if (!target) return null;
      return suggestWikilinksAndTagsForNote(target, handlersRef.current.getNotes());
    },
    [resolveUnlockedTargetNote]
  );

  const getNoteVersionDiff = useCallback(
    (params: { noteId?: string; query?: string; revisionOffset?: number }) => {
      const target = resolveUnlockedTargetNote(params);
      if (!target) return null;
      return summarizeNoteVersionDiff(target, params.revisionOffset ?? 0);
    },
    [resolveUnlockedTargetNote]
  );

  const getActiveDocumentContext = useCallback((prompt: string) => {
    if (settingsRef.current.aiLiveContextAwareness === false) return null;
    return extractActiveDocumentDeepContext(handlersRef.current.getActiveNote(), prompt);
  }, []);

  const getFolderProjectContext = useCallback(() => {
    if (settingsRef.current.aiLiveContextAwareness === false) return null;
    const h = handlersRef.current;
    return extractFolderProjectContext(h.getNotes(), h.getActiveNote());
  }, []);

  const openNoteById = useCallback((noteId: string): boolean => {
    const h = handlersRef.current;
    const target = h.getNotes().find((n) => n.id === noteId);
    if (!target || !isAiEligibleWorkspaceNote(target) || isNoteStrictlyLockedForAi(target)) return false;
    h.openTab(target.id);
    return true;
  }, []);

  const openBrowserSearchOrUrl = useCallback(
    async (params: {
      url?: string;
      query?: string;
      engine?: "google" | "duckduckgo" | "bing";
      agentMode?: boolean;
    }): Promise<BrowserActionResult & { openedInSplit?: boolean }> => {
      const isAgentInteractive =
        params.agentMode === true || (params.agentMode !== false && agentCursorController.isAgentModeEnabled());
      const namedSite = !params.url && params.query ? resolveNamedSiteSearch(params.query) : null;
      const inSiteQuery = (params.url ? params.query : namedSite?.siteQuery || "")?.trim() || "";
      const policy = settingsRef.current.aiAgentWorkspacePolicy || "split-only";
      const openInSplit = policy === "split-only";

      // Normal Mode (Agent OFF): jump straight to the destination URL or direct search link
      // without step-by-step cursor choreography, typing animations, or DOM inspection delays.
      if (!isAgentInteractive) {
        const directUrl = params.url
          ? inSiteQuery
            ? buildSiteFallbackSearchUrl(params.url, inSiteQuery) || validateSafeWebUrl(params.url)
            : validateSafeWebUrl(params.url)
          : namedSite
            ? namedSite.fallbackSearchUrl
            : params.query
              ? buildSafeBrowserSearchUrl(params.query, params.engine || "google")
              : "https://www.google.com";
        if (!directUrl) {
          return { ok: false, error: "Unsafe or invalid URL." };
        }
        const directLabel = translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserOpen");
        const existingView = await waitForActiveBrowserView(80);
        if (existingView && (!openInSplit || existingView.scope === "split")) {
          const navRes = await navigateActiveBrowser(directUrl, directLabel, { skipWait: true });
          return {
            ok: navRes.ok,
            url: navRes.url || directUrl,
            title: navRes.title || "",
            openedInSplit: existingView.scope === "split",
            searchedInSite: Boolean(inSiteQuery),
          };
        }
        handlersRef.current.openWebTab(directUrl, { openInSplit });
        return {
          ok: true,
          url: directUrl,
          openedInSplit: openInSplit,
          searchedInSite: Boolean(inSiteQuery),
        };
      }

      // Agent Mode (ON): perform visible human-like step-by-step navigation, typing, and search clicking
      const targetUrl = params.url
        ? validateSafeWebUrl(params.url)
        : namedSite
          ? namedSite.siteUrl
          : params.query
            ? buildSafeBrowserSearchUrl(params.query, params.engine || "google")
            : "https://www.google.com";
      if (!targetUrl) {
        return { ok: false, error: "Unsafe or invalid URL." };
      }
      const label = inSiteQuery
        ? `${translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserOpen")} ${inSiteQuery}`
        : params.query
          ? `${translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserOpen")} ${params.query}`
          : translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserOpen");

      let openedInSplit = openInSplit;
      let activeTitle = "";
      let activeUrl = targetUrl;

      // Reuse already-open built-in browser tab if one is active; otherwise open a fresh one
      const existingView = await waitForActiveBrowserView(120);
      if (existingView && (!openInSplit || existingView.scope === "split")) {
        const navRes = await navigateActiveBrowser(targetUrl, label);
        if (!navRes.ok) {
          return { ...navRes, openedInSplit: existingView.scope === "split" };
        }
        openedInSplit = existingView.scope === "split";
        activeTitle = navRes.title || "";
        activeUrl = navRes.url || targetUrl;
      } else {
        handlersRef.current.openWebTab(targetUrl, { openInSplit });
        if (
          agentCursorController.isAgentModeEnabled() &&
          settingsRef.current.aiAgentCursorEnabled !== false &&
          policy !== "minimal"
        ) {
          agentCursorController.moveToSelectorAfterPaint({
            selector: '[data-web-viewer-omnibox="true"]',
            scope: openInSplit ? "split" : "main",
            mode: "clicking",
            label,
            click: true,
            delayMs: 220,
            requireTargetMatch: true,
          });
        }
        const readyView = await waitForActiveBrowserReady(2800);
        if (readyView) {
          activeTitle = readyView.getTitle();
          activeUrl = readyView.getUrl() || targetUrl;
        }
      }

      // If targeting a specific website with a search query (e.g. YouTube + "BNK48"),
      // visibly type and submit inside that site's own search bar.
      if (inSiteQuery) {
        const typeLabel = `${translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserType")} "${inSiteQuery}"`;
        const typeRes = await typeInBrowserElement({
          text: inSiteQuery,
          pressEnter: true,
          label: typeLabel,
        });
        if (typeRes.ok) {
          const pageResults =
            typeRes.pageResults && typeRes.pageResults.length > 0
              ? typeRes.pageResults
              : await captureCompactPageResults(15);
          return {
            ok: true,
            url: typeRes.url || activeUrl,
            title: typeRes.title || activeTitle,
            openedInSplit,
            searchedInSite: true,
            ...(pageResults.length > 0 ? { pageResults } : {}),
          };
        }
        // Graceful fallback to the platform's native search URL if a consent wall or non-Electron iframe blocks DOM typing
        const fallbackUrl = namedSite?.fallbackSearchUrl || buildSiteFallbackSearchUrl(targetUrl, inSiteQuery);
        if (fallbackUrl) {
          const fallbackRes = await navigateActiveBrowser(fallbackUrl, typeLabel);
          const pageResults = fallbackRes.ok ? await captureCompactPageResults(15) : [];
          return {
            ok: fallbackRes.ok,
            url: fallbackRes.url || fallbackUrl,
            title: fallbackRes.title || activeTitle,
            openedInSplit,
            searchedInSite: fallbackRes.ok,
            ...(pageResults.length > 0 ? { pageResults } : {}),
          };
        }
      }

      const pageResults = await captureCompactPageResults(15);
      return {
        ok: true,
        url: activeUrl,
        title: activeTitle,
        openedInSplit,
        ...(pageResults.length > 0 ? { pageResults } : {}),
      };
    },
    []
  );

  const readBrowserPage = useCallback(async (): Promise<BrowserPageSnapshot> => {
    const label = translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserRead");
    return readActiveBrowserPage(label);
  }, []);

  const clickBrowser = useCallback(
    async (params: { ref?: string; text?: string }): Promise<BrowserActionResult> => {
      const label = translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserClick");
      return clickBrowserElement({ ...params, label });
    },
    []
  );

  const waitAndClickBrowser = useCallback(
    async (params: {
      text?: string;
      mode?: "skip_ad" | "button";
      timeoutMs?: number;
      signal?: AbortSignal;
    }): Promise<BrowserActionResult> => {
      const labelKey =
        params.mode === "skip_ad"
          ? "lunoAi.statusToolBrowserSkipAd"
          : "lunoAi.statusToolBrowserWaitClick";
      const label = translate(getActiveAppLanguage(), labelKey);
      return waitAndClickBrowserElement({ ...params, label });
    },
    []
  );

  const typeInBrowser = useCallback(
    async (params: { ref?: string; text: string; pressEnter?: boolean }): Promise<BrowserActionResult> => {
      const label = translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserType");
      return typeInBrowserElement({ ...params, label });
    },
    []
  );

  const scrollBrowser = useCallback(
    async (direction: "down" | "up" | "top" | "bottom"): Promise<BrowserActionResult> => {
      const label = translate(getActiveAppLanguage(), "lunoAi.statusToolBrowserScroll");
      return scrollActiveBrowser(direction, label);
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
      const liveNotes = h.getNotes().filter(isAiEligibleWorkspaceNote);
      const agentPolicy = settingsRef.current.aiAgentWorkspacePolicy || "split-only";
      const cursorEnabled =
        agentCursorController.isAgentModeEnabled() &&
        settingsRef.current.aiAgentCursorEnabled !== false &&
        agentPolicy !== "minimal";
      const cursorLabel =
        translate(getActiveAppLanguage(), action.summaryKey, action.summaryVars) ||
        action.kind.replace(/_/g, " ");
      const willOpenSplitPane =
        (action.kind === "open_split_view" && action.payload.close !== true) ||
        (action.kind === "open_note" && agentPolicy === "split-only");

      const isDirectVisualDocumentAction =
        action.kind === "patch_note_section" ||
        action.kind === "toggle_note_task_item" ||
        action.kind === "propose_note_edit" ||
        action.kind === "append_to_note" ||
        action.kind === "add_wikilinks_to_note";

      if (cursorEnabled && !willOpenSplitPane && isDirectVisualDocumentAction) {
        const cursorTarget = resolveAgentCursorTargetForAction(action, agentPolicy);
        if (cursorTarget) {
          const textSpotlightQuery =
            typeof action.payload.section === "string"
              ? action.payload.section
              : typeof action.payload.task === "string"
                ? action.payload.task
                : "";
          if (
            textSpotlightQuery &&
            (action.kind === "patch_note_section" || action.kind === "toggle_note_task_item")
          ) {
            agentCursorController.moveToTextInEditor({
              query: textSpotlightQuery,
              scope: cursorTarget.scope,
              mode: "clicking",
              label: cursorLabel,
              click: true,
            });
          } else {
            agentCursorController.moveToSelector({
              selector: cursorTarget.selector,
              scope: cursorTarget.scope,
              mode: "clicking",
              label: cursorLabel,
              click: true,
              requireTargetMatch: true,
            });
          }
        }
      }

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

          case "apply_focus_preset": {
            const updates = action.payload.updates as Partial<AppSettings> | undefined;
            if (!updates || typeof updates !== "object") return { ...action, status: "failed" };
            const undoSnapshot: Record<string, unknown> = { ...(action.undoSnapshot || {}) };
            const currentSettingsRec = settingsRef.current as unknown as Record<string, unknown>;
            for (const key of Object.keys(updates)) {
              if (!(key in undoSnapshot)) {
                undoSnapshot[key] = currentSettingsRec[key];
              }
            }
            if (typeof action.payload.sidebarOpen === "boolean") {
              undoSnapshot.__prevSidebarOpen = h.getSidebarOpen();
              h.setSidebarOpen(action.payload.sidebarOpen);
            }
            updateSettings(updates);
            return { ...action, status: "executed", undoSnapshot };
          }

          case "start_focus_timer": {
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("app:start-clock-timer", {
                  detail: {
                    mode: action.payload.mode === "pomodoro" ? "pomodoro" : "timer",
                    minutes: Number(action.payload.minutes) || 25,
                    autoStart: action.payload.autoStart !== false,
                  },
                })
              );
            }
            return { ...action, status: "executed" };
          }

          case "open_split_view": {
            const prevSplitTabId = h.getSplitTabId();
            if (action.payload.close === true) {
              h.setSplitTabId(null);
              return { ...action, status: "executed", undoSnapshot: { prevSplitTabId } };
            }
            const noteId = String(action.payload.noteId || "");
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            h.setSplitTabId(target.id);
            if (cursorEnabled) {
              agentCursorController.moveToSelectorAfterPaint({
                selector: '[data-agent-scope="split"]',
                scope: "split",
                label: cursorLabel,
                click: true,
                delayMs: 140,
              });
            }
            return { ...action, status: "executed", undoSnapshot: { prevSplitTabId } };
          }

          case "manage_ai_memory": {
            const op = String(action.payload.operation || "add");
            const currentMemories = [...(settingsRef.current.aiMemoryNotes || [])];
            const undoSnapshot = action.undoSnapshot || { aiMemoryNotes: currentMemories };
            if (op === "clear") {
              updateSettings({ aiMemoryNotes: [] });
              return { ...action, status: "executed", undoSnapshot };
            }
            const mem = typeof action.payload.memory === "string" ? action.payload.memory.trim() : "";
            if (!mem) return { ...action, status: "failed" };
            if (op === "add") {
              if (isSecretLikeMemory(mem)) {
                return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedSecretOrRestricted" };
              }
              const next = Array.from(new Set([...currentMemories, mem])).slice(0, 20);
              updateSettings({ aiMemoryNotes: next });
              return { ...action, status: "executed", undoSnapshot };
            }
            if (op === "remove") {
              const lower = mem.toLowerCase();
              const next = currentMemories.filter((m) => !m.toLowerCase().includes(lower));
              updateSettings({ aiMemoryNotes: next });
              return { ...action, status: "executed", undoSnapshot };
            }
            return { ...action, status: "failed" };
          }

          case "create_canvas_board":
          case "create_daily_note":
          case "create_note_from_template": {
            const fileName = String(action.payload.fileName || "").trim();
            const content = typeof action.payload.content === "string" ? action.payload.content : "";
            const folderPath = typeof action.payload.folderPath === "string" ? action.payload.folderPath : "";
            if (!fileName) return { ...action, status: "failed" };
            await h.createNote(fileName, content, folderPath);
            return { ...action, status: "executed" };
          }

          case "add_wikilinks_to_note": {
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

          case "export_note": {
            const noteId = String(action.payload.noteId || "");
            const format = action.payload.format === "doc" ? "doc" : "pdf";
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target) return { ...action, status: "failed" };
            if (isNoteStrictlyLockedForAi(target)) {
              return { ...action, tier: 2, status: "blocked", reasonKey: "lunoAi.actionBlockedLockedNote" };
            }
            h.openTab(target.id);
            if (typeof window !== "undefined") {
              setTimeout(() => {
                window.dispatchEvent(
                  new CustomEvent("luno:trigger-note-export", {
                    detail: { noteId: target.id, format },
                  })
                );
              }, 120);
            }
            return { ...action, status: "executed" };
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
            if (agentPolicy === "split-only") {
              const prevSplitTabId = h.getSplitTabId();
              h.setSplitTabId(target.id);
              if (cursorEnabled) {
                agentCursorController.moveToSelectorAfterPaint({
                  selector: '[data-agent-scope="split"]',
                  scope: "split",
                  label: cursorLabel,
                  click: true,
                  delayMs: 140,
                });
              }
              return { ...action, status: "executed", undoSnapshot: { prevSplitTabId, openedInSplit: true } };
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

          case "propose_note_edit":
          case "patch_note_section":
          case "toggle_note_task_item": {
            const noteId = String(action.payload.noteId || "");
            const newContent =
              typeof action.payload.newContent === "string" ? action.payload.newContent : "";
            const target = liveNotes.find((n) => n.id === noteId);
            if (!target || typeof h.updateNoteContent !== "function") {
              return { ...action, status: "failed" };
            }
            if (isNoteStrictlyLockedForAi(target)) {
              return {
                ...action,
                tier: 2,
                status: "blocked",
                reasonKey: "lunoAi.actionBlockedLockedNote",
              };
            }
            const undoSnapshot = action.undoSnapshot || {
              noteId: target.id,
              previousContent: typeof target.content === "string" ? target.content : "",
            };
            await h.updateNoteContent(target, newContent);
            return { ...action, status: "executed", undoSnapshot };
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
            const openInSplit = agentPolicy === "split-only";
            h.openWebTab(safeUrl, { openInSplit });
            if (cursorEnabled) {
              agentCursorController.moveToSelectorAfterPaint({
                selector: '[data-web-viewer-omnibox="true"]',
                scope: openInSplit ? "split" : "main",
                mode: "clicking",
                label: cursorLabel,
                click: true,
                delayMs: 200,
                requireTargetMatch: true,
              });
            }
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
          action.kind === "apply_toolbar_preset" ||
          action.kind === "apply_focus_preset" ||
          action.kind === "manage_ai_memory"
        ) {
          const { __prevSidebarOpen, ...settingsPatch } = action.undoSnapshot;
          if (typeof __prevSidebarOpen === "boolean") {
            handlersRef.current.setSidebarOpen(__prevSidebarOpen);
          }
          if (Object.keys(settingsPatch).length > 0) {
            updateSettings(settingsPatch as Partial<AppSettings>);
          }
          return { ...action, status: "undone" };
        }

        if (action.kind === "open_split_view") {
          const prevSplit =
            typeof action.undoSnapshot.prevSplitTabId === "string"
              ? action.undoSnapshot.prevSplitTabId
              : null;
          handlersRef.current.setSplitTabId(prevSplit);
          return { ...action, status: "undone" };
        }

        if (
          action.kind === "propose_note_edit" ||
          action.kind === "patch_note_section" ||
          action.kind === "toggle_note_task_item"
        ) {
          const noteId = String(action.undoSnapshot.noteId || "");
          const previousContent =
            typeof action.undoSnapshot.previousContent === "string"
              ? action.undoSnapshot.previousContent
              : null;
          const target = handlersRef.current.getNotes().find((n) => n.id === noteId);
          if (
            !target ||
            !isAiEligibleWorkspaceNote(target) ||
            previousContent === null ||
            isNoteStrictlyLockedForAi(target) ||
            typeof handlersRef.current.updateNoteContent !== "function"
          ) {
            return { ...action, status: "failed" };
          }
          await handlersRef.current.updateNoteContent(target, previousContent);
          return { ...action, status: "undone" };
        }

        if (action.kind === "toggle_favorite") {
          const noteId = String(action.undoSnapshot.noteId || "");
          const prevFav = Boolean(action.undoSnapshot.favorite);
          const target = handlersRef.current.getNotes().find((n) => n.id === noteId);
          if (!target || !isAiEligibleWorkspaceNote(target) || isNoteStrictlyLockedForAi(target)) {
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
      readUnlockedNotes,
      extractPendingTasks,
      suggestNoteLinksAndTags,
      getNoteVersionDiff,
      getActiveDocumentContext,
      getFolderProjectContext,
      openNoteById,
      openBrowserSearchOrUrl,
      readBrowserPage,
      clickBrowserElement: clickBrowser,
      waitAndClickBrowserElement: waitAndClickBrowser,
      typeInBrowser,
      scrollBrowser,
      classifyProposals,
      executeAction,
      undoAction,
    }),
    [
      getLiveContextSnapshot,
      getCustomFontNames,
      searchUnlockedNotes,
      readUnlockedNotes,
      extractPendingTasks,
      suggestNoteLinksAndTags,
      getNoteVersionDiff,
      getActiveDocumentContext,
      getFolderProjectContext,
      openNoteById,
      openBrowserSearchOrUrl,
      readBrowserPage,
      clickBrowser,
      typeInBrowser,
      scrollBrowser,
      classifyProposals,
      executeAction,
      undoAction,
    ]
  );

  return handlers ? value : null;
}

export function LunoAiBridgeProvider({
  handlers,
  children,
}: {
  handlers: LunoAiBridgeHandlers;
  children: ReactNode;
}) {
  const value = useConnectedLunoAiBridge(handlers);
  return <LunoAiBridgeContext.Provider value={value}>{children}</LunoAiBridgeContext.Provider>;
}

/**
 * Consumes the unified Luno AI App Bridge. When rendered inside `LunoAiBridgeProvider`
 * or the lightweight `LunoAiBridgeHandlersProvider`, returns the full connected workspace bridge.
 * When rendered outside both (for example in isolated component tests), falls back safely to `useAppSettings()`.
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
  const providedHandlers = useLunoAiBridgeHandlers();
  const connectedFromHandlers = useConnectedLunoAiBridge(ctx ? null : providedHandlers);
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
      readUnlockedNotes: (params) =>
        readUnlockedNotesExcerpts(fallbackRef.current?.notes || [], params),
      extractPendingTasks: (params) =>
        extractPendingTasksAcrossWorkspace(fallbackRef.current?.notes || [], params),
      suggestNoteLinksAndTags: (params) => {
        const notes = (fallbackRef.current?.notes || []).filter(isAiEligibleWorkspaceNote);
        const target =
          (params.noteId
            ? notes.find((n) => n.id === params.noteId)
            : fallbackRef.current?.activeNote && isAiEligibleWorkspaceNote(fallbackRef.current.activeNote)
              ? fallbackRef.current.activeNote
              : null) ?? null;
        if (!target || isNoteStrictlyLockedForAi(target)) return null;
        return suggestWikilinksAndTagsForNote(target, notes);
      },
      getNoteVersionDiff: (params) => {
        const notes = (fallbackRef.current?.notes || []).filter(isAiEligibleWorkspaceNote);
        const target =
          (params.noteId
            ? notes.find((n) => n.id === params.noteId)
            : fallbackRef.current?.activeNote && isAiEligibleWorkspaceNote(fallbackRef.current.activeNote)
              ? fallbackRef.current.activeNote
              : null) ?? null;
        if (!target || isNoteStrictlyLockedForAi(target)) return null;
        return summarizeNoteVersionDiff(target, params.revisionOffset ?? 0);
      },
      getActiveDocumentContext: (prompt) => {
        if (settingsRef.current.aiLiveContextAwareness === false) return null;
        return extractActiveDocumentDeepContext(fallbackRef.current?.activeNote, prompt);
      },
      getFolderProjectContext: () => {
        if (settingsRef.current.aiLiveContextAwareness === false) return null;
        return extractFolderProjectContext(
          fallbackRef.current?.notes || [],
          fallbackRef.current?.activeNote
        );
      },
      openNoteById: () => false,
      openBrowserSearchOrUrl: async (params) => {
        const namedSite = !params.url && params.query ? resolveNamedSiteSearch(params.query) : null;
        const targetUrl = params.url
          ? params.query
            ? buildSiteFallbackSearchUrl(params.url, params.query) || validateSafeWebUrl(params.url)
            : validateSafeWebUrl(params.url)
          : namedSite
            ? namedSite.fallbackSearchUrl
            : params.query
              ? buildSafeBrowserSearchUrl(params.query, params.engine || "google")
              : "https://www.google.com";
        if (!targetUrl) return { ok: false, error: "Unsafe or invalid URL." };
        fallbackRef.current?.onOpenWebTab?.(targetUrl);
        return {
          ok: true,
          url: targetUrl,
          openedInSplit: false,
          searchedInSite: Boolean((params.url && params.query) || namedSite?.siteQuery),
        };
      },
      readBrowserPage: async () => ({
        ok: false,
        url: "",
        title: "",
        textExcerpt: "",
        elements: [],
        error: "Browser bridge unavailable in isolated mode.",
      }),
      clickBrowserElement: async () => ({ ok: false, error: "Browser bridge unavailable." }),
      waitAndClickBrowserElement: async () => ({ ok: false, error: "Browser bridge unavailable." }),
      typeInBrowser: async () => ({ ok: false, error: "Browser bridge unavailable." }),
      scrollBrowser: async () => ({ ok: false, error: "Browser bridge unavailable." }),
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

  return ctx ?? connectedFromHandlers ?? fallbackBridge;
}
