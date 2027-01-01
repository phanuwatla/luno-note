import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { AnimatePresence } from "framer-motion";
import { Loader2 } from "@/components/shared/AppIcon";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import WindowControls from "@/components/WindowControls";
import Sidebar from "@/components/Sidebar";
import SplitResizer from "@/components/SplitResizer";
import TabBar from "@/components/TabBar";
import Breadcrumb from "@/components/Breadcrumb";
import { type SettingsCategory, isValidSettingsCategory } from "@/types/settingsCategory";
import { type HelpCategory, isValidHelpCategory } from "@/types/helpCategory";
import { TEMPLATE_DEFINITIONS } from "@/lib/templateDefinitions";
import HomeView from "@/components/HomeView";
import type { GraphNode } from "@/lib/graphUtils";

const Editor = lazy(() => import("@/components/Editor"));
const SettingsTabView = lazy(() => import("@/components/SettingsTabView"));
const HelpTabView = lazy(() => import("@/components/HelpTabView"));
const WhatsNewView = lazy(() => import("@/components/WhatsNewView"));
const LunoAiView = lazy(() => import("@/components/LunoAiView"));
const TrashView = lazy(() => import("@/components/TrashView"));
const TemplatesView = lazy(() => import("@/components/TemplatesView"));
const RelationsView = lazy(() => import("@/components/RelationsView").then((m) => ({ default: m.RelationsView })));
const WebViewerView = lazy(() => import("@/components/WebViewerView"));
import {
  buildAiAttachmentPreviewNote,
  buildAiAttachmentPreviewTabId,
  isAttachmentPreviewTabId,
  type AiAttachmentPreviewTabData,
  type LunoAiAttachmentPreviewPayload,
} from "@/lib/systemTabs";
const FavoritesTabView = lazy(() => import("@/components/FavoritesTabView"));
const TagsTabView = lazy(() => import("@/components/TagsTabView"));
const WorkspaceLauncher = lazy(() =>
  import("@/components/WorkspaceLauncher").then((m) => ({ default: m.WorkspaceLauncher }))
);
const PinLockModal = lazy(() =>
  import("@/components/PinLockModal").then((m) => ({ default: m.PinLockModal }))
);
const DriveShareDialog = lazy(() =>
  import("@/components/shared/DriveShareDialog").then((m) => ({ default: m.DriveShareDialog }))
);
import GlobalVideoPip from "@/components/editor/GlobalVideoPip";
import { FloatingWidgetsHost } from "@/components/shared/FloatingWidgetsHost";
import { PageLoader } from "@/components/shared/PageLoader";
import { AgentCursorOverlay } from "@/components/shared/AgentCursorOverlay";
import { lunoAgentRunner } from "@/lib/lunoAgentRunner";
import {
  LunoAiBridgeHandlersProvider,
  type LunoAiBridgeHandlers,
} from "@/hooks/lunoAiBridgeHandlersContext";
import type { Note } from "@/hooks/useNotes";
import { useNotes, extractBaseTitleFromFileName, isSystemGeneratedUntitledName } from "@/hooks/useNotes";
import { useAppSettings, saveWorkspaceSettings, loadWorkspaceSettings, type AppSettings } from "@/hooks/useAppSettings";
import { useTrash, type TrashedNote } from "@/hooks/useTrash";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTabs, isSystemOrWebTab, isTabAllowedInCompactLayout, isFirstLaunchOnVersion, markVersionAsSeen } from "@/hooks/useTabs";
import {
  type TabDragPayload,
  type TabPaneId,
  type TwoPaneTabState,
  clearActiveTabDrag,
  closeSplitPaneAndMergeTabs,
  closeTabInSplitPane,
  filterSplitPaneTabs,
  hasTabDragData,
  moveTabBetweenPanes,
  openTabInSplitPane,
  readTabDragPayload,
  reorderPaneTabIds,
  splitTabFromPane,
  subscribeActiveTabDrag,
} from "@/lib/splitTabTransfer";
import { APP_VERSION } from "@/lib/appVersion";
import type { CreateNoteOptions } from "@/lib/fileHandles";
import { clearAllStoredFileHandles, getStoredFileHandle, setStoredFileHandle, getStoredDirectoryHandle, setStoredDirectoryHandle, removeStoredDirectoryHandle, requestPermissionIfAvailable, unmarkNoteAsDeleted, trackDeletedRelativePath, clearDeletedRelativePath, isRelativePathDeleted, globalDeletedRelativePaths } from "@/lib/fileHandles";
import { updateFrontmatterIcon, updateFrontmatterTags, updateFrontmatterFavorite, isMarkdownNote, isMarkdownFileName, isTiptapJson, parseFrontmatterAndTags, renameTagInMarkdown, removeTagFromMarkdown } from "@/lib/frontmatter";
import { saveWorkspaceFavorites, loadWorkspaceFavorites } from "@/lib/workspaceFavorites";
import {
  ROOT_SHARED_FOLDER_KEY,
  areSharedStatesEqual,
  createEmptySharedState,
  getFolderShareStatus,
  getNoteShareStatus,
  getNoteSharedRelativePath,
  loadWorkspaceSharedState,
  normalizeSharedPath,
  removeSharedFilePath,
  removeSharedFolderPath,
  renameSharedFilePath,
  renameSharedFolderPath,
  saveWorkspaceSharedState,
  setSharedFileEntry,
  setSharedFolderEntry,
  type SharedItemEntry,
  type WorkspaceSharedState,
} from "@/lib/workspaceSharedItems";
import {
  areRecentFilesStatesEqual,
  createEmptyRecentFilesState,
  loadWorkspaceRecentFiles,
  mergeRecentFilesStates,
  recordRecentFileOpen,
  removeRecentFilePath,
  removeRecentFolderPath,
  renameRecentFilePath,
  renameRecentFolderPath,
  saveWorkspaceRecentFiles,
  type WorkspaceRecentFilesState,
} from "@/lib/workspaceRecentFiles";
import { getNoteWorkspaceRelativePath, isWorkspaceVisibleNote } from "@/lib/workspaceVisibility";
import { copyToClipboard } from "@/lib/clipboardUtils";
import { syncEngine, type NotesSyncUpdateMeta } from "@/lib/googleDriveSync";
import { marked } from "marked";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useTranslation } from "@/hooks/useTranslation";
import { useGoogleDriveSync } from "@/hooks/useGoogleDriveSync";
import {
  isGoogleDriveConnected,
  requestGoogleDriveAuth,
  getStoredTokenInfo,
  getValidAccessToken,
  hydrateGoogleDriveAuthFromElectron,
} from "@/lib/googleDriveAuth";
import {
  createCloudWorkspace,
  getDriveFileShareLink,
  getDriveFolderShareLink,
  revokeDriveFileShare,
  revokeDriveFolderShare,
} from "@/lib/googleDriveApi";
import { getWelcomeNoteContent, WELCOME_NOTE_FILENAME } from "@/lib/welcomeNote";
import type { PinLockModalMode } from "@/components/PinLockModal";
import { encryptNoteContent, decryptNoteContent, isEncryptedNote, getRemainingLockoutSeconds, clearPinLockout } from "@/lib/noteCrypto";
import { clearNoteVersionHistory, renameNoteVersionHistory, saveVersionSnapshot } from "@/lib/versionHistoryStorage";
import { getNoteTemplateMetadata, getTemplateIcon, getDefaultTemplateForExtension, replaceFirstH1InMarkdown, type NoteTemplateType } from "@/lib/templateMetadata";
import { formatDateForFileName } from "@/lib/dateTimeFormatter";
import { clearNoteEditorHistory, clearNoteEditorState, noteEditorStateMap } from "@/lib/editorSessionState";
import { getExistingFileNamesInFolder, resolveUniqueFileNameAsync, resolveUniqueFolderNameAsync } from "@/lib/fileNameCollision";
import { getNoteDisplayName } from "@/lib/fileIconUtils";
import { getAutoFolderIconAndColor } from "@/lib/iconPacks";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { setCustomFontWorkspaceHandle, loadCustomFonts } from "@/lib/customFontStore";
import { setEditorBackgroundWorkspaceHandle, loadEditorBackgroundImage } from "@/lib/editorBackgroundStore";
import { isSensitiveWebUrl, openExternalUrl } from "@/lib/urlUtils";
import {
  getLocalWorkspaceManifest,
  markCloudWorkspaceActive,
  markLocalWorkspaceActive,
  markWorkspaceClosed,
  resolveStartupCloudWorkspaceName,
  type CloudWorkspaceInfo,
} from "@/lib/workspaceIdentity";
import {
  isFixLanguageShortcutEvent,
  showSelectTextToFixToast,
  triggerInAppFixLanguage,
} from "@/lib/fixLanguageSystem";
import {
  formatShortcutCompact,
  formatShortcutDisplay,
  getEffectiveShortcut,
  isShortcutCustomized,
  isShortcutRecordingActive,
  matchesActionShortcut,
  matchesShortcutEvent,
  toElectronAccelerator,
} from "@/lib/shortcuts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  finalizeAllOpenPdfSessions,
  finalizePdfTabSession,
  getUnsavedPdfNoteIds,
  isPdfTabDirty,
  savePdfTabAnnotations,
} from "@/lib/pdfSessionState";

type PendingPdfCloseAction =
  | { type: "tab"; id: string }
  | { type: "other"; keepId: string }
  | { type: "all" }
  | { type: "right"; targetId: string }
  | { type: "app" };

export default function Index() {
  const { t, language } = useTranslation();
  const isTh = language === "th";
  const { settings, updateSetting, updateSettings, setFolderIcon, removeFolderIcon, moveFolderIcons, copyFolderIcons, removeFolderIconsTree, setFileIcon, removeFileIcon } = useAppSettings();
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(true);
  const hasNotifiedAppReadyRef = useRef(false);

  const signalElectronAppReadyAfterPaint = useCallback((maxFontWaitMs: number) => {
    if (hasNotifiedAppReadyRef.current) return;
    const notify = window.electronAPI?.notifyAppReady;
    if (typeof notify !== "function") {
      hasNotifiedAppReadyRef.current = true;
      return;
    }

    const waitForFonts =
      typeof document !== "undefined" && document.fonts && document.fonts.ready
        ? Promise.race([
            document.fonts.ready.catch(() => undefined),
            new Promise<void>((resolve) => window.setTimeout(resolve, maxFontWaitMs)),
          ])
        : Promise.resolve();

    void waitForFonts.then(() => {
      if (hasNotifiedAppReadyRef.current) return;
      const fire = () => {
        if (hasNotifiedAppReadyRef.current) return;
        hasNotifiedAppReadyRef.current = true;
        notify();
      };
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(fire);
        });
      } else {
        fire();
      }
    });
  }, []);

  // Reveal the Electron window in a single smooth frame once the fully-themed workspace paints
  useEffect(() => {
    if (!isWorkspaceLoading) {
      signalElectronAppReadyAfterPaint(180);
    }
  }, [isWorkspaceLoading, signalElectronAppReadyAfterPaint]);

  // If workspace loading takes longer (e.g. massive vault or cloud sync), reveal the fully-themed loader
  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => {
      signalElectronAppReadyAfterPaint(120);
    }, 550);
    return () => window.clearTimeout(fallbackTimer);
  }, [signalElectronAppReadyAfterPaint]);
  // ความกว้างฝั่งซ้าย (px) ถ้า split, ค่า default 50%
  const [splitLeftWidth, setSplitLeftWidth] = useState<number | null>(null);
  const { notes, createNote, bulkCreateNotes, replaceNotes, updateNote, deleteNote, renameTagGlobally, deleteTagGlobally } = useNotes();
  const notesRef = useRef(notes);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  const openedRootDirHandleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const {
    openTabIds,
    activeTabId,
    openTab: rawOpenTab,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    closeTabsToRight,
    removeTabsForDeletedNotes,
    replaceTabs,
    reorderTabs,
    resetTabs,
    sanitizeTabsForLayout,
    restoreTabsFromSession,
    setActiveTabId: rawSetActiveTabId,
  } = useTabs(notesRef, openedRootDirHandleRef);
  const openTabIdsRef = useRef<string[]>(openTabIds);
  openTabIdsRef.current = openTabIds;
  const recordOpenedNoteByIdRef = useRef<(id: string | null) => void>(() => {});
  const splitTabIdsRef = useRef<string[]>([]);
  const splitTabIdRef = useRef<string | null>(null);
  const selectSplitTabRef = useRef<(id: string) => void>(() => {});
  const openTab = useCallback(
    (id: string) => {
      if (splitTabIdsRef.current.includes(id) && !openTabIdsRef.current.includes(id)) {
        selectSplitTabRef.current(id);
        recordOpenedNoteByIdRef.current(id);
        return;
      }
      rawOpenTab(id);
      recordOpenedNoteByIdRef.current(id);
    },
    [rawOpenTab]
  );
  const setActiveTabId = useCallback(
    (id: string | null) => {
      rawSetActiveTabId(id);
      recordOpenedNoteByIdRef.current(id);
    },
    [rawSetActiveTabId]
  );
  const activeTabIdRef = useRef<string | null>(activeTabId);
  activeTabIdRef.current = activeTabId;
  const isFirstTimeOnVersionRef = useRef(isFirstLaunchOnVersion());
  const newlyCreatedNoteIdRef = useRef<string | null>(null);
  const workspaceFavoritesRef = useRef<Set<string>>(new Set());
  const [workspaceSharedState, setWorkspaceSharedState] = useState<WorkspaceSharedState>(createEmptySharedState);
  const workspaceSharedStateRef = useRef<WorkspaceSharedState>(workspaceSharedState);
  workspaceSharedStateRef.current = workspaceSharedState;
  const [workspaceRecentFiles, setWorkspaceRecentFiles] = useState<WorkspaceRecentFilesState>(createEmptyRecentFilesState);
  const workspaceRecentFilesRef = useRef<WorkspaceRecentFilesState>(workspaceRecentFiles);
  workspaceRecentFilesRef.current = workspaceRecentFiles;
  const pendingRecentOpenRef = useRef<{ id: string; openedAt: number } | null>(null);
  const loadedWorkspaceKeyRef = useRef<string | null>(null);
  const appUpdate = useAppUpdate();
  const checkedUpdatesOnLaunchRef = useRef(false);
  const checkForUpdatesRef = useRef(appUpdate.checkForUpdates);
  checkForUpdatesRef.current = appUpdate.checkForUpdates;

  // Check for updates automatically on launch if enabled in settings
  useEffect(() => {
    if (settings.checkUpdates === false) return;
    if (checkedUpdatesOnLaunchRef.current) return;
    if (typeof window === "undefined" || !window.electronAPI?.checkForUpdates) return;

    const timer = setTimeout(() => {
      if (checkedUpdatesOnLaunchRef.current) return;
      checkedUpdatesOnLaunchRef.current = true;
      checkForUpdatesRef.current(false).catch((err) => {
        console.warn("Auto check for updates failed on launch:", err);
      });
    }, 2000);

    return () => clearTimeout(timer);
  }, [settings.checkUpdates]);

  // Prompt confirmation on browser tab/window close if confirmBeforeExit is enabled
  useEffect(() => {
    if (!settings.confirmBeforeExit || window.electronAPI?.isElectron) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [settings.confirmBeforeExit]);
  const HOME_NOTE: Note = useMemo(
    () => ({
      id: "home",
      title: t("sidebar.home"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("sidebar.home"),
      fileType: "home" as any,
    }),
    [t]
  );

  const SETTINGS_NOTE: Note = useMemo(
    () => ({
      id: "settings",
      title: t("settings.title"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("settings.title"),
      fileType: "settings",
    }),
    [t]
  );

  const HELP_NOTE: Note = useMemo(
    () => ({
      id: "help",
      title: t("sidebar.help"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("sidebar.help"),
      fileType: "help",
    }),
    [t, settings.language]
  );

  const LUNO_AI_NOTE: Note = useMemo(
    () => ({
      id: "luno-ai",
      title: "Luno AI",
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: "Luno AI",
      fileType: "luno-ai",
    }),
    []
  );

  const TRASH_NOTE: Note = useMemo(
    () => ({
      id: "trash",
      title: t("trash.title"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("trash.title"),
      fileType: "trash" as any,
    }),
    [t]
  );

  const TEMPLATES_NOTE: Note = useMemo(
    () => ({
      id: "templates",
      title: t("sidebar.templates"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("sidebar.templates"),
      fileType: "templates" as any,
    }),
    [t, settings.language]
  );

  const RELATIONS_NOTE: Note = useMemo(
    () => ({
      id: "relations",
      title: t("relations.title"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("relations.title"),
      fileType: "relations" as any,
    }),
    [t, settings.language]
  );

  const FAVORITES_NOTE: Note = useMemo(
    () => ({
      id: "favorites",
      title: t("sidebar.favorites"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("sidebar.favorites"),
      fileType: "favorites" as any,
    }),
    [t, settings.language]
  );

  const TAGS_NOTE: Note = useMemo(
    () => ({
      id: "tags",
      title: t("sidebar.tags"),
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: t("sidebar.tags"),
      fileType: "tags" as any,
    }),
    [t, settings.language]
  );

  const WHATS_NEW_NOTE: Note = useMemo(
    () => ({
      id: "whats-new",
      title: `Luno Note v${APP_VERSION}`,
      content: "",
      createdAt: 0,
      updatedAt: 0,
      fileName: `Luno Note v${APP_VERSION}`,
      fileType: "whats-new" as any,
    }),
    []
  );

  const {
    trashedNotes,
    moveToTrash,
    restoreFromTrash,
    deletePermanently,
    emptyTrash,
    autoCleanExpired,
  } = useTrash();

  useEffect(() => {
    if (settings.autoEmptyTrash !== false && settings.trashRetentionDays !== undefined) {
      autoCleanExpired(settings.trashRetentionDays);
    }
  }, [autoCleanExpired, settings.autoEmptyTrash, settings.trashRetentionDays]);

  const [webTabs, setWebTabs] = useState<Record<string, { id: string; url: string; title: string; displayUrl?: string; filePath?: string; faviconUrl?: string }>>(() => {
    try {
      const raw = localStorage.getItem("luno-web-tabs-state");
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem("luno-web-tabs-state", JSON.stringify(webTabs));
    } catch { /* ignore */ }
  }, [webTabs]);

  const getWebTabNote = useCallback(
    (id: string): Note => {
      const info = webTabs[id];
      const url = info?.url || (id.startsWith("web:http") ? id.replace(/^web:/, "") : "https://www.google.com");
      let displayTitle = info?.title;
      const faviconUrl = info?.faviconUrl;
      try {
        const u = new URL(url.startsWith("http") ? url : `https://${url}`);
        if (!displayTitle) {
          displayTitle = u.hostname.replace(/^www\./, "");
        }
      } catch {
        if (!displayTitle) displayTitle = url.startsWith("data:") ? "HTML Preview" : url;
      }
      return {
        id,
        title: displayTitle || t("webViewer.title"),
        content: url,
        createdAt: 0,
        updatedAt: 0,
        fileName: displayTitle || t("webViewer.title"),
        fileType: "web-viewer",
        url,
        faviconUrl,
      };
    },
    [webTabs, t]
  );

  const [aiPreviewTabs, setAiPreviewTabs] = useState<Record<string, AiAttachmentPreviewTabData>>({});

  const getAiPreviewTabNote = useCallback(
    (id: string): Note | undefined => {
      const preview = aiPreviewTabs[id];
      if (!preview) return undefined;
      return buildAiAttachmentPreviewNote(preview);
    },
    [aiPreviewTabs]
  );

  const activeTabNote =
    activeTabId === "home" || activeTabId?.startsWith("home:")
      ? HOME_NOTE
      : activeTabId === "trash" || activeTabId?.startsWith("trash:")
      ? TRASH_NOTE
      : activeTabId === "settings" || activeTabId?.startsWith("settings:")
      ? SETTINGS_NOTE
      : activeTabId === "help" || activeTabId?.startsWith("help:")
      ? HELP_NOTE
      : activeTabId === "whats-new" || activeTabId?.startsWith("whats-new:")
      ? WHATS_NEW_NOTE
      : activeTabId === "luno-ai" || activeTabId?.startsWith("luno-ai:")
      ? LUNO_AI_NOTE
      : activeTabId === "templates" || activeTabId?.startsWith("templates:")
      ? TEMPLATES_NOTE
      : activeTabId === "relations" || activeTabId?.startsWith("relations:")
      ? RELATIONS_NOTE
      : activeTabId === "favorites" || activeTabId?.startsWith("favorites:")
      ? FAVORITES_NOTE
      : activeTabId === "tags" || activeTabId?.startsWith("tags:")
      ? TAGS_NOTE
      : activeTabId?.startsWith("web:")
      ? getWebTabNote(activeTabId)
      : isAttachmentPreviewTabId(activeTabId)
      ? (getAiPreviewTabNote(activeTabId!) ?? null)
      : (notes.find((n) => n.id === activeTabId) ?? null);

  const [lastActiveNoteId, setLastActiveNoteId] = useState<string | null>(() => {
    return activeTabId && !isSystemOrWebTab(activeTabId) ? activeTabId : null;
  });

  useEffect(() => {
    if (activeTabId && !isSystemOrWebTab(activeTabId)) {
      setLastActiveNoteId(activeTabId);
    } else if (lastActiveNoteId && !openTabIds.includes(lastActiveNoteId)) {
      const fallbackId = openTabIds.find((id) => !isSystemOrWebTab(id)) ?? null;
      setLastActiveNoteId(fallbackId);
    }
  }, [activeTabId, openTabIds, lastActiveNoteId]);

  const activeEditorNote = useMemo(() => {
    if (isAttachmentPreviewTabId(activeTabId)) {
      return getAiPreviewTabNote(activeTabId!) ?? null;
    }
    if (isSystemOrWebTab(activeTabId || "")) {
      const validLast = lastActiveNoteId && openTabIds.includes(lastActiveNoteId) && !isSystemOrWebTab(lastActiveNoteId)
        ? notes.find((n) => n.id === lastActiveNoteId)
        : null;
      if (validLast) return validLast;

      const fallbackId = openTabIds.find((id) => !isSystemOrWebTab(id));
      if (fallbackId) {
        return notes.find((n) => n.id === fallbackId) ?? null;
      }
      return null;
    }
    return notes.find((n) => n.id === activeTabId) ?? null;
  }, [activeTabId, lastActiveNoteId, openTabIds, notes, getAiPreviewTabNote]);

  const isMobile = useIsMobile();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openedFolderName, setOpenedFolderName] = useState<string | null>(null);
  const openedFolderNameRef = useRef<string | null>(openedFolderName);
  openedFolderNameRef.current = openedFolderName;
  const [openedRootDirHandle, setOpenedRootDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  useEffect(() => {
    openedRootDirHandleRef.current = openedRootDirHandle;
  }, [openedRootDirHandle]);
  const [pendingReconnectDirHandle, setPendingReconnectDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [openedFolderPaths, setOpenedFolderPaths] = useState<string[]>([]);
  const [clipboardItem, setClipboardItem] = useState<{ kind: "file" | "file-batch" | "folder"; noteId?: string; noteIds?: string[]; folderPath: string; fileName?: string } | null>(null);
  const [splitTabIds, rawSetSplitTabIds] = useState<string[]>([]);
  const [splitTabId, rawSetSplitTabId] = useState<string | null>(null);
  splitTabIdsRef.current = splitTabIds;
  splitTabIdRef.current = splitTabId;

  const isLunoAiPaneActive =
    activeTabId === "luno-ai" ||
    Boolean(activeTabId?.startsWith("luno-ai:")) ||
    splitTabId === "luno-ai" ||
    Boolean(splitTabId?.startsWith("luno-ai:"));

  // Proactively warm up the active AI provider connection after startup paint (and when
  // returning to Luno AI after an idle gap) so the first prompt never stalls on cold DNS/TLS/HTTP2.
  useEffect(() => {
    const provider = settings.aiProvider;
    const geminiKey = settings.geminiApiKey?.trim() || "";
    if (provider === "gemini" && !geminiKey) return;

    const delayMs = isLunoAiPaneActive ? 80 : 450;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (provider === "ollama") {
        void import("@/lib/ollamaApi")
          .then(({ warmUpOllamaModel }) =>
            warmUpOllamaModel(settings.ollamaBaseUrl, settings.ollamaModel)
          )
          .catch(() => {});
      } else if (provider === "gemini" && geminiKey) {
        void import("@/lib/geminiApi")
          .then(({ warmUpGeminiConnection }) => warmUpGeminiConnection(geminiKey))
          .catch(() => {});
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    settings.aiProvider,
    settings.geminiApiKey,
    settings.ollamaBaseUrl,
    settings.ollamaModel,
    isLunoAiPaneActive,
  ]);

  const getCurrentTwoPaneState = useCallback(
    (): TwoPaneTabState => ({
      mainTabIds: openTabIdsRef.current,
      mainActiveTabId: activeTabIdRef.current,
      rightTabIds: splitTabIdsRef.current,
      rightActiveTabId: splitTabIdRef.current,
    }),
    []
  );

  const applyTwoPaneState = useCallback(
    (next: TwoPaneTabState) => {
      const prevMain = openTabIdsRef.current;
      const prevMainActive = activeTabIdRef.current;
      const mainChanged =
        prevMainActive !== next.mainActiveTabId ||
        prevMain.length !== next.mainTabIds.length ||
        prevMain.some((id, idx) => id !== next.mainTabIds[idx]);

      if (mainChanged) {
        openTabIdsRef.current = next.mainTabIds;
        activeTabIdRef.current = next.mainActiveTabId;
        replaceTabs(next.mainTabIds, next.mainActiveTabId);
      }

      const prevRight = splitTabIdsRef.current;
      const prevRightActive = splitTabIdRef.current;
      const rightListChanged =
        prevRight.length !== next.rightTabIds.length ||
        prevRight.some((id, idx) => id !== next.rightTabIds[idx]);

      if (rightListChanged) {
        splitTabIdsRef.current = next.rightTabIds;
        rawSetSplitTabIds(next.rightTabIds);
      }
      if (prevRightActive !== next.rightActiveTabId) {
        splitTabIdRef.current = next.rightActiveTabId;
        rawSetSplitTabId(next.rightActiveTabId);
        if (next.rightActiveTabId) {
          recordOpenedNoteByIdRef.current(next.rightActiveTabId);
        }
      }
    },
    [replaceTabs]
  );

  const handleSelectSplitTab = useCallback((id: string) => {
    if (!splitTabIdsRef.current.includes(id)) {
      const nextRight = [...splitTabIdsRef.current, id];
      splitTabIdsRef.current = nextRight;
      rawSetSplitTabIds(nextRight);
    }
    splitTabIdRef.current = id;
    rawSetSplitTabId(id);
    recordOpenedNoteByIdRef.current(id);
  }, []);
  selectSplitTabRef.current = handleSelectSplitTab;

  const setSplitTabId = useCallback(
    (value: React.SetStateAction<string | null>) => {
      const nextId = typeof value === "function" ? value(splitTabIdRef.current) : value;
      if (nextId === null) {
        splitTabIdsRef.current = [];
        splitTabIdRef.current = null;
        rawSetSplitTabIds([]);
        rawSetSplitTabId(null);
        return;
      }
      const nextState = openTabInSplitPane(getCurrentTwoPaneState(), nextId);
      applyTwoPaneState(nextState);
    },
    [applyTwoPaneState, getCurrentTwoPaneState]
  );

  const removeTabFromSplitPane = useCallback(
    (id: string) => {
      if (!splitTabIdsRef.current.includes(id) && splitTabIdRef.current !== id) return;
      const nextState = closeTabInSplitPane(getCurrentTwoPaneState(), id);
      applyTwoPaneState(nextState);
    },
    [applyTwoPaneState, getCurrentTwoPaneState]
  );

  const [activeTabDragState, setActiveTabDragState] = useState<TabDragPayload | null>(null);
  const [hoveredDropPane, setHoveredDropPane] = useState<TabPaneId | null>(null);

  useEffect(() => {
    return subscribeActiveTabDrag((drag) => {
      setActiveTabDragState(drag);
      if (!drag) {
        setHoveredDropPane(null);
      }
    });
  }, []);

  const [lastActiveSplitNoteId, setLastActiveSplitNoteId] = useState<string | null>(() => {
    return splitTabId && !isSystemOrWebTab(splitTabId) ? splitTabId : null;
  });

  useEffect(() => {
    if (splitTabId && !isSystemOrWebTab(splitTabId)) {
      setLastActiveSplitNoteId(splitTabId);
    } else if (
      lastActiveSplitNoteId &&
      !splitTabIds.includes(lastActiveSplitNoteId) &&
      !openTabIds.includes(lastActiveSplitNoteId)
    ) {
      const fallbackId =
        splitTabIds.find((id) => !isSystemOrWebTab(id)) ??
        openTabIds.find((id) => !isSystemOrWebTab(id)) ??
        null;
      setLastActiveSplitNoteId(fallbackId);
    }
  }, [splitTabId, splitTabIds, openTabIds, lastActiveSplitNoteId]);

  const splitEditorNote = useMemo(() => {
    if (isAttachmentPreviewTabId(splitTabId)) {
      return getAiPreviewTabNote(splitTabId!) ?? null;
    }
    if (isSystemOrWebTab(splitTabId || "")) {
      const validLast =
        lastActiveSplitNoteId &&
        (splitTabIds.includes(lastActiveSplitNoteId) || openTabIds.includes(lastActiveSplitNoteId)) &&
        !isSystemOrWebTab(lastActiveSplitNoteId)
          ? notes.find((n) => n.id === lastActiveSplitNoteId)
          : null;
      if (validLast) return validLast;

      const fallbackId =
        splitTabIds.find((id) => !isSystemOrWebTab(id)) ??
        openTabIds.find((id) => !isSystemOrWebTab(id));
      if (fallbackId) {
        return notes.find((n) => n.id === fallbackId) ?? null;
      }
      return null;
    }
    return notes.find((n) => n.id === splitTabId) ?? null;
  }, [splitTabId, splitTabIds, lastActiveSplitNoteId, openTabIds, notes, getAiPreviewTabNote]);

  // Automatically close tabs that cannot be opened in compact (Activity Bar) layout when switched
  useEffect(() => {
    if (settings.appLayout === "compact") {
      sanitizeTabsForLayout("compact");
      const nextState = filterSplitPaneTabs(getCurrentTwoPaneState(), isTabAllowedInCompactLayout);
      if (nextState.rightTabIds !== splitTabIdsRef.current || nextState.rightActiveTabId !== splitTabIdRef.current) {
        applyTwoPaneState(nextState);
      }
    }
  }, [settings.appLayout, sanitizeTabsForLayout, splitTabIds, splitTabId, applyTwoPaneState, getCurrentTwoPaneState]);

  const splitTabNote =
    splitTabId === "home" || splitTabId?.startsWith("home:")
      ? HOME_NOTE
      : splitTabId === "trash" || splitTabId?.startsWith("trash:")
      ? TRASH_NOTE
      : splitTabId === "settings" || splitTabId?.startsWith("settings:")
      ? SETTINGS_NOTE
      : splitTabId === "help" || splitTabId?.startsWith("help:")
      ? HELP_NOTE
      : splitTabId === "whats-new" || splitTabId?.startsWith("whats-new:")
      ? WHATS_NEW_NOTE
      : splitTabId === "luno-ai" || splitTabId?.startsWith("luno-ai:")
      ? LUNO_AI_NOTE
      : splitTabId === "templates" || splitTabId?.startsWith("templates:")
      ? TEMPLATES_NOTE
      : splitTabId === "relations" || splitTabId?.startsWith("relations:")
      ? RELATIONS_NOTE
      : splitTabId === "favorites" || splitTabId?.startsWith("favorites:")
      ? FAVORITES_NOTE
      : splitTabId === "tags" || splitTabId?.startsWith("tags:")
      ? TAGS_NOTE
      : splitTabId?.startsWith("web:")
      ? getWebTabNote(splitTabId)
      : isAttachmentPreviewTabId(splitTabId)
      ? (getAiPreviewTabNote(splitTabId!) ?? null)
      : (notes.find((n) => n.id === splitTabId) ?? null);

  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory>(() => {
    try {
      const saved = localStorage.getItem("luno_last_settings_category");
      if (isValidSettingsCategory(saved)) return saved;
    } catch { /* ignore */ }
    return "general";
  });
  // Tracks the current Electron workspace path (for Electron desktop mode only)
  const electronWorkspacePathRef = useRef<string | null>(null);

  const {
    queueSync,
    createDriveFolder,
    resolveDriveFolderId,
    fetchDriveShareStatus,
    untrashDriveItem,
    renameDriveNote,
    renameDriveFolder,
    moveDriveNote,
    moveDriveNotes,
    moveDriveFolder,
    trashDriveNote,
    trashDriveNotes,
    trashDriveFolder,
    unmarkDeletedNotes,
    scheduleWorkspaceSync,
    setWorkspaceSnapshotProvider,
    importDriveNotes,
    setRootFolderName,
    setRootDirHandle,
    setElectronWorkspacePath,
    triggerSync,
    status: syncStatus,
  } = useGoogleDriveSync();

  const openedFolderPathsRef = useRef<string[]>(openedFolderPaths);
  openedFolderPathsRef.current = openedFolderPaths;
  const storageModeRef = useRef(settings.storageMode);
  storageModeRef.current = settings.storageMode;
  const isWorkspaceLoadingRef = useRef(isWorkspaceLoading);
  isWorkspaceLoadingRef.current = isWorkspaceLoading;
  const lastSyncedStructureSignatureRef = useRef<string | null>(null);

  const computeWorkspaceStructureSignature = useCallback(
    (
      noteList: Array<{ folderPath?: string; fileName?: string; title?: string; fileType?: string; id?: string }>,
      folderList: string[]
    ) => {
      const normFolders = Array.from(
        new Set(
          (folderList || [])
            .map((fp) => (fp || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim())
            .filter(Boolean)
        )
      ).sort();
      const normFiles = Array.from(
        new Set(
          (noteList || [])
            .filter((n) => n && n.fileName)
            .map((n) => {
              const fp = (n.folderPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
              return fp ? `${fp}/${n.fileName!.trim()}` : n.fileName!.trim();
            })
        )
      ).sort();
      return `F:${normFolders.join("|")}::N:${normFiles.join("|")}`;
    },
    []
  );

  const recordHandledWorkspaceStructure = useCallback(
    (
      noteList: Array<{ folderPath?: string; fileName?: string; title?: string; fileType?: string; id?: string }>,
      folderList: string[]
    ) => {
      lastSyncedStructureSignatureRef.current = computeWorkspaceStructureSignature(noteList, folderList);
    },
    [computeWorkspaceStructureSignature]
  );

  const applySyncedDriveFolders = useCallback(
    (
      syncedFolderPaths: string[],
      guard?: { workspacePath?: string | null; folderName?: string | null }
    ) => {
      if (guard?.workspacePath !== undefined && electronWorkspacePathRef.current !== guard.workspacePath) {
        return;
      }
      if (guard?.folderName !== undefined && openedFolderNameRef.current !== guard.folderName) {
        return;
      }
      const mergedFolders = Array.from(
        new Set(
          [...openedFolderPathsRef.current, ...(syncedFolderPaths || [])]
            .map((fp) => (fp || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b));
      const prevFolders = openedFolderPathsRef.current;
      const changed =
        mergedFolders.length !== prevFolders.length ||
        mergedFolders.some((fp, idx) => fp !== prevFolders[idx]);
      if (changed) {
        openedFolderPathsRef.current = mergedFolders;
        setOpenedFolderPaths(mergedFolders);
        recordHandledWorkspaceStructure(notesRef.current, mergedFolders);
      }
    },
    [recordHandledWorkspaceStructure]
  );

  const applySyncedDriveNotes = useCallback(
    (
      syncedNotes: Note[],
      guard?: { workspacePath?: string | null; folderName?: string | null },
      meta?: NotesSyncUpdateMeta
    ) => {
      if (guard?.workspacePath !== undefined && electronWorkspacePathRef.current !== guard.workspacePath) {
        return;
      }
      if (guard?.folderName !== undefined && openedFolderNameRef.current !== guard.folderName) {
        return;
      }
      const normalizeSyncRelKey = (folderPath?: string, fileName?: string) =>
        (folderPath ? `${folderPath}/${fileName || ""}` : (fileName || ""))
          .replace(/\\/g, "/")
          .replace(/\/+/g, "/")
          .replace(/^\/+|\/+$/g, "")
          .trim()
          .normalize("NFC")
          .toLowerCase();

      const currentNotes = notesRef.current;
      const syncedById = new Map<string, Note>();
      const syncedByRelLower = new Map<string, Note>();
      const syncedByDriveId = new Map<string, Note>();
      for (const s of syncedNotes) {
        if (s.id) syncedById.set(s.id, s);
        if (s.driveFileId) syncedByDriveId.set(s.driveFileId, s);
        if (s.fileName) {
          const relLower = normalizeSyncRelKey(s.folderPath, s.fileName);
          if (relLower) syncedByRelLower.set(relLower, s);
        }
      }

      const seenRelLower = new Set<string>();
      const seenIds = new Set<string>();
      const seenDriveIds = new Set<string>();
      const remoteUpdatedIds = meta?.remoteUpdatedNoteIds;
      const inPlaceContentUpdatedNotes: Array<{ id: string; content: string }> = [];
      let hasNewRemoteNotes = false;
      let hasMetaUpdates = false;
      let hasContentUpdates = false;

      const mergedNotes: Note[] = currentNotes.map((localNote) => {
        if (localNote.id) seenIds.add(localNote.id);
        if (localNote.driveFileId) seenDriveIds.add(localNote.driveFileId);
        const relLower = localNote.fileName
          ? normalizeSyncRelKey(localNote.folderPath, localNote.fileName)
          : "";
        if (relLower) seenRelLower.add(relLower);

        const matched =
          (localNote.id ? syncedById.get(localNote.id) : undefined) ||
          (relLower ? syncedByRelLower.get(relLower) : undefined) ||
          (localNote.driveFileId ? syncedByDriveId.get(localNote.driveFileId) : undefined);

        if (!matched) return localNote;
        if (matched.driveFileId) seenDriveIds.add(matched.driveFileId);

        const nextDriveFileId = matched.driveFileId ?? localNote.driveFileId;
        const nextDriveSyncedAt = matched.driveSyncedAt ?? localNote.driveSyncedAt;
        const nextIsShared = matched.isShared !== undefined ? matched.isShared : localNote.isShared;
        const nextShareLink = matched.driveShareLink !== undefined ? matched.driveShareLink : localNote.driveShareLink;

        const isRemoteContentUpdated = Boolean(
          remoteUpdatedIds &&
          (remoteUpdatedIds.has(localNote.id) || remoteUpdatedIds.has(matched.id)) &&
          matched.content !== localNote.content
        );

        if (isRemoteContentUpdated) {
          hasContentUpdates = true;
          inPlaceContentUpdatedNotes.push({ id: localNote.id, content: matched.content });
          return {
            ...localNote,
            content: matched.content,
            updatedAt: matched.updatedAt || localNote.updatedAt,
            tags: matched.tags ?? localNote.tags,
            isLocked: matched.isLocked,
            isDecrypted: matched.isDecrypted,
            encryptedContent: matched.encryptedContent,
            driveFileId: nextDriveFileId,
            driveSyncedAt: nextDriveSyncedAt,
            isShared: nextIsShared,
            driveShareLink: nextShareLink,
          };
        }

        if (
          nextDriveFileId !== localNote.driveFileId ||
          nextDriveSyncedAt !== localNote.driveSyncedAt ||
          nextIsShared !== localNote.isShared ||
          nextShareLink !== localNote.driveShareLink
        ) {
          hasMetaUpdates = true;
          return {
            ...localNote,
            driveFileId: nextDriveFileId,
            driveSyncedAt: nextDriveSyncedAt,
            isShared: nextIsShared,
            driveShareLink: nextShareLink,
          };
        }
        return localNote;
      });

      for (const s of syncedNotes) {
        const relLower = s.fileName
          ? normalizeSyncRelKey(s.folderPath, s.fileName)
          : "";
        if (
          (s.id && seenIds.has(s.id)) ||
          (relLower && seenRelLower.has(relLower)) ||
          (s.driveFileId && seenDriveIds.has(s.driveFileId))
        ) {
          continue;
        }
        hasNewRemoteNotes = true;
        if (s.id) seenIds.add(s.id);
        if (relLower) seenRelLower.add(relLower);
        if (s.driveFileId) seenDriveIds.add(s.driveFileId);
        mergedNotes.push(s);
      }

      if (hasNewRemoteNotes || hasMetaUpdates || hasContentUpdates) {
        const nextNotes = replaceNotes(mergedNotes);
        recordHandledWorkspaceStructure(nextNotes, openedFolderPathsRef.current);
        for (const item of inPlaceContentUpdatedNotes) {
          clearNoteEditorHistory(item.id);
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("luno:replace-note-content", {
                detail: { noteId: item.id, content: item.content },
              })
            );
          }
        }
      }
    },
    [replaceNotes, recordHandledWorkspaceStructure]
  );

  useEffect(() => {
    setWorkspaceSnapshotProvider(() => ({
      notes: notesRef.current,
      folderPaths: openedFolderPathsRef.current,
      isAutoSyncEnabled: storageModeRef.current === "gdrive",
      isWorkspaceReady: !isWorkspaceLoadingRef.current && Boolean(openedFolderNameRef.current),
      onNotesUpdated: (updatedNotes, meta) => {
        applySyncedDriveNotes(updatedNotes, undefined, meta);
      },
      onFoldersUpdated: (syncedFolders) => {
        applySyncedDriveFolders(syncedFolders);
      },
    }));
    return () => {
      setWorkspaceSnapshotProvider(null);
    };
  }, [setWorkspaceSnapshotProvider, applySyncedDriveNotes, applySyncedDriveFolders]);

  useEffect(() => {
    const folderName = openedFolderName || "Luno Notes";
    setRootFolderName(folderName);
    setRootDirHandle(openedRootDirHandle);
    setElectronWorkspacePath(electronWorkspacePathRef.current);
  }, [openedFolderName, openedRootDirHandle, setRootFolderName, setRootDirHandle, setElectronWorkspacePath]);

  const handleOpenSettings = useCallback((category?: unknown) => {
    if (isValidSettingsCategory(category)) {
      setSettingsCategory(category);
      try {
        localStorage.setItem("luno_last_settings_category", category);
      } catch { /* ignore */ }
    } else {
      try {
        const saved = localStorage.getItem("luno_last_settings_category");
        if (isValidSettingsCategory(saved)) {
          setSettingsCategory(saved);
        } else {
          setSettingsCategory((prev) => (isValidSettingsCategory(prev) ? prev : "general"));
        }
      } catch {
        setSettingsCategory((prev) => (isValidSettingsCategory(prev) ? prev : "general"));
      }
    }
    openTab("settings");
  }, [openTab]);

  const [helpCategory, setHelpCategory] = useState<HelpCategory>(() => {
    try {
      const saved = localStorage.getItem("luno_last_help_category");
      if (isValidHelpCategory(saved)) return saved;
    } catch { /* ignore */ }
    return "features";
  });

  const handleOpenHelp = useCallback((category?: unknown) => {
    if (isValidHelpCategory(category)) {
      setHelpCategory(category);
      try {
        localStorage.setItem("luno_last_help_category", category);
      } catch { /* ignore */ }
    } else {
      try {
        const saved = localStorage.getItem("luno_last_help_category");
        if (isValidHelpCategory(saved)) {
          setHelpCategory(saved);
        } else {
          setHelpCategory((prev) => (isValidHelpCategory(prev) ? prev : "features"));
        }
      } catch {
        setHelpCategory((prev) => (isValidHelpCategory(prev) ? prev : "features"));
      }
    }
    openTab("help");
  }, [openTab]);

  const handleOpenWhatsNew = useCallback(() => {
    openTab("whats-new");
  }, [openTab]);

  const resolveRelationImageNoteData = useCallback(
    async (id: string, node: GraphNode) => {
      let targetFolder = node.folderPath;
      let targetFileName = "";

      // 1. Try to extract filename and folder from node.mediaSrc, node.imageSrc or id
      const srcToInspect = (node.mediaSrc || node.imageSrc || id || "").replace(/^(img|vid|aud|file):/, "").split(/[?#]/)[0].trim();
      let cleanSrc = "";
      try {
        cleanSrc = decodeURIComponent(srcToInspect);
      } catch {
        cleanSrc = srcToInspect;
      }
      cleanSrc = cleanSrc.replace(/\\/g, "/");

      if (!/^(https?:|data:|blob:)/i.test(cleanSrc)) {
        cleanSrc = cleanSrc.replace(/^(\.\/|\.\.\/|\/)+/, "");
        const attachMatch = cleanSrc.match(/(?:^|\.\.\/|\.\/)*(attachments?(?:\/[^/]+)*)\/([^/]+)$/i);
        if (attachMatch) {
          if (!targetFolder) targetFolder = attachMatch[1];
          targetFileName = attachMatch[2];
        } else {
          const parts = cleanSrc.split("/").filter(Boolean);
          if (parts.length > 1) {
            const fName = parts.pop()!;
            if (!targetFolder) targetFolder = parts.join("/");
            targetFileName = fName;
          } else if (parts.length === 1) {
            targetFileName = parts[0];
          }
        }
      }

      // 2. If targetFileName still not found or lacks extension, check node.label or node.title
      if (!targetFileName || !/\.[a-zA-Z0-9]+$/i.test(targetFileName)) {
        if (node.label && /\.[a-zA-Z0-9]+$/i.test(node.label)) {
          targetFileName = node.label;
        } else if (node.title && /\.[a-zA-Z0-9]+$/i.test(node.title)) {
          targetFileName = node.title;
        } else {
          const fallback =
            node.nodeType === "audio"
              ? "voice_note.webm"
              : node.nodeType === "video"
              ? "video.mp4"
              : node.nodeType === "file"
              ? "attachment.bin"
              : "qrcode.png";
          targetFileName = node.label || node.title || fallback;
        }
      }

      // 3. Ensure extension if it's missing (e.g. "QR Code" -> "qrcode.png")
      if (!/\.[a-zA-Z0-9]+$/i.test(targetFileName)) {
        const slug = targetFileName.toLowerCase().replace(/\s+/g, "_");
        const ext =
          node.nodeType === "audio"
            ? "webm"
            : node.nodeType === "video"
            ? "mp4"
            : node.nodeType === "file"
            ? "bin"
            : "png";
        targetFileName = `${slug}.${ext}`;
      }

      // 4. Default targetFolder to attachment(s) if referenced or missing
      if (!targetFolder) {
        if (cleanSrc.toLowerCase().includes("attachment/") || id.toLowerCase().includes("attachment/")) {
          targetFolder = "attachment";
        } else {
          targetFolder = "attachments";
        }
      }

      // 5. Verify on disk if file exists in targetFolder or altFolder (attachment vs attachments)
      if (openedRootDirHandle) {
        try {
          const primaryFolder = targetFolder;
          const altFolder = primaryFolder.toLowerCase().startsWith("attachments")
            ? primaryFolder.replace(/^attachments/i, "attachment")
            : primaryFolder.replace(/^attachment/i, "attachments");

          let foundInPrimary = false;
          try {
            let pDir = openedRootDirHandle;
            for (const seg of primaryFolder.split("/").filter(Boolean)) {
              pDir = await pDir.getDirectoryHandle(seg, { create: false });
            }
            await pDir.getFileHandle(targetFileName, { create: false });
            foundInPrimary = true;
          } catch { /* ignore */ }

          if (!foundInPrimary) {
            try {
              let aDir = openedRootDirHandle;
              for (const seg of altFolder.split("/").filter(Boolean)) {
                aDir = await aDir.getDirectoryHandle(seg, { create: false });
              }
              await aDir.getFileHandle(targetFileName, { create: false });
              targetFolder = altFolder;
            } catch { /* ignore */ }
          }
        } catch { /* ignore */ }
      } else {
        const electronAPI = window.electronAPI;
        if (electronAPI?.getSavedWorkspace && electronAPI?.readDirectoryFiles) {
          try {
            const saved = await electronAPI.getSavedWorkspace();
            const wsPath = saved?.folderPath || saved?.path;
            if (wsPath) {
              const primaryFolder = targetFolder;
              const altFolder = primaryFolder.toLowerCase().startsWith("attachments")
                ? primaryFolder.replace(/^attachments/i, "attachment")
                : primaryFolder.replace(/^attachment/i, "attachments");

              const primaryFiles = (await electronAPI.readDirectoryFiles(`${wsPath}/${primaryFolder}`)) || [];
              const foundInPrimary = primaryFiles.some((f: any) => (typeof f === "string" ? f : f?.name) === targetFileName);

              if (!foundInPrimary) {
                const altFiles = (await electronAPI.readDirectoryFiles(`${wsPath}/${altFolder}`)) || [];
                const foundInAlt = altFiles.some((f: any) => (typeof f === "string" ? f : f?.name) === targetFileName);
                if (foundInAlt) {
                  targetFolder = altFolder;
                }
              }
            }
          } catch { /* ignore */ }
        }
      }

      return { targetFolder, targetFileName };
    },
    [openedRootDirHandle]
  );

  const handleSelectNoteFromRelations = useCallback(
    async (id: string, node?: GraphNode) => {
      // 1. Direct match in workspace notes
      const existing = notes.find((n) => n.id === id);
      if (existing) {
        openTab(id);
        return;
      }

      // 2. If it is a media or attachment node (image, video, audio, file)
      if (node?.nodeType && node.nodeType !== "note") {
        const { targetFolder, targetFileName } = await resolveRelationImageNoteData(id, node);

        // Find existing media note matching targetFileName and targetFolder
        const matched = notes.find((n) => {
          if (n.id === id) return true;
          const fn = (n.fileName || "").toLowerCase();
          const fp = (n.folderPath || "").toLowerCase();
          if (fn === targetFileName.toLowerCase()) {
            if (targetFolder) {
              return fp === targetFolder.toLowerCase();
            }
            return true;
          }
          return false;
        });

        if (matched) {
          openTab(matched.id);
          return;
        }

        // Pre-store file handle in Web FS if possible
        if (openedRootDirHandle && targetFolder) {
          try {
            let dirHandle = openedRootDirHandle;
            const segments = targetFolder.split("/").filter(Boolean);
            for (const seg of segments) {
              dirHandle = await dirHandle.getDirectoryHandle(seg, { create: false });
            }
            const fileHandle = await dirHandle.getFileHandle(targetFileName, { create: false });
            if (fileHandle) {
              await setStoredFileHandle(id, fileHandle);
              const relPath = `${targetFolder}/${targetFileName}`;
              await setStoredFileHandle(relPath, fileHandle);
            }
          } catch { /* ignore */ }
        }

        // Create the media note in memory pointing directly to its folder (e.g. /attachment), never root!
        const fileType = node.nodeType === "image" ? "image" : "binary";
        const created = await bulkCreateNotes([
          {
            id,
            title: targetFileName,
            fileName: targetFileName,
            folderPath: targetFolder,
            content: node.mediaSrc || node.imageSrc || "",
            fileType,
          },
        ]);
        if (created && created[0]?.id) {
          openTab(created[0].id);
          return;
        }
      }

      openTab(id);
    },
    [notes, openTab, bulkCreateNotes, resolveRelationImageNoteData, openedRootDirHandle]
  );

  const handleSelectNoteFromRelationsSplit = useCallback(
    async (id: string, node?: GraphNode) => {
      const existing = notes.find((n) => n.id === id);
      if (existing) {
        setSplitTabId(id);
        return;
      }

      if (node?.nodeType && node.nodeType !== "note") {
        const { targetFolder, targetFileName } = await resolveRelationImageNoteData(id, node);

        const matched = notes.find((n) => {
          if (n.id === id) return true;
          const fn = (n.fileName || "").toLowerCase();
          const fp = (n.folderPath || "").toLowerCase();
          if (fn === targetFileName.toLowerCase()) {
            if (targetFolder) {
              return fp === targetFolder.toLowerCase();
            }
            return true;
          }
          return false;
        });

        if (matched) {
          setSplitTabId(matched.id);
          return;
        }

        if (openedRootDirHandle && targetFolder) {
          try {
            let dirHandle = openedRootDirHandle;
            const segments = targetFolder.split("/").filter(Boolean);
            for (const seg of segments) {
              dirHandle = await dirHandle.getDirectoryHandle(seg, { create: false });
            }
            const fileHandle = await dirHandle.getFileHandle(targetFileName, { create: false });
            if (fileHandle) {
              await setStoredFileHandle(id, fileHandle);
              const relPath = `${targetFolder}/${targetFileName}`;
              await setStoredFileHandle(relPath, fileHandle);
            }
          } catch { /* ignore */ }
        }

        const fileType = node.nodeType === "image" ? "image" : "binary";
        const created = await bulkCreateNotes([
          {
            id,
            title: targetFileName,
            fileName: targetFileName,
            folderPath: targetFolder,
            content: node.mediaSrc || node.imageSrc || "",
            fileType,
          },
        ]);
        if (created && created[0]?.id) {
          setSplitTabId(created[0].id);
          return;
        }
      }

      setSplitTabId(id);
    },
    [notes, setSplitTabId, bulkCreateNotes, resolveRelationImageNoteData, openedRootDirHandle]
  );

  const handleOpenWebTab = useCallback(
    (
      rawUrl: string,
      initialTitle?: string,
      customDisplayUrl?: string,
      filePath?: string,
      options?: { openInSplit?: boolean }
    ) => {
      const trimmed = (rawUrl || "").trim();
      if (!trimmed) return;
      const isSpecialScheme = /^(https?|blob|data|file):/i.test(trimmed);
      const fullUrl = isSpecialScheme ? trimmed : `https://${trimmed}`;

      // Open sensitive URLs (Google AI Studio, Cloud Console, Google Drive, AI API key portals) in default system browser
      if (isSensitiveWebUrl(fullUrl)) {
        openExternalUrl(fullUrl);
        return;
      }

      let fallbackTitle = initialTitle;
      if (!fallbackTitle) {
        if (fullUrl.startsWith("data:")) {
          fallbackTitle = "HTML Preview";
        } else {
          try {
            const u = new URL(fullUrl);
            fallbackTitle = u.hostname.replace(/^www\./, "");
          } catch {
            fallbackTitle = fullUrl;
          }
        }
      }

      let displayUrl = customDisplayUrl;
      if (displayUrl && !displayUrl.startsWith("http://") && !displayUrl.startsWith("https://") && !displayUrl.startsWith("file:///") && (fullUrl.startsWith("data:") || displayUrl.endsWith(".html") || displayUrl.endsWith(".htm"))) {
        displayUrl = `file:///${displayUrl.replace(/^[/\\]+/, "").replace(/\\/g, "/")}`;
      } else if (!displayUrl && fullUrl.startsWith("data:")) {
        const safeFile = `${(fallbackTitle || "index.html").trim().replace(/\.html$/i, "")}.html`;
        displayUrl = `file:///${safeFile.replace(/^[/\\]+/, "").replace(/\\/g, "/")}`;
      }

      // If an existing preview tab for this HTML preview exists, update and focus it
      if (fullUrl.startsWith("data:") && fallbackTitle) {
        const existingTabEntry = Object.entries(webTabs).find(
          ([_, tab]) => tab.title === fallbackTitle && tab.url.startsWith("data:")
        );
        if (existingTabEntry) {
          const [existingId] = existingTabEntry;
          setWebTabs((prev) => ({
            ...prev,
            [existingId]: {
              ...prev[existingId],
              url: fullUrl,
              displayUrl,
              filePath: filePath || prev[existingId]?.filePath,
            },
          }));
          openTab(existingId);
          return;
        }
      }

      const uniqueSuffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const tabId = `web:${uniqueSuffix}`;

      setWebTabs((prev) => ({
        ...prev,
        [tabId]: {
          id: tabId,
          url: fullUrl,
          title: fallbackTitle || t("webViewer.title"),
          displayUrl,
          filePath,
        },
      }));

      if (options?.openInSplit) {
        setSplitTabId(tabId);
      } else {
        openTab(tabId);
      }
      return tabId;
    },
    [openTab, t, webTabs]
  );

  const handleWebTabUrlChange = useCallback((tabId: string, newUrl: string) => {
    setWebTabs((prev) => {
      if (!prev[tabId]) {
        return {
          ...prev,
          [tabId]: { id: tabId, url: newUrl, title: newUrl },
        };
      }
      const isNavigatingAwayFromPreview =
        prev[tabId].url.startsWith("data:") && !newUrl.startsWith("data:");
      return {
        ...prev,
        [tabId]: {
          ...prev[tabId],
          url: newUrl,
          displayUrl: isNavigatingAwayFromPreview ? undefined : prev[tabId].displayUrl,
          filePath: isNavigatingAwayFromPreview ? undefined : prev[tabId].filePath,
        },
      };
    });
  }, []);

  const handleWebTabTitleChange = useCallback((tabId: string, newTitle: string) => {
    if (!newTitle) return;
    setWebTabs((prev) => {
      const existing = prev[tabId];
      return {
        ...prev,
        [tabId]: {
          id: tabId,
          url: existing?.url || (tabId.startsWith("web:http") ? tabId.replace(/^web:/, "") : "https://www.google.com"),
          ...existing,
          title: newTitle,
        },
      };
    });
  }, []);

  const handleWebTabFaviconChange = useCallback((tabId: string, faviconUrl: string) => {
    if (!faviconUrl) return;
    setWebTabs((prev) => {
      const existing = prev[tabId];
      if (existing?.faviconUrl === faviconUrl) return prev;
      return {
        ...prev,
        [tabId]: {
          id: tabId,
          url: existing?.url || (tabId.startsWith("web:http") ? tabId.replace(/^web:/, "") : "https://www.google.com"),
          ...existing,
          title: existing?.title || "Web Viewer",
          faviconUrl,
        },
      };
    });
  }, []);

  const handleInsertLinkToActiveNote = useCallback(
    (url: string, title?: string, targetNoteId?: string) => {
      const cleanUrl = (url || "").trim();
      if (!cleanUrl) return;
      const cleanTitle = (title || "").trim();
      const linkMd = cleanTitle && cleanTitle !== cleanUrl ? `[${cleanTitle}](${cleanUrl})` : cleanUrl;

      // Smart resolution of target note:
      // 1. Explicit targetNoteId if selected from dropdown or passed
      // 2. If split pane is currently showing a note, that's the visible companion note!
      // 3. If main active tab is currently a note (and web viewer is in split pane)
      // 4. Last active note the user was working on
      // 5. Any currently open note in tabs
      const targetNote =
        (targetNoteId ? notes.find((n) => n.id === targetNoteId) : null) ??
        (splitTabId && !isSystemOrWebTab(splitTabId) ? notes.find((n) => n.id === splitTabId) : null) ??
        (activeTabId && !isSystemOrWebTab(activeTabId) ? notes.find((n) => n.id === activeTabId) : null) ??
        (lastActiveNoteId && !isSystemOrWebTab(lastActiveNoteId) ? notes.find((n) => n.id === lastActiveNoteId) : null) ??
        notes.find((n) => n.id === openTabIds.find((id) => !isSystemOrWebTab(id))) ??
        null;

      if (!targetNote) {
        toast({
          title: t("webViewer.insertToNote"),
          description: t("webViewer.noActiveNotes"),
          variant: "destructive",
        });
        return;
      }

      // 1. Dispatch custom event so any active mounted Editor instances insert directly into ProseMirror state
      let wasHandled = false;
      window.dispatchEvent(
        new CustomEvent("luno:insert-to-active-editor", {
          detail: {
            noteId: targetNote.id,
            text: linkMd,
            url: cleanUrl,
            title: cleanTitle,
            onHandled: () => {
              wasHandled = true;
            },
          },
        })
      );

      // 2. If no mounted editor handled it (e.g. note was in a background tab), update note in state and disk
      if (!wasHandled) {
        const existing = (targetNote.content || "").trimEnd();
        const updated = existing ? `${existing}\n\n${linkMd}` : linkMd;
        updateNote(targetNote.id, { content: updated });

        // Clear cached ProseMirror state so unmounted editor will re-parse updated markdown fresh
        noteEditorStateMap.delete(targetNote.id);

        // Persist to disk if running in Electron with workspace opened
        const electronAPI = window.electronAPI;
        if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && targetNote.fileName && isMarkdownNote(targetNote)) {
          void (async () => {
            try {
              const saved = await electronAPI.getSavedWorkspace();
              if (saved?.folderPath) {
                const fullPath = targetNote.folderPath
                  ? `${saved.folderPath}/${targetNote.folderPath}/${targetNote.fileName}`
                  : `${saved.folderPath}/${targetNote.fileName}`;
                await electronAPI.writeFileContent({ fullPath, content: updated });
              }
            } catch (err) {
              console.warn("Failed persisting inserted link to disk:", err);
            }
          })();
        }
      }

      const noteDisplayName = targetNote.fileName || targetNote.title || "Note";
      toast({
        title: t("webViewer.insertToNote"),
        description: `${t("webViewer.linkInserted")} (${noteDisplayName})`,
      });
    },
    [notes, splitTabId, activeTabId, lastActiveNoteId, openTabIds, updateNote, isTh, t]
  );

  const getActiveWorkspaceShareKey = useCallback(() => {
    return electronWorkspacePathRef.current || openedRootDirHandle?.name || openedFolderName || null;
  }, [openedRootDirHandle, openedFolderName]);

  const updateWorkspaceSharedState = useCallback(
    (updater: (prev: WorkspaceSharedState) => WorkspaceSharedState) => {
      const prev = workspaceSharedStateRef.current;
      const next = updater(prev);
      if (next === prev || areSharedStatesEqual(prev, next)) return;
      workspaceSharedStateRef.current = next;
      setWorkspaceSharedState(next);
      void saveWorkspaceSharedState(openedRootDirHandle, next, getActiveWorkspaceShareKey());
    },
    [openedRootDirHandle, getActiveWorkspaceShareKey]
  );

  const updateWorkspaceRecentFiles = useCallback(
    (updater: (prev: WorkspaceRecentFilesState) => WorkspaceRecentFilesState) => {
      const prev = workspaceRecentFilesRef.current;
      const next = updater(prev);
      if (next === prev || areRecentFilesStatesEqual(prev, next)) return;
      workspaceRecentFilesRef.current = next;
      setWorkspaceRecentFiles(next);
      void saveWorkspaceRecentFiles(openedRootDirHandleRef.current, next, getActiveWorkspaceShareKey());
    },
    [getActiveWorkspaceShareKey]
  );

  const recordOpenedNote = useCallback(
    (note: Note | null | undefined, openedAt?: number) => {
      if (!note || !openedFolderNameRef.current) return;
      if (!isWorkspaceVisibleNote(note)) return;
      const relPath = getNoteWorkspaceRelativePath(note);
      if (!relPath) return;
      updateWorkspaceRecentFiles((prev) => recordRecentFileOpen(prev, relPath, openedAt));
    },
    [updateWorkspaceRecentFiles]
  );

  const recordOpenedNoteById = useCallback(
    (noteId: string | null) => {
      if (!noteId || isSystemOrWebTab(noteId) || !openedFolderNameRef.current) return;
      const matched = notesRef.current.find((n) => n.id === noteId);
      if (matched && matched.fileName) {
        if (pendingRecentOpenRef.current?.id === noteId) {
          pendingRecentOpenRef.current = null;
        }
        recordOpenedNote(matched);
      } else {
        pendingRecentOpenRef.current = { id: noteId, openedAt: Date.now() };
      }
    },
    [recordOpenedNote]
  );
  recordOpenedNoteByIdRef.current = recordOpenedNoteById;

  useEffect(() => {
    const pending = pendingRecentOpenRef.current;
    if (!pending || !openedFolderNameRef.current) return;
    const matched = notes.find((n) => n.id === pending.id);
    if (!matched || !matched.fileName) return;
    pendingRecentOpenRef.current = null;
    recordOpenedNote(matched, pending.openedAt);
  }, [notes, recordOpenedNote]);

  // Sidebar Folder & File Share Dialog State
  type SidebarShareTarget =
    | { kind: "folder"; folderPath: string; displayName: string; driveId?: string }
    | { kind: "file"; note: Note; displayName: string; driveId?: string };

  const [sidebarShareTarget, setSidebarShareTarget] = useState<SidebarShareTarget | null>(null);
  const [sidebarShareSyncDialogOpen, setSidebarShareSyncDialogOpen] = useState(false);
  const [sidebarShareSuccessDialogOpen, setSidebarShareSuccessDialogOpen] = useState(false);
  const [sidebarShareLink, setSidebarShareLink] = useState("");
  const [isSidebarSharingLoading, setIsSidebarSharingLoading] = useState(false);
  const [isSidebarRevokingShare, setIsSidebarRevokingShare] = useState(false);
  const [sharingFolderPath, setSharingFolderPath] = useState<string | null>(null);
  const [sharingNoteId, setSharingNoteId] = useState<string | null>(null);
  const [copiedSidebarShareLink, setCopiedSidebarShareLink] = useState(false);
  const copiedSidebarShareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedSidebarShareTimerRef.current) {
        clearTimeout(copiedSidebarShareTimerRef.current);
        copiedSidebarShareTimerRef.current = null;
      }
    };
  }, []);

  const markSidebarShareLinkCopied = useCallback(() => {
    setCopiedSidebarShareLink(true);
    if (copiedSidebarShareTimerRef.current) {
      clearTimeout(copiedSidebarShareTimerRef.current);
    }
    copiedSidebarShareTimerRef.current = setTimeout(() => {
      setCopiedSidebarShareLink(false);
      copiedSidebarShareTimerRef.current = null;
    }, 3000);
  }, []);

  const handleCopySidebarShareLink = useCallback(
    async (
      link: string,
      { showToast = true, notifyFailure = false }: { showToast?: boolean; notifyFailure?: boolean } = {}
    ): Promise<boolean> => {
      if (!link) return false;
      const copied = await copyToClipboard(link);
      if (copied) {
        markSidebarShareLinkCopied();
        if (showToast) {
          toast({
            title: t("shareDialog.shareViaDrive"),
            description: t("shareDialog.copied"),
          });
        }
        return true;
      }
      if (notifyFailure) {
        toast({
          title: sidebarShareTarget?.kind === "folder" ? t("shareDialog.folderTitle") : t("shareDialog.title"),
          description: t("common.copyFailed"),
          variant: "destructive",
        });
      }
      return false;
    },
    [markSidebarShareLinkCopied, sidebarShareTarget?.kind, t]
  );

  const presentSidebarShareSuccess = useCallback(
    async (link: string, { closeSyncDialog = false }: { closeSyncDialog?: boolean } = {}) => {
      setSidebarShareLink(link);
      if (closeSyncDialog) {
        setSidebarShareSyncDialogOpen(false);
      }
      setSidebarShareSuccessDialogOpen(true);
      await handleCopySidebarShareLink(link, { showToast: true });
    },
    [handleCopySidebarShareLink]
  );

  const handleUpdateNote = useCallback(
    async (id: string, patch: Partial<Note>) => {
      if (isAttachmentPreviewTabId(id)) return;
      updateNote(id, patch);
      const currentNote = notesRef.current.find((n) => n.id === id);
      if (!currentNote) return;

      if ("isShared" in patch) {
        const relPath = getNoteSharedRelativePath(currentNote);
        if (relPath) {
          if (patch.isShared) {
            updateWorkspaceSharedState((prev) =>
              setSharedFileEntry(prev, relPath, {
                driveId: patch.driveFileId ?? currentNote.driveFileId,
                shareLink: patch.driveShareLink ?? currentNote.driveShareLink,
                sharedAt: Date.now(),
              })
            );
          } else {
            updateWorkspaceSharedState((prev) => removeSharedFilePath(prev, relPath));
          }
        }
      }

      // If icon, iconColor, tags, or isFavorite changed, persist to disk
      if ("icon" in patch || "iconColor" in patch || "tags" in patch || "isFavorite" in patch) {
        if ("isFavorite" in patch && patch.isFavorite !== undefined) {
          // Only non-markdown files (images, html, txt, binary, etc.) are stored in .luno/favorites.json
          if (!isMarkdownNote(currentNote) && currentNote.fileName) {
            const relPath = currentNote.folderPath ? `${currentNote.folderPath}/${currentNote.fileName}` : currentNote.fileName;
            if (patch.isFavorite) {
              workspaceFavoritesRef.current.add(relPath);
            } else {
              workspaceFavoritesRef.current.delete(relPath);
            }
            const allFavs = Array.from(workspaceFavoritesRef.current);
            void saveWorkspaceFavorites(openedRootDirHandle, allFavs);
          }
        }

        // Sync custom icon in settings.fileIcons (for non-markdown files, or when icon is removed)
        if (currentNote.fileName && ("icon" in patch || "iconColor" in patch)) {
          const relPath = currentNote.folderPath ? `${currentNote.folderPath}/${currentNote.fileName}` : currentNote.fileName;
          const nextIcon = "icon" in patch ? patch.icon : currentNote.icon;
          const nextColor = "iconColor" in patch ? patch.iconColor : currentNote.iconColor;
          if (nextIcon) {
            if (!isMarkdownNote(currentNote)) {
              setFileIcon(relPath, nextIcon, nextColor);
            }
          } else {
            removeFileIcon(relPath);
          }
        }

        // Only update file content and frontmatter if it is a Markdown note!
        // DO NOT overwrite image, binary, or ununlocked encrypted files!
        if (isMarkdownNote(currentNote) && currentNote.fileType !== "image" && currentNote.fileType !== "binary" && currentNote.fileName) {
          const activePin = currentNote.isLocked ? unlockedSessionPinsRef.current.get(id) : undefined;
          if (currentNote.isLocked && !activePin) {
            // Note is PIN-locked and not unlocked in session: store metadata in .luno/favorites.json & settings.fileIcons instead of mutating ciphertext
            const relPath = currentNote.folderPath ? `${currentNote.folderPath}/${currentNote.fileName}` : currentNote.fileName;
            if ("isFavorite" in patch && patch.isFavorite !== undefined) {
              if (patch.isFavorite) workspaceFavoritesRef.current.add(relPath);
              else workspaceFavoritesRef.current.delete(relPath);
              void saveWorkspaceFavorites(openedRootDirHandle, Array.from(workspaceFavoritesRef.current));
            }
            if ("icon" in patch || "iconColor" in patch) {
              const nextIcon = "icon" in patch ? patch.icon : currentNote.icon;
              const nextColor = "iconColor" in patch ? patch.iconColor : currentNote.iconColor;
              if (nextIcon) setFileIcon(relPath, nextIcon, nextColor);
              else removeFileIcon(relPath);
            }
          } else {
            const nextIcon = "icon" in patch ? patch.icon : currentNote.icon;
            const nextIconColor = "iconColor" in patch ? patch.iconColor : currentNote.iconColor;

            const applyFrontmatterMutations = (sourceContent: string): string => {
              let next = sourceContent;
              if ("icon" in patch || "iconColor" in patch) {
                next = updateFrontmatterIcon(next, nextIcon, nextIconColor);
              }
              if ("tags" in patch && patch.content === undefined) {
                const parsed = parseFrontmatterAndTags(next);
                const inlineSet = new Set(parsed.inlineTags.map((t) => t.toLowerCase()));
                const frontmatterOnlyTags = (patch.tags || []).filter((t) => !inlineSet.has(t.toLowerCase()));
                next = updateFrontmatterTags(next, frontmatterOnlyTags);
              }
              if ("isFavorite" in patch) {
                next = updateFrontmatterFavorite(next, patch.isFavorite);
              }
              return next;
            };

            const electronAPI = window.electronAPI;
            if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && electronAPI?.readFileContent) {
              try {
                const saved = await electronAPI.getSavedWorkspace();
                if (saved?.folderPath) {
                  const fullPath = currentNote.folderPath
                    ? `${saved.folderPath}/${currentNote.folderPath}/${currentNote.fileName}`
                    : `${saved.folderPath}/${currentNote.fileName}`;

                  let diskContent = "";
                  if (!currentNote.isLocked) {
                    try {
                      const readText = await electronAPI.readFileContent(fullPath);
                      if (typeof readText === "string" && !isEncryptedNote(readText)) diskContent = readText;
                    } catch { /* ignore */ }
                  }

                  if (!diskContent) {
                    diskContent = currentNote.content || "";
                  }

                  const basePlain = patch.content !== undefined ? patch.content : diskContent;
                  if (!isEncryptedNote(basePlain)) {
                    const newPlainContent = applyFrontmatterMutations(basePlain);
                    if (currentNote.isLocked && activePin) {
                      const reEncrypted = await encryptNoteContent(newPlainContent, activePin);
                      updateNote(id, { content: newPlainContent, encryptedContent: reEncrypted });
                      await electronAPI.writeFileContent({ fullPath, content: reEncrypted });
                    } else {
                      await electronAPI.writeFileContent({ fullPath, content: newPlainContent });
                    }
                  }
                }
              } catch (err) {
                console.warn("Failed to persist updated note metadata to disk:", err);
              }
            } else {
              try {
                const handle = await getStoredFileHandle(id);
                if (handle) {
                  let diskContent = "";
                  if (!currentNote.isLocked) {
                    try {
                      const file = await handle.getFile();
                      const text = await file.text();
                      if (!isEncryptedNote(text)) diskContent = text;
                    } catch { /* ignore */ }
                  }

                  if (!diskContent) {
                    diskContent = currentNote.content || "";
                  }

                  const basePlain = patch.content !== undefined ? patch.content : diskContent;
                  if (!isEncryptedNote(basePlain)) {
                    const newPlainContent = applyFrontmatterMutations(basePlain);
                    let payloadToWrite = newPlainContent;
                    if (currentNote.isLocked && activePin) {
                      payloadToWrite = await encryptNoteContent(newPlainContent, activePin);
                      updateNote(id, { content: newPlainContent, encryptedContent: payloadToWrite });
                    }
                    if (handle.createWritable) {
                      const writable = await handle.createWritable();
                      await writable.write(payloadToWrite);
                      await writable.close();
                    }
                  }
                }
              } catch (err) {
                console.warn("Failed saving note metadata to file handle:", err);
              }
            }
          }
        }
      }

      const DRIVE_META_ONLY_KEYS = new Set(["driveFileId", "driveSyncedAt", "isShared", "driveShareLink"]);
      const patchKeys = Object.keys(patch);
      const isDriveMetaOnlyPatch = patchKeys.length > 0 && patchKeys.every((k) => DRIVE_META_ONLY_KEYS.has(k));

      if (!isDriveMetaOnlyPatch && settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        const mergedNote: Note = { ...currentNote, ...patch };
        queueSync(mergedNote, (syncedNote) => {
          updateNote(syncedNote.id, {
            driveFileId: syncedNote.driveFileId,
            driveSyncedAt: syncedNote.driveSyncedAt,
          });
        });
      }
    },
    [updateNote, settings.storageMode, queueSync, updateWorkspaceSharedState]
  );

  const handleShareFolderFromSidebar = useCallback(
    async (folderPath: string) => {
      const displayName =
        folderPath === ROOT_SHARED_FOLDER_KEY
          ? openedFolderName || t("sidebar.workspace")
          : folderPath.split("/").filter(Boolean).pop() || folderPath;
      const existingShare = getFolderShareStatus(folderPath, workspaceSharedStateRef.current);
      const initialDriveId = existingShare.isDirect ? existingShare.driveId : undefined;

      setSidebarShareTarget({
        kind: "folder",
        folderPath,
        displayName,
        driveId: initialDriveId,
      });

      const isOnline = typeof navigator === "undefined" || navigator.onLine;
      if (!isOnline && existingShare.isDirect && existingShare.shareLink) {
        await presentSidebarShareSuccess(existingShare.shareLink);
        return;
      }

      if (isGoogleDriveConnected() && (settings.storageMode === "gdrive" || Boolean(initialDriveId))) {
        setIsSidebarSharingLoading(true);
        setSharingFolderPath(folderPath);
        try {
          const accessToken = await getValidAccessToken();
          if (accessToken) {
            let targetFolderId = initialDriveId || (await resolveDriveFolderId(folderPath, { createIfMissing: false }));
            const normFolder = normalizeSharedPath(folderPath);
            const notesInFolder = notesRef.current.filter((n) => {
              if (isSystemOrWebTab(n.id)) return false;
              if (folderPath === ROOT_SHARED_FOLDER_KEY) return true;
              const nf = normalizeSharedPath(n.folderPath);
              return nf === normFolder || nf.startsWith(`${normFolder}/`);
            });
            const hasUnsyncedNotes = notesInFolder.some((n) => !n.driveFileId);

            if (!targetFolderId || hasUnsyncedNotes) {
              await triggerSync(
                notesRef.current,
                (updated) => {
                  replaceNotes(updated);
                },
                openedFolderPathsRef.current,
                { pruneRemote: true }
              );
              targetFolderId = await resolveDriveFolderId(folderPath, { createIfMissing: true });
            }

            if (targetFolderId) {
              const link = await getDriveFolderShareLink(accessToken, targetFolderId);
              updateWorkspaceSharedState((prev) =>
                setSharedFolderEntry(prev, folderPath, {
                  driveId: targetFolderId!,
                  shareLink: link,
                  sharedAt: Date.now(),
                })
              );
              setSidebarShareTarget({
                kind: "folder",
                folderPath,
                displayName,
                driveId: targetFolderId,
              });
              await presentSidebarShareSuccess(link);
              return;
            }
          }
        } catch (err) {
          console.warn("Failed sharing folder via Google Drive:", err);
          toast({
            title: t("shareDialog.folderTitle"),
            description: t("shareDialog.error"),
            variant: "destructive",
          });
          return;
        } finally {
          setIsSidebarSharingLoading(false);
          setSharingFolderPath(null);
        }
      }

      setSidebarShareSyncDialogOpen(true);
    },
    [
      openedFolderName,
      presentSidebarShareSuccess,
      replaceNotes,
      resolveDriveFolderId,
      settings.storageMode,
      t,
      triggerSync,
      updateWorkspaceSharedState,
    ]
  );

  const handleShareFileFromSidebar = useCallback(
    async (note: Note) => {
      if (!note || (note.isLocked && !note.isDecrypted) || isEncryptedNote(note.content)) {
        return;
      }

      const displayName = getNoteDisplayName(note, settings.showFileExtensions === true, t("editor.untitled"));
      const existingShare = getNoteShareStatus(note, workspaceSharedStateRef.current);
      const initialDriveId = note.driveFileId || (existingShare.isDirect ? existingShare.driveId : undefined);

      setSidebarShareTarget({
        kind: "file",
        note,
        displayName,
        driveId: initialDriveId,
      });

      const isOnline = typeof navigator === "undefined" || navigator.onLine;
      if (!isOnline && existingShare.isDirect && existingShare.shareLink) {
        await presentSidebarShareSuccess(existingShare.shareLink);
        return;
      }

      if (isGoogleDriveConnected() && (initialDriveId || settings.storageMode === "gdrive")) {
        setIsSidebarSharingLoading(true);
        setSharingNoteId(note.id);
        try {
          const accessToken = await getValidAccessToken();
          if (accessToken) {
            let targetFileId = initialDriveId;
            const isBinaryNote =
              note.fileType === "image" ||
              note.fileType === "binary" ||
              note.fileType === "video" ||
              note.fileType === "audio" ||
              note.fileType === "other";

            if (!targetFileId && !isBinaryNote) {
              await new Promise<void>((resolve) => {
                syncEngine.queueNoteSync(
                  note,
                  (syncedNote) => {
                    targetFileId = syncedNote.driveFileId;
                    handleUpdateNote(syncedNote.id, {
                      driveFileId: syncedNote.driveFileId,
                      driveSyncedAt: syncedNote.driveSyncedAt,
                    });
                    resolve();
                  },
                  0
                );
              });
            }

            if (!targetFileId) {
              let syncedSnapshot: Note[] = notesRef.current;
              await triggerSync(
                notesRef.current,
                (updated) => {
                  syncedSnapshot = updated;
                  replaceNotes(updated);
                },
                openedFolderPathsRef.current,
                { pruneRemote: true }
              );
              const matched = syncedSnapshot.find((n) => n.id === note.id);
              targetFileId = matched?.driveFileId;
            }

            if (targetFileId) {
              const link = await getDriveFileShareLink(accessToken, targetFileId);
              handleUpdateNote(note.id, {
                driveFileId: targetFileId,
                isShared: true,
                driveShareLink: link,
              });
              setSidebarShareTarget({
                kind: "file",
                note: { ...note, driveFileId: targetFileId, isShared: true, driveShareLink: link },
                displayName,
                driveId: targetFileId,
              });
              await presentSidebarShareSuccess(link);
              return;
            }
          }
        } catch (err) {
          console.warn("Failed sharing file via Google Drive:", err);
          toast({
            title: t("shareDialog.title"),
            description: t("shareDialog.error"),
            variant: "destructive",
          });
          return;
        } finally {
          setIsSidebarSharingLoading(false);
          setSharingNoteId(null);
        }
      }

      setSidebarShareSyncDialogOpen(true);
    },
    [
      handleUpdateNote,
      presentSidebarShareSuccess,
      replaceNotes,
      settings.showFileExtensions,
      settings.storageMode,
      t,
      triggerSync,
    ]
  );

  const handleConfirmSidebarSyncAndShare = useCallback(async () => {
    const target = sidebarShareTarget;
    if (!target) return;

    setIsSidebarSharingLoading(true);
    if (target.kind === "folder") {
      setSharingFolderPath(target.folderPath);
    } else {
      setSharingNoteId(target.note.id);
    }

    try {
      if (!isGoogleDriveConnected()) {
        await requestGoogleDriveAuth();
      }
      if (!isGoogleDriveConnected()) {
        return;
      }

      updateSetting("storageMode", "gdrive");
      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        return;
      }

      if (target.kind === "folder") {
        await triggerSync(
          notesRef.current,
          (updated) => {
            replaceNotes(updated);
          },
          openedFolderPathsRef.current,
          { pruneRemote: true }
        );

        const driveFolderId = await resolveDriveFolderId(target.folderPath, { createIfMissing: true });
        if (!driveFolderId) {
          throw new Error("Could not resolve Google Drive folder ID");
        }

        const link = await getDriveFolderShareLink(accessToken, driveFolderId);
        updateWorkspaceSharedState((prev) =>
          setSharedFolderEntry(prev, target.folderPath, {
            driveId: driveFolderId,
            shareLink: link,
            sharedAt: Date.now(),
          })
        );
        setSidebarShareTarget({
          ...target,
          driveId: driveFolderId,
        });
        await presentSidebarShareSuccess(link, { closeSyncDialog: true });
      } else {
        let targetFileId = target.driveId || target.note.driveFileId;
        const isBinaryNote =
          target.note.fileType === "image" ||
          target.note.fileType === "binary" ||
          target.note.fileType === "video" ||
          target.note.fileType === "audio" ||
          target.note.fileType === "other";

        if (!targetFileId && !isBinaryNote) {
          await new Promise<void>((resolve) => {
            syncEngine.queueNoteSync(
              target.note,
              (syncedNote) => {
                targetFileId = syncedNote.driveFileId;
                handleUpdateNote(syncedNote.id, {
                  driveFileId: syncedNote.driveFileId,
                  driveSyncedAt: syncedNote.driveSyncedAt,
                });
                resolve();
              },
              0
            );
          });
          void triggerSync(
            notesRef.current,
            (updated) => {
              replaceNotes(updated);
            },
            openedFolderPathsRef.current,
            { pruneRemote: true }
          );
        }

        if (!targetFileId) {
          let syncedSnapshot: Note[] = notesRef.current;
          await triggerSync(
            notesRef.current,
            (updated) => {
              syncedSnapshot = updated;
              replaceNotes(updated);
            },
            openedFolderPathsRef.current,
            { pruneRemote: true }
          );
          const matched = syncedSnapshot.find((n) => n.id === target.note.id);
          targetFileId = matched?.driveFileId;
        }

        if (!targetFileId) {
          throw new Error("Could not resolve Google Drive file ID");
        }

        const link = await getDriveFileShareLink(accessToken, targetFileId);
        handleUpdateNote(target.note.id, {
          driveFileId: targetFileId,
          isShared: true,
          driveShareLink: link,
        });
        setSidebarShareTarget({
          ...target,
          note: { ...target.note, driveFileId: targetFileId, isShared: true, driveShareLink: link },
          driveId: targetFileId,
        });
        await presentSidebarShareSuccess(link, { closeSyncDialog: true });
      }
    } catch (err) {
      console.warn("Sidebar sync and share error:", err);
      toast({
        title: target.kind === "folder" ? t("shareDialog.folderTitle") : t("shareDialog.title"),
        description: t("shareDialog.error"),
        variant: "destructive",
      });
    } finally {
      setIsSidebarSharingLoading(false);
      setSharingFolderPath(null);
      setSharingNoteId(null);
    }
  }, [
    handleUpdateNote,
    presentSidebarShareSuccess,
    replaceNotes,
    resolveDriveFolderId,
    sidebarShareTarget,
    t,
    triggerSync,
    updateSetting,
    updateWorkspaceSharedState,
  ]);

  const handleRevokeSidebarShare = useCallback(async () => {
    const target = sidebarShareTarget;
    if (!target) return;

    setIsSidebarRevokingShare(true);
    try {
      const accessToken = await getValidAccessToken();
      if (!accessToken) {
        toast({
          title: target.kind === "folder" ? t("shareDialog.folderTitle") : t("shareDialog.title"),
          description: t("shareDialog.revokeError"),
          variant: "destructive",
        });
        return;
      }

      if (target.kind === "folder") {
        const folderStatus = getFolderShareStatus(target.folderPath, workspaceSharedStateRef.current);
        const targetFolderId =
          target.driveId ||
          (folderStatus.isDirect ? folderStatus.driveId : undefined) ||
          (await resolveDriveFolderId(target.folderPath, { createIfMissing: false }));

        if (!targetFolderId) {
          toast({
            title: t("shareDialog.folderTitle"),
            description: t("shareDialog.revokeError"),
            variant: "destructive",
          });
          return;
        }

        const success = await revokeDriveFolderShare(accessToken, targetFolderId);
        if (success) {
          setSidebarShareLink("");
          setSidebarShareSuccessDialogOpen(false);
          updateWorkspaceSharedState((prev) =>
            removeSharedFolderPath(prev, target.folderPath, { cascadeChildren: false })
          );
          toast({
            title: t("shareDialog.revokeSuccessTitle"),
            description: t("shareDialog.folderRevokeSuccessDesc"),
          });
        } else {
          toast({
            title: t("shareDialog.folderTitle"),
            description: t("shareDialog.revokeError"),
            variant: "destructive",
          });
        }
      } else {
        const targetFileId = target.driveId || target.note.driveFileId;
        if (!targetFileId) {
          toast({
            title: t("shareDialog.title"),
            description: t("shareDialog.revokeError"),
            variant: "destructive",
          });
          return;
        }

        const success = await revokeDriveFileShare(accessToken, targetFileId);
        if (success) {
          setSidebarShareLink("");
          setSidebarShareSuccessDialogOpen(false);
          handleUpdateNote(target.note.id, { isShared: false, driveShareLink: undefined });
          toast({
            title: t("shareDialog.revokeSuccessTitle"),
            description: t("shareDialog.revokeSuccessDesc"),
          });
        } else {
          toast({
            title: t("shareDialog.title"),
            description: t("shareDialog.revokeError"),
            variant: "destructive",
          });
        }
      }
    } catch (err) {
      console.warn("Revoke sidebar share error:", err);
      toast({
        title: target.kind === "folder" ? t("shareDialog.folderTitle") : t("shareDialog.title"),
        description: t("shareDialog.revokeError"),
        variant: "destructive",
      });
    } finally {
      setIsSidebarRevokingShare(false);
    }
  }, [handleUpdateNote, resolveDriveFolderId, sidebarShareTarget, t, updateWorkspaceSharedState]);

  useEffect(() => {
    document.documentElement.setAttribute("data-app-font", settings.fontFamily);
    document.documentElement.setAttribute("data-editor-font", settings.editorFontFamily || settings.fontFamily);
  }, [settings.fontFamily, settings.editorFontFamily]);

  useEffect(() => {
    document.documentElement.setAttribute("data-app-theme", settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (isMobile) {
      setSidebarOpen(activeTabNote === null);
    }
  }, [activeTabNote, isMobile]);

  useEffect(() => {
    if (activeTabNote) {
      const rawName = activeTabNote.fileName || activeTabNote.title || "";
      const baseName = extractBaseTitleFromFileName(rawName) || rawName || "Untitled";
      document.title = baseName;
    } else {
      document.title = "Luno Note";
    }
  }, [activeTabNote?.fileName, activeTabNote?.title, activeTabNote?.id]);

  // 6-Digit PIN Note Locking State & Handlers
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<PinLockModalMode>("set");
  const [pinModalTargetNote, setPinModalTargetNote] = useState<Note | null>(null);
  const unlockedSessionPinsRef = useRef<Map<string, string>>(new Map());

  const handleOpenPinModal = useCallback((note: Note, mode: PinLockModalMode) => {
    setPinModalTargetNote(note);
    setPinModalMode(mode);
    setPinModalOpen(true);
  }, []);

  const handleConfirmSetPin = useCallback(async (noteId: string, pin: string) => {
    const flushDetail: { noteId: string; skipDiskSave: boolean; flushedContent?: string } = {
      noteId,
      skipDiskSave: true,
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: flushDetail }));
    }
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return;

    const plainContent = flushDetail.flushedContent ?? target.content ?? "";

    // Encrypt current content
    const encrypted = await encryptNoteContent(plainContent, pin);
    unlockedSessionPinsRef.current.delete(noteId);

    // Clear version history so unencrypted versions aren't leaked!
    clearNoteVersionHistory(noteId);

    // Update in state - set isLocked true and isDecrypted false so it locks immediately!
    updateNote(noteId, {
      content: encrypted,
      encryptedContent: encrypted,
      isLocked: true,
      isDecrypted: false,
    });

    clearNoteEditorHistory(noteId);
    clearNoteEditorState(noteId);

    // Persist encrypted content to disk immediately
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && target.fileName) {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = target.folderPath
          ? `${saved.folderPath}/${target.folderPath}/${target.fileName}`
          : `${saved.folderPath}/${target.fileName}`;
        await electronAPI.writeFileContent({ fullPath, content: encrypted });
      }
    } else {
      const handle = await getStoredFileHandle(noteId);
      if (handle?.createWritable) {
        try {
          const writable = await handle.createWritable();
          await writable.write(encrypted);
          await writable.close();
        } catch (err) {
          console.error("Failed saving encrypted note to handle:", err);
        }
      }
    }

    toast({
      title: t("pinLock.lockSuccess"),
      description: target.fileName || target.title || (t("workspace.noteLockedWithPin")),
    });
  }, [t, updateNote]);

  const handleConfirmRemovePin = useCallback(async (noteId: string, pin: string) => {
    const flushDetail: { noteId: string; skipDiskSave: boolean; flushedContent?: string } = {
      noteId,
      skipDiskSave: true,
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: flushDetail }));
    }
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return;

    let decryptedText = flushDetail.flushedContent ?? target.content;
    if (isEncryptedNote(target.content)) {
      decryptedText = await decryptNoteContent(target.content, pin);
    } else if (target.encryptedContent && isEncryptedNote(target.encryptedContent)) {
      // Verify PIN against ciphertext; preserve any unsaved edits from the unlocked session
      const verifiedCipherPlain = await decryptNoteContent(target.encryptedContent, pin);
      decryptedText = target.isDecrypted ? (flushDetail.flushedContent ?? target.content) : verifiedCipherPlain;
    }

    unlockedSessionPinsRef.current.delete(noteId);
    clearPinLockout(noteId);

    clearNoteEditorHistory(noteId);
    clearNoteEditorState(noteId);

    // Update in state
    updateNote(noteId, {
      content: decryptedText,
      encryptedContent: undefined,
      isLocked: false,
      isDecrypted: true,
    });

    // Persist decrypted content to disk
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && target.fileName) {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = target.folderPath
          ? `${saved.folderPath}/${target.folderPath}/${target.fileName}`
          : `${saved.folderPath}/${target.fileName}`;
        await electronAPI.writeFileContent({ fullPath, content: decryptedText });
      }
    } else {
      const handle = await getStoredFileHandle(noteId);
      if (handle?.createWritable) {
        try {
          const writable = await handle.createWritable();
          await writable.write(decryptedText);
          await writable.close();
        } catch (err) {
          console.error("Failed saving decrypted note to handle:", err);
        }
      }
    }

    toast({
      title: t("pinLock.removeLockSuccess"),
      description: target.fileName || target.title || (t("workspace.pinProtectionRemovedFromNote")),
    });
  }, [t, updateNote]);

  const handleConfirmChangePin = useCallback(async (noteId: string, currentPin: string, newPin: string) => {
    const flushDetail: { noteId: string; skipDiskSave: boolean; flushedContent?: string } = {
      noteId,
      skipDiskSave: true,
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: flushDetail }));
    }
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return;

    let plainText = flushDetail.flushedContent ?? target.content;
    if (isEncryptedNote(target.content)) {
      plainText = await decryptNoteContent(target.content, currentPin);
    } else if (target.encryptedContent && isEncryptedNote(target.encryptedContent)) {
      const verifiedCipherPlain = await decryptNoteContent(target.encryptedContent, currentPin);
      plainText = target.isDecrypted ? (flushDetail.flushedContent ?? target.content) : verifiedCipherPlain;
    } else {
      const oldEncrypted = await encryptNoteContent(plainText, currentPin);
      await decryptNoteContent(oldEncrypted, currentPin);
    }

    const newEncrypted = await encryptNoteContent(plainText, newPin);
    unlockedSessionPinsRef.current.delete(noteId);
    clearPinLockout(noteId);

    clearNoteVersionHistory(noteId);

    updateNote(noteId, {
      content: newEncrypted,
      encryptedContent: newEncrypted,
      isLocked: true,
      isDecrypted: false,
    });

    clearNoteEditorHistory(noteId);
    clearNoteEditorState(noteId);

    // Write to disk
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && target.fileName) {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        const fullPath = target.folderPath
          ? `${saved.folderPath}/${target.folderPath}/${target.fileName}`
          : `${saved.folderPath}/${target.fileName}`;
        await electronAPI.writeFileContent({ fullPath, content: newEncrypted });
      }
    } else {
      const handle = await getStoredFileHandle(noteId);
      if (handle?.createWritable) {
        try {
          const writable = await handle.createWritable();
          await writable.write(newEncrypted);
          await writable.close();
        } catch (err) {
          console.error("Failed saving new encrypted note to handle:", err);
        }
      }
    }

    toast({
      title: t("pinLock.changePinSuccess"),
      description: target.fileName || target.title || (t("workspace.pinUpdatedSuccessfully")),
    });
  }, [t, updateNote]);

  const handleUnlockNote = useCallback(async (noteId: string, pin: string): Promise<boolean> => {
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return false;

    const remaining = getRemainingLockoutSeconds(noteId);
    if (remaining > 0) {
      return false;
    }

    try {
      let plainText = target.content;
      const cipherText = isEncryptedNote(target.content) ? target.content : (target.encryptedContent || "");
      if (isEncryptedNote(target.content)) {
        plainText = await decryptNoteContent(target.content, pin);
      } else if (target.encryptedContent && isEncryptedNote(target.encryptedContent)) {
        plainText = await decryptNoteContent(target.encryptedContent, pin);
      }
      unlockedSessionPinsRef.current.set(noteId, pin);
      clearPinLockout(noteId);

      // Clear any tainted in-memory editor history so note is cleanly parsed from decrypted text
      clearNoteEditorHistory(noteId);

      updateNote(noteId, {
        content: plainText,
        encryptedContent: cipherText,
        isLocked: true,
        isDecrypted: true,
      });
      return true;
    } catch {
      return false;
    }
  }, [updateNote]);

  const handleRelockNote = useCallback(async (noteId: string) => {
    const flushDetail: { noteId: string; skipDiskSave: boolean; flushedContent?: string } = {
      noteId,
      skipDiskSave: true,
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: flushDetail }));
    }
    const target = notesRef.current.find((n) => n.id === noteId);
    const pin = unlockedSessionPinsRef.current.get(noteId);
    unlockedSessionPinsRef.current.delete(noteId);

    if (target) {
      const latestPlain = flushDetail.flushedContent ?? target.content;
      let encrypted = latestPlain;
      if (pin && !isEncryptedNote(latestPlain)) {
        try {
          encrypted = await encryptNoteContent(latestPlain, pin);
        } catch { /* ignore */ }
      } else if (target.encryptedContent && isEncryptedNote(target.encryptedContent)) {
        encrypted = target.encryptedContent;
      }
      updateNote(noteId, {
        content: encrypted,
        encryptedContent: encrypted,
        isLocked: true,
        isDecrypted: false,
      });
      clearNoteEditorHistory(noteId);

      // Write encrypted content directly to disk immediately upon relocking!
      const electronAPI = window.electronAPI;
      if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && target.fileName) {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            const fullPath = target.folderPath
              ? `${saved.folderPath}/${target.folderPath}/${target.fileName}`
              : `${saved.folderPath}/${target.fileName}`;
            await electronAPI.writeFileContent({ fullPath, content: encrypted });
          }
        } catch (err) {
          console.error("Failed saving encrypted note to disk on relock:", err);
        }
      } else {
        const handle = await getStoredFileHandle(noteId);
        if (handle?.createWritable) {
          try {
            const writable = await handle.createWritable();
            await writable.write(encrypted);
            await writable.close();
          } catch (err) {
            console.error("Failed saving encrypted note to handle on relock:", err);
          }
        }
      }
    }

    clearNoteEditorHistory(noteId);
    clearNoteEditorState(noteId);

    toast({
      title: t("pinLock.noteRelocked"),
      description: target?.fileName || target?.title || (t("workspace.noteRelocked")),
    });
  }, [t, updateNote]);

  const handleGetActivePin = useCallback((noteId: string) => {
    return unlockedSessionPinsRef.current.get(noteId);
  }, []);

  const normalizeNewFileOptions = (options?: { fileName?: string; contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas" }) => {
    const raw = (options?.fileName ?? "").trim();
    const safe = raw.replace(/[\\/:*?"<>|]/g, "_");

    const defaultExt = settings.defaultExtension || "md";
    const defaultFormat = (defaultExt as string) === "canvas" ? ("canvas" as const) : (defaultExt as string) === "html" ? ("html" as const) : (defaultExt as string) === "css" ? ("css" as const) : ((defaultExt as string) === "js" || (defaultExt as string) === "javascript") ? ("javascript" as const) : defaultExt === "txt" ? ("plain" as const) : ("markdown" as const);

    if (!safe) {
      const dateStr = formatDateForFileName(new Date(), settings.dateFormat);
      let baseName = "Untitled";
      if (settings.newFilePattern === "date") {
        baseName = `Note_${dateStr}`;
      } else if (settings.newFilePattern === "daily") {
        baseName = `Daily-${dateStr}`;
      }
      const desiredExt = options?.contentFormat === "canvas" ? "canvas" : (options?.contentFormat === "javascript" || options?.contentFormat === "js") ? "js" : options?.contentFormat === "html" ? "html" : options?.contentFormat === "css" ? "css" : options?.contentFormat === "plain" ? "txt" : options?.contentFormat === "markdown" ? "md" : defaultExt;
      const desiredFmt = options?.contentFormat === "canvas" ? ("canvas" as const) : (options?.contentFormat === "javascript" || options?.contentFormat === "js") ? ("javascript" as const) : options?.contentFormat === "html" ? ("html" as const) : options?.contentFormat === "css" ? ("css" as const) : options?.contentFormat === "plain" ? ("plain" as const) : options?.contentFormat === "markdown" ? ("markdown" as const) : defaultFormat;
      return { fileName: `${baseName}.${desiredExt}`, contentFormat: desiredFmt };
    }

    const dotIndex = safe.lastIndexOf(".");
    const base = dotIndex > 0 ? safe.slice(0, dotIndex) : safe;
    const extFromName = dotIndex > 0 ? safe.slice(dotIndex + 1).toLowerCase() : "";
    const desiredFormat = options?.contentFormat ?? defaultFormat;

    if (extFromName === "canvas") {
      return { fileName: `${base}.canvas`, contentFormat: "canvas" as const };
    }
    if (extFromName === "md" || extFromName === "markdown") {
      return { fileName: `${base}.md`, contentFormat: "markdown" as const };
    }
    if (extFromName === "txt") {
      return { fileName: `${base}.txt`, contentFormat: "plain" as const };
    }
    if (extFromName === "html" || extFromName === "htm") {
      return { fileName: `${base}.${extFromName}`, contentFormat: "html" as const };
    }
    if (extFromName === "css") {
      return { fileName: `${base}.css`, contentFormat: "css" as const };
    }
    if (extFromName === "js" || extFromName === "javascript" || extFromName === "mjs" || extFromName === "cjs") {
      return { fileName: `${base}.${extFromName === "javascript" ? "js" : extFromName}`, contentFormat: "javascript" as const };
    }

    if (desiredFormat === "canvas") {
      return { fileName: `${base}.canvas`, contentFormat: "canvas" as const };
    }

    if (desiredFormat === "markdown") {
      return { fileName: `${base}.md`, contentFormat: "markdown" as const };
    }
    if (desiredFormat === "html") {
      return { fileName: `${base}.html`, contentFormat: "html" as const };
    }
    if (desiredFormat === "css") {
      return { fileName: `${base}.css`, contentFormat: "css" as const };
    }
    if (desiredFormat === "javascript" || desiredFormat === "js") {
      return { fileName: `${base}.js`, contentFormat: "javascript" as const };
    }
    return { fileName: `${base}.${defaultExt}`, contentFormat: defaultFormat };
  };

  const resolveUniqueFileName = async (targetDir: FileSystemDirectoryHandle, desiredFileName: string) => {
    const dotIndex = desiredFileName.lastIndexOf(".");
    const rawBase = dotIndex > 0 ? desiredFileName.slice(0, dotIndex) : desiredFileName;
    const ext = dotIndex > 0 ? desiredFileName.slice(dotIndex) : ".txt";
    const rootBase = rawBase.replace(/-copy(-\d+)?$/, "");

    try {
      await targetDir.getFileHandle(desiredFileName, { create: false });
    } catch {
      return desiredFileName;
    }

    const firstCopy = `${rootBase}-copy${ext}`;
    try {
      await targetDir.getFileHandle(firstCopy, { create: false });
    } catch {
      return firstCopy;
    }

    let index = 2;
    while (true) {
      const candidate = `${rootBase}-copy-${index}${ext}`;
      try {
        await targetDir.getFileHandle(candidate, { create: false });
        index += 1;
      } catch (error) {
        if ((error as DOMException)?.name !== "NotFoundError") throw error;
        return candidate;
      }
    }
  };

  const resolveUniqueFolderName = async (targetDir: FileSystemDirectoryHandle, desiredFolderName: string) => {
    const rootBase = desiredFolderName.replace(/-copy(-\d+)?$/, "");
    try {
      await targetDir.getDirectoryHandle(desiredFolderName, { create: false });
    } catch {
      return desiredFolderName;
    }

    const firstCopy = `${rootBase}-copy`;
    try {
      await targetDir.getDirectoryHandle(firstCopy, { create: false });
    } catch {
      return firstCopy;
    }

    let index = 2;
    while (true) {
      const candidate = `${rootBase}-copy-${index}`;
      try {
        await targetDir.getDirectoryHandle(candidate, { create: false });
        index += 1;
      } catch (error) {
        if ((error as DOMException)?.name !== "NotFoundError") throw error;
        return candidate;
      }
    }
  };

  const getUniqueFileNameInNotes = (targetFolderPath: string, desiredFileName: string, currentNotes: Note[]): string => {
    const existingNames = new Set(
      currentNotes
        .filter((n) => (n.folderPath || "") === targetFolderPath && n.fileName)
        .map((n) => n.fileName!.toLowerCase())
    );

    if (!existingNames.has(desiredFileName.toLowerCase())) {
      return desiredFileName;
    }

    const dotIndex = desiredFileName.lastIndexOf(".");
    const base = dotIndex > 0 ? desiredFileName.slice(0, dotIndex) : desiredFileName;
    const ext = dotIndex > 0 ? desiredFileName.slice(dotIndex) : "";

    let index = 1;
    while (true) {
      const candidate = `${base}-${index}${ext}`;
      if (!existingNames.has(candidate.toLowerCase())) {
        return candidate;
      }
      index += 1;
    }
  };

  const getUniqueFolderNameInPaths = (targetFolderPath: string, desiredFolderName: string, folderPaths: string[]): string => {
    const existingPaths = new Set(folderPaths.map((p) => p.toLowerCase()));
    let candidate = desiredFolderName;
    let index = 1;

    while (true) {
      const fullRelPath = targetFolderPath ? `${targetFolderPath}/${candidate}` : candidate;
      if (!existingPaths.has(fullRelPath.toLowerCase())) {
        return candidate;
      }
      candidate = `${desiredFolderName}-${index}`;
      index += 1;
    }
  };

  const getDirectoryHandleByPath = async (folderPath: string) => {
    if (!openedRootDirHandle) return null;
    let dir = openedRootDirHandle;
    const segments = folderPath.split("/").filter(Boolean);
    for (const segment of segments) {
      dir = await dir.getDirectoryHandle(segment);
    }
    return dir;
  };

  const copyFileHandleToDirectory = async (sourceFileHandle: FileSystemFileHandle, targetDir: FileSystemDirectoryHandle, targetName: string) => {
    const file = await sourceFileHandle.getFile();
    const writableTarget = await targetDir.getFileHandle(targetName, { create: true });
    const writable = await (writableTarget as unknown as { createWritable: () => Promise<WritableStreamDefaultWriter | { write: (data: unknown) => Promise<void>; close: () => Promise<void> }> }).createWritable();
    await writable.write(file);
    await writable.close();
    return writableTarget;
  };

  const copyDirectoryRecursive = async (sourceDirHandle: FileSystemDirectoryHandle, targetParentDir: FileSystemDirectoryHandle, desiredFolderName: string) => {
    const finalFolderName = await resolveUniqueFolderName(targetParentDir, desiredFolderName);
    const newDir = await targetParentDir.getDirectoryHandle(finalFolderName, { create: true });

    for await (const [entryName, entryHandle] of (sourceDirHandle as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
      if (entryHandle.kind === "directory") {
        await copyDirectoryRecursive(entryHandle as FileSystemDirectoryHandle, newDir, entryName);
      } else if (entryHandle.kind === "file") {
        await copyFileHandleToDirectory(entryHandle as FileSystemFileHandle, newDir, entryName);
      }
    }

    return finalFolderName;
  };

  const getRelativePath = (folderPath: string, fileName: string) =>
    (folderPath ? `${folderPath}/${fileName}` : fileName).replace(/\\/g, "/");

  const getMimeType = (fileName: string): string => {
    const ext = (fileName || "").toLowerCase();
    if (ext.endsWith(".png")) return "image/png";
    if (ext.endsWith(".jpg") || ext.endsWith(".jpeg")) return "image/jpeg";
    if (ext.endsWith(".gif")) return "image/gif";
    if (ext.endsWith(".webp")) return "image/webp";
    if (ext.endsWith(".svg")) return "image/svg+xml";
    if (ext.endsWith(".bmp")) return "image/bmp";
    if (ext.endsWith(".ico")) return "image/x-icon";
    if (ext.endsWith(".avif")) return "image/avif";
    if (ext.endsWith(".pdf")) return "application/pdf";
    if (ext.endsWith(".zip")) return "application/zip";
    if (ext.endsWith(".mp3")) return "audio/mpeg";
    if (ext.endsWith(".mp4")) return "video/mp4";
    if (ext.endsWith(".wav")) return "audio/wav";
    if (ext.endsWith(".ogg")) return "audio/ogg";
    if (ext.endsWith(".m4a")) return "audio/mp4";
    return "application/octet-stream";
  };

  const mapTreeEntryToItem = (e: any, existing?: Note, overrideId?: string, overrideDriveFileId?: string) => {
    const isDiskEncrypted = isEncryptedNote(e.content);
    const hasMemoryCipher = Boolean(existing?.encryptedContent && isEncryptedNote(existing.encryptedContent));
    const isLocked = isDiskEncrypted || hasMemoryCipher;
    const isCurrentlyDecrypted = Boolean(
      existing &&
      isLocked &&
      (unlockedSessionPinsRef.current.has(existing.id) || (existing.isDecrypted && !isEncryptedNote(existing.content)))
    );
    const isDecrypted = isLocked ? isCurrentlyDecrypted : false;
    const relPath = getRelativePath(e.folderPath || "", e.fileName || "");
    const isFavorite = existing?.isFavorite !== undefined
      ? existing.isFavorite
      : (workspaceFavoritesRef.current.has(relPath) ? true : undefined);
    const directShareEntry = getNoteShareStatus(
      {
        folderPath: e.folderPath,
        fileName: e.fileName,
        driveFileId: overrideDriveFileId ?? existing?.driveFileId,
        isShared: existing?.isShared,
        driveShareLink: existing?.driveShareLink,
      },
      workspaceSharedStateRef.current
    );
    const isShared = directShareEntry.isDirect ? true : undefined;
    const driveShareLink = directShareEntry.isDirect
      ? (directShareEntry.shareLink ?? existing?.driveShareLink)
      : undefined;

    const isMd = isMarkdownFileName(e.fileName, e.contentFormat, e.fileType);
    let parsedTags: string[] = [];
    let fmIcon: string | undefined = undefined;
    let fmIconColor: string | undefined = undefined;

    if (isMd && typeof e.content === "string" && e.content && !isDiskEncrypted && !isTiptapJson(e.content)) {
      try {
        const parsedFm = parseFrontmatterAndTags(e.content);
        parsedTags = parsedFm.allTags || [];
        if (typeof parsedFm.frontmatterData?.icon === "string") {
          fmIcon = parsedFm.frontmatterData.icon;
        }
        const colorVal = parsedFm.frontmatterData?.iconColor || parsedFm.frontmatterData?.icon_color;
        if (typeof colorVal === "string") {
          fmIconColor = colorVal;
        }
      } catch { /* ignore */ }
    }
    const mergedTags = isMd
      ? (typeof e.content === "string" && !isDiskEncrypted && !isTiptapJson(e.content)
          ? parsedTags
          : (existing?.tags || []))
      : [];

    const customFileIcon = settings?.fileIcons?.[relPath];
    const resolvedIcon = fmIcon || existing?.icon || customFileIcon?.icon;
    const resolvedIconColor = fmIconColor || existing?.iconColor || customFileIcon?.color;

    const currentActiveTabId = activeTabIdRef.current;
    const currentSplitTabId = splitTabIdRef.current;
    const isEditingThisNote = Boolean(
      existing?.id &&
      ((currentActiveTabId && existing.id === currentActiveTabId) || (currentSplitTabId && existing.id === currentSplitTabId)) &&
      typeof existing.content === "string" &&
      !isDiskEncrypted
    );

    const content = (isCurrentlyDecrypted && isDiskEncrypted && existing?.content && !isEncryptedNote(existing.content))
      ? existing.content
      : (isEditingThisNote && existing?.content !== undefined)
        ? existing.content
        : e.content;
    const encryptedContent = isDiskEncrypted
      ? e.content
      : (hasMemoryCipher ? existing?.encryptedContent : undefined);

    return {
      id: overrideId ?? existing?.id ?? crypto.randomUUID(),
      title: existing?.title || (e.fileName ? e.fileName.replace(/\.md$/i, "") : "Untitled"),
      content,
      encryptedContent,
      fileName: e.fileName,
      contentFormat: e.contentFormat,
      isLinkedFile: true as const,
      folderPath: e.folderPath,
      fileType: e.fileType,
      isLocked,
      isDecrypted,
      isFavorite,
      icon: resolvedIcon,
      iconColor: resolvedIconColor,
      tags: mergedTags,
      createdAt: e.createdAt || existing?.createdAt || Date.now(),
      updatedAt: e.updatedAt || existing?.updatedAt || Date.now(),
      driveFileId: overrideDriveFileId ?? existing?.driveFileId,
      driveSyncedAt: existing?.driveSyncedAt,
      isShared,
      driveShareLink,
      fileSize: (e as any).fileSize || (existing as any)?.fileSize,
      fullPath: e.fullPath || (existing as any)?.fullPath,
    } as any;
  };
  const mapTreeEntryToItemRef = useRef(mapTreeEntryToItem);
  mapTreeEntryToItemRef.current = mapTreeEntryToItem;

  const scanFolderEntries = useCallback(async (dirHandle: FileSystemDirectoryHandle) => {
    const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp", ".ico", ".tiff", ".avif"]);
    const TEXT_EXTS = new Set([
      ".txt", ".md", ".markdown",
      ".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs",
      ".py", ".rb", ".go", ".rs", ".java", ".c", ".cpp", ".h", ".hpp", ".cs", ".php", ".swift", ".kt",
      ".html", ".htm", ".css", ".scss", ".less",
      ".json", ".canvas", ".yaml", ".yml", ".toml", ".xml", ".csv", ".ini", ".cfg", ".conf", ".env",
      ".sh", ".bash", ".zsh", ".fish",
      ".sql", ".r", ".scala", ".lua", ".vim",
    ]);

    const entries: Array<{
      fileName: string;
      contentFormat: "plain" | "markdown" | "html" | "css" | "javascript" | "canvas";
      fileType?: "image" | "binary";
      handle: FileSystemFileHandle;
      folderPath: string;
      relativePath: string;
    }> = [];
    const folderPaths = new Set<string>();

    const MAX_FILES = 50000;
    const MAX_DEPTH = 32;
    const IGNORED_FOLDERS = new Set([
      "attachments",
      "Attachments",
      "attachment",
      "Attachment",
      ".luno",
      "node_modules",
      ".git",
      ".next",
      "dist",
      "build",
      ".output",
      ".cache",
      "vendor",
      "target",
      ".vscode",
      ".idea",
      "coverage",
      ".turbo",
      ".svelte-kit",
      ".nuxt",
      "__pycache__",
      "venv",
      ".venv",
      "bin",
      "obj",
    ]);

    const queue: Array<{ handle: FileSystemDirectoryHandle; path: string; depth: number }> = [
      { handle: dirHandle, path: "", depth: 0 },
    ];
    let queueIdx = 0;

    while (queueIdx < queue.length && entries.length < MAX_FILES) {
      const { handle, path, depth } = queue[queueIdx++];
      if (depth > MAX_DEPTH) continue;
      try {
        const iterator =
          typeof (handle as any).entries === "function"
            ? (handle as any).entries()
            : (handle as unknown as AsyncIterable<[string, FileSystemHandle]>);

        for await (const [name, childHandle] of iterator) {
          if (entries.length >= MAX_FILES) break;
          const lname = name.toLowerCase();

          if (childHandle.kind === "directory") {
            if (IGNORED_FOLDERS.has(lname) || lname.startsWith(".")) continue;
            const subPath = path ? `${path}/${name}` : name;
            folderPaths.add(subPath);
            if (depth + 1 <= MAX_DEPTH) {
              queue.push({ handle: childHandle as FileSystemDirectoryHandle, path: subPath, depth: depth + 1 });
            }
          } else if (childHandle.kind === "file") {
            if (lname.endsWith(".crswap") || lname.includes(".crswap") || lname.endsWith(".tmp") || lname.endsWith(".swp")) {
              try {
                await handle.removeEntry(name);
              } catch {
                /* ignore swap cleanup errors */
              }
              continue;
            }
            if (lname.startsWith(".")) continue;

            const dotIdx = lname.lastIndexOf(".");
            const ext = dotIdx >= 0 ? lname.slice(dotIdx) : "";

            let fileType: "image" | "binary" | undefined;
            let contentFormat: "plain" | "markdown" | "html" | "css" | "javascript" | "canvas" = "plain";

            if (IMAGE_EXTS.has(ext)) {
              fileType = "image";
            } else if (TEXT_EXTS.has(ext)) {
              contentFormat = ext === ".md" || ext === ".markdown" ? "markdown" : ext === ".canvas" ? "canvas" : ext === ".html" || ext === ".htm" ? "html" : ext === ".css" ? "css" : (ext === ".js" || ext === ".mjs" || ext === ".cjs") ? "javascript" : "plain";
            } else {
              fileType = "binary";
            }

            entries.push({
              fileName: name,
              contentFormat,
              fileType,
              handle: childHandle as FileSystemFileHandle,
              folderPath: path,
              relativePath: getRelativePath(path, name),
            });
          }
        }
      } catch (err) {
        console.warn("Failed reading directory", path, err);
      }
    }

    entries.sort((a, b) => {
      const pathCompare = a.folderPath.localeCompare(b.folderPath);
      if (pathCompare !== 0) return pathCompare;
      return a.fileName.localeCompare(b.fileName);
    });

    return { entries, folderPaths: Array.from(folderPaths).sort((a, b) => a.localeCompare(b)) };
  }, []);

  const syncFolderFromDisk = useCallback(
    async (dirHandle: FileSystemDirectoryHandle, selectRelativePath?: string | Set<string>, isNewWorkspace?: boolean) => {
      const { entries: scannedEntries, folderPaths: scannedFolderPaths } = await scanFolderEntries(dirHandle);
      setOpenedFolderPaths(Array.from(scannedFolderPaths));

      const filteredEntries = scannedEntries;
      const currentNotes = notesRef.current;
      const currentActiveNote = activeTabId ? currentNotes.find((n) => n.id === activeTabId) : null;
      const activeRelativePath = currentActiveNote?.fileName
        ? getRelativePath(currentActiveNote.folderPath || "", currentActiveNote.fileName)
        : "";

      const nextItems: Array<{
        id?: string;
        content: string;
        fileName?: string;
        isLinkedFile?: boolean;
        contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas";
        folderPath?: string;
        fileType?: "image" | "binary";
        fileSize?: number;
        createdAt?: number;
        updatedAt?: number;
      }> = [];

      const existingById = new Map<string, Note>();
      const existingByRelPath = new Map<string, Note>();
      for (const n of currentNotes) {
        if (n.id) existingById.set(n.id, n);
        if (n.fileName) {
          existingByRelPath.set(getRelativePath(n.folderPath || "", n.fileName), n);
        }
      }

      for (const entry of filteredEntries) {
        const inFlightId = inFlightRenamesRef.current.get(entry.relativePath);
        const existing =
          existingByRelPath.get(entry.relativePath) ||
          (inFlightId ? existingById.get(inFlightId) : undefined);

        let fileModified = 0;
        let diskFileSize = 0;
        try {
          const file = await entry.handle.getFile();
          fileModified = file.lastModified || 0;
          diskFileSize = file.size || 0;
        } catch {
          // ignore
        }

        if (existing) {
          nextItems.push({
            id: existing.id,
            content: existing.content,
            fileName: entry.fileName,
            contentFormat: entry.contentFormat,
            isLinkedFile: true,
            folderPath: entry.folderPath,
            fileType: entry.fileType,
            fileSize: (existing as any).fileSize || diskFileSize || undefined,
            createdAt: existing.createdAt || fileModified || Date.now(),
            updatedAt: fileModified || existing.updatedAt || Date.now(),
          });
          continue;
        }

        if (entry.fileType === "image" || entry.fileType === "binary") {
          nextItems.push({
            content: "",
            fileName: entry.fileName,
            contentFormat: entry.contentFormat,
            isLinkedFile: true,
            folderPath: entry.folderPath,
            fileType: entry.fileType,
            fileSize: diskFileSize || undefined,
            createdAt: fileModified || Date.now(),
            updatedAt: fileModified || Date.now(),
          });
          continue;
        }

        try {
          const file = await entry.handle.getFile();
          const text = await file.text();
          const mtime = file.lastModified || Date.now();
          nextItems.push({
            content: text,
            fileName: entry.fileName,
            contentFormat: entry.contentFormat,
            isLinkedFile: true,
            folderPath: entry.folderPath,
            fileSize: diskFileSize || file.size || undefined,
            createdAt: mtime,
            updatedAt: mtime,
          });
        } catch {
          // skip unreadable files
        }
      }

      const handleByRelativePath = new Map(filteredEntries.map((entry) => [entry.relativePath, entry.handle] as const));

      await clearAllStoredFileHandles();
      const nextNotes = replaceNotes(nextItems, isNewWorkspace);
      const nextStructureSig = computeWorkspaceStructureSignature(nextNotes, scannedFolderPaths);
      if (isNewWorkspace || lastSyncedStructureSignatureRef.current === null) {
        lastSyncedStructureSignatureRef.current = nextStructureSig;
      } else if (nextStructureSig !== lastSyncedStructureSignatureRef.current) {
        lastSyncedStructureSignatureRef.current = nextStructureSig;
        if (storageModeRef.current === "gdrive" && isGoogleDriveConnected() && !isWorkspaceLoadingRef.current) {
          scheduleWorkspaceSync(1500);
        }
      }
      await Promise.all(
        nextNotes.map((note) => {
          const relPath = note.fileName ? getRelativePath(note.folderPath || "", note.fileName) : "";
          const handle = relPath ? handleByRelativePath.get(relPath) : null;
          return handle ? setStoredFileHandle(note.id, handle) : Promise.resolve();
        }),
      );

      if (nextNotes.length === 0) {
        setActiveTabId(null);
        return nextNotes;
      }

      if (isNewWorkspace) {
        resetTabs();
        return nextNotes;
      }

      const targetPathToOpen = typeof selectRelativePath === "string" ? selectRelativePath : "";
      if (targetPathToOpen) {
        const nextActive = nextNotes.find((n) => n.fileName && getRelativePath(n.folderPath || "", n.fileName) === targetPathToOpen);
        if (nextActive) {
          openTab(nextActive.id);
          removeTabsForDeletedNotes(new Set(nextNotes.map((n) => n.id)));
          return nextNotes;
        }
      } else if (activeRelativePath) {
        const stillExists = nextNotes.find((n) => n.fileName && getRelativePath(n.folderPath || "", n.fileName) === activeRelativePath);
        if (stillExists && stillExists.id !== activeTabId) {
          rawSetActiveTabId(stillExists.id);
        }
      }

      if (openTabIds.length === 0) {
        restoreTabsFromSession(nextNotes, settings.reopenTabs, settings.onStartup, openedRootDirHandle, isFirstTimeOnVersionRef.current);
        isFirstTimeOnVersionRef.current = false;
      } else {
        removeTabsForDeletedNotes(new Set(nextNotes.map((n) => n.id)));
      }
      return nextNotes;
    },
    [activeTabId, replaceNotes, scanFolderEntries, openTab, setActiveTabId, rawSetActiveTabId, removeTabsForDeletedNotes, openTabIds.length, restoreTabsFromSession, settings.reopenTabs, settings.onStartup, resetTabs, computeWorkspaceStructureSignature, scheduleWorkspaceSync]
  );

  const createNoteInFolder = async (
    folderPath?: string,
    options?: CreateNoteOptions,
  ): Promise<Note> => {
    let rawPath = (folderPath !== undefined && folderPath !== null && folderPath !== "")
      ? folderPath
      : (activeTabNote?.folderPath ?? "");
    if (rawPath === "__opened_root__") rawPath = "";
    // If target folder no longer exists (e.g. was deleted), default to root directory
    const normalizedPath = (rawPath && openedFolderPaths.includes(rawPath)) ? rawPath : "";
    const { fileName: rawDesiredFileName, contentFormat } = normalizeNewFileOptions(options);
    const desiredFileName = getUniqueFileNameInNotes(normalizedPath, rawDesiredFileName, notesRef.current);
    const isCanvas = desiredFileName.toLowerCase().endsWith(".canvas") || contentFormat === "canvas";
    const isTxt = desiredFileName.toLowerCase().endsWith(".txt") || contentFormat === "plain";
    const isCodeOrPlain = isTxt || contentFormat === "css" || contentFormat === "javascript" || desiredFileName.endsWith(".css") || desiredFileName.endsWith(".js") || desiredFileName.endsWith(".mjs") || desiredFileName.endsWith(".cjs");
    const rawTitle = extractBaseTitleFromFileName(desiredFileName);
    const initialTitle = isCodeOrPlain ? "" : (rawTitle || "Untitled");
    const effectiveTemplate = (options?.templateType || getDefaultTemplateForExtension(settings, desiredFileName)) as NoteTemplateType;
    const { getNoteTemplateContent } = await import("@/lib/templates");
    const templateContent = getNoteTemplateContent(
      effectiveTemplate,
      settings.language,
      contentFormat,
      settings.dateFormat,
      settings.timeFormat,
      settings.iconPack
    );
    let initialContent = options?.initialContent ?? (templateContent ? templateContent : (isCanvas ? '{\n  "nodes": [],\n  "edges": []\n}' : isCodeOrPlain ? "" : `<h1>${initialTitle}</h1>`));
    if (options?.icon && (contentFormat === "markdown" || (!contentFormat && !isCodeOrPlain && !isCanvas && (desiredFileName.endsWith(".md") || desiredFileName.endsWith(".markdown"))))) {
      initialContent = updateFrontmatterIcon(initialContent, options.icon, options.iconColor);
    }

    // 1. Electron Desktop Native File Creation
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent && electronAPI?.readWorkspaceTree) {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        let finalFileName = desiredFileName;
        if (electronAPI.fileExists) {
          finalFileName = await resolveUniqueFileNameAsync(desiredFileName, async (candidate) => {
            const candidatePath = normalizedPath
              ? `${saved.folderPath}/${normalizedPath}/${candidate}`
              : `${saved.folderPath}/${candidate}`;
            return Boolean(await electronAPI.fileExists!(candidatePath));
          });
        }
        const fullPath = normalizedPath
          ? `${saved.folderPath}/${normalizedPath}/${finalFileName}`
          : `${saved.folderPath}/${finalFileName}`;

        await electronAPI.writeFileContent({ fullPath, content: initialContent });

        const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
        setOpenedFolderPaths(folderPaths);

        const currentNotes = notesRef.current;
        const existingByPath = new Map(
          currentNotes
            .filter((n) => n.fileName)
            .map((n) => [getRelativePath(n.folderPath || "", n.fileName as string), n] as const)
        );

        const createdRelPath = getRelativePath(normalizedPath, finalFileName);
        if (options?.icon && (isCodeOrPlain || isCanvas || contentFormat === "html" || finalFileName.endsWith(".html") || finalFileName.endsWith(".htm") || finalFileName.endsWith(".txt"))) {
          setFileIcon(createdRelPath, options.icon, options.iconColor);
        }

        const newNoteId = crypto.randomUUID();

        const nextItems = entries.map((e: any) => {
          const relPath = (e.relativePath || "").replace(/\\/g, "/");
          const existing = existingByPath.get(relPath);
          const isNewFile = relPath === createdRelPath;
          return mapTreeEntryToItem(e, existing, isNewFile && !existing ? newNoteId : undefined);
        });

        const nextNotes = replaceNotes(nextItems);
        recordHandledWorkspaceStructure(nextNotes, folderPaths);
        const createdNote = nextNotes.find(
          (n) => n.fileName && getRelativePath(n.folderPath || "", n.fileName) === createdRelPath
        );

        const targetId = createdNote?.id ?? newNoteId;
        clearNoteVersionHistory(targetId, createdRelPath);
        if (targetId && (options?.icon || options?.iconColor)) {
          handleUpdateNote(targetId, {
            icon: options?.icon,
            iconColor: options?.iconColor,
          });
        } else if (createdNote && settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
          queueSync(
            createdNote,
            (syncedNote) => {
              updateNote(syncedNote.id, {
                driveFileId: syncedNote.driveFileId,
                driveSyncedAt: syncedNote.driveSyncedAt,
              });
            },
            300
          );
        }
        newlyCreatedNoteIdRef.current = targetId;
        openTab(targetId);
        setActiveTabId(targetId);
        setTimeout(() => {
          openTab(targetId);
          setActiveTabId(targetId);
          if (newlyCreatedNoteIdRef.current === targetId) {
            newlyCreatedNoteIdRef.current = null;
          }
        }, 150);
        return createdNote ?? ({ id: targetId, fileName: finalFileName, folderPath: normalizedPath } as any);
      }
    }

    // 2. Fallback if no folder handle opened
    if (!openedRootDirHandle) {
      const note = createNote(normalizedPath || undefined);
      clearNoteVersionHistory(note.id, desiredFileName);
      unmarkNoteAsDeleted(note.id);
      const createdPatch = {
        fileName: desiredFileName,
        title: initialTitle,
        content: initialContent,
        isLinkedFile: false,
        contentFormat,
        icon: options?.icon,
        iconColor: options?.iconColor,
      };
      updateNote(note.id, createdPatch);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        queueSync(
          { ...note, ...createdPatch },
          (syncedNote) => {
            updateNote(syncedNote.id, {
              driveFileId: syncedNote.driveFileId,
              driveSyncedAt: syncedNote.driveSyncedAt,
            });
          },
          300
        );
      }
      openTab(note.id);
      return note;
    }

    try {
      let targetDir = openedRootDirHandle;
      const segments = normalizedPath.split("/").filter(Boolean);
      for (const segment of segments) {
        targetDir = await targetDir.getDirectoryHandle(segment);
      }

      const fileName = await resolveUniqueFileName(targetDir, desiredFileName);
      const isFileCanvas = fileName.toLowerCase().endsWith(".canvas") || contentFormat === "canvas";
      const isFileTxt = fileName.toLowerCase().endsWith(".txt") || contentFormat === "plain";
      const isCodeOrPlain = isFileTxt || contentFormat === "css" || contentFormat === "javascript" || fileName.endsWith(".css") || fileName.endsWith(".js") || fileName.endsWith(".mjs") || fileName.endsWith(".cjs");
      const rawFileTitle = extractBaseTitleFromFileName(fileName);
      const fileTitle = isCodeOrPlain ? "" : (rawFileTitle || "Untitled");
      const effectiveTemplate = (options?.templateType || getDefaultTemplateForExtension(settings, fileName)) as NoteTemplateType;
      const { getNoteTemplateContent } = await import("@/lib/templates");
      const fileTemplateContent = getNoteTemplateContent(
        effectiveTemplate,
        settings.language,
        contentFormat,
        settings.dateFormat,
        settings.timeFormat,
        settings.iconPack
      );
      let fileContent = options?.initialContent ?? (fileTemplateContent ? fileTemplateContent : (isFileCanvas ? '{\n  "nodes": [],\n  "edges": []\n}' : isCodeOrPlain ? "" : `<h1>${fileTitle}</h1>`));
      if (options?.icon && (contentFormat === "markdown" || (!contentFormat && !isCodeOrPlain && !isFileCanvas && (fileName.endsWith(".md") || fileName.endsWith(".markdown"))))) {
        fileContent = updateFrontmatterIcon(fileContent, options.icon, options.iconColor);
      }
      const relPath = getRelativePath(normalizedPath, fileName);
      if (options?.icon && (isCodeOrPlain || isFileCanvas || contentFormat === "html" || fileName.endsWith(".html") || fileName.endsWith(".htm") || fileName.endsWith(".txt"))) {
        setFileIcon(relPath, options.icon, options.iconColor);
      }
      clearDeletedRelativePath(relPath);

      const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(fileContent);
      await writable.close();

      const note = createNote(normalizedPath || undefined);
      clearNoteVersionHistory(note.id, relPath, openedRootDirHandle);
      unmarkNoteAsDeleted(note.id);
      const createdWebPatch = {
        fileName,
        title: fileTitle,
        content: fileContent,
        isLinkedFile: true,
        contentFormat,
        icon: options?.icon,
        iconColor: options?.iconColor,
      };
      updateNote(note.id, createdWebPatch);
      recordHandledWorkspaceStructure([...notesRef.current, { ...note, ...createdWebPatch }], openedFolderPathsRef.current);
      if (options?.icon || options?.iconColor) {
        handleUpdateNote(note.id, {
          icon: options?.icon,
          iconColor: options?.iconColor,
        });
      } else if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        queueSync(
          { ...note, ...createdWebPatch },
          (syncedNote) => {
            updateNote(syncedNote.id, {
              driveFileId: syncedNote.driveFileId,
              driveSyncedAt: syncedNote.driveSyncedAt,
            });
          },
          300
        );
      }
      openTab(note.id);
      await setStoredFileHandle(note.id, fileHandle);
      return note;
    } catch (error) {
      console.error("Create file in folder failed", error);
      const note = createNote(normalizedPath || undefined);
      clearNoteVersionHistory(note.id, desiredFileName);
      unmarkNoteAsDeleted(note.id);
      const createdPatch = {
        fileName: desiredFileName,
        title: initialTitle,
        content: initialContent,
        isLinkedFile: false,
        contentFormat,
        icon: options?.icon,
        iconColor: options?.iconColor,
      };
      updateNote(note.id, createdPatch);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        queueSync(
          { ...note, ...createdPatch },
          (syncedNote) => {
            updateNote(syncedNote.id, {
              driveFileId: syncedNote.driveFileId,
              driveSyncedAt: syncedNote.driveSyncedAt,
            });
          },
          300
        );
      }
      openTab(note.id);
      return note;
    }
  };



  const createFolderInFolder = async (folderPath?: string, folderName?: string) => {
    let rawPath = folderPath ?? activeTabNote?.folderPath ?? "";
    if (rawPath === "__opened_root__") rawPath = "";
    const normalizedPath = (rawPath && openedFolderPaths.includes(rawPath)) ? rawPath : "";
    const rawFolderName = (folderName ?? "").trim().replace(/[\\/:*?"<>|]/g, "_") || "Untitled";
    const safeName = folderName
      ? rawFolderName
      : getUniqueFolderNameInPaths(normalizedPath, rawFolderName, openedFolderPaths);

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.createWorkspaceFolder && electronAPI?.readWorkspaceTree) {
      const saved = await electronAPI.getSavedWorkspace();
      if (saved?.folderPath) {
        await electronAPI.createWorkspaceFolder({
          workspacePath: saved.folderPath,
          folderPath: normalizedPath,
          folderName: safeName,
        });

        const newFolderPath = normalizedPath ? `${normalizedPath}/${safeName}` : safeName;
        const autoIcon = (settings.autoFolderIcons !== false)
          ? getAutoFolderIconAndColor(safeName, settings.iconPack || "lucide")
          : null;
        if (autoIcon) {
          setFolderIcon(newFolderPath, autoIcon.icon, autoIcon.color);
        }

        const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
        setOpenedFolderPaths(folderPaths);

        const currentNotes = notesRef.current;
        const existingByPath = new Map(
          currentNotes
            .filter((n) => n.fileName)
            .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
        );

        const nextItems = entries.map((e: any) => {
          const relPath = e.relativePath;
          const existing = existingByPath.get(relPath);
          return mapTreeEntryToItem(e, existing);
        });

        const nextNotes = replaceNotes(nextItems);
        recordHandledWorkspaceStructure(nextNotes, folderPaths);
        if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
          void createDriveFolder(newFolderPath);
        }
        return;
      }
    }

    if (!openedRootDirHandle) return;

    try {
      let parentDir = openedRootDirHandle;
      const segments = normalizedPath.split("/").filter(Boolean);
      for (const segment of segments) {
        parentDir = await parentDir.getDirectoryHandle(segment);
      }

      const targetFolderName = await resolveUniqueFolderName(parentDir, safeName);
      await parentDir.getDirectoryHandle(targetFolderName, { create: true });

      const newFolderPath = normalizedPath ? `${normalizedPath}/${targetFolderName}` : targetFolderName;
      const autoIcon = (settings.autoFolderIcons !== false)
        ? getAutoFolderIconAndColor(targetFolderName, settings.iconPack || "lucide")
        : null;
      if (autoIcon) {
        setFolderIcon(newFolderPath, autoIcon.icon, autoIcon.color);
      }

      for (const p of Array.from(globalDeletedRelativePaths)) {
        if (p === newFolderPath || p.startsWith(`${newFolderPath}/`)) {
          clearDeletedRelativePath(p);
        }
      }

      recordHandledWorkspaceStructure(notesRef.current, [...openedFolderPathsRef.current, newFolderPath]);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void createDriveFolder(newFolderPath);
      }
      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Create folder failed", error);
    }
  };

  const activeRenameLocksRef = useRef<Set<string>>(new Set());
  const inFlightRenamesRef = useRef<Map<string, string>>(new Map());
  const queuedRenameByNoteIdRef = useRef<Map<string, string>>(new Map());

  const inferContentFormatForFileName = (
    fileName: string,
    fallback?: Note["contentFormat"]
  ): Note["contentFormat"] => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith(".txt")) return "plain";
    if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
    if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
    if (lower.endsWith(".css")) return "css";
    if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
    if (lower.endsWith(".canvas")) return "canvas";
    return fallback;
  };

  const renameFileInFolder = async (note: Note, nextName: string) => {
    const currentNote = notesRef.current.find((n) => n.id === note.id) || note;
    if (!currentNote.fileName) return;
    if (activeRenameLocksRef.current.has(currentNote.id)) {
      queuedRenameByNoteIdRef.current.set(currentNote.id, nextName);
      return;
    }

    const proposed = nextName.trim();
    if (!proposed || proposed === currentNote.fileName) return;

    activeRenameLocksRef.current.add(currentNote.id);
    const oldRelPath = getRelativePath(currentNote.folderPath || "", currentNote.fileName);
    const tentativeSafeName = proposed.replace(/[\\/:*?"<>|]/g, "_") || currentNote.fileName;
    inFlightRenamesRef.current.set(oldRelPath, currentNote.id);
    trackDeletedRelativePath(oldRelPath);

    const flushQueuedRenameIfAny = () => {
      const queuedName = queuedRenameByNoteIdRef.current.get(currentNote.id);
      if (queuedName !== undefined) {
        queuedRenameByNoteIdRef.current.delete(currentNote.id);
        const latestNote = notesRef.current.find((n) => n.id === currentNote.id) || currentNote;
        if (latestNote.fileName && queuedName.trim() && queuedName.trim() !== latestNote.fileName) {
          void renameFileInFolder(latestNote, queuedName);
        }
      }
    };

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.renameFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const existingNamesInFolder = getExistingFileNamesInFolder(
            currentNote.folderPath || "",
            notesRef.current,
            currentNote.id
          );
          const isCaseOnlyForCurrent = (candidate: string) =>
            candidate.toLowerCase() === currentNote.fileName!.toLowerCase();
          const safeName = await resolveUniqueFileNameAsync(tentativeSafeName, async (candidate) => {
            if (existingNamesInFolder.has(candidate.toLowerCase())) return true;
            if (isCaseOnlyForCurrent(candidate)) return false;
            if (electronAPI.fileExists) {
              const candidateFullPath = currentNote.folderPath
                ? `${saved.folderPath}/${currentNote.folderPath}/${candidate}`
                : `${saved.folderPath}/${candidate}`;
              return Boolean(await electronAPI.fileExists(candidateFullPath));
            }
            return false;
          });
          if (safeName === currentNote.fileName) {
            clearDeletedRelativePath(oldRelPath);
            return;
          }
          const newRelPath = getRelativePath(currentNote.folderPath || "", safeName);
          inFlightRenamesRef.current.set(newRelPath, currentNote.id);
          const oldFullPath = currentNote.folderPath
            ? `${saved.folderPath}/${currentNote.folderPath}/${currentNote.fileName}`
            : `${saved.folderPath}/${currentNote.fileName}`;
          const newFullPath = currentNote.folderPath
            ? `${saved.folderPath}/${currentNote.folderPath}/${safeName}`
            : `${saved.folderPath}/${safeName}`;

          const ok = await electronAPI.renameFileOrFolder({ oldFullPath, newFullPath });
          if (ok) {
            clearDeletedRelativePath(newRelPath);
            const nextContentFormat = inferContentFormatForFileName(safeName, currentNote.contentFormat);
            // Synchronously update notesRef.current immediately after disk rename so any concurrent
            // fs.watch onWorkspaceChanged callback matches the note by its new relativePath and preserves its ID & content
            notesRef.current = notesRef.current.map((n) =>
              n.id === currentNote.id
                ? {
                    ...n,
                    fileName: safeName,
                    title: extractBaseTitleFromFileName(safeName),
                    ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
                  }
                : n
            );

            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingById = new Map(currentNotes.map((n) => [n.id, n] as const));
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [getRelativePath(n.folderPath || "", n.fileName as string), n] as const)
            );

            const isGdrive = settings.storageMode === "gdrive" && isGoogleDriveConnected();
            if (isGdrive) {
              void renameDriveNote(currentNote, safeName, currentNote.fileName).then((driveId) => {
                if (driveId && driveId !== currentNote.driveFileId) {
                  updateNote(currentNote.id, { driveFileId: driveId });
                }
              });
            }

            if (settings.fileIcons?.[oldRelPath]) {
              const existingIcon = settings.fileIcons[oldRelPath];
              setFileIcon(newRelPath, existingIcon.icon, existingIcon.color);
              removeFileIcon(oldRelPath);
            }

            updateNote(currentNote.id, {
              fileName: safeName,
              title: extractBaseTitleFromFileName(safeName),
              ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
            });
            updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
            updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
            void renameNoteVersionHistory(oldRelPath, newRelPath, currentNote.id, null);

            const nextItems = entries.map((e: any) => {
              const relPath = (e.relativePath || "").replace(/\\/g, "/");
              const isRenamed = relPath === newRelPath;
              const existing =
                existingByPath.get(relPath) ||
                (isRenamed ? existingById.get(currentNote.id) : undefined) ||
                (inFlightRenamesRef.current.has(relPath)
                  ? existingById.get(inFlightRenamesRef.current.get(relPath)!)
                  : undefined);
              return mapTreeEntryToItem(
                e,
                existing,
                isRenamed ? currentNote.id : undefined,
                isRenamed ? currentNote.driveFileId : undefined
              );
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (safeName !== tentativeSafeName) {
              toast({
                title: t("sidebar.fileNameExistsTitle"),
                description: t("sidebar.fileRenamedToAvoidOverwrite", {
                  original: tentativeSafeName,
                  renamed: safeName,
                }),
                duration: 4000,
              });
            }
            return;
          }
          clearDeletedRelativePath(oldRelPath);
        }
      } catch (error) {
        console.error("Electron rename file failed", error);
        clearDeletedRelativePath(oldRelPath);
      } finally {
        activeRenameLocksRef.current.delete(currentNote.id);
        flushQueuedRenameIfAny();
      }
    }

    if (!openedRootDirHandle) {
      const nextContentFormat = inferContentFormatForFileName(tentativeSafeName, currentNote.contentFormat);
      const nextTitle = extractBaseTitleFromFileName(tentativeSafeName);
      notesRef.current = notesRef.current.map((n) =>
        n.id === currentNote.id
          ? {
              ...n,
              fileName: tentativeSafeName,
              title: nextTitle,
              ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
            }
          : n
      );
      updateNote(currentNote.id, {
        fileName: tentativeSafeName,
        title: nextTitle,
        ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
      });
      clearDeletedRelativePath(oldRelPath);
      activeRenameLocksRef.current.delete(currentNote.id);
      flushQueuedRenameIfAny();
      return;
    }

    try {
      const sourceDir = await getDirectoryHandleByPath(currentNote.folderPath || "");
      if (!sourceDir) return;

      const safeName = tentativeSafeName;
      const isCaseOnlyRename = safeName.toLowerCase() === currentNote.fileName.toLowerCase();
      const finalName = isCaseOnlyRename ? safeName : await resolveUniqueFileName(sourceDir, safeName);
      const newRelPath = getRelativePath(currentNote.folderPath || "", finalName);
      inFlightRenamesRef.current.set(newRelPath, currentNote.id);
      clearDeletedRelativePath(newRelPath);

      const sourceHandle = await sourceDir.getFileHandle(currentNote.fileName);
      let newHandle = sourceHandle;

      if (typeof (sourceHandle as unknown as { move?: (name: string) => Promise<void> }).move === "function") {
        await (sourceHandle as unknown as { move: (name: string) => Promise<void> }).move(finalName);
      } else {
        newHandle = await copyFileHandleToDirectory(sourceHandle, sourceDir, finalName);
        await sourceDir.removeEntry(currentNote.fileName);
      }

      await setStoredFileHandle(currentNote.id, newHandle);
      const nextContentFormat = inferContentFormatForFileName(finalName, currentNote.contentFormat);
      notesRef.current = notesRef.current.map((n) =>
        n.id === currentNote.id
          ? {
              ...n,
              fileName: finalName,
              title: extractBaseTitleFromFileName(finalName),
              ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
            }
          : n
      );
      updateNote(currentNote.id, {
        fileName: finalName,
        title: extractBaseTitleFromFileName(finalName),
        ...(nextContentFormat ? { contentFormat: nextContentFormat } : {}),
      });
      updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
      updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
      void renameNoteVersionHistory(oldRelPath, newRelPath, currentNote.id, openedRootDirHandle);

      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void renameDriveNote(currentNote, finalName, currentNote.fileName).then((driveId) => {
          if (driveId && driveId !== currentNote.driveFileId) {
            updateNote(currentNote.id, { driveFileId: driveId });
          }
        });
      }

      recordHandledWorkspaceStructure(notesRef.current, openedFolderPathsRef.current);
      await syncFolderFromDisk(openedRootDirHandle, newRelPath);
      if (finalName !== safeName) {
        toast({
          title: t("sidebar.fileNameExistsTitle"),
          description: t("sidebar.fileRenamedToAvoidOverwrite", {
            original: safeName,
            renamed: finalName,
          }),
          duration: 4000,
        });
      }
    } catch (error) {
      console.error("Rename file failed", error);
      clearDeletedRelativePath(oldRelPath);
    } finally {
      activeRenameLocksRef.current.delete(currentNote.id);
      flushQueuedRenameIfAny();
    }
  };

  const renameFolderInFolder = async (folderPath: string, nextName: string) => {
    if (!folderPath) return;

    const segments = folderPath.split("/").filter(Boolean);
    const currentName = segments[segments.length - 1] || "folder";
    const proposed = nextName.trim();
    if (!proposed || proposed === currentName) return;

    const notesInFolder = notes.filter(
      (n) => n.folderPath === folderPath || n.folderPath?.startsWith(`${folderPath}/`)
    );
    notesInFolder.forEach((n) => {
      if (n.fileName) {
        trackDeletedRelativePath(getRelativePath(n.folderPath || "", n.fileName));
      }
    });

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.renameFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const parentPath = segments.slice(0, -1).join("/");
          const rawSafeName = proposed.replace(/[\\/:*?"<>|]/g, "_") || currentName;
          const existingFolderLower = new Set(
            openedFolderPaths
              .filter((p) => p.toLowerCase() !== folderPath.toLowerCase())
              .map((p) => p.toLowerCase())
          );
          const safeName = await resolveUniqueFolderNameAsync(rawSafeName, async (candidate) => {
            const candidateRel = parentPath ? `${parentPath}/${candidate}` : candidate;
            if (existingFolderLower.has(candidateRel.toLowerCase())) return true;
            if (candidate.toLowerCase() === currentName.toLowerCase()) return false;
            if (electronAPI.fileExists) {
              const candidateFullPath = parentPath
                ? `${saved.folderPath}/${parentPath}/${candidate}`
                : `${saved.folderPath}/${candidate}`;
              return Boolean(await electronAPI.fileExists(candidateFullPath));
            }
            return false;
          });
          const oldFullPath = `${saved.folderPath}/${folderPath}`;
          const newFullPath = parentPath
            ? `${saved.folderPath}/${parentPath}/${safeName}`
            : `${saved.folderPath}/${safeName}`;

          const ok = await electronAPI.renameFileOrFolder({ oldFullPath, newFullPath });
          if (ok) {
            const renamedPath = parentPath ? `${parentPath}/${safeName}` : safeName;
            updateWorkspaceSharedState((prev) => renameSharedFolderPath(prev, folderPath, renamedPath));
            updateWorkspaceRecentFiles((prev) => renameRecentFolderPath(prev, folderPath, renamedPath));
            if (settings.folderIcons?.[folderPath]) {
              moveFolderIcons(folderPath, renamedPath);
            } else {
              const autoIcon = (settings.autoFolderIcons !== false)
                ? getAutoFolderIconAndColor(safeName, settings.iconPack || "lucide")
                : null;
              if (autoIcon) {
                setFolderIcon(renamedPath, autoIcon.icon, autoIcon.color);
              }
            }

            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = (e.relativePath || "").replace(/\\/g, "/");
              let existing = existingByPath.get(relPath);
              if (!existing && (relPath === renamedPath || relPath.startsWith(`${renamedPath}/`))) {
                const oldMappedPath = `${folderPath}${relPath.slice(renamedPath.length)}`;
                existing = existingByPath.get(oldMappedPath);
              }
              return mapTreeEntryToItem(e, existing);
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              void renameDriveFolder(folderPath, safeName);
            }
            if (safeName !== rawSafeName) {
              toast({
                title: t("sidebar.folderNameExistsTitle"),
                description: t("sidebar.folderRenamedToAvoidOverwrite", {
                  original: rawSafeName,
                  renamed: safeName,
                }),
                duration: 4000,
              });
            }
            return;
          }
        }
      } catch (error) {
        console.error("Electron rename folder failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      let parentDir = openedRootDirHandle;
      for (const segment of segments.slice(0, -1)) {
        parentDir = await parentDir.getDirectoryHandle(segment);
      }

      const sourceDir = await parentDir.getDirectoryHandle(currentName);
      const safeName = proposed.replace(/[\\/:*?"<>|]/g, "_") || currentName;
      const newFolderName = await copyDirectoryRecursive(sourceDir, parentDir, safeName);
      await parentDir.removeEntry(currentName, { recursive: true });

      // Keep selection on the renamed folder when possible.
      const parentPath = segments.slice(0, -1).join("/");
      const renamedPath = parentPath ? `${parentPath}/${newFolderName}` : newFolderName;
      updateWorkspaceSharedState((prev) => renameSharedFolderPath(prev, folderPath, renamedPath));
      updateWorkspaceRecentFiles((prev) => renameRecentFolderPath(prev, folderPath, renamedPath));
      if (settings.folderIcons?.[folderPath]) {
        moveFolderIcons(folderPath, renamedPath);
      } else {
        const autoIcon = (settings.autoFolderIcons !== false)
          ? getAutoFolderIconAndColor(newFolderName, settings.iconPack || "lucide")
          : null;
        if (autoIcon) {
          setFolderIcon(renamedPath, autoIcon.icon, autoIcon.color);
        }
      }

      notesInFolder.forEach((n) => {
        const suffix = (n.folderPath || "").slice(folderPath.length);
        const updatedPath = `${renamedPath}${suffix}`.replace(/^\/+/, "");
        updateNote(n.id, { folderPath: updatedPath });
      });

      const updatedWebFolders = openedFolderPathsRef.current.map((p) =>
        p === folderPath || p.startsWith(`${folderPath}/`)
          ? `${renamedPath}${p.slice(folderPath.length)}`
          : p
      );
      const updatedWebNotes = notesRef.current.map((n) => {
        if (n.folderPath === folderPath || n.folderPath?.startsWith(`${folderPath}/`)) {
          const suffix = (n.folderPath || "").slice(folderPath.length);
          return { ...n, folderPath: `${renamedPath}${suffix}`.replace(/^\/+/, "") };
        }
        return n;
      });
      recordHandledWorkspaceStructure(updatedWebNotes, updatedWebFolders);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void renameDriveFolder(folderPath, newFolderName);
      }

      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Rename folder failed", error);
    }
  };

  const duplicateFileInFolder = async (note: Note) => {
    if (!note.fileName) return;

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.copyFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const folderPath = (note.folderPath === "__opened_root__" ? "" : note.folderPath) || "";
          const sourceFullPath = folderPath
            ? `${saved.folderPath}/${folderPath}/${note.fileName}`
            : `${saved.folderPath}/${note.fileName}`;

          const ok = await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath: sourceFullPath });
          if (ok) {
            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = e.relativePath;
              const existing = existingByPath.get(relPath);
              return mapTreeEntryToItem(e, existing);
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              scheduleWorkspaceSync(600);
            }
            return;
          }
        }
      } catch (error) {
        console.error("Electron duplicate file failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      const sourceDir = await getDirectoryHandleByPath(note.folderPath || "");
      if (!sourceDir) return;

      const dotIndex = note.fileName.lastIndexOf(".");
      const base = dotIndex > 0 ? note.fileName.slice(0, dotIndex) : note.fileName;
      const ext = dotIndex > 0 ? note.fileName.slice(dotIndex) : ".txt";
      const duplicateName = await resolveUniqueFileName(sourceDir, `${base}-copy${ext}`);

      const sourceHandle = await sourceDir.getFileHandle(note.fileName);
      await copyFileHandleToDirectory(sourceHandle, sourceDir, duplicateName);
      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Duplicate file failed", error);
    }
  };

  const duplicateFilesInFolder = async (targetNotes: Note[]) => {
    if (targetNotes.length === 0) return;

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.copyFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          for (const note of targetNotes) {
            if (!note.fileName) continue;
            const folderPath = (note.folderPath === "__opened_root__" ? "" : note.folderPath) || "";
            const sourceFullPath = folderPath
              ? `${saved.folderPath}/${folderPath}/${note.fileName}`
              : `${saved.folderPath}/${note.fileName}`;

            await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath: sourceFullPath });
          }

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
          setOpenedFolderPaths(folderPaths);

          const currentNotes = notesRef.current;
          const existingByPath = new Map(
            currentNotes
              .filter((n) => n.fileName)
              .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
          );

          const nextItems = entries.map((e: any) => {
            const relPath = e.relativePath;
            const existing = existingByPath.get(relPath);
            return mapTreeEntryToItem(e, existing);
          });

          const nextNotes = replaceNotes(nextItems);
          recordHandledWorkspaceStructure(nextNotes, folderPaths);
          if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
            scheduleWorkspaceSync(600);
          }
          return;
        }
      } catch (error) {
        console.error("Electron duplicate files failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      for (const note of targetNotes) {
        if (!note.fileName) continue;
        const sourceDir = await getDirectoryHandleByPath(note.folderPath || "");
        if (!sourceDir) continue;

        const dotIndex = note.fileName.lastIndexOf(".");
        const base = dotIndex > 0 ? note.fileName.slice(0, dotIndex) : note.fileName;
        const ext = dotIndex > 0 ? note.fileName.slice(dotIndex) : ".txt";
        const duplicateName = await resolveUniqueFileName(sourceDir, `${base}-copy${ext}`);

        const sourceHandle = await sourceDir.getFileHandle(note.fileName);
        await copyFileHandleToDirectory(sourceHandle, sourceDir, duplicateName);
      }

      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Duplicate files failed", error);
    }
  };

  const resolveCopiedFolderRelativePath = (
    parentFolderPath: string,
    rawBaseName: string,
    previousFolderPaths: string[],
    nextFolderPaths: string[]
  ): string => {
    const prevSet = new Set(previousFolderPaths);
    const parentPrefix = parentFolderPath ? `${parentFolderPath}/` : "";
    const newlyAddedTopLevel = nextFolderPaths.find((p) => {
      if (prevSet.has(p)) return false;
      if (parentPrefix) {
        if (!p.startsWith(parentPrefix)) return false;
        return !p.slice(parentPrefix.length).includes("/");
      }
      return !p.includes("/");
    });
    if (newlyAddedTopLevel) return newlyAddedTopLevel;

    const rootBase = rawBaseName.replace(/-copy(-\d+)?$/, "");
    let candidate = parentFolderPath ? `${parentFolderPath}/${rootBase}-copy` : `${rootBase}-copy`;
    let counter = 2;
    while (prevSet.has(candidate)) {
      candidate = parentFolderPath
        ? `${parentFolderPath}/${rootBase}-copy-${counter}`
        : `${rootBase}-copy-${counter}`;
      counter++;
    }
    return candidate;
  };

  const duplicateFolderInFolder = async (rawFolderPath: string) => {
    const folderPath = (rawFolderPath === "__opened_root__" ? "" : rawFolderPath) || "";
    if (!folderPath) return;

    const segments = folderPath.split("/").filter(Boolean);
    const currentName = segments[segments.length - 1] || "folder";
    const parentPath = segments.slice(0, -1).join("/");

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.copyFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const prevFolderPaths = openedFolderPaths;
          const sourceFullPath = `${saved.folderPath}/${folderPath}`;
          const ok = await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath: sourceFullPath });
          if (ok) {
            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            const duplicatedFolderPath = resolveCopiedFolderRelativePath(
              parentPath,
              currentName,
              prevFolderPaths,
              folderPaths
            );
            copyFolderIcons(folderPath, duplicatedFolderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = e.relativePath;
              const existing = existingByPath.get(relPath);
              return mapTreeEntryToItem(e, existing);
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              scheduleWorkspaceSync(600);
            }
            return;
          }
        }
      } catch (error) {
        console.error("Electron duplicate folder failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      let parentDir = openedRootDirHandle;
      for (const segment of segments.slice(0, -1)) {
        parentDir = await parentDir.getDirectoryHandle(segment);
      }
      const sourceDir = await parentDir.getDirectoryHandle(currentName);
      const duplicatedFolderName = await copyDirectoryRecursive(sourceDir, parentDir, `${currentName}-copy`);
      const duplicatedFolderPath = parentPath ? `${parentPath}/${duplicatedFolderName}` : duplicatedFolderName;
      copyFolderIcons(folderPath, duplicatedFolderPath);
      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Duplicate folder failed", error);
    }
  };

  const copyFile = (note: Note) => {
    setClipboardItem({ kind: "file", noteId: note.id, folderPath: note.folderPath || "", fileName: note.fileName });
    toast({
      title: t("sidebar.copyAction"),
      description: note.fileName || "File copied to clipboard",
    });
  };

  const copyFiles = (targetNotes: Note[]) => {
    const noteIds = targetNotes.map((n) => n.id);
    if (noteIds.length === 0) return;
    setClipboardItem({ kind: "file-batch", noteIds, folderPath: "" });
    toast({
      title: t("sidebar.copyAction"),
      description: `${noteIds.length} files copied to clipboard`,
    });
  };

  const copyFolder = (folderPath: string) => {
    setClipboardItem({ kind: "folder", folderPath });
    const segments = folderPath.split("/").filter(Boolean);
    const folderName = segments[segments.length - 1] || folderPath;
    toast({
      title: t("sidebar.copyAction"),
      description: `Folder '${folderName}' copied to clipboard`,
    });
  };

  const pasteIntoFolder = async (rawTargetFolderPath?: string) => {
    if (!clipboardItem) return;

    const targetFolderPath = (rawTargetFolderPath === "__opened_root__" ? "" : rawTargetFolderPath) || "";

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.copyFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          if (clipboardItem.kind === "file" && clipboardItem.noteId) {
            const sourceNote = notes.find((n) => n.id === clipboardItem.noteId);
            if (sourceNote?.fileName) {
              const sourceFolder = (sourceNote.folderPath === "__opened_root__" ? "" : sourceNote.folderPath) || "";
              const sourceFullPath = sourceFolder
                ? `${saved.folderPath}/${sourceFolder}/${sourceNote.fileName}`
                : `${saved.folderPath}/${sourceNote.fileName}`;
              const targetFullPath = targetFolderPath
                ? `${saved.folderPath}/${targetFolderPath}/${sourceNote.fileName}`
                : `${saved.folderPath}/${sourceNote.fileName}`;

              await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath });
            }
          }

          if (clipboardItem.kind === "file-batch" && clipboardItem.noteIds?.length) {
            const sourceNotes = clipboardItem.noteIds
              .map((id) => notes.find((n) => n.id === id))
              .filter((n): n is Note => Boolean(n && n.fileName));

            for (const sourceNote of sourceNotes) {
              if (!sourceNote.fileName) continue;
              const sourceFolder = (sourceNote.folderPath === "__opened_root__" ? "" : sourceNote.folderPath) || "";
              const sourceFullPath = sourceFolder
                ? `${saved.folderPath}/${sourceFolder}/${sourceNote.fileName}`
                : `${saved.folderPath}/${sourceNote.fileName}`;
              const targetFullPath = targetFolderPath
                ? `${saved.folderPath}/${targetFolderPath}/${sourceNote.fileName}`
                : `${saved.folderPath}/${sourceNote.fileName}`;

              await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath });
            }
          }

          const prevFolderPaths = openedFolderPaths;
          let pastedSourceFolder = "";
          let pastedFolderName = "";
          if (clipboardItem.kind === "folder" && clipboardItem.folderPath) {
            const sourceFolder = (clipboardItem.folderPath === "__opened_root__" ? "" : clipboardItem.folderPath) || "";
            const folderName = sourceFolder.split("/").filter(Boolean).pop() || sourceFolder;
            const sourceFullPath = `${saved.folderPath}/${sourceFolder}`;
            const targetFullPath = targetFolderPath
              ? `${saved.folderPath}/${targetFolderPath}/${folderName}`
              : `${saved.folderPath}/${folderName}`;

            const ok = await electronAPI.copyFileOrFolder({ sourceFullPath, targetFullPath });
            if (ok) {
              pastedSourceFolder = sourceFolder;
              pastedFolderName = folderName;
            }
          }

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
          if (pastedSourceFolder && pastedFolderName) {
            const pastedTargetFolderPath = resolveCopiedFolderRelativePath(
              targetFolderPath,
              pastedFolderName,
              prevFolderPaths,
              folderPaths
            );
            copyFolderIcons(pastedSourceFolder, pastedTargetFolderPath);
          }
          setOpenedFolderPaths(folderPaths);

          const currentNotes = notesRef.current;
          const existingByPath = new Map(
            currentNotes
              .filter((n) => n.fileName)
              .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
          );

          const nextItems = entries.map((e: any) => {
            const relPath = e.relativePath;
            const existing = existingByPath.get(relPath);
            return mapTreeEntryToItem(e, existing);
          });

          const nextNotes = replaceNotes(nextItems);
          recordHandledWorkspaceStructure(nextNotes, folderPaths);
          if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
            scheduleWorkspaceSync(600);
          }
          toast({
            title: t("sidebar.pasteAction"),
            description: targetFolderPath ? `Pasted into '${targetFolderPath}'` : "Pasted into workspace",
          });
          return;
        }
      } catch (error) {
        console.error("Electron paste failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    const normalizedTarget = targetFolderPath ?? "";
    try {
      const targetDir = await getDirectoryHandleByPath(normalizedTarget);
      if (!targetDir) return;

      if (clipboardItem.kind === "file" && clipboardItem.noteId) {
        const sourceNote = notes.find((n) => n.id === clipboardItem.noteId);
        if (!sourceNote?.fileName) return;

        const sourceDir = await getDirectoryHandleByPath(sourceNote.folderPath || "");
        if (!sourceDir) return;

        const sourceHandle = await sourceDir.getFileHandle(sourceNote.fileName);
        const dotIndex = sourceNote.fileName.lastIndexOf(".");
        const base = dotIndex > 0 ? sourceNote.fileName.slice(0, dotIndex) : sourceNote.fileName;
        const ext = dotIndex > 0 ? sourceNote.fileName.slice(dotIndex) : ".txt";

        let desiredName = sourceNote.fileName;
        try {
          await targetDir.getFileHandle(desiredName, { create: false });
          desiredName = `${base}-copy${ext}`;
        } catch {
          // File does not exist yet
        }
        const targetName = await resolveUniqueFileName(targetDir, desiredName);
        await copyFileHandleToDirectory(sourceHandle, targetDir, targetName);
      }

      if (clipboardItem.kind === "file-batch" && clipboardItem.noteIds?.length) {
        const sourceNotes = clipboardItem.noteIds
          .map((id) => notes.find((n) => n.id === id))
          .filter((n): n is Note => Boolean(n && n.fileName));

        for (const sourceNote of sourceNotes) {
          if (!sourceNote.fileName) continue;
          const sourceDir = await getDirectoryHandleByPath(sourceNote.folderPath || "");
          if (!sourceDir) continue;

          const sourceHandle = await sourceDir.getFileHandle(sourceNote.fileName);
          const dotIndex = sourceNote.fileName.lastIndexOf(".");
          const base = dotIndex > 0 ? sourceNote.fileName.slice(0, dotIndex) : sourceNote.fileName;
          const ext = dotIndex > 0 ? sourceNote.fileName.slice(dotIndex) : ".txt";

          let desiredName = sourceNote.fileName;
          try {
            await targetDir.getFileHandle(desiredName, { create: false });
            desiredName = `${base}-copy${ext}`;
          } catch {
            // File does not exist yet
          }
          const targetName = await resolveUniqueFileName(targetDir, desiredName);
          await copyFileHandleToDirectory(sourceHandle, targetDir, targetName);
        }
      }

      if (clipboardItem.kind === "folder") {
        if (normalizedTarget === clipboardItem.folderPath || normalizedTarget.startsWith(`${clipboardItem.folderPath}/`)) {
          return;
        }

        const segments = clipboardItem.folderPath.split("/").filter(Boolean);
        const sourceName = segments[segments.length - 1];
        if (!sourceName) return;

        const sourceDir = await getDirectoryHandleByPath(clipboardItem.folderPath);
        if (!sourceDir) return;
        const pastedFolderName = await copyDirectoryRecursive(sourceDir, targetDir, sourceName);
        const pastedFolderPath = normalizedTarget ? `${normalizedTarget}/${pastedFolderName}` : pastedFolderName;
        copyFolderIcons(clipboardItem.folderPath, pastedFolderPath);
      }

      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Paste failed", error);
    }
  };

  const moveFileToFolder = async (note: Note, targetFolderPath: string) => {
    if (!note.fileName) return;
    const sourcePath = note.folderPath || "";
    if (sourcePath === targetFolderPath) return;

    const oldRelPath = getRelativePath(sourcePath, note.fileName);
    trackDeletedRelativePath(oldRelPath);

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.renameFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const existingInTarget = getExistingFileNamesInFolder(
            targetFolderPath,
            notesRef.current,
            note.id
          );
          const targetName = await resolveUniqueFileNameAsync(note.fileName, async (candidate) => {
            if (existingInTarget.has(candidate.toLowerCase())) return true;
            if (electronAPI.fileExists) {
              const candidateFullPath = targetFolderPath
                ? `${saved.folderPath}/${targetFolderPath}/${candidate}`
                : `${saved.folderPath}/${candidate}`;
              return Boolean(await electronAPI.fileExists(candidateFullPath));
            }
            return false;
          });
          const oldFullPath = sourcePath
            ? `${saved.folderPath}/${sourcePath}/${note.fileName}`
            : `${saved.folderPath}/${note.fileName}`;
          const newFullPath = targetFolderPath
            ? `${saved.folderPath}/${targetFolderPath}/${targetName}`
            : `${saved.folderPath}/${targetName}`;

          const ok = await electronAPI.renameFileOrFolder({ oldFullPath, newFullPath });
          if (ok) {
            const newRelPath = getRelativePath(targetFolderPath, targetName);
            updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
            updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
            void renameNoteVersionHistory(oldRelPath, newRelPath, note.id, null);
            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = e.relativePath;
              const existing = existingByPath.get(relPath);
              const isMoved = relPath === (targetFolderPath ? `${targetFolderPath}/${targetName}` : targetName);
              return mapTreeEntryToItem(
                e,
                existing,
                isMoved ? note.id : undefined,
                isMoved ? note.driveFileId : undefined
              );
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              void moveDriveNote({
                note,
                oldFolderPath: sourcePath,
                oldFileName: note.fileName,
                newFolderPath: targetFolderPath,
                newFileName: targetName,
              }).then((driveId) => {
                if (driveId && driveId !== note.driveFileId) {
                  updateNote(note.id, { driveFileId: driveId });
                }
              });
            }
            if (targetName !== note.fileName) {
              toast({
                title: t("sidebar.fileNameExistsTitle"),
                description: t("sidebar.fileRenamedToAvoidOverwrite", {
                  original: note.fileName,
                  renamed: targetName,
                }),
                duration: 4000,
              });
            }
            return;
          }
          clearDeletedRelativePath(oldRelPath);
        }
      } catch (error) {
        console.error("Electron move file failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      const sourceDir = await getDirectoryHandleByPath(sourcePath);
      const targetDir = await getDirectoryHandleByPath(targetFolderPath);
      if (!sourceDir || !targetDir) return;

      const sourceHandle = await sourceDir.getFileHandle(note.fileName);
      const targetName = await resolveUniqueFileName(targetDir, note.fileName);
      const newRelPath = getRelativePath(targetFolderPath, targetName);
      clearDeletedRelativePath(newRelPath);

      await copyFileHandleToDirectory(sourceHandle, targetDir, targetName);
      const targetHandle = await targetDir.getFileHandle(targetName);
      await setStoredFileHandle(note.id, targetHandle);
      updateNote(note.id, {
        folderPath: targetFolderPath,
        fileName: targetName,
      });
      updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
      updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
      void renameNoteVersionHistory(oldRelPath, newRelPath, note.id, openedRootDirHandle);

      await sourceDir.removeEntry(note.fileName);
      const updatedWebNotes = notesRef.current.map((n) =>
        n.id === note.id ? { ...n, folderPath: targetFolderPath, fileName: targetName } : n
      );
      recordHandledWorkspaceStructure(updatedWebNotes, openedFolderPathsRef.current);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void moveDriveNote({
          note,
          oldFolderPath: sourcePath,
          oldFileName: note.fileName,
          newFolderPath: targetFolderPath,
          newFileName: targetName,
        }).then((driveId) => {
          if (driveId && driveId !== note.driveFileId) {
            updateNote(note.id, { driveFileId: driveId });
          }
        });
      }
      await syncFolderFromDisk(openedRootDirHandle, newRelPath);
    } catch (error) {
      console.error("Move file failed", error);
      clearDeletedRelativePath(oldRelPath);
    }
  };

  const moveFilesToFolder = async (targetNotes: Note[], targetFolderPath: string) => {
    const validNotes = targetNotes.filter(
      (n) => n.fileName && (n.folderPath || "") !== targetFolderPath
    );
    if (validNotes.length === 0) return;

    if (validNotes.length === 1) {
      await moveFileToFolder(validNotes[0], targetFolderPath);
      return;
    }

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.renameFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const movedNameById = new Map<string, string>();
          const existingInTarget = getExistingFileNamesInFolder(targetFolderPath, notesRef.current);
          for (const note of validNotes) {
            const sourcePath = note.folderPath || "";
            const oldRelPath = getRelativePath(sourcePath, note.fileName!);
            trackDeletedRelativePath(oldRelPath);

            const targetName = await resolveUniqueFileNameAsync(note.fileName!, async (candidate) => {
              if (existingInTarget.has(candidate.toLowerCase())) return true;
              if (electronAPI.fileExists) {
                const candidateFullPath = targetFolderPath
                  ? `${saved.folderPath}/${targetFolderPath}/${candidate}`
                  : `${saved.folderPath}/${candidate}`;
                return Boolean(await electronAPI.fileExists(candidateFullPath));
              }
              return false;
            });

            const oldFullPath = sourcePath
              ? `${saved.folderPath}/${sourcePath}/${note.fileName}`
              : `${saved.folderPath}/${note.fileName}`;
            const newFullPath = targetFolderPath
              ? `${saved.folderPath}/${targetFolderPath}/${targetName}`
              : `${saved.folderPath}/${targetName}`;

            const ok = await electronAPI.renameFileOrFolder({ oldFullPath, newFullPath });
            if (ok) {
              existingInTarget.add(targetName.toLowerCase());
              movedNameById.set(note.id, targetName);
              const newRelPath = getRelativePath(targetFolderPath, targetName);
              updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
              updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
              void renameNoteVersionHistory(oldRelPath, newRelPath, note.id, null);
            } else {
              clearDeletedRelativePath(oldRelPath);
            }
          }

          if (movedNameById.size > 0) {
            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = e.relativePath;
              const existing = existingByPath.get(relPath);
              const movedNote = validNotes.find((vn) => {
                const resolvedName = movedNameById.get(vn.id);
                if (!resolvedName) return false;
                return relPath === (targetFolderPath ? `${targetFolderPath}/${resolvedName}` : resolvedName);
              });
              return mapTreeEntryToItem(
                e,
                existing,
                movedNote ? movedNote.id : undefined,
                movedNote ? movedNote.driveFileId : undefined
              );
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              const movePayload = validNotes
                .filter((vn) => movedNameById.has(vn.id))
                .map((vn) => ({
                  note: vn,
                  oldFolderPath: vn.folderPath || "",
                  oldFileName: vn.fileName!,
                  newFolderPath: targetFolderPath,
                  newFileName: movedNameById.get(vn.id)!,
                }));
              void moveDriveNotes(movePayload);
            }
            toast({
              title: t("sidebar.filesMovedTitle"),
              description: t("sidebar.filesMoved", { count: movedNameById.size }),
              duration: 2500,
            });
            return;
          }
        }
      } catch (error) {
        console.error("Electron move files failed", error);
      }
    }

    if (openedRootDirHandle) {
      try {
        const targetDir = await getDirectoryHandleByPath(targetFolderPath);
        if (!targetDir) return;

        let movedCount = 0;
        const movedWebDriveItems: Array<{
          note: Note;
          oldFolderPath: string;
          oldFileName: string;
          newFolderPath: string;
          newFileName: string;
        }> = [];
        for (const note of validNotes) {
          const sourcePath = note.folderPath || "";
          const oldRelPath = getRelativePath(sourcePath, note.fileName!);
          trackDeletedRelativePath(oldRelPath);

          const sourceDir = await getDirectoryHandleByPath(sourcePath);
          if (!sourceDir) continue;

          const sourceHandle = await sourceDir.getFileHandle(note.fileName!);
          const targetName = await resolveUniqueFileName(targetDir, note.fileName!);
          const newRelPath = getRelativePath(targetFolderPath, targetName);
          clearDeletedRelativePath(newRelPath);

          await copyFileHandleToDirectory(sourceHandle, targetDir, targetName);
          const targetHandle = await targetDir.getFileHandle(targetName);
          await setStoredFileHandle(note.id, targetHandle);
          updateNote(note.id, {
            folderPath: targetFolderPath,
            fileName: targetName,
          });
          updateWorkspaceSharedState((prev) => renameSharedFilePath(prev, oldRelPath, newRelPath));
          updateWorkspaceRecentFiles((prev) => renameRecentFilePath(prev, oldRelPath, newRelPath));
          void renameNoteVersionHistory(oldRelPath, newRelPath, note.id, openedRootDirHandle);

          await sourceDir.removeEntry(note.fileName!);
          movedWebDriveItems.push({
            note,
            oldFolderPath: sourcePath,
            oldFileName: note.fileName!,
            newFolderPath: targetFolderPath,
            newFileName: targetName,
          });
          movedCount++;
        }

        if (movedCount > 0) {
          const movedMap = new Map(movedWebDriveItems.map((m) => [m.note.id, m] as const));
          const updatedWebNotes = notesRef.current.map((n) => {
            const moved = movedMap.get(n.id);
            return moved ? { ...n, folderPath: moved.newFolderPath, fileName: moved.newFileName } : n;
          });
          recordHandledWorkspaceStructure(updatedWebNotes, openedFolderPathsRef.current);
          if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
            void moveDriveNotes(movedWebDriveItems);
          }
          await syncFolderFromDisk(openedRootDirHandle);
          toast({
            title: t("sidebar.filesMovedTitle"),
            description: t("sidebar.filesMoved", { count: movedCount }),
            duration: 2500,
          });
        }
      } catch (error) {
        console.error("Move files failed", error);
      }
      return;
    }

    // Fallback for mock/in-memory notes
    let count = 0;
    for (const note of validNotes) {
      updateNote(note.id, { folderPath: targetFolderPath });
      count++;
    }
    if (count > 0) {
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void moveDriveNotes(
          validNotes.map((note) => ({
            note,
            oldFolderPath: note.folderPath || "",
            oldFileName: note.fileName!,
            newFolderPath: targetFolderPath,
            newFileName: note.fileName!,
          }))
        );
      }
      toast({
        title: t("sidebar.filesMovedTitle"),
        description: t("sidebar.filesMoved", { count }),
        duration: 2500,
      });
    }
  };

  const moveFolderToFolder = async (sourceFolderPath: string, targetFolderPath: string) => {
    if (!sourceFolderPath) return;
    if (sourceFolderPath === targetFolderPath || targetFolderPath.startsWith(`${sourceFolderPath}/`)) return;

    const folderName = sourceFolderPath.split("/").filter(Boolean).pop() || sourceFolderPath;
    const newFolderPath = targetFolderPath
      ? `${targetFolderPath}/${folderName}`
      : folderName;

    const notesInFolder = notes.filter(
      (n) => n.folderPath === sourceFolderPath || n.folderPath?.startsWith(`${sourceFolderPath}/`)
    );

    notesInFolder.forEach((n) => {
      if (n.fileName) {
        const oldRelPath = getRelativePath(n.folderPath || "", n.fileName);
        trackDeletedRelativePath(oldRelPath);
      }
    });

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.renameFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const existingFolderLower = new Set(openedFolderPaths.map((p) => p.toLowerCase()));
          const targetFolderName = await resolveUniqueFolderNameAsync(folderName, async (candidate) => {
            const candidateRel = targetFolderPath ? `${targetFolderPath}/${candidate}` : candidate;
            if (existingFolderLower.has(candidateRel.toLowerCase())) return true;
            if (electronAPI.fileExists) {
              const candidateFullPath = targetFolderPath
                ? `${saved.folderPath}/${targetFolderPath}/${candidate}`
                : `${saved.folderPath}/${candidate}`;
              return Boolean(await electronAPI.fileExists(candidateFullPath));
            }
            return false;
          });
          const resolvedNewFolderPath = targetFolderPath
            ? `${targetFolderPath}/${targetFolderName}`
            : targetFolderName;
          const oldFullPath = `${saved.folderPath}/${sourceFolderPath}`;
          const newFullPath = targetFolderPath
            ? `${saved.folderPath}/${targetFolderPath}/${targetFolderName}`
            : `${saved.folderPath}/${targetFolderName}`;

          const ok = await electronAPI.renameFileOrFolder({ oldFullPath, newFullPath });
          if (ok) {
            moveFolderIcons(sourceFolderPath, resolvedNewFolderPath);
            updateWorkspaceSharedState((prev) => renameSharedFolderPath(prev, sourceFolderPath, resolvedNewFolderPath));
            updateWorkspaceRecentFiles((prev) => renameRecentFolderPath(prev, sourceFolderPath, resolvedNewFolderPath));
            const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
            setOpenedFolderPaths(folderPaths);

            const currentNotes = notesRef.current;
            const existingByPath = new Map(
              currentNotes
                .filter((n) => n.fileName)
                .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
            );

            const nextItems = entries.map((e: any) => {
              const relPath = (e.relativePath || "").replace(/\\/g, "/");
              let existing = existingByPath.get(relPath);
              if (
                !existing &&
                (relPath === resolvedNewFolderPath || relPath.startsWith(`${resolvedNewFolderPath}/`))
              ) {
                const oldMappedPath = `${sourceFolderPath}${relPath.slice(resolvedNewFolderPath.length)}`;
                existing = existingByPath.get(oldMappedPath);
              }
              return mapTreeEntryToItem(e, existing);
            });

            const nextNotes = replaceNotes(nextItems);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              void moveDriveFolder(sourceFolderPath, targetFolderPath, targetFolderName);
            }
            return;
          }
        }
      } catch (error) {
        console.error("Electron move folder failed", error);
      }
    }

    if (!openedRootDirHandle) return;

    try {
      const sourceSegments = sourceFolderPath.split("/").filter(Boolean);
      const sourceName = sourceSegments[sourceSegments.length - 1];
      if (!sourceName) return;

      let sourceParentDir = openedRootDirHandle;
      for (const segment of sourceSegments.slice(0, -1)) {
        sourceParentDir = await sourceParentDir.getDirectoryHandle(segment);
      }

      const sourceDir = await sourceParentDir.getDirectoryHandle(sourceName);
      const targetDir = await getDirectoryHandleByPath(targetFolderPath);
      if (!targetDir) return;

      const movedWebFolderName = await copyDirectoryRecursive(sourceDir, targetDir, sourceName);
      await sourceParentDir.removeEntry(sourceName, { recursive: true });
      const resolvedWebNewFolderPath = targetFolderPath
        ? `${targetFolderPath}/${movedWebFolderName}`
        : movedWebFolderName;
      moveFolderIcons(sourceFolderPath, resolvedWebNewFolderPath);
      updateWorkspaceSharedState((prev) => renameSharedFolderPath(prev, sourceFolderPath, resolvedWebNewFolderPath));
      updateWorkspaceRecentFiles((prev) => renameRecentFolderPath(prev, sourceFolderPath, resolvedWebNewFolderPath));
      const updatedWebFolders = openedFolderPathsRef.current.map((p) =>
        p === sourceFolderPath || p.startsWith(`${sourceFolderPath}/`)
          ? `${resolvedWebNewFolderPath}${p.slice(sourceFolderPath.length)}`
          : p
      );
      const updatedWebNotes = notesRef.current.map((n) => {
        if (n.folderPath === sourceFolderPath || n.folderPath?.startsWith(`${sourceFolderPath}/`)) {
          const suffix = (n.folderPath || "").slice(sourceFolderPath.length);
          return { ...n, folderPath: `${resolvedWebNewFolderPath}${suffix}`.replace(/^\/+/, "") };
        }
        return n;
      });
      recordHandledWorkspaceStructure(updatedWebNotes, updatedWebFolders);
      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void moveDriveFolder(sourceFolderPath, targetFolderPath, movedWebFolderName);
      }
      await syncFolderFromDisk(openedRootDirHandle);
    } catch (error) {
      console.error("Move folder failed", error);
    }
  };

  const enrichNoteForTrash = useCallback(
    (
      note: Note,
      preDeleteSharedState: WorkspaceSharedState,
      deletedFolderPath?: string
    ): Note & Partial<Pick<TrashedNote, "sharedViaFolder" | "trashedSharedFolder">> => {
      const shareStatus = getNoteShareStatus(note, preDeleteSharedState);
      const directIsShared = shareStatus.isDirect ? true : undefined;
      const directDriveId = shareStatus.isDirect ? (shareStatus.driveId || note.driveFileId) : note.driveFileId;
      const directShareLink = shareStatus.isDirect ? (shareStatus.shareLink || note.driveShareLink) : note.driveShareLink;

      let sharedViaFolder: string | undefined;
      let trashedSharedFolder: TrashedNote["trashedSharedFolder"];

      if (!shareStatus.isDirect && shareStatus.isShared && shareStatus.inheritedFrom) {
        sharedViaFolder = shareStatus.inheritedFrom;
      }

      if (deletedFolderPath) {
        const normDeletedLower = normalizeSharedPath(deletedFolderPath).toLowerCase();
        const noteFolderNorm = normalizeSharedPath(note.folderPath);
        const segments = noteFolderNorm ? noteFolderNorm.split("/").filter(Boolean) : [];
        for (let len = segments.length; len >= 1; len--) {
          const candidate = segments.slice(0, len).join("/");
          const candLower = candidate.toLowerCase();
          if (candLower === normDeletedLower || candLower.startsWith(`${normDeletedLower}/`)) {
            const folderStatus = getFolderShareStatus(candidate, preDeleteSharedState);
            if (folderStatus.isDirect) {
              sharedViaFolder = sharedViaFolder || candidate;
              trashedSharedFolder = {
                folderPath: candidate,
                driveId: folderStatus.driveId,
                shareLink: folderStatus.shareLink,
              };
              break;
            }
          }
        }
      }

      return {
        ...note,
        ...(directIsShared ? { isShared: true, driveFileId: directDriveId, driveShareLink: directShareLink } : {}),
        ...(sharedViaFolder ? { sharedViaFolder } : {}),
        ...(trashedSharedFolder ? { trashedSharedFolder } : {}),
      };
    },
    []
  );

  const deleteFileInFolder = async (note: { id: string; folderPath?: string; fileName?: string; title?: string }) => {
    const targetNote = notesRef.current.find((n) => n.id === note.id) || (note as Note);
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath && targetNote.fileName) {
          const preDeleteSharedState = workspaceSharedStateRef.current;
          const fullPath = targetNote.folderPath
            ? `${saved.folderPath}/${targetNote.folderPath}/${targetNote.fileName}`
            : `${saved.folderPath}/${targetNote.fileName}`;

          const isImg =
            targetNote.fileType === "image" ||
            /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(targetNote.fileName || "");
          const isBinary =
            targetNote.fileType === "binary" ||
            /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(targetNote.fileName || "");

          let contentToTrash = targetNote.content;
          if ((isImg || isBinary) && (!contentToTrash || !contentToTrash.startsWith("data:"))) {
            if (isImg && electronAPI.readImageDataUrl) {
              const dataUrl = await electronAPI.readImageDataUrl(fullPath);
              if (dataUrl) contentToTrash = dataUrl;
            }
            if (!contentToTrash && electronAPI.readFileBase64) {
              const b64 = await electronAPI.readFileBase64(fullPath);
              if (b64) {
                const mime = getMimeType(targetNote.fileName || "");
                contentToTrash = `data:${mime};base64,${b64}`;
              }
            }
          } else if (!contentToTrash && electronAPI.readFileContent) {
            const text = await electronAPI.readFileContent(fullPath);
            if (typeof text === "string") contentToTrash = text;
          }

          const relPath = getRelativePath(targetNote.folderPath || "", targetNote.fileName);
          clearNoteVersionHistory(targetNote.id, relPath, openedRootDirHandle);
          if (settings.fileIcons?.[relPath]) {
            removeFileIcon(relPath);
          }
          removeTabFromSplitPane(targetNote.id);
          clearNoteEditorHistory(targetNote.id);
          closeTab(targetNote.id, notes.map((item) => item.id));
          deleteNote(targetNote.id);
          updateWorkspaceSharedState((prev) => removeSharedFilePath(prev, relPath));
          updateWorkspaceRecentFiles((prev) => removeRecentFilePath(prev, relPath));

          moveToTrash(
            enrichNoteForTrash(
              {
                ...targetNote,
                content: contentToTrash || "",
                fileType: isImg ? "image" : isBinary ? "binary" : targetNote.fileType,
              },
              preDeleteSharedState
            )
          );

          await electronAPI.deleteFileOrFolder(fullPath);

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
          setOpenedFolderPaths(folderPaths);

          const currentNotes = notesRef.current;
          const existingByPath = new Map(
            currentNotes
              .filter((n) => n.fileName)
              .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
          );

          const nextItems = entries.map((e: any) => {
            const rPath = e.relativePath;
            const existing = existingByPath.get(rPath);
            return mapTreeEntryToItem(e, existing);
          });

          const nextNotes = replaceNotes(nextItems);
          recordHandledWorkspaceStructure(nextNotes, folderPaths);
          removeTabsForDeletedNotes(new Set(nextItems.map((n) => n.id)));
          if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
            void trashDriveNote({
              driveFileId: targetNote.driveFileId,
              noteId: targetNote.id,
              folderPath: targetNote.folderPath,
              fileName: targetNote.fileName,
            });
          }

          const deletedFileName = targetNote.fileName || targetNote.title || t("editor.untitled");
          toast({
            title: t("trash.title"),
            description: t("trash.movedToTrash", { file: deletedFileName }),
            action: (
              <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash([targetNote.id])}>
                {t("trash.undo")}
              </ToastAction>
            ),
          });
          return;
        }
      } catch (error) {
        console.error("Electron delete file failed", error);
      }
    }

    if (openedRootDirHandle && targetNote.fileName) {
      const relPath = getRelativePath(targetNote.folderPath || "", targetNote.fileName);
      trackDeletedRelativePath(relPath);
    }

    handleDeleteNote(targetNote.id);
  };

  const deleteFilesInFolder = async (targetNotes: Note[]) => {
    if (targetNotes.length === 0) return;

    const preDeleteSharedState = workspaceSharedStateRef.current;
    updateWorkspaceSharedState((prev) => {
      let next = prev;
      for (const n of targetNotes) {
        if (n.fileName) {
          next = removeSharedFilePath(next, getRelativePath(n.folderPath || "", n.fileName));
        }
      }
      return next;
    });
    updateWorkspaceRecentFiles((prev) => {
      let next = prev;
      for (const n of targetNotes) {
        if (n.fileName) {
          next = removeRecentFilePath(next, getRelativePath(n.folderPath || "", n.fileName));
        }
      }
      return next;
    });

    const count = targetNotes.length;
    const shouldTrashOnDrive = settings.storageMode === "gdrive" && isGoogleDriveConnected();
    const driveTrashTargets = targetNotes.map((n) => ({
      driveFileId: n.driveFileId,
      noteId: n.id,
      folderPath: n.folderPath,
      fileName: n.fileName,
    }));
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        const saved = await electronAPI.getSavedWorkspace();
        if (saved?.folderPath) {
          const notesToTrash: Array<Note & Partial<Pick<TrashedNote, "sharedViaFolder" | "trashedSharedFolder">>> = [];
          for (const n of targetNotes) {
            if (n.fileName) {
              const fullPath = n.folderPath
                ? `${saved.folderPath}/${n.folderPath}/${n.fileName}`
                : `${saved.folderPath}/${n.fileName}`;

              const isImg =
                n.fileType === "image" ||
                /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(n.fileName || "");
              const isBinary =
                n.fileType === "binary" ||
                /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(n.fileName || "");

              let contentToTrash = n.content;
              if ((isImg || isBinary) && (!contentToTrash || !contentToTrash.startsWith("data:"))) {
                if (isImg && electronAPI.readImageDataUrl) {
                  const dataUrl = await electronAPI.readImageDataUrl(fullPath);
                  if (dataUrl) contentToTrash = dataUrl;
                }
                if (!contentToTrash && electronAPI.readFileBase64) {
                  const b64 = await electronAPI.readFileBase64(fullPath);
                  if (b64) {
                    const mime = getMimeType(n.fileName || "");
                    contentToTrash = `data:${mime};base64,${b64}`;
                  }
                }
              } else if (!contentToTrash && electronAPI.readFileContent) {
                const text = await electronAPI.readFileContent(fullPath);
                if (typeof text === "string") contentToTrash = text;
              }

              notesToTrash.push(
                enrichNoteForTrash(
                  {
                    ...n,
                    content: contentToTrash || "",
                    fileType: isImg ? "image" : isBinary ? "binary" : n.fileType,
                  },
                  preDeleteSharedState
                )
              );

              await electronAPI.deleteFileOrFolder(fullPath);
            }
            removeTabFromSplitPane(n.id);
            clearNoteEditorHistory(n.id);
            closeTab(n.id, notes.map((item) => item.id));
            deleteNote(n.id);
          }
          if (notesToTrash.length > 0) {
            moveToTrash(notesToTrash);
          }

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
          setOpenedFolderPaths(folderPaths);

          const currentNotes = notesRef.current;
          const existingByPath = new Map(
            currentNotes
              .filter((n) => n.fileName)
              .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
          );

          const nextItems = entries.map((e: any) => {
            const relPath = e.relativePath;
            const existing = existingByPath.get(relPath);
            return mapTreeEntryToItem(e, existing);
          });

          const nextNotes = replaceNotes(nextItems);
          recordHandledWorkspaceStructure(nextNotes, folderPaths);
          removeTabsForDeletedNotes(new Set(nextItems.map((n) => n.id)));
          if (shouldTrashOnDrive) {
            void trashDriveNotes(driveTrashTargets);
          }
          toast({
            title: t("trash.title"),
            description: t("trash.movedBatchToTrash", { count }),
            action: (
              <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash(targetNotes.map((n) => n.id))}>
                {t("trash.undo")}
              </ToastAction>
            ),
          });
          return;
        }
      } catch (error) {
        console.error("Electron delete batch files failed", error);
      }
    }

    if (openedRootDirHandle) {
      if (shouldTrashOnDrive) {
        void trashDriveNotes(driveTrashTargets);
      }
      const deletedIdsSet = new Set(targetNotes.map((n) => n.id));
      recordHandledWorkspaceStructure(
        notesRef.current.filter((n) => !deletedIdsSet.has(n.id)),
        openedFolderPathsRef.current
      );
      void (async () => {
        const notesToTrash: Array<Note & Partial<Pick<TrashedNote, "sharedViaFolder" | "trashedSharedFolder">>> = [];
        const relPaths = new Set<string>();
        for (const n of targetNotes) {
          if (n.fileName) {
            const relPath = getRelativePath(n.folderPath || "", n.fileName);
            relPaths.add(relPath);
            trackDeletedRelativePath(relPath);
            try {
              let targetDir = openedRootDirHandle;
              const segments = (n.folderPath ?? "").split("/").filter(Boolean);
              for (const segment of segments) {
                targetDir = await targetDir.getDirectoryHandle(segment, { create: false });
              }
              await requestPermissionIfAvailable(targetDir, "readwrite");
              let contentToTrash = n.content;
              const isImg = n.fileType === "image" || /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(n.fileName);
              const isBinary = n.fileType === "binary" || /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(n.fileName);
              try {
                const fh = await targetDir.getFileHandle(n.fileName);
                const f = await fh.getFile();
                if (isImg || isBinary) {
                  const reader = new FileReader();
                  const dataUrl = await new Promise<string>((resolve) => {
                    reader.onload = () => resolve(reader.result as string);
                    reader.readAsDataURL(f);
                  });
                  if (dataUrl) contentToTrash = dataUrl;
                } else if (!contentToTrash) {
                  contentToTrash = await f.text();
                }
              } catch { /* ignore */ }
              notesToTrash.push(
                enrichNoteForTrash(
                  {
                    ...n,
                    content: contentToTrash || "",
                    fileType: isImg ? "image" : isBinary ? "binary" : n.fileType,
                  },
                  preDeleteSharedState
                )
              );
              await targetDir.removeEntry(n.fileName);
            } catch (err) {
              console.warn("Disk file delete error:", err);
            }
          }
          removeTabFromSplitPane(n.id);
          clearNoteEditorHistory(n.id);
          closeTab(n.id, notes.map((item) => item.id));
          deleteNote(n.id);
        }
        if (notesToTrash.length > 0) {
          moveToTrash(notesToTrash);
        }
        await syncFolderFromDisk(openedRootDirHandle, relPaths);
      })();

      toast({
        title: t("trash.title"),
        description: t("trash.movedBatchToTrash", { count }),
        action: (
          <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash(targetNotes.map((n) => n.id))}>
            {t("trash.undo")}
          </ToastAction>
        ),
      });
      return;
    }

    targetNotes.forEach((n) => {
      if (n.fileName) {
        trackDeletedRelativePath(getRelativePath(n.folderPath || "", n.fileName));
      }
      removeTabFromSplitPane(n.id);
      clearNoteEditorHistory(n.id);
      closeTab(n.id, notes.map((item) => item.id));
      deleteNote(n.id);
    });
    if (shouldTrashOnDrive) {
      void trashDriveNotes(driveTrashTargets);
    }
    moveToTrash(targetNotes.map((n) => enrichNoteForTrash(n, preDeleteSharedState)));

    toast({
      title: t("trash.title"),
      description: t("trash.movedBatchToTrash", { count }),
      action: (
        <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash(targetNotes.map((n) => n.id))}>
          {t("trash.undo")}
        </ToastAction>
      ),
    });
  };

  const deleteFolderInFolder = async (folderPath: string) => {
    if (!folderPath) return;

    const preDeleteSharedState = workspaceSharedStateRef.current;
    removeFolderIconsTree(folderPath);
    updateWorkspaceSharedState((prev) => removeSharedFolderPath(prev, folderPath, { cascadeChildren: true }));
    updateWorkspaceRecentFiles((prev) => removeRecentFolderPath(prev, folderPath));

    const folderName = folderPath.split("/").filter(Boolean).pop() || folderPath;
    const notesInFolder = notes.filter(
      (n) => n.folderPath === folderPath || n.folderPath?.startsWith(`${folderPath}/`)
    );

    const relPaths = new Set<string>();
    const electronAPI = window.electronAPI;
    const saved = electronAPI?.getSavedWorkspace ? await electronAPI.getSavedWorkspace() : null;

    const notesToTrash: Array<Note & Partial<Pick<TrashedNote, "sharedViaFolder" | "trashedSharedFolder">>> = [];
    for (const n of notesInFolder) {
      if (n.fileName) {
        const relPath = getRelativePath(n.folderPath || "", n.fileName);
        relPaths.add(relPath);
        trackDeletedRelativePath(relPath);
      }
      removeTabFromSplitPane(n.id);
      clearNoteEditorHistory(n.id);
      closeTab(n.id, notes.map((item) => item.id));

      const isImg =
        n.fileType === "image" ||
        /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(n.fileName || "");
      const isBinary =
        n.fileType === "binary" ||
        /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(n.fileName || "");

      let contentToTrash = n.content;
      if (saved?.folderPath && n.fileName) {
        const fullPath = n.folderPath
          ? `${saved.folderPath}/${n.folderPath}/${n.fileName}`
          : `${saved.folderPath}/${n.fileName}`;
        if ((isImg || isBinary) && (!contentToTrash || !contentToTrash.startsWith("data:"))) {
          if (isImg && electronAPI?.readImageDataUrl) {
            const dataUrl = await electronAPI.readImageDataUrl(fullPath);
            if (dataUrl) contentToTrash = dataUrl;
          }
          if (!contentToTrash && electronAPI?.readFileBase64) {
            const b64 = await electronAPI.readFileBase64(fullPath);
            if (b64) {
              const mime = getMimeType(n.fileName || "");
              contentToTrash = `data:${mime};base64,${b64}`;
            }
          }
        } else if (!contentToTrash && electronAPI?.readFileContent) {
          const text = await electronAPI.readFileContent(fullPath);
          if (typeof text === "string") contentToTrash = text;
        }
      }

      notesToTrash.push(
        enrichNoteForTrash(
          {
            ...n,
            content: contentToTrash || "",
            fileType: isImg ? "image" : isBinary ? "binary" : n.fileType,
          },
          preDeleteSharedState,
          folderPath
        )
      );
      deleteNote(n.id);
    }

    if (notesToTrash.length > 0) {
      moveToTrash(notesToTrash);
    }

    const shouldTrashFolderOnDrive = settings.storageMode === "gdrive" && isGoogleDriveConnected();
    const noteIdsInDeletedFolder = notesInFolder.map((n) => n.id);

    if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFileOrFolder && electronAPI?.readWorkspaceTree) {
      try {
        if (saved?.folderPath) {
          const fullPath = `${saved.folderPath}/${folderPath}`;
          await electronAPI.deleteFileOrFolder(fullPath);

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
          setOpenedFolderPaths(folderPaths);

          const currentNotes = notesRef.current.filter(
            (n) => n.folderPath !== folderPath && !n.folderPath?.startsWith(`${folderPath}/`)
          );
          const existingByPath = new Map(
            currentNotes
              .filter((n) => n.fileName)
              .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
          );

          const nextItems = entries.map((e: any) => {
            const relPath = e.relativePath;
            const existing = existingByPath.get(relPath);
            return mapTreeEntryToItem(e, existing);
          });

          const nextNotes = replaceNotes(nextItems);
          recordHandledWorkspaceStructure(nextNotes, folderPaths);
          removeTabsForDeletedNotes(new Set(nextItems.map((n) => n.id)));
          if (shouldTrashFolderOnDrive) {
            void trashDriveFolder(folderPath, noteIdsInDeletedFolder);
          }
          toast({
            title: t("trash.title"),
            description: notesToTrash.length > 0
              ? t("trash.movedBatchToTrash", { count: notesToTrash.length })
              : (t("workspace.deletedFolder", { folderName })),
            action: notesToTrash.length > 0 ? (
              <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash(notesToTrash.map((n) => n.id))}>
                {t("trash.undo")}
              </ToastAction>
            ) : undefined,
          });
          return;
        }
      } catch (error) {
        console.error("Electron delete folder failed", error);
      }
    }

    if (shouldTrashFolderOnDrive) {
      void trashDriveFolder(folderPath, noteIdsInDeletedFolder);
    }

    if (openedRootDirHandle) {
      const remainingFolders = openedFolderPathsRef.current.filter(
        (p) => p !== folderPath && !p.startsWith(`${folderPath}/`)
      );
      const remainingNotes = notesRef.current.filter(
        (n) => n.folderPath !== folderPath && !n.folderPath?.startsWith(`${folderPath}/`)
      );
      recordHandledWorkspaceStructure(remainingNotes, remainingFolders);
      try {
        const segments = folderPath.split("/").filter(Boolean);
        if (segments.length > 0) {
          let parentDir = openedRootDirHandle;
          for (const segment of segments.slice(0, -1)) {
            parentDir = await parentDir.getDirectoryHandle(segment, { create: false });
          }

          await requestPermissionIfAvailable(parentDir, "readwrite");
          const targetName = segments[segments.length - 1];
          await parentDir.removeEntry(targetName, { recursive: true });
        }

        await syncFolderFromDisk(openedRootDirHandle, relPaths);
      } catch (error) {
        console.warn("Delete folder from disk warning:", error);
      }
    }

    setOpenedFolderPaths((prev) =>
      prev.filter((p) => p !== folderPath && !p.startsWith(`${folderPath}/`))
    );

    toast({
      title: t("trash.title"),
      description: notesToTrash.length > 0
        ? t("trash.movedBatchToTrash", { count: notesToTrash.length })
        : (t("workspace.deletedFolder", { folderName })),
      action: notesToTrash.length > 0 ? (
        <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash(notesToTrash.map((n) => n.id))}>
          {t("trash.undo")}
        </ToastAction>
      ) : undefined,
    });
  };

  const createNoteInFolderWithDir = async (
    targetRootDirHandle: FileSystemDirectoryHandle,
    folderPath?: string,
    options?: { fileName?: string; contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas"; templateType?: NoteTemplateType }
  ) => {
    const normalizedPath = folderPath ?? activeTabNote?.folderPath ?? "";
    const { fileName: desiredFileName, contentFormat } = normalizeNewFileOptions(options);

    try {
      let targetDir = targetRootDirHandle;
      const segments = normalizedPath.split("/").filter(Boolean);
      for (const segment of segments) {
        targetDir = await targetDir.getDirectoryHandle(segment, { create: true });
      }

      const fileName = await resolveUniqueFileName(targetDir, desiredFileName);
      const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
      const isFileTxt = fileName.toLowerCase().endsWith(".txt") || contentFormat === "plain";
      const isCodeOrPlain = isFileTxt || contentFormat === "css" || contentFormat === "javascript" || fileName.endsWith(".css") || fileName.endsWith(".js") || fileName.endsWith(".mjs") || fileName.endsWith(".cjs");
      const fileTitle = extractBaseTitleFromFileName(fileName);
      const relPath = getRelativePath(normalizedPath, fileName);
      clearDeletedRelativePath(relPath);

      const effectiveTemplate = (options?.templateType || getDefaultTemplateForExtension(settings, fileName)) as NoteTemplateType;
      const { getNoteTemplateContent } = await import("@/lib/templates");
      const templateContent = getNoteTemplateContent(
        effectiveTemplate,
        settings.language,
        contentFormat,
        settings.dateFormat,
        settings.timeFormat,
        settings.iconPack
      );
      const fileContent = isCodeOrPlain && !templateContent ? "" : templateContent;
      const writable = await fileHandle.createWritable();
      await writable.write(fileContent);
      await writable.close();

      const note = createNote(normalizedPath || undefined);
      clearNoteVersionHistory(note.id, relPath, openedRootDirHandle);
      unmarkNoteAsDeleted(note.id);
      updateNote(note.id, {
        fileName,
        title: fileTitle || extractBaseTitleFromFileName(fileName),
        content: fileContent,
        isLinkedFile: true,
        contentFormat,
      });
      openTab(note.id);
      await setStoredFileHandle(note.id, fileHandle);
    } catch (error) {
      console.error("Create file in target folder failed", error);
    }
  };

  const createFolderInFolderWithDir = async (
    targetRootDirHandle: FileSystemDirectoryHandle,
    folderPath?: string,
    folderName?: string
  ) => {
    const normalizedPath = folderPath ?? activeTabNote?.folderPath ?? "";
    const safeName = (folderName ?? "").trim().replace(/[\\/:*?"<>|]/g, "_") || "Untitled";

    try {
      let parentDir = targetRootDirHandle;
      const segments = normalizedPath.split("/").filter(Boolean);
      for (const segment of segments) {
        parentDir = await parentDir.getDirectoryHandle(segment, { create: true });
      }

      const targetFolderName = await resolveUniqueFolderName(parentDir, safeName);
      await parentDir.getDirectoryHandle(targetFolderName, { create: true });

      const newFolderPath = normalizedPath ? `${normalizedPath}/${targetFolderName}` : targetFolderName;
      const autoIcon = (settings.autoFolderIcons !== false)
        ? getAutoFolderIconAndColor(targetFolderName, settings.iconPack || "lucide")
        : null;
      if (autoIcon) {
        setFolderIcon(newFolderPath, autoIcon.icon, autoIcon.color);
      }

      for (const p of Array.from(globalDeletedRelativePaths)) {
        if (p === newFolderPath || p.startsWith(`${newFolderPath}/`)) {
          clearDeletedRelativePath(p);
        }
      }

      await syncFolderFromDisk(targetRootDirHandle);
    } catch (error) {
      console.error("Create folder in target folder failed", error);
    }
  };

  const handleOpenFolder = async (pending?: { kind: "file" | "folder"; fileName?: string; contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js"; folderName?: string }) => {
    const electronAPI = window.electronAPI;

    // 1. Electron Desktop Native Dialog & Tree Read
    if (electronAPI?.selectWorkspaceDialog && electronAPI?.readWorkspaceTree) {
      try {
        const data = await electronAPI.selectWorkspaceDialog();
        if (data?.folderPath) {
          if (data.openedInNewWindow) {
            // New workspace was launched in a new window; keep current window intact!
            return;
          }
          setIsWorkspaceLoading(true);
          setOpenedRootDirHandle(null);
          setPendingReconnectDirHandle(null);
          await setStoredDirectoryHandle(null);
          resetTabs(false);
          electronWorkspacePathRef.current = data.folderPath;
          markLocalWorkspaceActive();
          const folderName = data.folderName || data.folderPath.split(/[\\/]/).pop() || "Untitled Workspace";
          try {
            localStorage.setItem(`luno_open_folders_${folderName}`, JSON.stringify(["__opened_root__"]));
          } catch { /* ignore */ }
          setOpenedFolderName(folderName);
          setRootFolderName(folderName);
          setElectronWorkspacePath(data.folderPath);

          // Register into local workspace registry immediately
          try {
            await getLocalWorkspaceManifest(null, data.folderPath, folderName);
          } catch (manifestErr) {
            console.warn("Could not get local workspace manifest:", manifestErr);
          }

          const { entries, folderPaths } = await electronAPI.readWorkspaceTree(data.folderPath);

          // Guard: ensure user didn't switch workspace again mid-flight
          if (electronWorkspacePathRef.current !== data.folderPath) return;

          setOpenedFolderPaths(folderPaths || []);

          const nextItems = (entries || []).map((e: any) => mapTreeEntryToItem(e));

          const nextNotes = replaceNotes(nextItems, true);
          recordHandledWorkspaceStructure(nextNotes, folderPaths || []);
          resetTabs(true);

          if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
            void triggerSync(
              nextNotes,
              (updated, meta) => applySyncedDriveNotes(updated, { workspacePath: data.folderPath }, meta),
              folderPaths,
              {
                pullRemote: true,
                onFoldersUpdated: (syncedFolders) =>
                  applySyncedDriveFolders(syncedFolders, { workspacePath: data.folderPath }),
              }
            );
          }

          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      } catch (err) {
        console.error("Electron open folder failed", err);
      } finally {
        setIsWorkspaceLoading(false);
      }
      return;
    }

    // 2. Web Browser Fallback
    const w = window as unknown as { showDirectoryPicker?: (options?: unknown) => Promise<FileSystemDirectoryHandle> };
    if (typeof w.showDirectoryPicker !== "function") return;

    try {
      const dirHandle = await w.showDirectoryPicker({ mode: "readwrite" });
      setIsWorkspaceLoading(true);
      electronWorkspacePathRef.current = null;
      setElectronWorkspacePath(null);
      resetTabs();
      replaceNotes([], true);
      const folderName = dirHandle.name ?? null;
      markLocalWorkspaceActive();
      if (folderName) {
        try {
          localStorage.setItem(`luno_open_folders_${folderName}`, JSON.stringify(["__opened_root__"]));
        } catch { /* ignore */ }
      }
      setOpenedFolderName(folderName);
      setOpenedRootDirHandle(dirHandle);
      setPendingReconnectDirHandle(null);
      setRootFolderName(folderName || "Luno Notes");
      setRootDirHandle(dirHandle);
      await setStoredDirectoryHandle(dirHandle);
      await syncFolderFromDisk(dirHandle, undefined, true);

      if (pending) {
        if (pending.kind === "file") {
          await createNoteInFolderWithDir(dirHandle, undefined, { fileName: pending.fileName, contentFormat: pending.contentFormat });
        } else if (pending.kind === "folder") {
          await createFolderInFolderWithDir(dirHandle, undefined, pending.folderName);
        }
      }

      if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
        void triggerSync(
          notesRef.current,
          (updated, meta) => applySyncedDriveNotes(updated, { folderName }, meta),
          openedFolderPathsRef.current,
          {
            pullRemote: true,
            onFoldersUpdated: (syncedFolders) => applySyncedDriveFolders(syncedFolders, { folderName }),
          }
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") {
        console.error("Open folder failed", error);
      }
    } finally {
      setIsWorkspaceLoading(false);
    }
  };

  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);

  const handleCreateWorkspace = useCallback(
    async (parentPath: string, workspaceName: string, includeWelcomeNote: boolean = true) => {
      setIsCreatingWorkspace(true);
      try {
        const electronAPI = window.electronAPI;
        if (electronAPI?.createNewWorkspace) {
          const welcomeContent = includeWelcomeNote
            ? getWelcomeNoteContent(language === "th" ? "th" : "en", workspaceName)
            : null;
          const data = await electronAPI.createNewWorkspace({ parentPath, workspaceName, welcomeContent });
          if (data?.folderPath) {
            if (data.openedInNewWindow) {
              // New workspace was launched in a new window; keep current window intact!
              return;
            }
            setIsWorkspaceLoading(true);
            setOpenedRootDirHandle(null);
            setPendingReconnectDirHandle(null);
            await setStoredDirectoryHandle(null);
            resetTabs(false);
            replaceNotes([], true);
            electronWorkspacePathRef.current = data.folderPath;
            markLocalWorkspaceActive();
            const folderName = data.folderName || workspaceName;
            try {
              localStorage.setItem(`luno_open_folders_${folderName}`, JSON.stringify(["__opened_root__"]));
            } catch { /* ignore */ }
            setOpenedFolderName(folderName);
            setRootFolderName(folderName);
            setElectronWorkspacePath(data.folderPath);

            // Register into workspace identity registry
            try {
              await getLocalWorkspaceManifest(null, data.folderPath, folderName);
            } catch (manifestErr) {
              console.warn("Could not get local workspace manifest:", manifestErr);
            }

            const tree = await electronAPI.readWorkspaceTree(data.folderPath);
            setOpenedFolderPaths(tree?.folderPaths || []);

            const nextItems = (tree?.entries || []).map((e: any) => mapTreeEntryToItem(e));

            const nextNotes = replaceNotes(nextItems, true);
            recordHandledWorkspaceStructure(nextNotes, tree?.folderPaths || []);
            resetTabs(true);

            // Automatically open Welcome note if created
            if (includeWelcomeNote) {
              const welcomeNote = nextNotes.find(
                (n: any) => n.fileName?.toLowerCase() === "welcome.md" || n.title?.toLowerCase() === "welcome"
              );
              if (welcomeNote) {
                openTab(welcomeNote.id);
              }
            }

            if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
              void triggerSync(
                nextNotes,
                (updated, meta) => applySyncedDriveNotes(updated, { workspacePath: data.folderPath }, meta),
                tree?.folderPaths,
                {
                  pullRemote: true,
                  onFoldersUpdated: (syncedFolders) =>
                    applySyncedDriveFolders(syncedFolders, { workspacePath: data.folderPath }),
                }
              );
            }

            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        }
      } catch (err) {
        console.error("Failed creating workspace:", err);
      } finally {
        setIsCreatingWorkspace(false);
        setIsWorkspaceLoading(false);
      }
    },
    [replaceNotes, resetTabs, restoreTabsFromSession, settings.reopenTabs, settings.onStartup, settings.storageMode, triggerSync, language, openTab, applySyncedDriveNotes, applySyncedDriveFolders]
  );

  const handleCloseWorkspace = useCallback(async () => {
    try {
      const electronAPI = window.electronAPI;
      if (electronAPI?.setSavedWorkspace) {
        await electronAPI.setSavedWorkspace(null);
      }
      if (openedFolderName) {
        try {
          localStorage.removeItem(`luno_open_folders_${openedFolderName}`);
        } catch { /* ignore */ }
      }
      electronWorkspacePathRef.current = null;
      setElectronWorkspacePath(null);
      loadedWorkspaceKeyRef.current = null;
      await setStoredDirectoryHandle(null);
      setOpenedRootDirHandle(null);
      setPendingReconnectDirHandle(null);
      setOpenedFolderName(null);
      setRootFolderName("Luno Notes");
      setOpenedFolderPaths([]);
      const emptyShared = createEmptySharedState();
      workspaceSharedStateRef.current = emptyShared;
      setWorkspaceSharedState(emptyShared);
      lastSyncedStructureSignatureRef.current = null;
      resetTabs(true);
      replaceNotes([], true);
      setIsWorkspaceLoading(false);
      markWorkspaceClosed();
    } catch (err) {
      console.warn("Failed closing workspace:", err);
    }
  }, [replaceNotes, resetTabs, openedFolderName]);

  const handleOpenCloudWorkspace = useCallback(
    async (cloudWs: CloudWorkspaceInfo) => {
      setIsWorkspaceLoading(true);
      try {
        updateSetting("storageMode", "gdrive");
        const folderName = cloudWs.name || "Google Drive";
        markCloudWorkspaceActive(folderName);
        setOpenedFolderName(folderName);
        setRootFolderName(folderName);
        resetTabs();
        replaceNotes([], true);

        // Clear local handles so no local files on device are touched or modified
        setOpenedRootDirHandle(null);
        setPendingReconnectDirHandle(null);
        electronWorkspacePathRef.current = null;
        setElectronWorkspacePath(null);
        await setStoredDirectoryHandle(null);

        await importDriveNotes([], (imported, importedFolderPaths) => {
          const nextNotes = replaceNotes(imported, true);
          if (importedFolderPaths) {
            setOpenedFolderPaths(importedFolderPaths);
          }
          recordHandledWorkspaceStructure(nextNotes, importedFolderPaths || []);
          resetTabs();
          if (nextNotes.length === 1) {
            const welcomeNote = nextNotes.find(
              (n: any) => n.fileName?.toLowerCase() === "welcome.md"
            );
            if (welcomeNote) {
              openTab(welcomeNote.id);
            }
          }
        });

        toast({
          title: t("settings.gdriveConnectedTitle"),
          description: `${folderName} loaded from Google Drive`,
        });
      } catch (err: any) {
        toast({
          title: t("settings.gdriveConnectFailed"),
          description: err.message || "Failed to open cloud workspace",
          variant: "destructive",
        });
      } finally {
        setIsWorkspaceLoading(false);
      }
    },
    [updateSetting, setRootFolderName, resetTabs, importDriveNotes, replaceNotes, t, openTab]
  );

  const handleCreateCloudWorkspace = useCallback(
    async (workspaceName: string, includeWelcomeNote: boolean = true) => {
      setIsCreatingWorkspace(true);
      try {
        let accessToken = await getValidAccessToken();
        if (!accessToken) {
          await requestGoogleDriveAuth();
          accessToken = await getValidAccessToken();
        }
        if (!accessToken) {
          throw new Error("Not authenticated with Google Drive");
        }

        const welcomeContent = includeWelcomeNote
          ? getWelcomeNoteContent(language === "th" ? "th" : "en", workspaceName)
          : null;
        const created = await createCloudWorkspace(accessToken, workspaceName, welcomeContent);
        await handleOpenCloudWorkspace({
          id: created.folderId,
          name: created.name,
          workspaceId: created.workspaceId,
          status: "cloud_only",
        });
      } catch (err: any) {
        toast({
          title: t("settings.gdriveConnectFailed"),
          description: err.message || "Could not create workspace on Google Drive",
          variant: "destructive",
        });
      } finally {
        setIsCreatingWorkspace(false);
      }
    },
    [handleOpenCloudWorkspace, t, language]
  );

  const handleConnectGoogleDriveDirect = useCallback(async () => {
    setIsWorkspaceLoading(true);
    try {
      if (!isGoogleDriveConnected()) {
        await requestGoogleDriveAuth();
      }
      updateSetting("storageMode", "gdrive");
      const folderName = "Google Drive";
      markCloudWorkspaceActive(folderName);
      setOpenedFolderName(folderName);
      setRootFolderName(folderName);
      resetTabs();
      replaceNotes([], true);

      await importDriveNotes([], (imported, importedFolderPaths) => {
        const nextNotes = replaceNotes(imported, true);
        if (importedFolderPaths) {
          setOpenedFolderPaths(importedFolderPaths);
        }
        recordHandledWorkspaceStructure(nextNotes, importedFolderPaths || []);
        resetTabs();
      });

      toast({
        title: t("settings.gdriveConnectedTitle"),
        description: t("settings.gdriveConnectedDesc"),
      });
    } catch (err: any) {
      toast({
        title: t("settings.gdriveConnectFailed"),
        description: err.message || "Failed to connect to Google Drive",
        variant: "destructive",
      });
    } finally {
      setIsWorkspaceLoading(false);
    }
  }, [
    updateSetting,
    setRootFolderName,
    resetTabs,
    importDriveNotes,
    replaceNotes,
    openTab,
    setActiveTabId,
    t,
  ]);

  const handleReconnectFolder = async () => {
    try {
      const dirHandle = await getStoredDirectoryHandle();
      if (!dirHandle) {
        void handleOpenFolder();
        return;
      }
      const permState = await dirHandle.requestPermission({ mode: "readwrite" });
      if (permState === "granted") {
        setPendingReconnectDirHandle(null);
        const notesLoaded = (await syncFolderFromDisk(dirHandle)) || [];
        const folderName = dirHandle.name || "Untitled Workspace";
        markLocalWorkspaceActive();
        setOpenedFolderName(folderName);
        setRootFolderName(folderName);
        setRootDirHandle(dirHandle);
        restoreTabsFromSession(notesLoaded, settings.reopenTabs, settings.onStartup, dirHandle, isFirstTimeOnVersionRef.current);
        isFirstTimeOnVersionRef.current = false;

        if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
          void triggerSync(
            notesRef.current,
            (updated, meta) => applySyncedDriveNotes(updated, { folderName }, meta),
            openedFolderPathsRef.current,
            {
              pullRemote: true,
              onFoldersUpdated: (syncedFolders) => applySyncedDriveFolders(syncedFolders, { folderName }),
            }
          );
        }
      } else {
        void handleOpenFolder();
      }
    } catch {
      void handleOpenFolder();
    }
  };

  useEffect(() => {
    let active = true;

    // Absolute fallback: if workspace loading takes > 6 seconds, force dismiss loading screen
    const forceDismissId = window.setTimeout(() => {
      if (active) {
        console.warn("Workspace loading timed out; forcing UI display.");
        setIsWorkspaceLoading(false);
      }
    }, 6000);

    async function restoreFolderConnection() {
      try {
        // Hydrate Google Drive auth in the background so local workspace startup never waits on it
        const driveAuthHydrationPromise = hydrateGoogleDriveAuthFromElectron();

        // If the user's previous active tab was a note (not a system/web tab), warm the lazy Editor chunk in parallel
        if (settings.reopenTabs) {
          try {
            const lastActiveTab = localStorage.getItem("notes-app-active-tab");
            if (lastActiveTab && !isSystemOrWebTab(lastActiveTab)) {
              void import("@/components/Editor");
            }
          } catch {
            /* ignore */
          }
        }

        const usesCustomFont =
          Boolean(settings.fontFamily?.startsWith("custom-")) ||
          Boolean(settings.editorFontFamily?.startsWith("custom-"));
        const electronAPI = window.electronAPI;

        // 1. Electron Desktop Native Saved Workspace Load (Priority 1)
        if (electronAPI?.getSavedWorkspace && electronAPI?.readWorkspaceTree) {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath && active) {
            electronWorkspacePathRef.current = saved.folderPath;
            markLocalWorkspaceActive();
            const folderName = saved.folderName || saved.folderPath.split(/[\\/]/).pop() || "Untitled Workspace";
            setOpenedFolderName(folderName);
            setRootFolderName(folderName);
            setElectronWorkspacePath(saved.folderPath);

            // Register manifest, scan workspace tree (often pre-warmed by main process), and load active custom fonts in parallel
            const [, tree] = await Promise.all([
              getLocalWorkspaceManifest(null, saved.folderPath, folderName).catch((manifestErr) => {
                console.warn("Could not get local workspace manifest:", manifestErr);
              }),
              electronAPI.readWorkspaceTree(saved.folderPath),
              usesCustomFont
                ? Promise.race([
                    loadCustomFonts().catch(() => undefined),
                    new Promise<void>((resolve) => window.setTimeout(resolve, 180)),
                  ])
                : Promise.resolve(),
            ]);
            if (!active) return;
            const entries = tree?.entries || [];
            const folderPaths = tree?.folderPaths || [];
            setOpenedFolderPaths(folderPaths);

            const nextItems = entries.map((e: any) => mapTreeEntryToItem(e));

            const nextNotes = replaceNotes(nextItems, true);
            recordHandledWorkspaceStructure(nextNotes, folderPaths);
            restoreTabsFromSession(nextNotes, settings.reopenTabs, settings.onStartup, undefined, isFirstTimeOnVersionRef.current);
            isFirstTimeOnVersionRef.current = false;

            if (active) {
              setIsWorkspaceLoading(false);
            }

            if (!usesCustomFont) {
              void loadCustomFonts();
            }
            void loadEditorBackgroundImage(true);

            if (settings.storageMode === "gdrive") {
              void (async () => {
                await driveAuthHydrationPromise;
                if (!active || !isGoogleDriveConnected()) return;
                const token = await getValidAccessToken();
                if (token) {
                  void triggerSync(
                    nextNotes,
                    (updated, meta) => applySyncedDriveNotes(updated, { workspacePath: saved.folderPath }, meta),
                    folderPaths,
                    {
                      pullRemote: true,
                      onFoldersUpdated: (syncedFolders) =>
                        applySyncedDriveFolders(syncedFolders, { workspacePath: saved.folderPath }),
                    }
                  );
                }
              })();
            }
            return;
          }
        }

        // 2. Web Browser File System Handle (Priority 2)
        const storedDir = await getStoredDirectoryHandle();
        if (storedDir && active) {
          let permState: PermissionState | "granted" = "prompt";
          if (typeof storedDir.queryPermission === "function") {
            try {
              permState = await storedDir.queryPermission({ mode: "readwrite" });
            } catch {
              // ignore
            }
          }

          if (permState !== "granted" && typeof storedDir.requestPermission === "function") {
            try {
              permState = await storedDir.requestPermission({ mode: "readwrite" });
            } catch {
              // ignore
            }
          }

          const folderName = storedDir.name || "Untitled Workspace";
          markLocalWorkspaceActive();
          setOpenedFolderName(folderName);
          setOpenedRootDirHandle(storedDir);
          setRootFolderName(folderName);
          setRootDirHandle(storedDir);

          try {
            await syncFolderFromDisk(storedDir);
            if (!active) return;
            setPendingReconnectDirHandle(null);

            if (settings.storageMode === "gdrive") {
              void (async () => {
                await driveAuthHydrationPromise;
                if (!active || !isGoogleDriveConnected()) return;
                const token = await getValidAccessToken();
                if (token) {
                  void triggerSync(
                    notesRef.current,
                    (updated, meta) => applySyncedDriveNotes(updated, { folderName }, meta),
                    openedFolderPathsRef.current,
                    {
                      pullRemote: true,
                      onFoldersUpdated: (syncedFolders) =>
                        applySyncedDriveFolders(syncedFolders, { folderName }),
                    }
                  );
                }
              })();
            }
          } catch (syncErr) {
            console.warn("Could not sync directory handle:", syncErr);
          }
          if (active) {
            setIsWorkspaceLoading(false);
          }
          return;
        }

        // 3. Fallback: Check if Cloud Workspace was active
        await driveAuthHydrationPromise;
        if (!active) return;
        const startupCloudFolderName = resolveStartupCloudWorkspaceName({
          storageMode: settings.storageMode,
          isGoogleDriveConnected: isGoogleDriveConnected(),
        });
        if (startupCloudFolderName) {
          setOpenedFolderName(startupCloudFolderName);
          setRootFolderName(startupCloudFolderName);
          resetTabs();
          replaceNotes([], true);

          try {
            await importDriveNotes([], (imported, importedFolderPaths) => {
              if (active) {
                const nextNotes = replaceNotes(imported, true);
                if (importedFolderPaths) {
                  setOpenedFolderPaths(importedFolderPaths);
                }
                recordHandledWorkspaceStructure(nextNotes, importedFolderPaths || []);
                restoreTabsFromSession(nextNotes, settings.reopenTabs, settings.onStartup, undefined, isFirstTimeOnVersionRef.current);
                isFirstTimeOnVersionRef.current = false;
              }
            });
          } catch (cloudRestoreErr) {
            console.warn("Failed restoring cloud notes on startup:", cloudRestoreErr);
          }

          if (active) {
            setIsWorkspaceLoading(false);
          }
          return;
        }

        // 4. Fallback: No workspace found
        if (active) {
          setOpenedFolderName(null);
          if (isFirstTimeOnVersionRef.current) {
            isFirstTimeOnVersionRef.current = false;
            markVersionAsSeen();
            resetTabs();
            openTab("whats-new");
          } else {
            resetTabs();
          }
          replaceNotes([], true);
          setIsWorkspaceLoading(false);
        }
        return;
      } catch (err) {
        console.warn("Could not restore directory handle:", err);
      } finally {
        if (active) {
          setIsWorkspaceLoading(false);
        }
      }
    }

    void restoreFolderConnection();
    return () => {
      active = false;
      window.clearTimeout(forceDismissId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!openedRootDirHandle) return;

    const intervalId = window.setInterval(() => {
      if (activeRenameLocksRef.current.size > 0) return;
      void syncFolderFromDisk(openedRootDirHandle);
    }, 2500);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && activeRenameLocksRef.current.size === 0) {
        void syncFolderFromDisk(openedRootDirHandle);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [openedRootDirHandle, syncFolderFromDisk]);

  // Listen for real-time filesystem events from Electron workspace watcher (sub-second reactivity)
  useEffect(() => {
    const electronAPI = window.electronAPI;
    if (!electronAPI?.onWorkspaceChanged) return;

    const unsubscribe = electronAPI.onWorkspaceChanged((data: { folderPath: string; entries: any[]; folderPaths: string[] }) => {
      if (!data || !data.folderPath) return;
      if (electronWorkspacePathRef.current && electronWorkspacePathRef.current !== data.folderPath) return;

      setOpenedFolderPaths(data.folderPaths || []);

      const currentNotes = notesRef.current;
      const existingById = new Map(currentNotes.map((n) => [n.id, n] as const));
      const existingByPath = new Map(
        currentNotes
          .filter((n) => n.fileName)
          .map((n) => {
            const rel = getRelativePath(n.folderPath || "", n.fileName as string).replace(/\\/g, "/");
            return [rel, n] as const;
          })
      );

      const nextItems = (data.entries || []).map((e: any) => {
        const normRelPath = (e.relativePath || "").replace(/\\/g, "/");
        const inFlightId = inFlightRenamesRef.current.get(normRelPath);
        const existing =
          existingByPath.get(normRelPath) ||
          (inFlightId ? existingById.get(inFlightId) : undefined);
        return mapTreeEntryToItemRef.current(e, existing);
      });

      const nextNotes = replaceNotes(nextItems);
      const nextStructureSig = computeWorkspaceStructureSignature(nextNotes, data.folderPaths || []);
      if (lastSyncedStructureSignatureRef.current === null) {
        lastSyncedStructureSignatureRef.current = nextStructureSig;
      } else if (nextStructureSig !== lastSyncedStructureSignatureRef.current) {
        lastSyncedStructureSignatureRef.current = nextStructureSig;
        if (
          storageModeRef.current === "gdrive" &&
          isGoogleDriveConnected() &&
          !isWorkspaceLoadingRef.current &&
          !syncEngine.isApplyingRemoteChanges()
        ) {
          scheduleWorkspaceSync(1500);
        }
      }
    });

    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [replaceNotes, computeWorkspaceStructureSignature, scheduleWorkspaceSync]);

  // Ensure default workspace folders (.luno, .luno/fonts, and attachments) exist when workspace opens
  useEffect(() => {
    setCustomFontWorkspaceHandle(openedRootDirHandle || null);
    setEditorBackgroundWorkspaceHandle(openedRootDirHandle || null);
    void loadCustomFonts();
    void loadEditorBackgroundImage(true);

    if (!openedRootDirHandle) return;
    const initDefaultFolders = async () => {
      try {
        const lunoDir = await openedRootDirHandle.getDirectoryHandle(".luno", { create: true });
        await lunoDir.getDirectoryHandle("fonts", { create: true });
        await openedRootDirHandle.getDirectoryHandle("attachments", { create: true });
      } catch (err) {
        console.warn("Failed creating default workspace folders:", err);
      }
    };
    void initDefaultFolders();
  }, [openedRootDirHandle, openedFolderName]);

  // Load .luno/settings.json, .luno/favorites.json, .luno/shared.json, and .luno/recent-files.json when workspace opens
  useEffect(() => {
    let active = true;
    loadedWorkspaceKeyRef.current = null;
    workspaceFavoritesRef.current = new Set();
    pendingRecentOpenRef.current = null;
    const emptyRecent = createEmptyRecentFilesState();
    workspaceRecentFilesRef.current = emptyRecent;
    setWorkspaceRecentFiles(emptyRecent);
    const currentWsKey = electronWorkspacePathRef.current || openedRootDirHandle?.name || openedFolderName;
    if (!currentWsKey) {
      const emptyShared = createEmptySharedState();
      workspaceSharedStateRef.current = emptyShared;
      setWorkspaceSharedState(emptyShared);
      return;
    }

    const loadMeta = async () => {
      const [workspaceSettings, favList, loadedShared, loadedRecent] = await Promise.all([
        loadWorkspaceSettings(openedRootDirHandle),
        loadWorkspaceFavorites(openedRootDirHandle),
        loadWorkspaceSharedState(openedRootDirHandle, currentWsKey),
        loadWorkspaceRecentFiles(openedRootDirHandle, currentWsKey),
      ]);
      if (active) {
        workspaceSharedStateRef.current = loadedShared;
        setWorkspaceSharedState(loadedShared);
        const mergedRecent = mergeRecentFilesStates(workspaceRecentFilesRef.current, loadedRecent);
        workspaceRecentFilesRef.current = mergedRecent;
        setWorkspaceRecentFiles(mergedRecent);
        if (!areRecentFilesStatesEqual(mergedRecent, loadedRecent)) {
          void saveWorkspaceRecentFiles(openedRootDirHandle, mergedRecent, currentWsKey);
        }

        if (workspaceSettings) {
          // Workspace settings should never overwrite global/device user profile
          const { userName: _ignored, ...wsSettings } = workspaceSettings as any;
          updateSettings(wsSettings);
        } else if (settings) {
          await saveWorkspaceSettings(openedRootDirHandle, settings);
        }
        loadedWorkspaceKeyRef.current = currentWsKey;

        if (favList && favList.length > 0) {
          const nonMdFavs = favList.filter((p) => !p.toLowerCase().endsWith(".md") && !p.toLowerCase().endsWith(".markdown"));
          workspaceFavoritesRef.current = new Set(nonMdFavs);
          notesRef.current.forEach((n) => {
            if (!isMarkdownNote(n)) {
              const relPath = n.fileName ? (n.folderPath ? `${n.folderPath}/${n.fileName}` : n.fileName) : "";
              if (relPath && workspaceFavoritesRef.current.has(relPath) && !n.isFavorite) {
                updateNote(n.id, { isFavorite: true });
              }
            }
          });
          if (nonMdFavs.length !== favList.length) {
            void saveWorkspaceFavorites(openedRootDirHandle, nonMdFavs);
          }
        }

        // Hydrate directly shared file indicators onto already-loaded notes
        if (Object.keys(loadedShared.files).length > 0) {
          notesRef.current.forEach((n) => {
            const status = getNoteShareStatus(n, loadedShared);
            if (status.isDirect && (!n.isShared || (status.shareLink && n.driveShareLink !== status.shareLink))) {
              updateNote(n.id, {
                isShared: true,
                driveShareLink: status.shareLink ?? n.driveShareLink,
                ...(status.driveId && !n.driveFileId ? { driveFileId: status.driveId } : {}),
              });
            }
          });
        }
      }
    };
    void loadMeta();
    return () => {
      active = false;
    };
  }, [openedRootDirHandle, openedFolderName]);

  // Quietly reconcile Google Drive public share status for files & folders when Drive sync is active
  useEffect(() => {
    if (settings.storageMode !== "gdrive" || !isGoogleDriveConnected()) return;
    const currentWsKey = getActiveWorkspaceShareKey();
    if (!currentWsKey || isWorkspaceLoading) return;

    let active = true;
    const reconcileDriveShares = async () => {
      const snapshot = await fetchDriveShareStatus();
      if (!active || !snapshot || !snapshot.hasAuthoritativePermissions) return;

      const now = Date.now();
      const nextFiles: Record<string, SharedItemEntry> = {};
      for (const [relPath, info] of Object.entries(snapshot.files)) {
        nextFiles[relPath] = { driveId: info.driveId, shareLink: info.shareLink, sharedAt: now };
      }
      const nextFolders: Record<string, SharedItemEntry> = {};
      for (const [folderPath, info] of Object.entries(snapshot.folders)) {
        nextFolders[folderPath] = { driveId: info.driveId, shareLink: info.shareLink, sharedAt: now };
      }

      const nextState: WorkspaceSharedState = {
        version: 1,
        files: nextFiles,
        folders: nextFolders,
      };
      updateWorkspaceSharedState(() => nextState);

      notesRef.current.forEach((n) => {
        const remoteStatus = getNoteShareStatus(
          {
            folderPath: n.folderPath,
            fileName: n.fileName,
            title: n.title,
            driveFileId: n.driveFileId,
            isShared: false,
            driveShareLink: undefined,
          },
          nextState
        );
        const nextIsShared = remoteStatus.isDirect;
        const nextLink = remoteStatus.isDirect ? remoteStatus.shareLink : undefined;
        if (Boolean(n.isShared) !== nextIsShared || n.driveShareLink !== nextLink) {
          updateNote(n.id, {
            isShared: nextIsShared,
            driveShareLink: nextLink,
            ...(remoteStatus.isDirect && remoteStatus.driveId && !n.driveFileId
              ? { driveFileId: remoteStatus.driveId }
              : {}),
          });
        }
      });
    };

    void reconcileDriveShares();
    return () => {
      active = false;
    };
  }, [
    settings.storageMode,
    openedFolderName,
    isWorkspaceLoading,
    fetchDriveShareStatus,
    getActiveWorkspaceShareKey,
    updateWorkspaceSharedState,
    updateNote,
  ]);

  // Save settings to .luno/settings.json whenever settings change
  useEffect(() => {
    const currentWsKey = electronWorkspacePathRef.current || openedRootDirHandle?.name || openedFolderName;
    if (settings && currentWsKey && loadedWorkspaceKeyRef.current === currentWsKey) {
      void saveWorkspaceSettings(openedRootDirHandle, settings);
    }
  }, [openedRootDirHandle, openedFolderName, settings]);

  // Keep open tabs in sync when notes are deleted (non-folder-sync deletions)
  useEffect(() => {
    const existingSet = new Set(notes.map((n) => n.id));
    existingSet.add("home");
    existingSet.add("settings");
    existingSet.add("luno-ai");
    existingSet.add("templates");
    existingSet.add("relations");
    existingSet.add("favorites");
    existingSet.add("tags");
    existingSet.add("trash");
    existingSet.add("help");
    existingSet.add("whats-new");
    if (newlyCreatedNoteIdRef.current) {
      existingSet.add(newlyCreatedNoteIdRef.current);
    }
    removeTabsForDeletedNotes(existingSet);
    const nextSplitState = filterSplitPaneTabs(
      getCurrentTwoPaneState(),
      (id) => isSystemOrWebTab(id) || existingSet.has(id)
    );
    if (
      nextSplitState.rightTabIds !== splitTabIdsRef.current ||
      nextSplitState.rightActiveTabId !== splitTabIdRef.current
    ) {
      applyTwoPaneState(nextSplitState);
    }
  }, [notes, removeTabsForDeletedNotes, splitTabIds, splitTabId, applyTwoPaneState, getCurrentTwoPaneState]);

  const resolveTabNoteById = useCallback(
    (id: string): Note | undefined => {
      if (id === "home" || id.startsWith("home:")) return { ...HOME_NOTE, id };
      if (id === "trash" || id.startsWith("trash:")) return { ...TRASH_NOTE, id };
      if (id === "settings" || id.startsWith("settings:")) return { ...SETTINGS_NOTE, id };
      if (id === "help" || id.startsWith("help:")) return { ...HELP_NOTE, id };
      if (id === "whats-new" || id.startsWith("whats-new:")) {
        const version = id.startsWith("whats-new:") ? id.replace("whats-new:", "") : APP_VERSION;
        return {
          ...WHATS_NEW_NOTE,
          id,
          title: `Luno Note v${version || APP_VERSION}`,
          fileName: `Luno Note v${version || APP_VERSION}`,
        };
      }
      if (id === "luno-ai" || id.startsWith("luno-ai:")) return { ...LUNO_AI_NOTE, id };
      if (id === "templates" || id.startsWith("templates:")) return { ...TEMPLATES_NOTE, id };
      if (id === "relations" || id.startsWith("relations:")) return { ...RELATIONS_NOTE, id };
      if (id === "favorites" || id.startsWith("favorites:")) return { ...FAVORITES_NOTE, id };
      if (id === "tags" || id.startsWith("tags:")) return { ...TAGS_NOTE, id };
      if (id.startsWith("web:")) return getWebTabNote(id);
      if (isAttachmentPreviewTabId(id)) return getAiPreviewTabNote(id);
      return notes.find((n) => n.id === id);
    },
    [notes, HOME_NOTE, TRASH_NOTE, SETTINGS_NOTE, HELP_NOTE, WHATS_NEW_NOTE, LUNO_AI_NOTE, TEMPLATES_NOTE, RELATIONS_NOTE, FAVORITES_NOTE, TAGS_NOTE, getWebTabNote, getAiPreviewTabNote]
  );

  const openTabNotes = useMemo(
    () => openTabIds.map(resolveTabNoteById).filter((n): n is Note => Boolean(n)),
    [openTabIds, resolveTabNoteById]
  );

  const splitTabNotes = useMemo(
    () => splitTabIds.map(resolveTabNoteById).filter((n): n is Note => Boolean(n)),
    [splitTabIds, resolveTabNoteById]
  );

  const openNoteTabs = useMemo(() => {
    const list: Note[] = [];
    const seen = new Set<string>();

    // If split pane has a companion note currently visible on screen, place it first in the list
    const visibleCompanionNote =
      (splitTabNote && !isSystemOrWebTab(splitTabNote.id) && splitTabNote.fileType !== "web-viewer" ? splitTabNote : null) ||
      (activeTabNote && !isSystemOrWebTab(activeTabNote.id) && activeTabNote.fileType !== "web-viewer" ? activeTabNote : null);

    if (visibleCompanionNote && !seen.has(visibleCompanionNote.id)) {
      seen.add(visibleCompanionNote.id);
      list.push(visibleCompanionNote);
    }

    for (const note of [...openTabNotes, ...splitTabNotes]) {
      if (!note || isSystemOrWebTab(note.id) || note.fileType === "web-viewer") continue;
      if (!seen.has(note.id)) {
        seen.add(note.id);
        list.push(note);
      }
    }

    return list;
  }, [openTabNotes, splitTabNotes, splitTabNote, activeTabNote]);

  // Cycle open tabs with Ctrl+Tab / Ctrl+Shift+Tab
  const cycleActiveTab = useCallback((direction: 1 | -1) => {
    if (openTabNotes.length <= 1) return;
    const currentIndex = openTabNotes.findIndex((n) => n.id === activeTabId);
    if (currentIndex === -1) {
      setActiveTabId(openTabNotes[0].id);
      return;
    }
    const nextIndex = (currentIndex + direction + openTabNotes.length) % openTabNotes.length;
    setActiveTabId(openTabNotes[nextIndex].id);
  }, [openTabNotes, activeTabId, setActiveTabId]);

  // Deduplicate accidental cross-channel bounce if both DOM keydown and Electron IPC fire for one press
  const lastFixLanguageTriggerRef = useRef<{ source: "keydown" | "ipc"; at: number }>({
    source: "keydown",
    at: 0,
  });

  const invokeInAppFixLanguage = useCallback((source: "keydown" | "ipc") => {
    const now = Date.now();
    const prev = lastFixLanguageTriggerRef.current;
    if (prev.source !== source && now - prev.at < 80) {
      return;
    }
    lastFixLanguageTriggerRef.current = { source, at: now };
    triggerInAppFixLanguage();
  }, []);

  // Global App-level Keyboard Shortcuts (customizable via settings.customShortcuts)
  useEffect(() => {
    const customShortcuts = settings.customShortcuts;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isShortcutRecordingActive()) return;

      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      if (e.key === "Escape") {
        if (isMobile && sidebarOpen) {
          setSidebarOpen(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target && (
          target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.closest(".tiptap") ||
          target.closest(".ProseMirror") ||
          target.closest(".monaco-editor")
        )
      );

      const key = e.key ? e.key.toLowerCase() : "";
      const code = e.code || "";

      // 1. New Note (default Ctrl + N)
      if (matchesActionShortcut(e, "newNote", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        void createNoteInFolder();
        return;
      }

      // 2. Open Workspace Folder (default Ctrl + O)
      if (matchesActionShortcut(e, "openFolder", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        void handleOpenFolder();
        return;
      }

      // 3. Close Active Tab (default Ctrl + W)
      if (matchesActionShortcut(e, "closeTab", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        if (activeTabId) {
          handleCloseTabRef.current(activeTabId);
        }
        return;
      }

      // 4. Ctrl + Tab / Ctrl + Shift + Tab (Cycle Open Tabs)
      if (isCtrlOrCmd && !e.altKey && (key === "tab" || code === "Tab")) {
        e.preventDefault();
        e.stopPropagation();
        cycleActiveTab(e.shiftKey ? -1 : 1);
        return;
      }

      // 5. Toggle Sidebar (default Ctrl + \, plus legacy Ctrl + B outside editor when not customized)
      const isToggleSidebar =
        matchesActionShortcut(e, "toggleSidebar", customShortcuts) ||
        (!isShortcutCustomized("toggleSidebar", customShortcuts) &&
          !isEditing &&
          matchesShortcutEvent(e, "Ctrl+B"));
      if (isToggleSidebar) {
        e.preventDefault();
        e.stopPropagation();
        setSidebarOpen((prev) => !prev);
        return;
      }

      // 6. Open Settings (default Ctrl + ,)
      if (matchesActionShortcut(e, "openSettings", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        handleOpenSettings();
        return;
      }

      // 7. Quick Search (default Ctrl + K / Ctrl + F, customizable)
      // When cursor is inside rich-text ProseMirror and search shares Ctrl+K with insertLink, let insertLink handle it.
      const isInsideRichTextEditor = Boolean(target?.closest?.(".ProseMirror"));
      const isSearchCustomized = isShortcutCustomized("search", customShortcuts);
      const searchSharesLinkShortcut =
        getEffectiveShortcut("search", customShortcuts) ===
        getEffectiveShortcut("insertLink", customShortcuts);
      const isDefaultCtrlF = !isSearchCustomized && matchesShortcutEvent(e, "Ctrl+F") && !isEditing;
      const isSearchTrigger = isSearchCustomized
        ? matchesActionShortcut(e, "search", customShortcuts) &&
          !(isInsideRichTextEditor && searchSharesLinkShortcut)
        : (matchesShortcutEvent(e, "Ctrl+K") && !isInsideRichTextEditor) || isDefaultCtrlF;

      if (isSearchTrigger) {
        e.preventDefault();
        e.stopPropagation();

        // If Ctrl+F was pressed inside a specific editor pane (e.g. Reading Mode in split/main pane),
        // let that Editor handle in-note search first.
        const targetEditorPaneId = target?.closest?.("[data-editor-pane]")?.getAttribute("data-editor-pane");
        if (isDefaultCtrlF && !target?.closest?.("aside") && targetEditorPaneId) {
          const editorSearchEvent = new CustomEvent("luno:focus-editor-search", {
            cancelable: true,
            detail: { paneId: targetEditorPaneId },
          });
          if (!window.dispatchEvent(editorSearchEvent)) {
            return;
          }
        }

        // 1. If Chat History search is currently visible (either in sidebar or full tab), focus it!
        const historySearchInputs = Array.from(
          document.querySelectorAll<HTMLInputElement>('input[data-luno-ai-history-search="true"]')
        );
        const visibleHistorySearchInput = historySearchInputs.find((el) => {
          return el && (el.offsetParent !== null || el.getBoundingClientRect().width > 0);
        });
        if (visibleHistorySearchInput) {
          visibleHistorySearchInput.focus();
          visibleHistorySearchInput.select();
          return;
        }

        if (activeTabId === "home") {
          const homeSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-home-search="true"]'
          );
          if (homeSearchInput) {
            homeSearchInput.focus();
            homeSearchInput.select();
            return;
          }
        }

        if (activeTabId === "trash") {
          const trashSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-trash-search="true"]'
          );
          if (trashSearchInput) {
            trashSearchInput.focus();
            trashSearchInput.select();
            return;
          }
        }

        if (activeTabId === "templates") {
          const templatesSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-templates-search="true"]'
          );
          if (templatesSearchInput && (templatesSearchInput.offsetParent !== null || templatesSearchInput.getBoundingClientRect().width > 0)) {
            templatesSearchInput.focus();
            templatesSearchInput.select();
            return;
          }
        }

        if (activeTabId === "favorites") {
          const favoritesSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-favorites-search="true"]'
          );
          if (favoritesSearchInput) {
            favoritesSearchInput.focus();
            favoritesSearchInput.select();
            return;
          }
        }

        if (activeTabId === "tags") {
          const tagsSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-tags-search="true"]'
          );
          if (tagsSearchInput) {
            tagsSearchInput.focus();
            tagsSearchInput.select();
            return;
          }
        }

        if (activeTabId === "relations") {
          window.dispatchEvent(new CustomEvent("luno:focus-relations-search"));
          const relationsSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-relations-search="true"]'
          );
          if (relationsSearchInput) {
            relationsSearchInput.focus();
            relationsSearchInput.select();
          }
          return;
        }

        if (activeTabId === "settings" || activeTabId?.startsWith("settings:")) {
          const settingsSearchInput = document.querySelector<HTMLInputElement>(
            'input[data-settings-search="true"]'
          );
          if (
            settingsSearchInput &&
            (settingsSearchInput.offsetParent !== null ||
              settingsSearchInput.getBoundingClientRect().width > 0)
          ) {
            settingsSearchInput.focus();
            settingsSearchInput.select();
            return;
          }
        }

        // If Ctrl+F was pressed on an editor page (outside sidebar), try in-note editor search first
        if (isDefaultCtrlF && !target?.closest?.("aside")) {
          const editorSearchEvent = new CustomEvent("luno:focus-editor-search", {
            cancelable: true,
            detail: { paneId: targetEditorPaneId || "main" },
          });
          if (!window.dispatchEvent(editorSearchEvent)) {
            return;
          }
        }

        // On any other page (editor, web tab, etc.), open sidebar and focus sidebar search
        setSidebarOpen(true);
        window.dispatchEvent(new CustomEvent("luno:focus-sidebar-search"));
        const focusSidebarSearch = () => {
          const searchInput = document.querySelector<HTMLInputElement>(
            'input[data-sidebar-search="true"], aside input[type="text"]'
          );
          if (searchInput) {
            searchInput.focus();
            searchInput.select();
            return true;
          }
          return false;
        };

        if (!focusSidebarSearch()) {
          setTimeout(focusSidebarSearch, 30);
          setTimeout(focusSidebarSearch, 80);
          setTimeout(focusSidebarSearch, 200);
          setTimeout(focusSidebarSearch, 400);
        }
        return;
      }

      // 8. Toggle Floating Calculator (default Ctrl + Shift + C)
      if (matchesActionShortcut(e, "toggleCalculator", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("app:toggle-calculator"));
        return;
      }

      // 9. Toggle Floating Clock (default Ctrl + Shift + T)
      if (matchesActionShortcut(e, "toggleClock", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("app:toggle-clock"));
        return;
      }

      // 10. System-wide Fix Mistyped Language TH/EN everywhere in app (default Ctrl + Shift + L)
      if (isFixLanguageShortcutEvent(e, customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        invokeInAppFixLanguage("keydown");
        return;
      }

      // 11. Open Luno AI (default Ctrl + Shift + A)
      if (matchesActionShortcut(e, "openAi", customShortcuts)) {
        e.preventDefault();
        e.stopPropagation();
        if (settings.appLayout === "compact") {
          setSidebarOpen(true);
          window.dispatchEvent(new CustomEvent("luno:open-sidebar-section", { detail: "luno-ai" }));
        } else {
          openTab("luno-ai");
        }
        return;
      }

      // 12. F1 (Open Help — checked after custom shortcuts so F1 can be bound if desired)
      if (e.key === "F1" && !isCtrlOrCmd && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        handleOpenHelp();
        return;
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [createNoteInFolder, handleOpenFolder, activeTabId, closeTab, notes, setSidebarOpen, openTab, isMobile, sidebarOpen, cycleActiveTab, handleOpenHelp, handleOpenSettings, invokeInAppFixLanguage, settings.appLayout, settings.customShortcuts]);

  // Subscribe to Electron main-process global Fix Language triggers & feedback
  useEffect(() => {
    const electronAPI = window.electronAPI;
    if (!electronAPI) return;
    const unsubTrigger = electronAPI.onTriggerFixLanguage?.(() => {
      if (isShortcutRecordingActive()) return;
      invokeInAppFixLanguage("ipc");
    });
    const unsubFeedback = electronAPI.onFixLanguageFeedback?.((payload) => {
      if (payload?.status === "empty-selection") {
        showSelectTextToFixToast();
      }
    });
    return () => {
      unsubTrigger?.();
      unsubFeedback?.();
    };
  }, [invokeInAppFixLanguage]);

  // Sync OS-wide Fix Language setting, custom shortcut, background helper & localized labels with Electron main process
  useEffect(() => {
    const configure = window.electronAPI?.configureGlobalFixLanguage;
    if (!configure) return;
    const fixLangBinding = getEffectiveShortcut("fixLanguage", settings.customShortcuts);
    const fixLangAccelerator = toElectronAccelerator(fixLangBinding);
    const fixLangDisplay = formatShortcutDisplay(fixLangBinding);
    const fixLangCompact = formatShortcutCompact(fixLangBinding);
    void configure({
      enabled: settings.globalFixLanguage !== false,
      shortcut: fixLangAccelerator,
      backgroundHelper: settings.backgroundFixLanguageHelper !== false,
      switchKeyboardLayout: settings.fixLanguageSwitchKeyboard !== false,
      language: settings.language,
      labels: {
        title: t("editor.fixLanguage"),
        selectTextFirst: t("editor.selectTextToFix"),
        trayTooltipActive: t("settings.helperTrayTooltipActive", { shortcut: fixLangCompact }),
        trayTooltipPaused: t("settings.helperTrayTooltipPaused", { shortcut: fixLangCompact }),
        menuHeader: t("settings.helperMenuHeader", { shortcut: fixLangCompact }),
        menuEnabled: t("settings.helperMenuEnabled", { shortcut: fixLangCompact }),
        menuOpenApp: t("settings.helperMenuOpenApp"),
        menuExit: t("settings.helperMenuExit"),
        conflictBalloon: t("settings.helperConflictBalloon", { shortcut: fixLangDisplay }),
      },
    })
      .then((status) => {
        window.dispatchEvent(new CustomEvent("luno:fix-language-status", { detail: status }));
      })
      .catch((err) => {
        console.warn("Failed configuring global Fix Language shortcut:", err);
      });
  }, [settings.globalFixLanguage, settings.backgroundFixLanguageHelper, settings.fixLanguageSwitchKeyboard, settings.customShortcuts, settings.language, t]);

  useEffect(() => {
    const handleOpenSettingsEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ category?: unknown }>;
      handleOpenSettings(customEvent.detail?.category || "general");
    };
    const handleOpenHelpEvent = () => {
      handleOpenHelp();
    };
    window.addEventListener("luno:open-settings", handleOpenSettingsEvent);
    window.addEventListener("luno:open-help", handleOpenHelpEvent);
    return () => {
      window.removeEventListener("luno:open-settings", handleOpenSettingsEvent);
      window.removeEventListener("luno:open-help", handleOpenHelpEvent);
    };
  }, [handleOpenSettings, handleOpenHelp]);

  const handleCloseTabRef = useRef<(id: string) => void>(() => {});
  const [pendingPdfCloseRequest, setPendingPdfCloseRequest] = useState<{
    dirtyNoteIds: string[];
    action: PendingPdfCloseAction;
  } | null>(null);
  const [isSavingPendingPdfClose, setIsSavingPendingPdfClose] = useState(false);

  const executeCloseTab = useCallback(
    (id: string) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      void finalizePdfTabSession(id);
      clearNoteEditorHistory(id);
      removeTabFromSplitPane(id);
      if (lastActiveNoteId === id) {
        const nextValid = openTabIds.find((t) => t !== id && !isSystemOrWebTab(t)) ?? null;
        setLastActiveNoteId(nextValid);
      }
      if (lastActiveSplitNoteId === id) {
        const nextValid =
          splitTabIdsRef.current.find((t) => t !== id && !isSystemOrWebTab(t)) ??
          openTabIds.find((t) => t !== id && !isSystemOrWebTab(t)) ??
          null;
        setLastActiveSplitNoteId(nextValid);
      }
      const remainingMain = openTabIdsRef.current.filter((t) => t !== id);
      const remainingRight = splitTabIdsRef.current.filter((t) => t !== id);
      if (remainingMain.length === 0 && remainingRight.length > 0) {
        const promotedActive =
          splitTabIdRef.current && remainingRight.includes(splitTabIdRef.current)
            ? splitTabIdRef.current
            : remainingRight[0];
        applyTwoPaneState({
          mainTabIds: remainingRight,
          mainActiveTabId: promotedActive,
          rightTabIds: [],
          rightActiveTabId: null,
        });
      } else {
        closeTab(id, notes.map((n) => n.id));
      }
      if (id.startsWith("web:")) {
        setWebTabs((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      if (isAttachmentPreviewTabId(id)) {
        setAiPreviewTabs((prev) => {
          if (!(id in prev)) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [closeTab, notes, lastActiveNoteId, lastActiveSplitNoteId, openTabIds, removeTabFromSplitPane, applyTwoPaneState]
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      if (isPdfTabDirty(id)) {
        if (activeTabId !== id) {
          openTab(id);
        }
        setPendingPdfCloseRequest({
          dirtyNoteIds: [id],
          action: { type: "tab", id },
        });
        return;
      }
      executeCloseTab(id);
    },
    [activeTabId, openTab, executeCloseTab]
  );
  handleCloseTabRef.current = handleCloseTab;

  const executeCloseOtherTabs = useCallback(
    (keepId: string) => {
      const tabsToClose = openTabIds.filter((id) => id !== keepId);
      tabsToClose.forEach((id) => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
        }
        void finalizePdfTabSession(id);
        clearNoteEditorHistory(id);
      });
      if (splitTabId && tabsToClose.includes(splitTabId)) {
        setSplitTabId(null);
      }
      if (lastActiveNoteId && tabsToClose.includes(lastActiveNoteId)) {
        setLastActiveNoteId(!isSystemOrWebTab(keepId) ? keepId : null);
      }
      if (lastActiveSplitNoteId && tabsToClose.includes(lastActiveSplitNoteId)) {
        setLastActiveSplitNoteId(!isSystemOrWebTab(keepId) ? keepId : null);
      }
      closeOtherTabs(keepId);
      if (tabsToClose.some((id) => id.startsWith("web:"))) {
        setWebTabs((prev) => {
          const next = { ...prev };
          tabsToClose.forEach((id) => {
            if (id.startsWith("web:")) delete next[id];
          });
          return next;
        });
      }
      if (tabsToClose.some((id) => isAttachmentPreviewTabId(id))) {
        setAiPreviewTabs((prev) => {
          const next = { ...prev };
          tabsToClose.forEach((id) => {
            if (isAttachmentPreviewTabId(id) && !splitTabIdsRef.current.includes(id)) {
              delete next[id];
            }
          });
          return next;
        });
      }
    },
    [openTabIds, closeOtherTabs, lastActiveNoteId, lastActiveSplitNoteId, splitTabId]
  );

  const handleCloseOtherTabs = useCallback(
    (keepId: string) => {
      const tabsToClose = openTabIds.filter((id) => id !== keepId);
      const dirtyIds = tabsToClose.filter((id) => isPdfTabDirty(id));
      if (dirtyIds.length > 0) {
        if (activeTabId !== dirtyIds[0]) {
          openTab(dirtyIds[0]);
        }
        setPendingPdfCloseRequest({
          dirtyNoteIds: dirtyIds,
          action: { type: "other", keepId },
        });
        return;
      }
      executeCloseOtherTabs(keepId);
    },
    [openTabIds, activeTabId, openTab, executeCloseOtherTabs]
  );

  const executeCloseAllTabs = useCallback(() => {
    openTabIds.forEach((id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      void finalizePdfTabSession(id);
      clearNoteEditorHistory(id);
    });
    setSplitTabId(null);
    setLastActiveNoteId(null);
    setLastActiveSplitNoteId(null);
    closeAllTabs();
    setWebTabs({});
    setAiPreviewTabs({});
  }, [openTabIds, closeAllTabs]);

  const handleCloseAllTabs = useCallback(() => {
    const dirtyIds = openTabIds.filter((id) => isPdfTabDirty(id));
    if (dirtyIds.length > 0) {
      if (activeTabId !== dirtyIds[0]) {
        openTab(dirtyIds[0]);
      }
      setPendingPdfCloseRequest({
        dirtyNoteIds: dirtyIds,
        action: { type: "all" },
      });
      return;
    }
    executeCloseAllTabs();
  }, [openTabIds, activeTabId, openTab, executeCloseAllTabs]);

  const executeCloseTabsToRight = useCallback(
    (targetId: string) => {
      const idx = openTabIds.indexOf(targetId);
      if (idx === -1) return;
      const tabsToClose = openTabIds.slice(idx + 1);
      tabsToClose.forEach((id) => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
        }
        void finalizePdfTabSession(id);
        clearNoteEditorHistory(id);
      });
      if (splitTabId && tabsToClose.includes(splitTabId)) {
        setSplitTabId(null);
      }
      if (lastActiveNoteId && tabsToClose.includes(lastActiveNoteId)) {
        const remaining = openTabIds.slice(0, idx + 1).filter((t) => !isSystemOrWebTab(t));
        setLastActiveNoteId(remaining[remaining.length - 1] ?? null);
      }
      if (lastActiveSplitNoteId && tabsToClose.includes(lastActiveSplitNoteId)) {
        const remaining = openTabIds.slice(0, idx + 1).filter((t) => !isSystemOrWebTab(t));
        setLastActiveSplitNoteId(remaining[remaining.length - 1] ?? null);
      }
      closeTabsToRight(targetId);
      if (tabsToClose.some((id) => id.startsWith("web:"))) {
        setWebTabs((prev) => {
          const next = { ...prev };
          tabsToClose.forEach((id) => {
            if (id.startsWith("web:")) delete next[id];
          });
          return next;
        });
      }
      if (tabsToClose.some((id) => isAttachmentPreviewTabId(id))) {
        setAiPreviewTabs((prev) => {
          const next = { ...prev };
          tabsToClose.forEach((id) => {
            if (isAttachmentPreviewTabId(id) && !splitTabIdsRef.current.includes(id)) {
              delete next[id];
            }
          });
          return next;
        });
      }
    },
    [openTabIds, closeTabsToRight, lastActiveNoteId, lastActiveSplitNoteId, splitTabId]
  );

  const handleCloseTabsToRight = useCallback(
    (targetId: string) => {
      const idx = openTabIds.indexOf(targetId);
      if (idx === -1) return;
      const tabsToClose = openTabIds.slice(idx + 1);
      const dirtyIds = tabsToClose.filter((id) => isPdfTabDirty(id));
      if (dirtyIds.length > 0) {
        if (activeTabId !== dirtyIds[0]) {
          openTab(dirtyIds[0]);
        }
        setPendingPdfCloseRequest({
          dirtyNoteIds: dirtyIds,
          action: { type: "right", targetId },
        });
        return;
      }
      executeCloseTabsToRight(targetId);
    },
    [openTabIds, activeTabId, openTab, executeCloseTabsToRight]
  );

  useEffect(() => {
    const handleRequestAppClose = (e: Event) => {
      const dirtyIds = getUnsavedPdfNoteIds();
      if (dirtyIds.length > 0) {
        e.preventDefault();
        if (activeTabId !== dirtyIds[0]) {
          openTab(dirtyIds[0]);
        }
        setPendingPdfCloseRequest({
          dirtyNoteIds: dirtyIds,
          action: { type: "app" },
        });
      }
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const dirtyIds = getUnsavedPdfNoteIds();
      if (dirtyIds.length > 0) {
        e.preventDefault();
        e.returnValue = "";
        return;
      }
      void finalizeAllOpenPdfSessions();
    };
    window.addEventListener("luno:request-app-close", handleRequestAppClose);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("luno:request-app-close", handleRequestAppClose);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [activeTabId, openTab]);

  // Global Emergency Stop (Esc) for active Luno Agent runs
  useEffect(() => {
    const handleAgentEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const phase = lunoAgentRunner.getState().phase;
      if (phase === "planning" || phase === "acting" || phase === "observing") {
        lunoAgentRunner.abort();
      }
    };
    window.addEventListener("keydown", handleAgentEsc);
    return () => window.removeEventListener("keydown", handleAgentEsc);
  }, []);

  const finishPendingPdfCloseAction = useCallback(
    async (action: PendingPdfCloseAction) => {
      if (action.type === "tab") {
        executeCloseTab(action.id);
      } else if (action.type === "other") {
        executeCloseOtherTabs(action.keepId);
      } else if (action.type === "all") {
        executeCloseAllTabs();
      } else if (action.type === "right") {
        executeCloseTabsToRight(action.targetId);
      } else if (action.type === "app") {
        await finalizeAllOpenPdfSessions();
        if (window.electronAPI?.close) {
          window.electronAPI.close();
        } else {
          window.close();
        }
      }
    },
    [executeCloseTab, executeCloseOtherTabs, executeCloseAllTabs, executeCloseTabsToRight]
  );

  const handleConfirmPendingPdfSaveAndClose = useCallback(async () => {
    if (!pendingPdfCloseRequest || isSavingPendingPdfClose) return;
    const currentId = pendingPdfCloseRequest.dirtyNoteIds[0];
    if (!currentId) return;
    setIsSavingPendingPdfClose(true);
    try {
      const saved = await savePdfTabAnnotations(currentId);
      if (!saved) {
        setIsSavingPendingPdfClose(false);
        return;
      }
      await finalizePdfTabSession(currentId);
      const remainingDirtyIds = pendingPdfCloseRequest.dirtyNoteIds
        .slice(1)
        .filter((id) => isPdfTabDirty(id));
      if (remainingDirtyIds.length > 0) {
        openTab(remainingDirtyIds[0]);
        setPendingPdfCloseRequest({
          dirtyNoteIds: remainingDirtyIds,
          action: pendingPdfCloseRequest.action,
        });
      } else {
        const action = pendingPdfCloseRequest.action;
        setPendingPdfCloseRequest(null);
        await finishPendingPdfCloseAction(action);
      }
    } finally {
      setIsSavingPendingPdfClose(false);
    }
  }, [pendingPdfCloseRequest, isSavingPendingPdfClose, openTab, finishPendingPdfCloseAction]);

  const handleDiscardPendingPdfAndClose = useCallback(async () => {
    if (!pendingPdfCloseRequest || isSavingPendingPdfClose) return;
    const currentId = pendingPdfCloseRequest.dirtyNoteIds[0];
    if (!currentId) return;
    setIsSavingPendingPdfClose(true);
    try {
      await finalizePdfTabSession(currentId, { discardUnsaved: true });
      const remainingDirtyIds = pendingPdfCloseRequest.dirtyNoteIds
        .slice(1)
        .filter((id) => isPdfTabDirty(id));
      if (remainingDirtyIds.length > 0) {
        openTab(remainingDirtyIds[0]);
        setPendingPdfCloseRequest({
          dirtyNoteIds: remainingDirtyIds,
          action: pendingPdfCloseRequest.action,
        });
      } else {
        const action = pendingPdfCloseRequest.action;
        setPendingPdfCloseRequest(null);
        await finishPendingPdfCloseAction(action);
      }
    } finally {
      setIsSavingPendingPdfClose(false);
    }
  }, [pendingPdfCloseRequest, isSavingPendingPdfClose, openTab, finishPendingPdfCloseAction]);

  const pendingPdfTargetNote = useMemo(() => {
    const targetId = pendingPdfCloseRequest?.dirtyNoteIds[0];
    if (!targetId) return null;
    return notes.find((n) => n.id === targetId) ?? null;
  }, [pendingPdfCloseRequest, notes]);

  const handleDuplicateTab = useCallback(
    async (note: Note) => {
      // 1. Web tab
      if (note.fileType === "web-viewer" || note.id.startsWith("web:")) {
        const webUrl = note.url || (note.id.startsWith("web:") ? note.id.replace(/^web:/, "") : "");
        if (webUrl) {
          handleOpenWebTab(webUrl, note.title);
          toast({
            title: t("editor.duplicateTab"),
            description: note.title || webUrl,
          });
        }
        return;
      }

      // 2. System tabs (home, settings, help, luno-ai, templates, favorites, tags, trash) are not duplicable
      if (isSystemOrWebTab(note.id)) {
        return;
      }

      // 3. Regular Note file or memory note
      const dotIndex = (note.fileName || "").lastIndexOf(".");
      const base = dotIndex > 0 ? note.fileName!.slice(0, dotIndex) : (note.fileName || note.title || "Note");
      const ext = dotIndex > 0 ? note.fileName!.slice(dotIndex) : ".md";
      const duplicateName = `${base}-copy${ext}`;

      const newNote = await createNoteInFolder(note.folderPath, {
        fileName: duplicateName,
        initialContent: note.content || "",
        contentFormat: note.contentFormat,
        icon: note.icon,
        iconColor: note.iconColor,
      });

      if (newNote) {
        openTab(newNote.id);
        toast({
          title: t("editor.duplicateTab"),
          description: getNoteDisplayName(newNote, settings.showFileExtensions === true),
        });
      }
    },
    [handleOpenWebTab, openTab, createNoteInFolder, t]
  );

  const handleReloadTab = useCallback((tabId: string) => {
    window.dispatchEvent(new CustomEvent("luno:reload-web-tab", { detail: { tabId } }));
  }, []);

  const handleNewTab = useCallback(() => {
    void createNoteInFolder();
  }, [createNoteInFolder]);

  const handleMoveTabBetweenPanes = useCallback(
    (tabId: string, sourcePane: TabPaneId, targetPane: TabPaneId, targetIndex?: number) => {
      if (!tabId) return;
      if (sourcePane !== targetPane && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: tabId } }));
      }
      const nextState = moveTabBetweenPanes(getCurrentTwoPaneState(), {
        tabId,
        sourcePane,
        targetPane,
        targetIndex,
      });
      applyTwoPaneState(nextState);
    },
    [applyTwoPaneState, getCurrentTwoPaneState]
  );

  const handleMoveTabToMain = useCallback(
    (tabId: string, sourcePane: TabPaneId, targetIndex?: number) => {
      handleMoveTabBetweenPanes(tabId, sourcePane, "main", targetIndex);
    },
    [handleMoveTabBetweenPanes]
  );

  const handleMoveTabToRight = useCallback(
    (tabId: string, sourcePane: TabPaneId, targetIndex?: number) => {
      handleMoveTabBetweenPanes(tabId, sourcePane, "right", targetIndex);
    },
    [handleMoveTabBetweenPanes]
  );

  const handleNewRightTab = useCallback(() => {
    void createNoteInFolder().then((created) => {
      if (created?.id) {
        handleMoveTabBetweenPanes(created.id, "main", "right");
      }
    });
  }, [createNoteInFolder, handleMoveTabBetweenPanes]);

  const handleSplitTab = useCallback(
    (id: string) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      const nextState = splitTabFromPane(getCurrentTwoPaneState(), id, "main");
      applyTwoPaneState(nextState);
    },
    [applyTwoPaneState, getCurrentTwoPaneState]
  );

  const handleSplitRightTab = useCallback(
    (id: string) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      const nextState = splitTabFromPane(getCurrentTwoPaneState(), id, "right");
      applyTwoPaneState(nextState);
    },
    [applyTwoPaneState, getCurrentTwoPaneState]
  );

  const handleReorderSplitTabs = useCallback((fromIndex: number, toIndex: number) => {
    const nextRight = reorderPaneTabIds(splitTabIdsRef.current, fromIndex, toIndex);
    if (nextRight !== splitTabIdsRef.current) {
      splitTabIdsRef.current = nextRight;
      rawSetSplitTabIds(nextRight);
    }
  }, []);

  const handleCloseSplitTab = useCallback(
    (id: string) => {
      if (splitTabIdsRef.current.includes(id) || id === splitTabIdRef.current) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
        }
        if (!openTabIdsRef.current.includes(id)) {
          void finalizePdfTabSession(id);
          clearNoteEditorHistory(id);
          if (id.startsWith("web:")) {
            setWebTabs((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
          }
          if (isAttachmentPreviewTabId(id)) {
            setAiPreviewTabs((prev) => {
              if (!(id in prev)) return prev;
              const next = { ...prev };
              delete next[id];
              return next;
            });
          }
        }
        const nextState = closeTabInSplitPane(getCurrentTwoPaneState(), id);
        applyTwoPaneState(nextState);
      } else {
        handleCloseTab(id);
      }
    },
    [applyTwoPaneState, getCurrentTwoPaneState, handleCloseTab]
  );

  const handleCloseOtherSplitTabs = useCallback(
    (keepId: string) => {
      const toClose = splitTabIdsRef.current.filter((id) => id !== keepId);
      toClose.forEach((id) => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
        }
        if (!openTabIdsRef.current.includes(id)) {
          void finalizePdfTabSession(id);
          clearNoteEditorHistory(id);
        }
      });
      if (toClose.some((id) => id.startsWith("web:") && !openTabIdsRef.current.includes(id))) {
        setWebTabs((prev) => {
          const next = { ...prev };
          toClose.forEach((id) => {
            if (id.startsWith("web:") && !openTabIdsRef.current.includes(id)) delete next[id];
          });
          return next;
        });
      }
      if (toClose.some((id) => isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id))) {
        setAiPreviewTabs((prev) => {
          const next = { ...prev };
          toClose.forEach((id) => {
            if (isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id)) delete next[id];
          });
          return next;
        });
      }
      splitTabIdsRef.current = [keepId];
      splitTabIdRef.current = keepId;
      rawSetSplitTabIds([keepId]);
      rawSetSplitTabId(keepId);
    },
    []
  );

  const handleCloseSplitTabsToRight = useCallback((targetId: string) => {
    const idx = splitTabIdsRef.current.indexOf(targetId);
    if (idx === -1) return;
    const toClose = splitTabIdsRef.current.slice(idx + 1);
    toClose.forEach((id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      if (!openTabIdsRef.current.includes(id)) {
        void finalizePdfTabSession(id);
        clearNoteEditorHistory(id);
      }
    });
    if (toClose.some((id) => id.startsWith("web:") && !openTabIdsRef.current.includes(id))) {
      setWebTabs((prev) => {
        const next = { ...prev };
        toClose.forEach((id) => {
          if (id.startsWith("web:") && !openTabIdsRef.current.includes(id)) delete next[id];
        });
        return next;
      });
    }
    if (toClose.some((id) => isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id))) {
      setAiPreviewTabs((prev) => {
        const next = { ...prev };
        toClose.forEach((id) => {
          if (isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id)) delete next[id];
        });
        return next;
      });
    }
    const nextRight = splitTabIdsRef.current.slice(0, idx + 1);
    const nextActive =
      splitTabIdRef.current && nextRight.includes(splitTabIdRef.current)
        ? splitTabIdRef.current
        : targetId;
    splitTabIdsRef.current = nextRight;
    splitTabIdRef.current = nextActive;
    rawSetSplitTabIds(nextRight);
    rawSetSplitTabId(nextActive);
  }, []);

  const handleCloseAllSplitTabs = useCallback(() => {
    const toClose = [...splitTabIdsRef.current];
    toClose.forEach((id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
      if (!openTabIdsRef.current.includes(id)) {
        void finalizePdfTabSession(id);
        clearNoteEditorHistory(id);
      }
    });
    if (toClose.some((id) => id.startsWith("web:") && !openTabIdsRef.current.includes(id))) {
      setWebTabs((prev) => {
        const next = { ...prev };
        toClose.forEach((id) => {
          if (id.startsWith("web:") && !openTabIdsRef.current.includes(id)) delete next[id];
        });
        return next;
      });
    }
    if (toClose.some((id) => isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id))) {
      setAiPreviewTabs((prev) => {
        const next = { ...prev };
        toClose.forEach((id) => {
          if (isAttachmentPreviewTabId(id) && !openTabIdsRef.current.includes(id)) delete next[id];
        });
        return next;
      });
    }
    splitTabIdsRef.current = [];
    splitTabIdRef.current = null;
    rawSetSplitTabIds([]);
    rawSetSplitTabId(null);
  }, []);

  const handlePreviewAiAttachment = useCallback(
    (
      payload: LunoAiAttachmentPreviewPayload,
      sourcePane: "main" | "right" | "sidebar" = "main"
    ) => {
      const openTargetTabInOppositeSplit = (targetId: string) => {
        if (sourcePane === "right") {
          if (splitTabIdsRef.current.includes(targetId) && splitTabIdsRef.current.length > 1) {
            const nextState = moveTabBetweenPanes(getCurrentTwoPaneState(), {
              tabId: targetId,
              sourcePane: "right",
              targetPane: "main",
            });
            applyTwoPaneState(nextState);
          } else {
            openTab(targetId);
          }
          return;
        }

        if (
          sourcePane === "sidebar" &&
          openTabIdsRef.current.length === 0 &&
          splitTabIdsRef.current.length === 0
        ) {
          openTab(targetId);
          return;
        }

        setSplitTabId(targetId);
      };

      const currentNotes = notesRef.current;
      const matchedWorkspaceNote = payload.noteId
        ? currentNotes.find((n) => n.id === payload.noteId)
        : !payload.dataUrl && payload.content === undefined
          ? currentNotes.find((n) => (n.fileName || n.title) === payload.name)
          : undefined;

      if (matchedWorkspaceNote) {
        openTargetTabInOppositeSplit(matchedWorkspaceNote.id);
        return;
      }

      const isImage = Boolean(payload.dataUrl && payload.dataUrl.startsWith("data:image/"));
      if (!isImage && payload.content === undefined) {
        return;
      }

      const previewTabId = buildAiAttachmentPreviewTabId(payload);
      const previewEntry: AiAttachmentPreviewTabData = {
        id: previewTabId,
        name: payload.name,
        kind: isImage ? "image" : "text",
        ...(isImage ? { dataUrl: payload.dataUrl } : { content: payload.content }),
        createdAt: Date.now(),
      };

      setAiPreviewTabs((prev) => ({
        ...prev,
        [previewTabId]: previewEntry,
      }));

      openTargetTabInOppositeSplit(previewTabId);
    },
    [applyTwoPaneState, getCurrentTwoPaneState, openTab, setSplitTabId]
  );

  const handleCloseSplitPane = useCallback(() => {
    splitTabIdsRef.current.forEach((id) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("luno:flush-note-before-close", { detail: { noteId: id } }));
      }
    });
    const nextState = closeSplitPaneAndMergeTabs(getCurrentTwoPaneState());
    applyTwoPaneState(nextState);
  }, [applyTwoPaneState, getCurrentTwoPaneState]);

  const persistModifiedNotesToDisk = useCallback(
    async (modifiedNotes: Note[]) => {
      if (modifiedNotes.length === 0) return;
      const electronAPI = window.electronAPI;
      let savedFolderPath: string | null = null;
      if (electronAPI?.getSavedWorkspace && electronAPI?.writeFileContent) {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          savedFolderPath = saved?.folderPath ?? null;
        } catch { /* ignore */ }
      }

      for (const n of modifiedNotes) {
        noteEditorStateMap.delete(n.id);
        let payloadToWrite = n.content;
        if (n.isLocked) {
          const activePin = unlockedSessionPinsRef.current.get(n.id);
          if (!activePin || isEncryptedNote(n.content)) continue;
          try {
            payloadToWrite = await encryptNoteContent(n.content, activePin);
          } catch {
            continue;
          }
        }
        if (savedFolderPath && electronAPI?.writeFileContent && n.fileName) {
          const fullPath = n.folderPath
            ? `${savedFolderPath}/${n.folderPath}/${n.fileName}`
            : `${savedFolderPath}/${n.fileName}`;
          await electronAPI.writeFileContent({ fullPath, content: payloadToWrite });
        } else {
          try {
            const handle = await getStoredFileHandle(n.id);
            if (handle?.createWritable) {
              const writable = await handle.createWritable();
              await writable.write(payloadToWrite);
              await writable.close();
            }
          } catch { /* ignore */ }
        }
        if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
          queueSync(n, (syncedNote) => {
            updateNote(syncedNote.id, {
              driveFileId: syncedNote.driveFileId,
              driveSyncedAt: syncedNote.driveSyncedAt,
            });
          });
        }
      }
    },
    [settings.storageMode, queueSync, updateNote]
  );

  const handleRenameTagGlobally = useCallback(
    (oldTag: string, newTag: string) => {
      const targetOld = oldTag.replace(/^#+/, "").trim();
      const targetNew = newTag.replace(/^#+/, "").trim();
      if (!targetOld || !targetNew || targetOld.toLowerCase() === targetNew.toLowerCase()) return;

      const modifiedNotes: Note[] = [];
      for (const note of notesRef.current) {
        if (!isMarkdownNote(note) || (note.isLocked && !note.isDecrypted)) continue;
        const hasTag = note.tags?.some((t) => t.toLowerCase() === targetOld.toLowerCase());
        if (!hasTag) continue;
        const newContent = renameTagInMarkdown(note.content, targetOld, targetNew);
        const parsed = parseFrontmatterAndTags(newContent);
        modifiedNotes.push({
          ...note,
          content: newContent,
          tags: parsed.allTags,
          updatedAt: Date.now(),
        });
      }
      renameTagGlobally(oldTag, newTag);
      void persistModifiedNotesToDisk(modifiedNotes);
    },
    [renameTagGlobally, persistModifiedNotesToDisk]
  );

  const handleDeleteTagGlobally = useCallback(
    (tagToDelete: string) => {
      const target = tagToDelete.replace(/^#+/, "").trim();
      if (!target) return;

      const modifiedNotes: Note[] = [];
      for (const note of notesRef.current) {
        if (!isMarkdownNote(note) || (note.isLocked && !note.isDecrypted)) continue;
        const hasTag = note.tags?.some((t) => t.toLowerCase() === target.toLowerCase());
        if (!hasTag) continue;
        const newContent = removeTagFromMarkdown(note.content, target);
        const parsed = parseFrontmatterAndTags(newContent);
        modifiedNotes.push({
          ...note,
          content: newContent,
          tags: parsed.allTags,
          updatedAt: Date.now(),
        });
      }
      deleteTagGlobally(tagToDelete);
      void persistModifiedNotesToDisk(modifiedNotes);
    },
    [deleteTagGlobally, persistModifiedNotesToDisk]
  );

  const handleInsertAiTextToNote = useCallback(
    (
      targetNote: Note | null | undefined,
      text: string,
      showToast = true,
      imagePayload?: {
        images: Array<{ src: string; alt?: string; relativeSrc?: string }>;
        captionText?: string;
        htmlContent?: string;
      }
    ) => {
      if (!targetNote || (!text && !imagePayload?.images?.length)) return;
      let wasHandled = false;
      window.dispatchEvent(
        new CustomEvent("luno:insert-to-active-editor", {
          detail: {
            noteId: targetNote.id,
            text,
            images: imagePayload?.images,
            captionText: imagePayload?.captionText,
            onHandled: () => {
              wasHandled = true;
            },
          },
        })
      );
      if (!wasHandled) {
        const isHtml =
          targetNote.contentFormat === "html" ||
          Boolean(targetNote.fileName?.toLowerCase().endsWith(".html"));
        const contentToAppend = isHtml && imagePayload?.htmlContent ? imagePayload.htmlContent : text;
        const existingContent = targetNote.content || "";
        const updatedContent = existingContent.trim()
          ? `${existingContent}\n\n${contentToAppend}`
          : contentToAppend;
        noteEditorStateMap.delete(targetNote.id);
        updateNote(targetNote.id, { content: updatedContent });
        void persistModifiedNotesToDisk([{ ...targetNote, content: updatedContent, updatedAt: Date.now() }]);
      }
      if (showToast) {
        toast({
          title: t("lunoAi.insertSuccessTitle"),
          description: t("lunoAi.insertToNoteSuccess", {
            name: getNoteDisplayName(targetNote, settings.showFileExtensions === true, "Note"),
          }),
        });
      }
    },
    [updateNote, persistModifiedNotesToDisk, t]
  );

  const handleOpenSidebar = useCallback(() => {
    setSidebarOpen(true);
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const handleCreateNoteFromSidebar = useCallback(
    (fp?: string, opt?: CreateNoteOptions) => {
      void createNoteInFolder(fp, opt);
    },
    [createNoteInFolder]
  );

  const handleToggleFavoriteSidebar = useCallback(
    (id: string) => {
      const n = notesRef.current.find((item) => item.id === id);
      if (n) handleUpdateNote(id, { isFavorite: !n.isFavorite });
    },
    [handleUpdateNote]
  );

  const handleRestoreFromTrash = useCallback((ids: string[]) => {
    const restored = restoreFromTrash(ids);
    if (restored.length === 0) return;

    const currentNotes = notesRef.current;
    const existingIds = new Set(currentNotes.map((n) => n.id));
    const newNotes: Note[] = restored.map((n) => {
      const isImg =
        n.fileType === "image" ||
        /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(n.fileName || "");
      const isBinary =
        n.fileType === "binary" ||
        /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(n.fileName || "");
      const {
        deletedAt: _deletedAt,
        originalFolderPath: _originalFolderPath,
        originalFileName: _originalFileName,
        size: _size,
        sharedViaFolder: _sharedViaFolder,
        trashedSharedFolder: _trashedSharedFolder,
        ...cleanNote
      } = n;
      const base: Note = existingIds.has(cleanNote.id) ? { ...cleanNote, id: crypto.randomUUID() } : cleanNote;
      return isImg
        ? { ...base, fileType: "image" as const }
        : isBinary
        ? { ...base, fileType: "binary" as const }
        : base;
    });

    // Restore local shared metadata immediately for directly shared files & deleted shared folders
    const foldersToRestoreShare = new Map<string, { folderPath: string; driveId?: string; shareLink?: string }>();
    const filesToRestoreShare: Array<{ note: Note; relPath: string; driveId?: string; shareLink?: string }> = [];

    restored.forEach((trashedItem, idx) => {
      const restoredNote = newNotes[idx];
      if (trashedItem.trashedSharedFolder?.folderPath) {
        const normFolder = normalizeSharedPath(trashedItem.trashedSharedFolder.folderPath);
        if (normFolder && !foldersToRestoreShare.has(normFolder.toLowerCase())) {
          foldersToRestoreShare.set(normFolder.toLowerCase(), {
            folderPath: normFolder,
            driveId: trashedItem.trashedSharedFolder.driveId,
            shareLink: trashedItem.trashedSharedFolder.shareLink,
          });
        }
      }
      if (trashedItem.isShared) {
        const relPath = getNoteSharedRelativePath(restoredNote);
        if (relPath) {
          filesToRestoreShare.push({
            note: restoredNote,
            relPath,
            driveId: restoredNote.driveFileId,
            shareLink: restoredNote.driveShareLink,
          });
        }
      }
    });

    if (foldersToRestoreShare.size > 0 || filesToRestoreShare.length > 0) {
      updateWorkspaceSharedState((prev) => {
        let next = prev;
        for (const folderInfo of foldersToRestoreShare.values()) {
          next = setSharedFolderEntry(next, folderInfo.folderPath, {
            driveId: folderInfo.driveId,
            shareLink: folderInfo.shareLink,
            sharedAt: Date.now(),
          });
        }
        for (const fileInfo of filesToRestoreShare) {
          next = setSharedFileEntry(next, fileInfo.relPath, {
            driveId: fileInfo.driveId,
            shareLink: fileInfo.shareLink,
            sharedAt: Date.now(),
          });
        }
        return next;
      });
    }

    // Clear deleted path tracking
    unmarkDeletedNotes(newNotes.map((n) => n.id));
    for (const n of newNotes) {
      if (n.fileName) {
        const relPath = getRelativePath(n.folderPath || "", n.fileName);
        clearDeletedRelativePath(relPath);
      }
      unmarkNoteAsDeleted(n.id);
    }

    const shouldSyncRestoredToDrive = settings.storageMode === "gdrive" && isGoogleDriveConnected();

    const syncRestoredDriveSharing = async () => {
      if (!shouldSyncRestoredToDrive) return;
      const hasSharedToRestore = foldersToRestoreShare.size > 0 || filesToRestoreShare.length > 0;
      const untrashedFolderIds = new Map<string, string>();
      const untrashedFileIds = new Map<string, string>();

      // 1. Untrash existing Google Drive folders & files first so original Drive IDs & share links stay intact
      for (const folderInfo of foldersToRestoreShare.values()) {
        if (folderInfo.driveId) {
          const ok = await untrashDriveItem(folderInfo.driveId);
          if (ok) {
            untrashedFolderIds.set(folderInfo.folderPath.toLowerCase(), folderInfo.driveId);
          }
        }
      }
      for (const n of newNotes) {
        if (n.driveFileId) {
          const ok = await untrashDriveItem(n.driveFileId);
          if (ok) {
            untrashedFileIds.set(n.id, n.driveFileId);
          }
        }
      }

      if (!hasSharedToRestore) {
        scheduleWorkspaceSync(600);
        return;
      }

      const needsFullSyncForIds =
        Array.from(foldersToRestoreShare.values()).some((f) => !untrashedFolderIds.has(f.folderPath.toLowerCase())) ||
        filesToRestoreShare.some((f) => !untrashedFileIds.has(f.note.id));

      let syncedNotesSnapshot: Note[] = notesRef.current;
      if (needsFullSyncForIds) {
        await triggerSync(
          notesRef.current,
          (updated) => {
            syncedNotesSnapshot = updated;
            replaceNotes(updated);
          },
          openedFolderPathsRef.current,
          { pruneRemote: true }
        );
      } else {
        scheduleWorkspaceSync(600);
      }

      const accessToken = await getValidAccessToken();
      if (!accessToken) return;

      // 2. Ensure public sharing permissions & refresh links for restored shared folders
      for (const folderInfo of foldersToRestoreShare.values()) {
        try {
          const folderId =
            untrashedFolderIds.get(folderInfo.folderPath.toLowerCase()) ||
            (await resolveDriveFolderId(folderInfo.folderPath, { createIfMissing: true }));
          if (folderId) {
            const link = await getDriveFolderShareLink(accessToken, folderId);
            updateWorkspaceSharedState((prev) =>
              setSharedFolderEntry(prev, folderInfo.folderPath, {
                driveId: folderId,
                shareLink: link,
                sharedAt: Date.now(),
              })
            );
          }
        } catch (err) {
          console.warn("Failed restoring Drive folder share permission:", err);
        }
      }

      // 3. Ensure public sharing permissions & refresh links for restored directly shared files
      for (const fileInfo of filesToRestoreShare) {
        try {
          const matchedSynced = syncedNotesSnapshot.find(
            (n) =>
              n.id === fileInfo.note.id ||
              getNoteSharedRelativePath(n).toLowerCase() === fileInfo.relPath.toLowerCase()
          );
          const fileId = untrashedFileIds.get(fileInfo.note.id) || matchedSynced?.driveFileId;
          if (fileId) {
            const link = await getDriveFileShareLink(accessToken, fileId);
            updateNote(matchedSynced?.id || fileInfo.note.id, {
              driveFileId: fileId,
              isShared: true,
              driveShareLink: link,
            });
            updateWorkspaceSharedState((prev) =>
              setSharedFileEntry(prev, fileInfo.relPath, {
                driveId: fileId,
                shareLink: link,
                sharedAt: Date.now(),
              })
            );
          }
        } catch (err) {
          console.warn("Failed restoring Drive file share permission:", err);
        }
      }
    };

    // Write restored files to physical disk (Electron workspace)
    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && (electronAPI?.writeFileContent || electronAPI?.writeFileBase64)) {
      void (async () => {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            for (const n of newNotes) {
              if (n.fileName && typeof n.content === "string") {
                const fullPath = n.folderPath
                  ? `${saved.folderPath}/${n.folderPath}/${n.fileName}`
                  : `${saved.folderPath}/${n.fileName}`;

                const isImageOrBinary =
                  n.fileType === "image" ||
                  n.fileType === "binary" ||
                  /\.(png|jpe?g|gif|webp|svg|bmp|ico|pdf|zip|mp3|mp4|wav|ogg|m4a|flac|avif)$/i.test(n.fileName || "");

                if (isImageOrBinary && electronAPI.writeFileBase64) {
                  await electronAPI.writeFileBase64({ fullPath, base64: n.content });
                } else if (electronAPI.writeFileContent) {
                  await electronAPI.writeFileContent({ fullPath, content: n.content });
                }
              }
            }

            if (electronAPI.readWorkspaceTree) {
              const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
              setOpenedFolderPaths(folderPaths);
              const allNotes = notesRef.current;
              const existingByPath = new Map(
                allNotes
                  .filter((item) => item.fileName)
                  .map((item) => [item.folderPath ? `${item.folderPath}/${item.fileName}` : (item.fileName as string), item] as const)
              );
              const nextItems = entries.map((e: any) => mapTreeEntryToItem(e, existingByPath.get(e.relativePath)));
              const nextRestoredNotes = replaceNotes(nextItems);
              recordHandledWorkspaceStructure(nextRestoredNotes, folderPaths);
            }
            if (shouldSyncRestoredToDrive) {
              void syncRestoredDriveSharing();
            }
          }
        } catch (err) {
          console.warn("Failed to restore file in Electron workspace:", err);
        }
      })();
    } else if (openedRootDirHandle) {
      void (async () => {
        try {
          for (const n of newNotes) {
            if (n.fileName && typeof n.content === "string") {
              let targetDir = openedRootDirHandle;
              const segments = (n.folderPath ?? "").split("/").filter(Boolean);
              for (const segment of segments) {
                targetDir = await targetDir.getDirectoryHandle(segment, { create: true });
              }
              await requestPermissionIfAvailable(targetDir, "readwrite");
              const fileHandle = await targetDir.getFileHandle(n.fileName, { create: true });
              const writable = await fileHandle.createWritable();
              if (n.content.startsWith("data:")) {
                const res = await fetch(n.content);
                const blob = await res.blob();
                await writable.write(blob);
              } else {
                await writable.write(n.content);
              }
              await writable.close();
              const relPath = getRelativePath(n.folderPath || "", n.fileName);
              await setStoredFileHandle(relPath, fileHandle);
              await setStoredFileHandle(n.id, fileHandle);
            }
          }
          await syncFolderFromDisk(openedRootDirHandle);
          if (shouldSyncRestoredToDrive) {
            void syncRestoredDriveSharing();
          }
        } catch (err) {
          console.warn("Failed to write restored file to File System Access:", err);
        }
      })();
    } else if (shouldSyncRestoredToDrive) {
      void syncRestoredDriveSharing();
    }

    replaceNotes([...newNotes, ...currentNotes]);

    if (newNotes.length === 1) {
      toast({
        title: t("trash.title"),
        description: t("trash.restoreSuccess", {
          file: getNoteDisplayName(newNotes[0], settings.showFileExtensions === true, "Note"),
        }),
      });
    } else {
      toast({
        title: t("trash.title"),
        description: t("trash.restoreBatchSuccess", { count: newNotes.length }),
      });
    }
  }, [
    restoreFromTrash,
    replaceNotes,
    openedRootDirHandle,
    t,
    syncFolderFromDisk,
    settings.storageMode,
    settings.showFileExtensions,
    unmarkDeletedNotes,
    scheduleWorkspaceSync,
    recordHandledWorkspaceStructure,
    updateWorkspaceSharedState,
    untrashDriveItem,
    triggerSync,
    resolveDriveFolderId,
    updateNote,
  ]);

  const handleDeletePermanently = useCallback((ids: string[]) => {
    ids.forEach((id) => {
      const trashed = trashedNotes.find((n) => n.id === id);
      const relPath = trashed?.fileName ? getRelativePath(trashed.folderPath || "", trashed.fileName) : null;
      clearNoteVersionHistory(id, relPath, openedRootDirHandle);
    });
    deletePermanently(ids);
    toast({
      title: t("trash.title"),
      description: t("trash.deleteSuccess"),
    });
  }, [deletePermanently, trashedNotes, openedRootDirHandle, t]);

  const handleEmptyTrash = useCallback(() => {
    trashedNotes.forEach((tNote) => {
      const relPath = tNote.fileName ? getRelativePath(tNote.folderPath || "", tNote.fileName) : null;
      clearNoteVersionHistory(tNote.id, relPath, openedRootDirHandle);
    });
    emptyTrash();
    toast({
      title: t("trash.title"),
      description: t("trash.emptySuccess"),
    });
  }, [emptyTrash, trashedNotes, openedRootDirHandle, t]);

  const handleDeleteNote = (id: string): boolean => {
    if (isAttachmentPreviewTabId(id)) {
      if (splitTabIdsRef.current.includes(id) || splitTabIdRef.current === id) {
        handleCloseSplitTab(id);
      } else {
        handleCloseTab(id);
      }
      return true;
    }
    const targetNote = notes.find((n) => n.id === id);
    if (!targetNote) return false;

    const preDeleteSharedState = workspaceSharedStateRef.current;
    if (targetNote.fileName) {
      const deletedRelPath = getRelativePath(targetNote.folderPath || "", targetNote.fileName);
      updateWorkspaceSharedState((prev) => removeSharedFilePath(prev, deletedRelPath));
      updateWorkspaceRecentFiles((prev) => removeRecentFilePath(prev, deletedRelPath));
    }

    if (settings.storageMode === "gdrive" && isGoogleDriveConnected()) {
      void trashDriveNote({
        driveFileId: targetNote.driveFileId,
        noteId: targetNote.id,
        folderPath: targetNote.folderPath,
        fileName: targetNote.fileName,
      });
    }

    if (targetNote.fileName) {
      const relPath = getRelativePath(targetNote.folderPath || "", targetNote.fileName);
      trackDeletedRelativePath(relPath);
      clearNoteVersionHistory(id, relPath, openedRootDirHandle);
    }
    if (splitTabId === id) {
      setSplitTabId(null);
    }
    clearNoteEditorHistory(id);
    closeTab(id, notes.map((n) => n.id));
    const result = deleteNote(id);

    const electronAPI = window.electronAPI;
    if (electronAPI?.getSavedWorkspace && electronAPI?.deleteFileOrFolder && targetNote.fileName) {
      void (async () => {
        try {
          const saved = await electronAPI.getSavedWorkspace();
          if (saved?.folderPath) {
            const fullPath = targetNote.folderPath
              ? `${saved.folderPath}/${targetNote.folderPath}/${targetNote.fileName}`
              : `${saved.folderPath}/${targetNote.fileName}`;

            const isImg =
              targetNote.fileType === "image" ||
              /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(targetNote.fileName || "");
            const isBinary =
              targetNote.fileType === "binary" ||
              /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(targetNote.fileName || "");

            let contentToTrash = targetNote.content;
            if ((isImg || isBinary) && (!contentToTrash || !contentToTrash.startsWith("data:"))) {
              if (isImg && electronAPI.readImageDataUrl) {
                const dataUrl = await electronAPI.readImageDataUrl(fullPath);
                if (dataUrl) contentToTrash = dataUrl;
              }
              if (!contentToTrash && electronAPI.readFileBase64) {
                const b64 = await electronAPI.readFileBase64(fullPath);
                if (b64) {
                  const mime = getMimeType(targetNote.fileName || "");
                  contentToTrash = `data:${mime};base64,${b64}`;
                }
              }
            } else if (!contentToTrash && electronAPI.readFileContent) {
              const text = await electronAPI.readFileContent(fullPath);
              if (typeof text === "string") contentToTrash = text;
            }

            moveToTrash(
              enrichNoteForTrash(
                {
                  ...targetNote,
                  content: contentToTrash || "",
                  fileType: isImg ? "image" : isBinary ? "binary" : targetNote.fileType,
                },
                preDeleteSharedState
              )
            );

            await electronAPI.deleteFileOrFolder(fullPath);
            if (electronAPI.readWorkspaceTree) {
              const { entries, folderPaths } = await electronAPI.readWorkspaceTree(saved.folderPath);
              setOpenedFolderPaths(folderPaths);
              const currentNotes = notesRef.current.filter((n) => n.id !== id);
              const existingByPath = new Map(
                currentNotes
                  .filter((n) => n.fileName)
                  .map((n) => [n.folderPath ? `${n.folderPath}/${n.fileName}` : (n.fileName as string), n] as const)
              );
              const nextItems = entries.map((e: any) => mapTreeEntryToItem(e, existingByPath.get(e.relativePath)));
              const nextNotes = replaceNotes(nextItems);
              recordHandledWorkspaceStructure(nextNotes, folderPaths);
              removeTabsForDeletedNotes(new Set(nextItems.map((n) => n.id)));
            }
          }
        } catch (err) {
          console.warn("Electron deleteFileOrFolder failed in handleDeleteNote:", err);
        }
      })();
    } else if (openedRootDirHandle && targetNote.fileName) {
      const relPath = getRelativePath(targetNote.folderPath || "", targetNote.fileName);
      void (async () => {
        try {
          let targetDir = openedRootDirHandle;
          const segments = (targetNote.folderPath ?? "").split("/").filter(Boolean);
          for (const segment of segments) {
            targetDir = await targetDir.getDirectoryHandle(segment, { create: false });
          }
          await requestPermissionIfAvailable(targetDir, "readwrite");
          const fname = targetNote.fileName as string;

          const isImg =
            targetNote.fileType === "image" ||
            /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i.test(fname);
          const isBinary =
            targetNote.fileType === "binary" ||
            /\.(pdf|zip|mp3|mp4|wav|ogg|m4a|flac)$/i.test(fname);

          let contentToTrash = targetNote.content;
          try {
            const fileHandle = await targetDir.getFileHandle(fname);
            const file = await fileHandle.getFile();
            if (isImg || isBinary) {
              const reader = new FileReader();
              const dataUrl = await new Promise<string>((resolve) => {
                reader.onload = () => resolve(reader.result as string);
                reader.readAsDataURL(file);
              });
              if (dataUrl) {
                contentToTrash = dataUrl;
              }
            } else if (!contentToTrash) {
              contentToTrash = await file.text();
            }
          } catch { /* ignore */ }

          moveToTrash(
            enrichNoteForTrash(
              {
                ...targetNote,
                content: contentToTrash || "",
                fileType: isImg ? "image" : isBinary ? "binary" : targetNote.fileType,
              },
              preDeleteSharedState
            )
          );

          try {
            await targetDir.removeEntry(fname);
          } catch {
            /* ignore main file remove error */
          }

          try {
            for await (const [childName, childHandle] of (targetDir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
              if (childHandle.kind === "file" && (childName.endsWith(".crswap") || childName.includes(".crswap"))) {
                if (childName.startsWith(fname) || childName.toLowerCase().includes(fname.toLowerCase())) {
                  try {
                    await targetDir.removeEntry(childName);
                  } catch {
                    /* ignore */
                  }
                }
              }
            }
          } catch {
            /* ignore */
          }
        } catch (e) {
          console.warn("Disk file removal warning:", e);
        } finally {
          recordHandledWorkspaceStructure(
            notesRef.current.filter((n) => n.id !== id),
            openedFolderPathsRef.current
          );
          await syncFolderFromDisk(openedRootDirHandle, relPath);
        }
      })();
    } else {
      moveToTrash(enrichNoteForTrash(targetNote, preDeleteSharedState));
    }

    const deletedFileName = getNoteDisplayName(
      targetNote,
      settings.showFileExtensions === true,
      t("editor.untitled")
    );
    toast({
      title: t("trash.title"),
      description: t("trash.movedToTrash", { file: deletedFileName }),
      action: (
        <ToastAction altText={t("trash.undo")} onClick={() => handleRestoreFromTrash([targetNote.id])}>
          {t("trash.undo")}
        </ToastAction>
      ),
    });

    return result;
  };

  const handleCreateNote = (
    folderPath?: string,
    options?: { fileName?: string; contentFormat?: "plain" | "markdown" | "html" | "css" | "javascript" | "js" | "canvas" },
  ): Note | void => {
    void createNoteInFolder(folderPath, options);
  };

  const handleCreateFromHomeTemplate = async (
    templateType: NoteTemplateType,
    explicitFormat?: "markdown" | "html" | "plain" | "canvas",
    explicitIcon?: string,
    explicitColor?: string
  ) => {
    const isTxt = explicitFormat ? explicitFormat === "plain" : settings.defaultExtension === "txt";
    const defaultExt = explicitFormat === "canvas" ? "canvas" : explicitFormat === "html" ? "html" : explicitFormat === "plain" ? "txt" : explicitFormat === "markdown" ? "md" : settings.defaultExtension || "md";
    const format: "markdown" | "html" | "plain" | "canvas" = explicitFormat || (defaultExt === "canvas" ? "canvas" : defaultExt === "html" ? "html" : isTxt ? "plain" : "markdown");
    const meta = getNoteTemplateMetadata(templateType);
    const templateDef =
      TEMPLATE_DEFINITIONS.find((t) => t.type === templateType && (!explicitFormat || t.format === explicitFormat)) ||
      TEMPLATE_DEFINITIONS.find((t) => t.type === templateType);
    const templateIcon = explicitIcon || templateDef?.icon || getTemplateIcon(templateType, settings.iconPack) || meta?.icon;
    const templateColor = explicitColor || templateDef?.color || meta?.iconColor;
    const { getNoteTemplateContent } = await import("@/lib/templates");
    const templateContent = getNoteTemplateContent(
      templateType,
      settings.language,
      format,
      settings.dateFormat,
      settings.timeFormat,
      settings.iconPack
    );
    const dateStr = formatDateForFileName(new Date(), settings.dateFormat);
    const prefix = meta.filePrefix || (templateType === "daily" ? "Daily" : "Note");
    const fileName = `${prefix}-${dateStr}.${defaultExt}`;
    const initialTitle = `${prefix}-${dateStr}`;
    let initialContent = format === "markdown"
      ? replaceFirstH1InMarkdown(templateContent, initialTitle)
      : templateContent;

    if (format === "markdown" && templateIcon) {
      initialContent = updateFrontmatterIcon(initialContent, templateIcon, templateColor);
    }

    if (openedRootDirHandle || electronWorkspacePathRef.current || isCloudWorkspace) {
      const created = await createNoteInFolder(undefined, {
        fileName,
        contentFormat: format,
        initialContent,
        icon: templateIcon,
        iconColor: templateColor,
      });
      const targetId = created?.id;
      if (targetId && (templateIcon || templateColor)) {
        handleUpdateNote(targetId, {
          icon: templateIcon,
          iconColor: templateColor,
        });
      }
    } else {
      const note = createNote();
      updateNote(note.id, {
        fileName,
        contentFormat: format,
        content: initialContent,
        title: initialTitle,
        icon: templateIcon || undefined,
        iconColor: templateColor || undefined,
      });
      if (templateIcon || templateColor) {
        handleUpdateNote(note.id, {
          icon: templateIcon || undefined,
          iconColor: templateColor || undefined,
        });
      }
      openTab(note.id);
    }
  };

  const handleCreateBlankFromHome = async () => {
    await createNoteInFolder();
  };

  if (isWorkspaceLoading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-background text-foreground select-none relative overflow-hidden">
        {/* Top Window Controls Drag Region */}
        <div
          data-tabbar="true"
          className="absolute top-0 left-0 right-0 h-10 flex items-center justify-between px-3 z-30 border-b border-border/20 bg-sidebar-accent/50"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          <div className="flex items-center gap-2 pl-1 select-none">
            <div className="relative flex h-[19px] w-[19px] items-center justify-center shrink-0">
              <LunoLogoIcon className="h-[19px] w-[19px] shrink-0 text-primary transition-colors duration-200" />
            </div>
            <span className="font-krona text-[15px] font-normal tracking-tight text-foreground">Luno</span>
          </div>
          <WindowControls />
        </div>

        {/* Center Animated Loader */}
        <PageLoader
          title={t("sidebar.loadingWorkspaceTitle")}
          description={t("sidebar.loadingWorkspaceDesc")}
        />
      </div>
    );
  }

  const isCloudWorkspace =
    settings.storageMode === "gdrive" &&
    !openedRootDirHandle &&
    !electronWorkspacePathRef.current &&
    Boolean(openedFolderName);

  const paneSuspenseFallback = <PageLoader />;

  /**
   * Unified pane view switchboard shared across Split Left, Split Right, and Single Pane modes (LN-REUSE-01 / C-3).
   */
  const renderPaneViews = (pane: "left" | "right" | "main") => {
    const isRight = pane === "right";
    const tabId = isRight ? splitTabId : activeTabId;
    const tabNote = isRight ? splitTabNote : activeTabNote;
    const editorNote = isRight ? splitEditorNote : activeEditorNote;

    const isMatch = (key: string) => tabId === key || Boolean(tabId?.startsWith(`${key}:`));
    const isMounted = (key: string) =>
      isRight
        ? splitTabIds.some((id) => id === key || id.startsWith(`${key}:`))
        : openTabIds.some((id) => id === key || id.startsWith(`${key}:`));

    const handleToggleFavorite = (id: string) => {
      const found = notes.find((n) => n.id === id);
      if (found) {
        handleUpdateNote(id, { isFavorite: !found.isFavorite });
      }
    };

    const handleCloseSystemView = (fallbackId: string) => {
      if (isRight) {
        handleCloseSplitTab(tabId || fallbackId);
      } else {
        closeTab(tabId || fallbackId, notes.map((n) => n.id));
      }
    };

    const openTarget = (id: string) => (isRight ? setSplitTabId(id) : openTab(id));
    const isEditorVisible =
      (!isRight || Boolean(tabId)) &&
      (!isSystemOrWebTab(tabId || "") || isAttachmentPreviewTabId(tabId)) &&
      tabNote?.fileType !== "web-viewer";

    return (
      <>
        <div className={isMatch("home") ? "flex-1 min-h-0 flex flex-col luno-view-enter" : "hidden"}>
          {isMounted("home") && (
            <HomeView
              notes={notes}
              recentFiles={workspaceRecentFiles.items}
              onOpenNote={(id) => openTarget(id)}
              onCreateWithTemplate={handleCreateFromHomeTemplate}
              onCreateBlankNote={handleCreateBlankFromHome}
              onViewAllTemplates={() => openTarget("templates")}
              onToggleFavorite={handleToggleFavorite}
              onOpenSearch={() => {
                const homeSearchInput = document.querySelector<HTMLInputElement>(
                  'input[data-home-search="true"]'
                );
                if (homeSearchInput) {
                  homeSearchInput.focus();
                  homeSearchInput.select();
                  return;
                }
                setSidebarOpen(true);
                window.dispatchEvent(new CustomEvent("luno:focus-sidebar-search"));
              }}
              onViewAllNotes={() => {
                setSidebarOpen(true);
                window.dispatchEvent(new CustomEvent("luno:filter-notes", { detail: "all" }));
              }}
              onViewAllFavorites={() => openTarget("favorites")}
              sharedState={workspaceSharedState}
              rootFolderName={openedFolderName}
            />
          )}
        </div>
        <div className={isMatch("templates") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("templates") && (
            <Suspense fallback={paneSuspenseFallback}>
              <TemplatesView onCreateWithTemplate={handleCreateFromHomeTemplate} notes={notes} />
            </Suspense>
          )}
        </div>
        <div className={isMatch("relations") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("relations") && (
            <Suspense fallback={paneSuspenseFallback}>
              <RelationsView
                notes={notes}
                onSelectNote={isRight ? handleSelectNoteFromRelationsSplit : handleSelectNoteFromRelations}
                activeNoteId={isRight ? lastActiveSplitNoteId : lastActiveNoteId}
                isMobile={isMobile}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("favorites") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("favorites") && (
            <Suspense fallback={paneSuspenseFallback}>
              <FavoritesTabView
                notes={notes}
                onOpenNote={openTarget}
                onToggleFavorite={handleToggleFavorite}
                onCreateBlankNote={handleCreateBlankFromHome}
                sharedState={workspaceSharedState}
                rootFolderName={openedFolderName}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("tags") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("tags") && (
            <Suspense fallback={paneSuspenseFallback}>
              <TagsTabView
                notes={notes}
                onOpenNote={openTarget}
                onToggleFavorite={handleToggleFavorite}
                onRenameTagGlobally={handleRenameTagGlobally}
                onDeleteTagGlobally={handleDeleteTagGlobally}
                onCreateBlankNote={handleCreateBlankFromHome}
                sharedState={workspaceSharedState}
                rootFolderName={openedFolderName}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("trash") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("trash") && (
            <Suspense fallback={paneSuspenseFallback}>
              <TrashView
                trashedNotes={trashedNotes}
                onRestore={handleRestoreFromTrash}
                onDeletePermanently={handleDeletePermanently}
                onEmptyTrash={handleEmptyTrash}
                onOpenSettings={() => handleOpenSettings("files")}
                sharedState={workspaceSharedState}
                rootFolderName={openedFolderName}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("settings") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("settings") && (
            <Suspense fallback={paneSuspenseFallback}>
              <SettingsTabView
                initialCategory={settingsCategory}
                onCategoryChange={setSettingsCategory}
                onClose={() => handleCloseSystemView("settings")}
                notes={notes}
                onNotesUpdated={(updated, meta) => applySyncedDriveNotes(updated, undefined, meta)}
                openedFolderName={openedFolderName}
                folderPaths={openedFolderPaths}
                onFoldersUpdated={applySyncedDriveFolders}
                isCloudWorkspace={isCloudWorkspace}
                onCloseWorkspace={handleCloseWorkspace}
                onOpenWebTab={handleOpenWebTab}
                onOpenWhatsNew={handleOpenWhatsNew}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("help") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("help") && (
            <Suspense fallback={paneSuspenseFallback}>
              <HelpTabView
                initialCategory={helpCategory}
                onCategoryChange={setHelpCategory}
                onClose={() => handleCloseSystemView("help")}
                onOpenSettings={handleOpenSettings}
                onOpenWhatsNew={handleOpenWhatsNew}
                onOpenWebTab={handleOpenWebTab}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("whats-new") ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("whats-new") && (
            <Suspense fallback={paneSuspenseFallback}>
              <WhatsNewView
                onClose={() => handleCloseSystemView("whats-new")}
                onOpenSettings={handleOpenSettings}
                onOpenHelp={handleOpenHelp}
                onOpenWebTab={handleOpenWebTab}
              />
            </Suspense>
          )}
        </div>
        <div className={isMatch("luno-ai") ? "w-full flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden luno-view-enter" : "hidden"}>
          {isMounted("luno-ai") && (
            <Suspense fallback={paneSuspenseFallback}>
              <LunoAiView
                notes={notes}
                openedFolderName={openedFolderName}
                activeNote={
                  isRight
                    ? splitTabNote
                    : splitTabNote ??
                      (notes.find(
                        (n) =>
                          n.id ===
                          openTabIds.find((id) => id !== "luno-ai" && id !== "settings" && !id.startsWith("web:")),
                      ) ??
                        notes[0] ??
                        null)
                }
                onInsertToActiveNote={(text, imagePayload) => {
                  const targetNote = isRight
                    ? splitTabNote
                    : notes.find(
                        (n) =>
                          n.id ===
                          openTabIds.find((id) => id !== "luno-ai" && id !== "settings" && !id.startsWith("web:")),
                      ) ?? notes[0];
                  handleInsertAiTextToNote(targetNote, text, !isRight, imagePayload);
                }}
                onInsertToSelectedNote={(targetNoteId, text, imagePayload) => {
                  const targetNote = notes.find((n) => n.id === targetNoteId);
                  handleInsertAiTextToNote(targetNote, text, !isRight, imagePayload);
                }}
                onCreateNewNote={(fileName, content, folderPath) => {
                  const targetName = fileName?.trim() || `Luno_Note_${Date.now().toString().slice(-4)}.md`;
                  void createNoteInFolder(folderPath || "", {
                    fileName: targetName,
                    initialContent: content,
                  });
                  if (!isRight) {
                    toast({
                      title: t("lunoAi.createSuccessTitle"),
                      description: t("lunoAi.fileCreatedSuccess", { name: targetName }),
                    });
                  }
                }}
                onOpenSettings={(cat) => handleOpenSettings((cat as SettingsCategory) || "ai")}
                onOpenWebTab={handleOpenWebTab}
                onPreviewAttachmentInSplit={(payload) =>
                  handlePreviewAiAttachment(payload, isRight ? "right" : "main")
                }
                isVisible={isMatch("luno-ai")}
                onFocusAiView={() => {
                  if (isRight) {
                    setSplitTabId("luno-ai");
                  } else {
                    openTab("luno-ai");
                  }
                }}
              />
            </Suspense>
          )}
        </div>
        {isRight ? (
          splitTabIds
            .filter((id) => id.startsWith("web:") || (id === splitTabId && splitTabNote?.fileType === "web-viewer"))
            .map((webId) => (
              <div
                key={webId}
                className={splitTabId === webId ? "w-full flex-1 flex flex-col min-h-0 min-w-0 luno-view-enter" : "hidden"}
              >
                <Suspense fallback={paneSuspenseFallback}>
                  <WebViewerView
                    tabId={webId}
                    initialUrl={
                      webTabs[webId]?.url ||
                      (webId.startsWith("web:http") ? webId.replace(/^web:/, "") : "https://www.google.com")
                    }
                    title={webTabs[webId]?.title}
                    displayUrl={webTabs[webId]?.displayUrl}
                    filePath={webTabs[webId]?.filePath}
                    onUrlChange={(newUrl) => handleWebTabUrlChange(webId, newUrl)}
                    onTitleChange={(newTitle) => handleWebTabTitleChange(webId, newTitle)}
                    onFaviconChange={(icon) => handleWebTabFaviconChange(webId, icon)}
                    onInsertToActiveNote={handleInsertLinkToActiveNote}
                    activeNotes={openNoteTabs}
                    onClose={() => handleCloseSplitTab(webId)}
                    onSplit={() => handleSplitRightTab(webId)}
                    isSplit={true}
                  />
                </Suspense>
              </div>
            ))
        ) : (
          openTabIds
            .filter((id) => id.startsWith("web:") || (id === activeTabId && activeTabNote?.fileType === "web-viewer"))
            .map((webId) => (
              <div
                key={webId}
                className={activeTabId === webId ? "w-full flex-1 flex flex-col min-h-0 min-w-0 luno-view-enter" : "hidden"}
              >
                <Suspense fallback={paneSuspenseFallback}>
                  <WebViewerView
                    tabId={webId}
                    initialUrl={
                      webTabs[webId]?.url ||
                      (webId.startsWith("web:http") ? webId.replace(/^web:/, "") : "https://www.google.com")
                    }
                    title={webTabs[webId]?.title}
                    displayUrl={webTabs[webId]?.displayUrl}
                    filePath={webTabs[webId]?.filePath}
                    onUrlChange={(newUrl) => handleWebTabUrlChange(webId, newUrl)}
                    onTitleChange={(newTitle) => handleWebTabTitleChange(webId, newTitle)}
                    onFaviconChange={(icon) => handleWebTabFaviconChange(webId, icon)}
                    onInsertToActiveNote={handleInsertLinkToActiveNote}
                    activeNotes={openNoteTabs}
                    onClose={() => handleCloseTab(webId)}
                    onSplit={() => handleSplitTab(webId)}
                    isSplit={splitTabId === webId}
                  />
                </Suspense>
              </div>
            ))
        )}
        <div
          className={
            (isSystemOrWebTab(tabId || "") && !isAttachmentPreviewTabId(tabId)) || tabNote?.fileType === "web-viewer"
              ? "hidden"
              : "flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden luno-view-enter"
          }
        >
          {(editorNote !== null || isEditorVisible) && (
            <Suspense fallback={paneSuspenseFallback}>
              <Editor
                key={`editor-pane-${pane}`}
                note={editorNote}
                notes={notes}
                onUpdate={handleUpdateNote}
                onDelete={handleDeleteNote}
                onDeleteFile={deleteFileInFolder}
                onCreate={handleCreateNote}
                onCreateFolder={createFolderInFolder}
                onOpenFolder={handleOpenFolder}
                onRenameFile={renameFileInFolder}
                onDuplicateFile={duplicateFileInFolder}
                openedFolderName={openedFolderName}
                onOpenSidebar={() => setSidebarOpen(true)}
                isSidebarOpen={sidebarOpen}
                editorFontSize={settings.editorFontSize}
                isMobile={isMobile}
                rootDirHandle={openedRootDirHandle}
                onCloseSplit={isRight ? () => setSplitTabId(null) : undefined}
                settingsOpen={settingsOpen}
                onSettingsOpenChange={(open) => {
                  if (open) openTab("settings");
                  else closeTab("settings", notes.map((n) => n.id));
                }}
                rightPanelOpen={isRight ? undefined : rightPanelOpen}
                onCloseRightPanel={isRight ? undefined : () => setRightPanelOpen(false)}
                onSelectNote={openTarget}
                onOpenNoteSplit={(targetId) => setSplitTabId(targetId)}
                onOpenWebTab={handleOpenWebTab}
                onOpenSettings={handleOpenSettings}
                onUnlockNote={handleUnlockNote}
                onRelockNote={handleRelockNote}
                onGetActivePin={handleGetActivePin}
                paneId={pane}
                isVisible={isEditorVisible}
              />
            </Suspense>
          )}
        </div>
      </>
    );
  };

  const lunoAiBridgeHandlers: LunoAiBridgeHandlers = {
    getNotes: () => notesRef.current,
    getActiveNote: () => {
      const currentNotes = notesRef.current;
      if (splitTabId && !isSystemOrWebTab(splitTabId)) {
        const splitMatch = currentNotes.find((n) => n.id === splitTabId);
        if (splitMatch) return splitMatch;
      }
      if (activeTabId && !isSystemOrWebTab(activeTabId)) {
        const activeMatch = currentNotes.find((n) => n.id === activeTabId);
        if (activeMatch) return activeMatch;
      }
      const firstOpenNoteId = openTabIds.find((id) => !isSystemOrWebTab(id));
      return firstOpenNoteId ? currentNotes.find((n) => n.id === firstOpenNoteId) ?? null : null;
    },
    getOpenedFolderName: () => openedFolderName,
    getOpenTabIds: () => openTabIds,
    getSplitTabId: () => splitTabId,
    getSidebarOpen: () => sidebarOpen,
    getTrashCount: () => trashedNotes.length,
    getIsGoogleDriveConnected: () => isGoogleDriveConnected(),
    openTab: (tabId) => openTab(tabId),
    setSplitTabId: (tabId) => setSplitTabId(tabId),
    openSettings: (category) => handleOpenSettings(category || "general"),
    openWebTab: (url, options) => handleOpenWebTab(url, undefined, undefined, undefined, options),
    setSidebarOpen: (open) => setSidebarOpen(open),
    createNote: async (fileName, content, folderPath) => {
      await createNoteInFolder(folderPath || "", {
        fileName,
        initialContent: content,
      });
    },
    createFolder: async (parentFolderPath, folderName) => {
      await createFolderInFolder(parentFolderPath || "", folderName);
    },
    appendToNote: (note, content) => {
      handleInsertAiTextToNote(note, content, true);
    },
    updateNoteContent: (note, newContent) => {
      if (!note || note.isLocked) return;
      // Save a pre-edit Version History snapshot before applying Luno AI patch
      saveVersionSnapshot(note, "manual", "Before Luno AI edit");
      noteEditorStateMap.delete(note.id);
      updateNote(note.id, { content: newContent });
      void persistModifiedNotesToDisk([{ ...note, content: newContent, updatedAt: Date.now() }]);
      window.dispatchEvent(
        new CustomEvent("luno:replace-note-content", {
          detail: { noteId: note.id, content: newContent },
        })
      );
    },
    renameNote: async (note, newName) => {
      await renameFileInFolder(note, newName);
    },
    updateNoteMetadata: async (noteId, patch) => {
      await handleUpdateNote(noteId, patch);
    },
    moveNoteToTrash: (noteId) => handleDeleteNote(noteId),
  };

  return (
    <LunoAiBridgeHandlersProvider handlers={lunoAiBridgeHandlers}>
    <div className="flex h-full w-full max-h-full max-w-full overflow-hidden bg-background">
      {/* Overlay for mobile sidebar */}
      {isMobile && sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-foreground/10 backdrop-blur-[1px] md:hidden animate-in fade-in duration-200" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar responsive */}
      <div className={isMobile ? (sidebarOpen ? "block" : "hidden") : "block"}>
        <Sidebar
          sidebarOpen={sidebarOpen}
          onOpenSidebar={handleOpenSidebar}
          notes={notes}
          folderPaths={openedFolderPaths}
          activeNoteId={activeTabId}
          openedFolderName={openedFolderName}
          pendingReconnectFolder={Boolean(pendingReconnectDirHandle)}
          onReconnectFolder={handleReconnectFolder}
          onSelect={openTab}
          onUpdateNote={handleUpdateNote}
          onCreate={handleCreateNoteFromSidebar}
          onCreateFolder={createFolderInFolder}
          onDeleteFile={deleteFileInFolder}
          onDeleteFolder={deleteFolderInFolder}
          onCopyFile={copyFile}
          onCopyFiles={copyFiles}
          onCopyFolder={copyFolder}
          onPasteToFolder={pasteIntoFolder}
          onDuplicateFile={duplicateFileInFolder}
          onDuplicateFiles={duplicateFilesInFolder}
          onDuplicateFolder={duplicateFolderInFolder}
          onRenameFile={renameFileInFolder}
          onRenameFolder={renameFolderInFolder}
          onMoveFile={moveFileToFolder}
          onMoveFiles={moveFilesToFolder}
          onMoveFolder={moveFolderToFolder}
          onDeleteFiles={deleteFilesInFolder}
          canPaste={Boolean(clipboardItem)}
          onOpenFolder={handleOpenFolder}
          onCloseWorkspace={handleCloseWorkspace}
          sidebarWidth={settings.sidebarWidth}
          isMobile={isMobile}
          onClose={handleCloseSidebar}
          confirmBeforeDelete={settings.confirmBeforeDelete}
          onRenameTagGlobally={handleRenameTagGlobally}
          onDeleteTagGlobally={handleDeleteTagGlobally}
          onToggleFavorite={handleToggleFavoriteSidebar}
          onOpenPinModal={handleOpenPinModal}
          onOpenSettings={handleOpenSettings}
          onOpenHelp={handleOpenHelp}
          isCloudWorkspace={isCloudWorkspace}
          isLoadingWorkspace={isWorkspaceLoading || (settings.storageMode === "gdrive" && syncStatus === "syncing")}
          onOpenWebTab={handleOpenWebTab}
          onPreviewAiAttachment={(payload) => handlePreviewAiAttachment(payload, "sidebar")}
          trashCount={trashedNotes.length}
          onRestoreTrash={handleRestoreFromTrash}
          onDeleteTrashPermanently={handleDeletePermanently}
          onEmptyTrash={handleEmptyTrash}
          trashedNotes={trashedNotes}
          sharedState={workspaceSharedState}
          onShareFolder={handleShareFolderFromSidebar}
          onShareFile={handleShareFileFromSidebar}
          sharingFolderPath={sharingFolderPath}
          sharingNoteId={sharingNoteId}
        />
      </div>

      {/* Editor area responsive (unified container so Main Pane never unmounts when toggling Split View) */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col h-full overflow-hidden">
        {(() => {
          const isSplitOpen = splitTabIds.length > 0 && Boolean(splitTabId);
          return (
            <div className="flex flex-1 min-h-0 min-w-0 flex-row w-full h-full overflow-hidden">
              {/* Primary / Left Pane Group: stays mounted across Single <-> Split View transitions */}
              <div
                className={
                  isSplitOpen
                    ? "min-w-0 border-r border-border flex flex-col h-full overflow-hidden"
                    : "flex-1 min-h-0 min-w-0 flex flex-col h-full overflow-hidden"
                }
                style={
                  isSplitOpen
                    ? { width: splitLeftWidth ? splitLeftWidth : "50%", minWidth: 120 }
                    : undefined
                }
              >
                <TabBar
                  paneId="main"
                  tabs={openTabNotes}
                  activeTabId={activeTabId}
                  onSelectTab={setActiveTabId}
                  onCloseTab={handleCloseTab}
                  onCloseOtherTabs={handleCloseOtherTabs}
                  onCloseAllTabs={handleCloseAllTabs}
                  onCloseTabsToRight={handleCloseTabsToRight}
                  onDuplicateTab={handleDuplicateTab}
                  onReloadTab={handleReloadTab}
                  onSplitTab={handleSplitTab}
                  onNewTab={handleNewTab}
                  onReorderTabs={reorderTabs}
                  onMoveTabFromPane={handleMoveTabToMain}
                  showWindowControls={isSplitOpen ? false : undefined}
                />
                {activeTabNote && (!isSystemOrWebTab(activeTabNote.id) || isAttachmentPreviewTabId(activeTabNote.id)) && activeTabNote.fileType !== "web-viewer" && (
                  <Breadcrumb
                    note={activeTabNote}
                    rootFolderName={openedFolderName}
                    notes={notes}
                    onSelectNote={(id) => openTab(id)}
                    onOpenRightPanel={() => setRightPanelOpen((prev) => !prev)}
                    isCloudWorkspace={isCloudWorkspace}
                    sharedState={workspaceSharedState}
                  />
                )}
                <div
                  data-agent-scope="main"
                  className="relative flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden"
                >
                  {!openedFolderName && !isSystemOrWebTab(activeTabId || "") ? (
                    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto luno-view-enter">
                      <Suspense fallback={paneSuspenseFallback}>
                        <WorkspaceLauncher
                          onOpenFolder={handleOpenFolder}
                          onCreateWorkspace={handleCreateWorkspace}
                          onConnectGoogleDrive={handleConnectGoogleDriveDirect}
                          onOpenCloudWorkspace={handleOpenCloudWorkspace}
                          onCreateCloudWorkspace={handleCreateCloudWorkspace}
                          isCreating={isCreatingWorkspace}
                          onOpenWebTab={handleOpenWebTab}
                        />
                      </Suspense>
                    </div>
                  ) : (
                    <>
                      {renderPaneViews("main")}
                    </>
                  )}
                  {isSplitOpen && activeTabDragState?.sourcePane === "right" && (
                    <div
                      data-pane-tab-dropzone="main"
                      onDragOver={(e) => {
                        if (!hasTabDragData(e.dataTransfer)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setHoveredDropPane("main");
                      }}
                      onDragLeave={(e) => {
                        const nextTarget = e.relatedTarget as Node | null;
                        if (nextTarget && e.currentTarget.contains(nextTarget)) return;
                        setHoveredDropPane((prev) => (prev === "main" ? null : prev));
                      }}
                      onDrop={(e) => {
                        if (!hasTabDragData(e.dataTransfer)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const payload = readTabDragPayload(e.dataTransfer);
                        setHoveredDropPane(null);
                        clearActiveTabDrag();
                        if (payload && payload.sourcePane !== "main") {
                          handleMoveTabBetweenPanes(payload.tabId, payload.sourcePane, "main");
                        }
                      }}
                      className={`absolute inset-0 z-30 flex items-center justify-center p-3 transition-colors ${
                        hoveredDropPane === "main"
                          ? "bg-primary/[0.08]"
                          : "bg-transparent"
                      }`}
                    >
                      {hoveredDropPane === "main" && (
                        <div className="pointer-events-none flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 luno-section-enter">
                          <span className="rounded-xl border border-primary/40 bg-card/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-md backdrop-blur-md luno-bar-enter">
                            {t("editor.moveTabHere")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  <AgentCursorOverlay scope="main" />
                </div>
              </div>

              {isSplitOpen && (
                <>
                  <SplitResizer
                    onResize={(delta) => {
                      setSplitLeftWidth((prev) => {
                        const container = document.querySelector(".flex.flex-1.min-h-0.flex-row.w-full");
                        const total = container instanceof HTMLElement ? container.offsetWidth : 0;
                        const base = prev ?? (total ? total / 2 : 400);
                        let next = base + delta;
                        if (next < 120) next = 120;
                        if (total && next > total - 120) next = total - 120;
                        return next;
                      });
                    }}
                  />

                  {/* Right Pane Group: TabBar + Breadcrumb + Editor */}
                  <div className="min-w-0 flex-1 flex flex-col h-full overflow-hidden">
                    <TabBar
                      paneId="right"
                      tabs={splitTabNotes.length > 0 ? splitTabNotes : (splitTabNote ? [splitTabNote] : [])}
                      activeTabId={splitTabId}
                      onSelectTab={handleSelectSplitTab}
                      onCloseTab={handleCloseSplitTab}
                      onCloseOtherTabs={handleCloseOtherSplitTabs}
                      onCloseAllTabs={handleCloseAllSplitTabs}
                      onCloseTabsToRight={handleCloseSplitTabsToRight}
                      onDuplicateTab={handleDuplicateTab}
                      onReloadTab={handleReloadTab}
                      onSplitTab={handleSplitRightTab}
                      onNewTab={handleNewRightTab}
                      onReorderTabs={handleReorderSplitTabs}
                      onMoveTabFromPane={handleMoveTabToRight}
                      onCloseSplit={handleCloseSplitPane}
                    />
                    {splitTabNote && (!isSystemOrWebTab(splitTabNote.id) || isAttachmentPreviewTabId(splitTabNote.id)) && splitTabNote.fileType !== "web-viewer" && (
                      <Breadcrumb
                        note={splitTabNote}
                        rootFolderName={openedFolderName}
                        notes={notes}
                        onSelectNote={(id) => setSplitTabId(id)}
                        onOpenRightPanel={() => setRightPanelOpen((prev) => !prev)}
                        paneId="right"
                        isCloudWorkspace={isCloudWorkspace}
                        sharedState={workspaceSharedState}
                      />
                    )}
                    <div
                      data-agent-scope="split"
                      className="relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
                    >
                      {renderPaneViews("right")}
                      {activeTabDragState?.sourcePane === "main" && (
                        <div
                          data-pane-tab-dropzone="right"
                          onDragOver={(e) => {
                            if (!hasTabDragData(e.dataTransfer)) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setHoveredDropPane("right");
                          }}
                          onDragLeave={(e) => {
                            const nextTarget = e.relatedTarget as Node | null;
                            if (nextTarget && e.currentTarget.contains(nextTarget)) return;
                            setHoveredDropPane((prev) => (prev === "right" ? null : prev));
                          }}
                          onDrop={(e) => {
                            if (!hasTabDragData(e.dataTransfer)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const payload = readTabDragPayload(e.dataTransfer);
                            setHoveredDropPane(null);
                            clearActiveTabDrag();
                            if (payload && payload.sourcePane !== "right") {
                              handleMoveTabBetweenPanes(payload.tabId, payload.sourcePane, "right");
                            }
                          }}
                          className={`absolute inset-0 z-30 flex items-center justify-center p-3 transition-colors ${
                            hoveredDropPane === "right"
                              ? "bg-primary/[0.08]"
                              : "bg-transparent"
                          }`}
                        >
                          {hoveredDropPane === "right" && (
                            <div className="pointer-events-none flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 luno-section-enter">
                              <span className="rounded-xl border border-primary/40 bg-card/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-md backdrop-blur-md luno-bar-enter">
                                {t("editor.moveTabHere")}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                      <AgentCursorOverlay scope="split" />
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </div>

      {/* 6-Digit PIN Set / Remove / Change Modal */}
      {pinModalOpen && (
        <Suspense fallback={null}>
          <PinLockModal
            open={pinModalOpen}
            onOpenChange={setPinModalOpen}
            note={pinModalTargetNote}
            mode={pinModalMode}
            onConfirmSetPin={handleConfirmSetPin}
            onConfirmRemovePin={handleConfirmRemovePin}
            onConfirmChangePin={handleConfirmChangePin}
          />
        </Suspense>
      )}

      {/* Unsaved PDF Changes Confirmation Modal */}
      <AlertDialog
        open={Boolean(pendingPdfCloseRequest)}
        onOpenChange={(open) => {
          if (!open && !isSavingPendingPdfClose) {
            setPendingPdfCloseRequest(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("workspace.saveChangesBeforeClosing")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {(() => {
                const pdfName = getNoteDisplayName(
                  pendingPdfTargetNote,
                  settings.showFileExtensions === true,
                  "PDF"
                );
                return t("workspace.hasUnsavedChangesDoYou", { pdfName });
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isSavingPendingPdfClose}
              onClick={() => setPendingPdfCloseRequest(null)}
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingPendingPdfClose}
              onClick={(e) => {
                e.preventDefault();
                void handleDiscardPendingPdfAndClose();
              }}
            >
              {t("workspace.donTSave")}
            </Button>
            <AlertDialogAction
              disabled={isSavingPendingPdfClose}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmPendingPdfSaveAndClose();
              }}
            >
              {isSavingPendingPdfClose ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t("settings.syncStatusSaving")}
                </span>
              ) : (
                t("common.save")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Global In-App Video Picture-in-Picture Player (Floats across all tabs/workspaces) */}
      <GlobalVideoPip onNavigateToNote={(noteId) => openTab(noteId)} />

      {/* Global Floating Utility Windows (Single instance across Split View & Tabs) */}
      <FloatingWidgetsHost rootDirHandle={openedRootDirHandle} />

      {/* Sidebar Folder / File Share Dialogs */}
      {(sidebarShareSyncDialogOpen || sidebarShareSuccessDialogOpen) && (
        <Suspense fallback={null}>
          <DriveShareDialog
            targetKind={sidebarShareTarget?.kind ?? "folder"}
            targetName={sidebarShareTarget?.displayName}
            syncDialogOpen={sidebarShareSyncDialogOpen}
            onSyncDialogOpenChange={setSidebarShareSyncDialogOpen}
            successDialogOpen={sidebarShareSuccessDialogOpen}
            onSuccessDialogOpenChange={setSidebarShareSuccessDialogOpen}
            shareLink={sidebarShareLink}
            copiedShareLink={copiedSidebarShareLink}
            isSharingLoading={isSidebarSharingLoading}
            isRevokingShare={isSidebarRevokingShare}
            onConfirmSyncAndShare={handleConfirmSidebarSyncAndShare}
            onCopyShareLink={() =>
              handleCopySidebarShareLink(sidebarShareLink, { showToast: true, notifyFailure: true })
            }
            onRevokeShare={handleRevokeSidebarShare}
            onOpenDriveLink={() => {
              if (sidebarShareLink) {
                handleOpenWebTab(sidebarShareLink, "Google Drive");
              }
            }}
          />
        </Suspense>
      )}
    </div>
    </LunoAiBridgeHandlersProvider>
  );
}
