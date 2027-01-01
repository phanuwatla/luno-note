import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  FONT_OPTIONS,
  TOOLBAR_PRESETS,
  VALID_APPEARANCE_STYLE_TONES,
  type AppSettings,
  type AppearanceStyle,
  type AppearanceStyleTone,
  type AppTheme,
  type ColorScheme,
} from "@/hooks/useAppSettings";
import { ICON_PACK_OPTIONS } from "@/lib/iconPacks";
import { NOTE_TEMPLATE_METADATA } from "@/lib/templateMetadata";
import { supportsVisualThemeTone } from "@/lib/visualThemeToneRules";
import { SYSTEM_TAB_IDS } from "@/lib/systemTabs";
import type { Note } from "@/hooks/useNotes";
import { formatDate, formatTime } from "@/lib/dateTimeFormatter";
import { isEncryptedNote } from "@/lib/noteCrypto";
import { getEffectiveShortcut, SHORTCUT_DEFINITIONS } from "@/lib/shortcuts";
import { isAiEligibleWorkspaceNote } from "@/lib/workspaceVisibility";
import { countWords } from "@/lib/wordCount";

/**
 * Strictly determines whether a note must be treated as PIN-locked / opaque by Luno AI.
 * Even when a locked note is temporarily decrypted in the active session (`isDecrypted === true`),
 * ambient Luno AI context and automated tools MUST NEVER read its content, snippets, or tags.
 */
export function isNoteStrictlyLockedForAi(note: Pick<Note, "isLocked" | "content"> | null | undefined): boolean {
  if (!note) return false;
  if (note.isLocked) return true;
  if (typeof note.content === "string" && note.content && isEncryptedNote(note.content)) {
    return true;
  }
  return false;
}

/**
 * Sanitizes any user-controlled string placed into AI context so it cannot
 * break out of prompt delimiters or inject control characters.
 */
export function sanitizeAiContextText(value: unknown, maxLength: number = 120): string {
  if (typeof value !== "string") return "";
  return Array.from(value, (ch) => {
    const code = ch.charCodeAt(0);
    return code <= 31 || code === 127 ? " " : ch;
  })
    .join("")
    .replace(
      /<\/?(?:luno_live_state|luno_active_document|luno_project_context|untrusted_attached_file|luno_actions|system|assistant|user)[^>]*>/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Extracts only a safe workspace basename (never full OS path such as `C:\Users\...`).
 */
export function sanitizeWorkspaceBasename(rawName: string | null | undefined): string {
  if (!rawName || typeof rawName !== "string") return "";
  const normalized = rawName.replace(/\\/g, "/").replace(/\/+$/g, "").trim();
  if (!normalized) return "";
  const parts = normalized.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  if (/^[a-zA-Z]:$/.test(last)) return "";
  return sanitizeAiContextText(last, 80);
}

/**
 * Sanitizes a relative folder path inside the workspace. Rejects OS drive roots and `..` traversal.
 */
export function sanitizeRelativeFolderPath(rawPath: string | null | undefined): string {
  if (!rawPath || typeof rawPath !== "string") return "";
  const normalized = rawPath.replace(/\\/g, "/").trim();
  if (!normalized || /^[a-zA-Z]:/.test(normalized) || normalized.startsWith("/")) {
    return "";
  }
  const safeSegments = normalized
    .split("/")
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s !== "." && s !== "..");
  return sanitizeAiContextText(safeSegments.join("/"), 140);
}

export interface SafeActiveNoteSummary {
  id: string;
  title: string;
  fileName: string;
  folderPath: string;
  format: string;
  isFavorite: boolean;
  isLocked: boolean;
  wordCount?: number;
  tags: string[];
}

export interface SafeWorkspaceNoteMeta {
  id: string;
  title: string;
  fileName: string;
  folderPath: string;
  format: string;
  isFavorite: boolean;
  isLocked: boolean;
  tags: string[];
}

export interface LunoAiLiveContextSnapshot {
  capturedAt: {
    date: string;
    time: string;
    dayOfWeek: string;
    timeZone: string;
  };
  user: {
    displayName: string;
    language: "th" | "en";
    dateFormat: string;
    timeFormat: string;
    startWeekOn: string;
  };
  appearance: {
    colorScheme: ColorScheme;
    resolvedColorScheme: "light" | "dark";
    appearanceStyle: AppearanceStyle;
    appearanceStyleTone: AppearanceStyleTone;
    supportsAppearanceStyleTone: boolean;
    theme: AppTheme;
    customAccentColor?: string;
    customInterfaceTextColor?: string;
    customEditorTextColor?: string;
    fontFamily: string;
    editorFontFamily: string;
    editorFontSize: number;
    interfaceScale: number;
    iconPack: string;
    appLayout: "default" | "compact";
    editorWidth: "compact" | "standard" | "full";
    lineHeight: "1.4" | "1.6" | "1.8";
    sidebarDensity: "compact" | "comfortable";
    sidebarWidth: number;
    showGuideLines: boolean;
    tagColorStyle: "multicolor" | "accent";
    accentHeadings: boolean;
    enableAnimations: boolean;
    editorBackgroundEnabled: boolean;
    editorBackgroundOpacity: number;
    editorBackgroundBlur: number;
    editorBackgroundFit: "cover" | "contain" | "tile";
    editorBackgroundPosition: "center" | "top" | "bottom";
    customFontNames: string[];
  };
  editor: {
    showToolbar: boolean;
    showWordCount: boolean;
    autoPairBrackets: boolean;
    showCodeLineNumbers: boolean;
    showCodeIndentGuides: boolean;
    highlightInlineCode: boolean;
    plainTextLineNumbers: boolean;
    plainTextMonospace: boolean;
    spellCheck: boolean;
    wrongLanguageSuggestion: boolean;
    globalFixLanguage: boolean;
    fixLanguageSwitchKeyboard: boolean;
    smartTypography: boolean;
    enableSlashCommand: boolean;
    toggleHeading: boolean;
    readingModeLivePreview: boolean;
  };
  filesAndWorkflow: {
    autoSave: boolean;
    reopenTabs: boolean;
    onStartup: string;
    defaultExtension: "md" | "txt" | "html" | "canvas";
    newFilePattern: "untitled" | "date" | "daily";
    defaultTemplateMd: string;
    defaultTemplateTxt: string;
    defaultTemplateHtml: string;
    defaultTemplateCanvas: string;
    autoFolderIcons: boolean;
    showFileIcons: boolean;
    showFileExtensions: boolean;
    showFileTypeBadges: boolean;
    confirmBeforeDelete: boolean;
    confirmBeforeExit: boolean;
    trashRetentionDays: number;
    autoEmptyTrash: boolean;
  };
  aiAndSync: {
    aiProvider: "gemini" | "ollama";
    aiModel: string;
    ollamaModel: string;
    autoFallbackToOllama: boolean;
    autoFallbackImageToPollinations: boolean;
    isGeminiConfigured: boolean;
    isPollinationsKeyConfigured: boolean;
    storageMode: "local" | "gdrive";
    isGoogleDriveConnected: boolean;
    appActionsEnabled: boolean;
    confirmAllActions: boolean;
    agentWorkspacePolicy: "split-only" | "follow-active" | "minimal";
    agentCursorEnabled: boolean;
    userMemories: string[];
  };
  customShortcuts: Array<{ id: string; binding: string }>;
  workspace: {
    name: string;
    sidebarOpen?: boolean;
    splitViewActive: boolean;
    openTabs: string[];
    activeNote: SafeActiveNoteSummary | null;
    stats: {
      totalNotes: number;
      textNotesCount: number;
      mediaAndOtherCount: number;
      unlockedNotesCount: number;
      lockedNotesCount: number;
      favoriteCount: number;
      folderCount: number;
      trashCount: number;
    };
    folders: string[];
    topTags: Array<{ tag: string; count: number }>;
    recentNotes: SafeWorkspaceNoteMeta[];
  };
}

export interface BuildLunoAiLiveContextInput {
  settings: AppSettings;
  notes?: Note[];
  activeNote?: Note | null;
  openedFolderName?: string | null;
  openTabIds?: string[];
  splitTabId?: string | null;
  sidebarOpen?: boolean;
  trashCount?: number;
  isGoogleDriveConnected?: boolean;
  customFontNames?: string[];
  now?: Date;
}

function resolveCurrentColorScheme(colorScheme: ColorScheme): "light" | "dark" {
  if (colorScheme === "dark") return "dark";
  if (colorScheme === "light") return "light";
  if (typeof document !== "undefined" && document.documentElement?.classList?.contains("dark")) {
    return "dark";
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
    } catch {
      /* ignore */
    }
  }
  return "light";
}

function resolveNoteFormatLabel(note: Note): string {
  if (note.contentFormat) return note.contentFormat;
  if (note.fileType) return note.fileType;
  const name = (note.fileName || "").toLowerCase();
  if (name.endsWith(".canvas")) return "canvas";
  if (name.endsWith(".html") || name.endsWith(".htm")) return "html";
  if (name.endsWith(".css")) return "css";
  if (name.endsWith(".js") || name.endsWith(".mjs") || name.endsWith(".cjs")) return "javascript";
  if (name.endsWith(".txt")) return "plain";
  if (name.endsWith(".pdf")) return "pdf";
  return "markdown";
}

function isMediaOrBinaryNote(note: Note): boolean {
  return (
    note.fileType === "image" ||
    note.fileType === "video" ||
    note.fileType === "audio" ||
    note.fileType === "binary"
  );
}

function isRealWorkspaceNote(note: Note): boolean {
  return isAiEligibleWorkspaceNote(note);
}

/**
 * Builds a strictly allowlisted, real-time snapshot of safe app settings and
 * workspace metadata for Luno AI. Guaranteed to exclude API keys, OAuth tokens,
 * local server URLs, OS filesystem paths, and all PIN-locked note contents/tags.
 */
export function buildLunoAiLiveContext(input: BuildLunoAiLiveContextInput): LunoAiLiveContextSnapshot {
  const { settings } = input;
  const now = input.now ?? new Date();
  const timeZone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const allWorkspaceNotes = (input.notes || []).filter(isRealWorkspaceNote);
  let lockedNotesCount = 0;
  let favoriteCount = 0;
  let textNotesCount = 0;
  const folderSet = new Set<string>();
  const tagCounts = new Map<string, number>();

  for (const note of allWorkspaceNotes) {
    const locked = isNoteStrictlyLockedForAi(note);
    if (locked) lockedNotesCount += 1;
    if (note.isFavorite) favoriteCount += 1;
    if (!isMediaOrBinaryNote(note)) textNotesCount += 1;

    const relFolder = sanitizeRelativeFolderPath(note.folderPath);
    if (relFolder) folderSet.add(relFolder);

    if (!locked && Array.isArray(note.tags)) {
      for (const rawTag of note.tags) {
        const cleanTag = sanitizeAiContextText(rawTag, 40);
        if (cleanTag) {
          tagCounts.set(cleanTag, (tagCounts.get(cleanTag) || 0) + 1);
        }
      }
    }
  }

  const folders = Array.from(folderSet).sort((a, b) => a.localeCompare(b)).slice(0, 30);
  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 25)
    .map(([tag, count]) => ({ tag, count }));

  const recentNotes: SafeWorkspaceNoteMeta[] = [...allWorkspaceNotes]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 25)
    .map((note) => {
      const locked = isNoteStrictlyLockedForAi(note);
      return {
        id: note.id,
        title: sanitizeAiContextText(note.title || note.fileName || "Untitled", 80),
        fileName: sanitizeAiContextText(note.fileName || note.title || "Untitled", 80),
        folderPath: sanitizeRelativeFolderPath(note.folderPath),
        format: resolveNoteFormatLabel(note),
        isFavorite: Boolean(note.isFavorite),
        isLocked: locked,
        tags: locked
          ? []
          : (note.tags || []).map((t) => sanitizeAiContextText(t, 40)).filter(Boolean).slice(0, 10),
      };
    });

  let safeActiveNote: SafeActiveNoteSummary | null = null;
  if (input.activeNote && isRealWorkspaceNote(input.activeNote)) {
    const locked = isNoteStrictlyLockedForAi(input.activeNote);
    safeActiveNote = {
      id: input.activeNote.id,
      title: sanitizeAiContextText(input.activeNote.title || input.activeNote.fileName || "Untitled", 80),
      fileName: sanitizeAiContextText(input.activeNote.fileName || input.activeNote.title || "Untitled", 80),
      folderPath: sanitizeRelativeFolderPath(input.activeNote.folderPath),
      format: resolveNoteFormatLabel(input.activeNote),
      isFavorite: Boolean(input.activeNote.isFavorite),
      isLocked: locked,
      ...(locked
        ? {}
        : {
            wordCount:
              typeof input.activeNote.content === "string" && input.activeNote.content
                ? countWords(input.activeNote.content)
                : 0,
          }),
      tags: locked
        ? []
        : (input.activeNote.tags || [])
            .map((t) => sanitizeAiContextText(t, 40))
            .filter(Boolean)
            .slice(0, 12),
    };
  }

  const rawNotesById = new Map((input.notes || []).map((n) => [n.id, n]));
  const notesById = new Map(allWorkspaceNotes.map((n) => [n.id, n]));
  const openTabs = (input.openTabIds || [])
    .slice(0, 20)
    .map((tabId) => {
      if (tabId.startsWith("web:")) return "web-viewer";
      if (tabId.startsWith("img:")) return "";
      const matched = notesById.get(tabId);
      if (matched) {
        const label = sanitizeAiContextText(matched.fileName || matched.title || tabId, 60);
        return isNoteStrictlyLockedForAi(matched) ? `${label} [PIN-locked]` : label;
      }
      if (rawNotesById.has(tabId)) return "";
      return sanitizeAiContextText(tabId, 40);
    })
    .filter(Boolean);

  const customShortcuts: Array<{ id: string; binding: string }> = [];
  if (settings.customShortcuts && typeof settings.customShortcuts === "object") {
    for (const def of SHORTCUT_DEFINITIONS) {
      const override = settings.customShortcuts[def.id];
      if (override && override !== def.defaultBinding) {
        customShortcuts.push({
          id: def.id,
          binding: sanitizeAiContextText(getEffectiveShortcut(def.id, settings.customShortcuts), 30),
        });
      }
    }
  }

  const customFontNames = Array.from(
    new Set(
      (input.customFontNames || [])
        .map((n) => sanitizeAiContextText(n, 50))
        .filter(Boolean)
    )
  ).slice(0, 20);

  return {
    capturedAt: {
      date: formatDate(now, settings.dateFormat),
      time: formatTime(now, settings.timeFormat),
      dayOfWeek: dayNames[now.getDay()] || "",
      timeZone: sanitizeAiContextText(timeZone, 50),
    },
    user: {
      displayName: sanitizeAiContextText(settings.userName, 80),
      language: settings.language === "en" ? "en" : "th",
      dateFormat: settings.dateFormat,
      timeFormat: settings.timeFormat,
      startWeekOn: settings.startWeekOn,
    },
    appearance: {
      colorScheme: settings.colorScheme,
      resolvedColorScheme: resolveCurrentColorScheme(settings.colorScheme),
      appearanceStyle: settings.appearanceStyle,
      appearanceStyleTone: settings.appearanceStyleTone || "default",
      supportsAppearanceStyleTone: supportsVisualThemeTone(settings.appearanceStyle),
      theme: settings.theme,
      ...(settings.theme === "custom" && settings.customAccentColor
        ? { customAccentColor: sanitizeAiContextText(settings.customAccentColor, 20) }
        : {}),
      ...(settings.customInterfaceTextColor
        ? { customInterfaceTextColor: sanitizeAiContextText(settings.customInterfaceTextColor, 20) }
        : {}),
      ...(settings.customEditorTextColor
        ? { customEditorTextColor: sanitizeAiContextText(settings.customEditorTextColor, 20) }
        : {}),
      fontFamily: sanitizeAiContextText(settings.fontFamily, 60),
      editorFontFamily: sanitizeAiContextText(settings.editorFontFamily, 60),
      editorFontSize: settings.editorFontSize,
      interfaceScale: settings.interfaceScale,
      iconPack: settings.iconPack,
      appLayout: settings.appLayout,
      editorWidth: settings.editorWidth,
      lineHeight: settings.lineHeight,
      sidebarDensity: settings.sidebarDensity,
      sidebarWidth: settings.sidebarWidth,
      showGuideLines: settings.showGuideLines,
      tagColorStyle: settings.tagColorStyle,
      accentHeadings: settings.accentHeadings,
      enableAnimations: settings.enableAnimations,
      editorBackgroundEnabled: Boolean(settings.editorBackgroundEnabled),
      editorBackgroundOpacity: settings.editorBackgroundOpacity,
      editorBackgroundBlur: settings.editorBackgroundBlur,
      editorBackgroundFit: settings.editorBackgroundFit,
      editorBackgroundPosition: settings.editorBackgroundPosition,
      customFontNames,
    },
    editor: {
      showToolbar: settings.showToolbar,
      showWordCount: settings.showWordCount,
      autoPairBrackets: settings.autoPairBrackets,
      showCodeLineNumbers: settings.showCodeLineNumbers,
      showCodeIndentGuides: settings.showCodeIndentGuides,
      highlightInlineCode: settings.highlightInlineCode,
      plainTextLineNumbers: settings.plainTextLineNumbers,
      plainTextMonospace: settings.plainTextMonospace,
      spellCheck: settings.spellCheck,
      wrongLanguageSuggestion: settings.wrongLanguageSuggestion,
      globalFixLanguage: settings.globalFixLanguage,
      fixLanguageSwitchKeyboard: settings.fixLanguageSwitchKeyboard,
      smartTypography: settings.smartTypography,
      enableSlashCommand: settings.enableSlashCommand,
      toggleHeading: settings.toggleHeading,
      readingModeLivePreview: settings.readingModeLivePreview,
    },
    filesAndWorkflow: {
      autoSave: settings.autoSave,
      reopenTabs: settings.reopenTabs,
      onStartup: settings.onStartup,
      defaultExtension: settings.defaultExtension,
      newFilePattern: settings.newFilePattern,
      defaultTemplateMd: settings.defaultTemplateMd,
      defaultTemplateTxt: settings.defaultTemplateTxt,
      defaultTemplateHtml: settings.defaultTemplateHtml,
      defaultTemplateCanvas: settings.defaultTemplateCanvas,
      autoFolderIcons: settings.autoFolderIcons,
      showFileIcons: settings.showFileIcons,
      showFileExtensions: settings.showFileExtensions,
      showFileTypeBadges: settings.showFileTypeBadges,
      confirmBeforeDelete: settings.confirmBeforeDelete,
      confirmBeforeExit: settings.confirmBeforeExit,
      trashRetentionDays: settings.trashRetentionDays,
      autoEmptyTrash: settings.autoEmptyTrash,
    },
    aiAndSync: {
      aiProvider: settings.aiProvider,
      aiModel: sanitizeAiContextText(settings.aiModel, 60),
      ollamaModel: sanitizeAiContextText(settings.ollamaModel, 60),
      autoFallbackToOllama: settings.autoFallbackToOllama,
      autoFallbackImageToPollinations: settings.autoFallbackImageToPollinations !== false,
      isGeminiConfigured: Boolean(settings.geminiApiKey && settings.geminiApiKey.trim()),
      isPollinationsKeyConfigured: Boolean(settings.pollinationsApiKey && settings.pollinationsApiKey.trim()),
      storageMode: settings.storageMode,
      isGoogleDriveConnected: Boolean(input.isGoogleDriveConnected),
      appActionsEnabled: settings.aiAppActionsEnabled !== false,
      confirmAllActions: settings.aiConfirmAllActions === true,
      agentWorkspacePolicy: settings.aiAgentWorkspacePolicy || "split-only",
      agentCursorEnabled: settings.aiAgentCursorEnabled !== false,
      userMemories: (settings.aiMemoryNotes || [])
        .map((m) => sanitizeAiContextText(m, 160))
        .filter(Boolean)
        .slice(0, 20),
    },
    customShortcuts,
    workspace: {
      name: sanitizeWorkspaceBasename(input.openedFolderName),
      sidebarOpen: input.sidebarOpen,
      splitViewActive: Boolean(input.splitTabId),
      openTabs,
      activeNote: safeActiveNote,
      stats: {
        totalNotes: allWorkspaceNotes.length,
        textNotesCount,
        mediaAndOtherCount: allWorkspaceNotes.length - textNotesCount,
        unlockedNotesCount: allWorkspaceNotes.length - lockedNotesCount,
        lockedNotesCount,
        favoriteCount,
        folderCount: folderSet.size,
        trashCount: Math.max(0, Math.floor(input.trashCount || 0)),
      },
      folders,
      topTags,
      recentNotes,
    },
  };
}

/**
 * Formats a safe live snapshot into prompt text for Gemini ("full"), Ollama ("compact"),
 * or ultra-lean pure-chat turns ("essential" — preserves real-time user/theme/active-note/memory
 * in ~250 chars for minimal prefill latency).
 */
export function formatLunoAiLiveContextForPrompt(
  snapshot: LunoAiLiveContextSnapshot | null | undefined,
  mode: "full" | "compact" | "essential" = "full"
): string {
  if (!snapshot) return "";

  const { capturedAt, user, appearance, editor, filesAndWorkflow, aiAndSync, workspace, customShortcuts } = snapshot;

  const userNameLabel = user.displayName || "(not set)";
  const themeLabel =
    appearance.theme === "custom" && appearance.customAccentColor
      ? `custom (${appearance.customAccentColor})`
      : appearance.theme;

  if (mode === "essential") {
    const lines = [
      "<luno_live_state>",
      `User: "${userNameLabel}" | UI: uiLang=${user.language}, ${appearance.resolvedColorScheme}/${appearance.appearanceStyle}, tone=${appearance.appearanceStyleTone}, accent=${themeLabel}`,
      `Workspace: "${workspace.name || "(none)"}" (${workspace.stats.totalNotes} files, notes=${workspace.stats.textNotesCount}, locked=${workspace.stats.lockedNotesCount})`,
    ];
    if (workspace.activeNote) {
      const an = workspace.activeNote;
      lines.push(
        `ActiveNote: "${an.fileName}" (${an.format}${an.isLocked ? ", PIN-LOCKED" : `, ${an.wordCount ?? 0}w`})`
      );
    }
    if (aiAndSync.userMemories.length > 0) {
      lines.push(`UserMemory: ${aiAndSync.userMemories.join(" | ")}`);
    }
    // Keep volatile clock timestamp at the end so the leading system+settings prefix stays cache-stable
    lines.push(`Now: ${capturedAt.date} ${capturedAt.time} (${capturedAt.dayOfWeek})`);
    lines.push("</luno_live_state>");
    return lines.join("\n");
  }

  if (mode === "compact") {
    const lines = [
      "<luno_live_state>",
      `User: displayName="${userNameLabel}", appUiLanguage=${user.language}`,
      `Appearance: colorScheme=${appearance.colorScheme} (active=${appearance.resolvedColorScheme}), style=${appearance.appearanceStyle}, themeColorTone=${appearance.appearanceStyleTone}${appearance.supportsAppearanceStyleTone ? "" : " (n/a for current style)"}, accentTheme=${themeLabel}, uiFont=${appearance.fontFamily}, editorFont=${appearance.editorFontFamily} (${appearance.editorFontSize}px), scale=${appearance.interfaceScale}%, iconPack=${appearance.iconPack}, layout=${appearance.appLayout}, animations=${appearance.enableAnimations}`,
      `Editor/Files: autoSave=${filesAndWorkflow.autoSave}, spellCheck=${editor.spellCheck}, slashCmd=${editor.enableSlashCommand}, readingPreview=${editor.readingModeLivePreview}, toolbar=${editor.showToolbar}, txtView=(lines:${editor.plainTextLineNumbers},mono:${editor.plainTextMonospace}), defaultExt=.${filesAndWorkflow.defaultExtension}`,
      `AI/Sync: provider=${aiAndSync.aiProvider}, imageFallbackPollinations=${aiAndSync.autoFallbackImageToPollinations}, storage=${aiAndSync.storageMode}, gdriveConnected=${aiAndSync.isGoogleDriveConnected}`,
      `Workspace: name="${workspace.name || "(none)"}", totalFiles=${workspace.stats.totalNotes} (notes=${workspace.stats.textNotesCount}, mediaOther=${workspace.stats.mediaAndOtherCount}, locked=${workspace.stats.lockedNotesCount}; excludes cache/hidden/system files), favorites=${workspace.stats.favoriteCount}, trash=${workspace.stats.trashCount}, splitView=${workspace.splitViewActive}`,
    ];
    if (workspace.activeNote) {
      const an = workspace.activeNote;
      lines.push(
        `ActiveNote: "${an.fileName}" (${an.format}${an.folderPath ? `, folder="${an.folderPath}"` : ""}${an.isFavorite ? ", favorite" : ""}${an.isLocked ? ", PIN-LOCKED" : `, words=${an.wordCount ?? 0}`})`
      );
    }
    if (workspace.folders.length > 0) {
      lines.push(`Folders: ${workspace.folders.slice(0, 8).join(", ")}`);
    }
    if (workspace.recentNotes.length > 0) {
      lines.push(
        `RecentNotes: ${workspace.recentNotes
          .slice(0, 6)
          .map((n) => `${n.fileName}${n.isLocked ? "[locked]" : ""}`)
          .join(", ")}`
      );
    }
    if (aiAndSync.userMemories.length > 0) {
      lines.push(`UserPreferencesMemory: ${aiAndSync.userMemories.join(" | ")}`);
    }
    lines.push(`Time: ${capturedAt.date} ${capturedAt.time} (${capturedAt.dayOfWeek}, ${capturedAt.timeZone})`);
    lines.push("</luno_live_state>");
    return lines.join("\n");
  }

  const lines = [
    "<luno_live_state>",
    "Real-Time Luno Note State (always up-to-date as of this exact turn; strictly privacy-safe, zero secrets, zero locked-note contents):",
    `- User Profile: displayName="${userNameLabel}", appLanguage=${user.language}, dateFormat=${user.dateFormat}, timeFormat=${user.timeFormat}, startWeekOn=${user.startWeekOn}`,
    `- Appearance: colorScheme=${appearance.colorScheme} (currently rendering: ${appearance.resolvedColorScheme}), appearanceStyle=${appearance.appearanceStyle}, appearanceStyleTone=${appearance.appearanceStyleTone} (toneSupported=${appearance.supportsAppearanceStyleTone}), accentTheme=${themeLabel}${appearance.customInterfaceTextColor ? `, customInterfaceTextColor=${appearance.customInterfaceTextColor}` : ""}${appearance.customEditorTextColor ? `, customEditorTextColor=${appearance.customEditorTextColor}` : ""}, uiFont=${appearance.fontFamily}, editorFont=${appearance.editorFontFamily}, editorFontSize=${appearance.editorFontSize}px, interfaceScale=${appearance.interfaceScale}%, iconPack=${appearance.iconPack}, appLayout=${appearance.appLayout}, editorWidth=${appearance.editorWidth}, lineHeight=${appearance.lineHeight}, sidebarDensity=${appearance.sidebarDensity}, sidebarWidth=${appearance.sidebarWidth}px, guideLines=${appearance.showGuideLines}, tagColorStyle=${appearance.tagColorStyle}, accentHeadings=${appearance.accentHeadings}, animations=${appearance.enableAnimations}, editorWallpaper=${appearance.editorBackgroundEnabled}${appearance.editorBackgroundEnabled ? ` (opacity=${appearance.editorBackgroundOpacity}%, blur=${appearance.editorBackgroundBlur}px, fit=${appearance.editorBackgroundFit}, pos=${appearance.editorBackgroundPosition})` : ""}`,
    ...(appearance.customFontNames.length > 0
      ? [`- Installed Custom Fonts: ${appearance.customFontNames.join(", ")}`]
      : []),
    `- Editor Preferences: showToolbar=${editor.showToolbar}, showWordCount=${editor.showWordCount}, autoPairBrackets=${editor.autoPairBrackets}, codeLineNumbers=${editor.showCodeLineNumbers}, codeIndentGuides=${editor.showCodeIndentGuides}, highlightInlineCode=${editor.highlightInlineCode}, plainTextLineNumbers=${editor.plainTextLineNumbers}, plainTextMonospace=${editor.plainTextMonospace}, spellCheck=${editor.spellCheck}, wrongLanguageSuggestion=${editor.wrongLanguageSuggestion}, globalFixLanguage=${editor.globalFixLanguage}, fixLanguageSwitchKeyboard=${editor.fixLanguageSwitchKeyboard}, smartTypography=${editor.smartTypography}, slashCommand=${editor.enableSlashCommand}, toggleHeading=${editor.toggleHeading}, readingModeLivePreview=${editor.readingModeLivePreview}`,
    `- Files & Workflow: autoSave=${filesAndWorkflow.autoSave}, reopenTabs=${filesAndWorkflow.reopenTabs}, onStartup=${filesAndWorkflow.onStartup}, defaultExtension=.${filesAndWorkflow.defaultExtension}, newFilePattern=${filesAndWorkflow.newFilePattern}, defaultTemplates=(md:${filesAndWorkflow.defaultTemplateMd}, txt:${filesAndWorkflow.defaultTemplateTxt}, html:${filesAndWorkflow.defaultTemplateHtml}, canvas:${filesAndWorkflow.defaultTemplateCanvas}), showFileIcons=${filesAndWorkflow.showFileIcons}, showFileExtensions=${filesAndWorkflow.showFileExtensions}, showFileTypeBadges=${filesAndWorkflow.showFileTypeBadges}, autoFolderIcons=${filesAndWorkflow.autoFolderIcons}, confirmBeforeDelete=${filesAndWorkflow.confirmBeforeDelete}, confirmBeforeExit=${filesAndWorkflow.confirmBeforeExit}, trashRetentionDays=${filesAndWorkflow.trashRetentionDays}, autoEmptyTrash=${filesAndWorkflow.autoEmptyTrash}`,
    `- AI & Sync: provider=${aiAndSync.aiProvider}, geminiModel=${aiAndSync.aiModel}, ollamaModel=${aiAndSync.ollamaModel}, autoFallbackToOllama=${aiAndSync.autoFallbackToOllama}, autoFallbackImageToPollinations=${aiAndSync.autoFallbackImageToPollinations}, geminiConfigured=${aiAndSync.isGeminiConfigured}, pollinationsKeyConfigured=${aiAndSync.isPollinationsKeyConfigured}, storageMode=${aiAndSync.storageMode}, googleDriveConnected=${aiAndSync.isGoogleDriveConnected}`,
    ...(customShortcuts.length > 0
      ? [`- Customized Shortcuts: ${customShortcuts.map((s) => `${s.id}=${s.binding}`).join(", ")}`]
      : []),
    `- Workspace: name="${workspace.name || "(no folder opened)"}", sidebarOpen=${workspace.sidebarOpen ?? "unknown"}, splitViewActive=${workspace.splitViewActive}, totalFiles=${workspace.stats.totalNotes} (notesAndDocs=${workspace.stats.textNotesCount}, mediaAndOther=${workspace.stats.mediaAndOtherCount}, unlocked=${workspace.stats.unlockedNotesCount}, pinLocked=${workspace.stats.lockedNotesCount}; excludes cache/temp/hidden/attachment files), favorites=${workspace.stats.favoriteCount}, folders=${workspace.stats.folderCount}, trashItems=${workspace.stats.trashCount}`,
  ];

  if (workspace.openTabs.length > 0) {
    lines.push(`- Open Tabs: ${workspace.openTabs.join(" | ")}`);
  }

  if (workspace.activeNote) {
    const an = workspace.activeNote;
    lines.push(
      `- Active Note: id="${an.id}", file="${an.fileName}", title="${an.title}", folder="${an.folderPath || "/"}", format=${an.format}, favorite=${an.isFavorite}, pinLocked=${an.isLocked}${
        an.isLocked
          ? " (content/tags strictly hidden for security)"
          : `, wordCount=${an.wordCount ?? 0}, tags=[${an.tags.join(", ")}]`
      }`
    );
  } else {
    lines.push("- Active Note: none");
  }

  if (workspace.folders.length > 0) {
    lines.push(`- Folders (${workspace.folders.length}): ${workspace.folders.slice(0, 20).join(", ")}`);
  }

  if (workspace.topTags.length > 0) {
    lines.push(
      `- Top Tags (unlocked notes): ${workspace.topTags
        .slice(0, 15)
        .map((t) => `#${t.tag}(${t.count})`)
        .join(", ")}`
    );
  }

  if (workspace.recentNotes.length > 0) {
    lines.push(
      `- Recent Notes: ${workspace.recentNotes
        .slice(0, 15)
        .map(
          (n) =>
            `${n.folderPath ? `${n.folderPath}/` : ""}${n.fileName} [id=${n.id}, ${n.format}${n.isFavorite ? ", fav" : ""}${n.isLocked ? ", PIN-LOCKED" : ""}]`
        )
        .join("; ")}`
    );
  }

  if (aiAndSync.userMemories.length > 0) {
    lines.push(
      `- Saved User Preferences Memory (opt-in local instructions to follow): ${aiAndSync.userMemories
        .map((m, idx) => `${idx + 1}. ${m}`)
        .join(" | ")}`
    );
  }

  lines.push(`- Local Date/Time: ${capturedAt.date} ${capturedAt.time} (${capturedAt.dayOfWeek}, ${capturedAt.timeZone})`);
  lines.push("</luno_live_state>");
  return lines.join("\n");
}

export interface UnlockedNoteSearchHit {
  id: string;
  title: string;
  fileName: string;
  folderPath: string;
  format: string;
  isFavorite: boolean;
  tags: string[];
  snippet?: string;
}

const hybridIntlSegmenter =
  typeof Intl !== "undefined" &&
  typeof (Intl as typeof Intl & { Segmenter?: unknown }).Segmenter === "function"
    ? new (
        Intl as typeof Intl & {
          Segmenter: new (
            locale?: string,
            options?: { granularity?: string }
          ) => { segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }> };
        }
      ).Segmenter("th", { granularity: "word" })
    : null;

const HYBRID_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "are",
  "was",
  "were",
  "have",
  "has",
  "had",
  "not",
  "but",
  "you",
  "your",
  "in",
  "on",
  "at",
  "to",
  "of",
  "is",
  "it",
  "ของ",
  "ที่",
  "และ",
  "ใน",
  "เป็น",
  "มี",
  "ได้",
  "ให้",
  "กับ",
  "จาก",
  "ว่า",
  "จะ",
  "ไป",
  "มา",
  "ก็",
  "อยู่",
  "คือ",
  "หรือ",
  "แต่",
  "แบบ",
  "นี้",
  "นั้น",
  "หน่อย",
  "ด้วย",
]);

/**
 * Segments Thai and English/Unicode text into normalized search tokens using
 * `Intl.Segmenter("th", { granularity: "word" })` with a safe regex fallback.
 */
export function tokenizeHybridSearchText(text: string): string[] {
  if (!text || typeof text !== "string") return [];
  const lower = text.toLowerCase();
  const rawTokens: string[] = [];

  if (hybridIntlSegmenter) {
    for (const part of hybridIntlSegmenter.segment(lower)) {
      if (part.isWordLike === false) continue;
      const tok = part.segment.trim();
      if (!tok) continue;
      rawTokens.push(tok);
    }
  } else {
    const matches = lower.match(/[\p{L}\p{N}_-]+/gu) || [];
    for (const m of matches) {
      rawTokens.push(m);
    }
  }

  const filtered: string[] = [];
  for (const tok of rawTokens) {
    const cleaned = tok.replace(/^[^a-z0-9\u0E00-\u0E7F]+|[^a-z0-9\u0E00-\u0E7F]+$/g, "");
    if (!cleaned) continue;
    // Drop 1-char ASCII noise unless numeric; keep 2+ char Thai/Latin tokens
    if (/^[a-z]$/.test(cleaned)) continue;
    if (cleaned.length < 2 && !/^\d+$/.test(cleaned)) continue;
    if (HYBRID_STOP_WORDS.has(cleaned)) continue;
    filtered.push(cleaned);
  }
  return filtered;
}

function extractMarkdownHeadingsText(rawContent: string): string {
  if (!rawContent) return "";
  const headings: string[] = [];
  for (const line of rawContent.split(/\r?\n/)) {
    const m = line.match(/^\s{0,3}#{1,3}\s+(.+)$/);
    if (m && m[1]) {
      headings.push(m[1].trim());
      if (headings.length >= 30) break;
    }
  }
  return headings.join(" ");
}

function extractWikilinksText(rawContent: string): string {
  if (!rawContent || !rawContent.includes("[[")) return "";
  const links: string[] = [];
  for (const m of rawContent.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
    if (m[1]) links.push(m[1].trim());
    if (m[2]) links.push(m[2].trim());
    if (links.length >= 30) break;
  }
  return links.join(" ");
}

function extractBestSearchSnippet(
  rawContent: string,
  cleanQuery: string,
  queryTokens: string[]
): string | undefined {
  if (!rawContent) return undefined;
  const lowerContent = rawContent.toLowerCase();

  // 1. Exact phrase match gets highest priority snippet
  const exactIdx = cleanQuery ? lowerContent.indexOf(cleanQuery) : -1;
  if (exactIdx !== -1) {
    const start = Math.max(0, exactIdx - 48);
    const end = Math.min(rawContent.length, exactIdx + cleanQuery.length + 120);
    return sanitizeAiContextText(rawContent.slice(start, end), 180);
  }

  // 2. Best matching line by distinct query token hits
  if (queryTokens.length === 0) return undefined;
  const lines = rawContent.split(/\r?\n/);
  let bestLineIdx = -1;
  let bestLineScore = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (!lineLower.trim()) continue;
    let hits = 0;
    for (const tok of queryTokens) {
      if (lineLower.includes(tok)) hits += 1;
    }
    if (hits > bestLineScore) {
      bestLineScore = hits;
      bestLineIdx = i;
      if (hits === queryTokens.length) break;
    }
  }

  if (bestLineIdx !== -1) {
    const windowText = lines.slice(bestLineIdx, Math.min(lines.length, bestLineIdx + 2)).join(" ");
    return sanitizeAiContextText(windowText, 180);
  }

  return undefined;
}

/**
 * Safely searches unlocked workspace notes using Hybrid BM25 + Thai/English word segmentation
 * (`Intl.Segmenter`) with field weighting for title/filename, Markdown headings, `#tags`,
 * `[[wikilinks]]`, and folder paths. Strictly skips all PIN-locked notes.
 */
export function searchUnlockedNotesForAi(
  notes: Note[],
  query: string,
  options?: { folder?: string; tag?: string; favoritesOnly?: boolean; limit?: number }
): UnlockedNoteSearchHit[] {
  const cleanQuery = (query || "").trim().toLowerCase();
  const folderFilter = sanitizeRelativeFolderPath(options?.folder).toLowerCase();
  const tagFilter = (options?.tag || "").replace(/^#/, "").trim().toLowerCase();
  const limit = Math.min(Math.max(1, options?.limit ?? 15), 25);

  interface CandidateDoc {
    note: Note;
    title: string;
    fileName: string;
    relFolder: string;
    cleanTags: string[];
    rawContent: string;
    lowerTitle: string;
    lowerFile: string;
    lowerFolder: string;
    lowerTags: string[];
    lowerHeadings: string;
    lowerWikilinks: string;
    lowerContent: string;
    bodyTokenCounts: Map<string, number>;
    bodyLength: number;
    titleTokens: Set<string>;
    headingTokens: Set<string>;
    tagAndLinkTokens: Set<string>;
    folderTokens: Set<string>;
  }

  const candidates: CandidateDoc[] = [];

  for (const note of notes || []) {
    if (!isRealWorkspaceNote(note)) continue;
    if (isNoteStrictlyLockedForAi(note)) continue;

    if (options?.favoritesOnly && !note.isFavorite) continue;

    const relFolder = sanitizeRelativeFolderPath(note.folderPath);
    if (folderFilter && !relFolder.toLowerCase().includes(folderFilter)) continue;

    const cleanTags = (note.tags || []).map((t) => sanitizeAiContextText(t, 40)).filter(Boolean);
    if (tagFilter && !cleanTags.some((t) => t.toLowerCase() === tagFilter)) continue;

    const title = sanitizeAiContextText(note.title || note.fileName || "Untitled", 80);
    const fileName = sanitizeAiContextText(note.fileName || note.title || "Untitled", 80);
    const rawContent = typeof note.content === "string" ? note.content : "";

    if (!cleanQuery) {
      candidates.push({
        note,
        title,
        fileName,
        relFolder,
        cleanTags,
        rawContent,
        lowerTitle: title.toLowerCase(),
        lowerFile: fileName.toLowerCase(),
        lowerFolder: relFolder.toLowerCase(),
        lowerTags: cleanTags.map((t) => t.toLowerCase()),
        lowerHeadings: "",
        lowerWikilinks: "",
        lowerContent: "",
        bodyTokenCounts: new Map(),
        bodyLength: 0,
        titleTokens: new Set(),
        headingTokens: new Set(),
        tagAndLinkTokens: new Set(),
        folderTokens: new Set(),
      });
      continue;
    }

    const headingsText = extractMarkdownHeadingsText(rawContent);
    const wikilinksText = extractWikilinksText(rawContent);
    const boundedBody = rawContent.length > 16000 ? rawContent.slice(0, 16000) : rawContent;
    const bodyTokens = tokenizeHybridSearchText(boundedBody);
    const bodyTokenCounts = new Map<string, number>();
    for (const tok of bodyTokens) {
      bodyTokenCounts.set(tok, (bodyTokenCounts.get(tok) || 0) + 1);
    }

    candidates.push({
      note,
      title,
      fileName,
      relFolder,
      cleanTags,
      rawContent,
      lowerTitle: title.toLowerCase(),
      lowerFile: fileName.toLowerCase(),
      lowerFolder: relFolder.toLowerCase(),
      lowerTags: cleanTags.map((t) => t.toLowerCase()),
      lowerHeadings: headingsText.toLowerCase(),
      lowerWikilinks: wikilinksText.toLowerCase(),
      lowerContent: rawContent.toLowerCase(),
      bodyTokenCounts,
      bodyLength: Math.max(1, bodyTokens.length),
      titleTokens: new Set(tokenizeHybridSearchText(`${title} ${fileName}`)),
      headingTokens: new Set(tokenizeHybridSearchText(headingsText)),
      tagAndLinkTokens: new Set(tokenizeHybridSearchText(`${cleanTags.join(" ")} ${wikilinksText}`)),
      folderTokens: new Set(tokenizeHybridSearchText(relFolder)),
    });
  }

  if (!cleanQuery) {
    return candidates
      .sort((a, b) => a.fileName.localeCompare(b.fileName))
      .slice(0, limit)
      .map((doc) => ({
        id: doc.note.id,
        title: doc.title,
        fileName: doc.fileName,
        folderPath: doc.relFolder,
        format: resolveNoteFormatLabel(doc.note),
        isFavorite: Boolean(doc.note.isFavorite),
        tags: doc.cleanTags.slice(0, 10),
      }));
  }

  const queryTokens = Array.from(new Set(tokenizeHybridSearchText(cleanQuery)));
  const N = Math.max(1, candidates.length);
  const avgdl =
    candidates.reduce((acc, doc) => acc + doc.bodyLength, 0) / Math.max(1, candidates.length);
  const BM25_K1 = 1.5;
  const BM25_B = 0.75;

  // Document frequency across candidate unlocked notes (title + headings + tags/links + body)
  const docFreq = new Map<string, number>();
  for (const tok of queryTokens) {
    let df = 0;
    for (const doc of candidates) {
      if (
        doc.bodyTokenCounts.has(tok) ||
        doc.titleTokens.has(tok) ||
        doc.headingTokens.has(tok) ||
        doc.tagAndLinkTokens.has(tok) ||
        doc.folderTokens.has(tok)
      ) {
        df += 1;
      }
    }
    docFreq.set(tok, df);
  }

  const hits: Array<{ score: number; hit: UnlockedNoteSearchHit }> = [];

  for (const doc of candidates) {
    let score = 0;

    // Exact phrase boosts across high-signal fields
    if (doc.lowerTitle.includes(cleanQuery) || doc.lowerFile.includes(cleanQuery)) score += 18;
    if (doc.lowerHeadings.includes(cleanQuery)) score += 12;
    if (
      doc.lowerTags.some((t) => t.includes(cleanQuery)) ||
      doc.lowerWikilinks.includes(cleanQuery)
    ) {
      score += 10;
    }
    if (doc.lowerFolder.includes(cleanQuery)) score += 5;
    if (doc.lowerContent.includes(cleanQuery)) score += 6;

    // Hybrid BM25 + field-weighted token scoring
    let matchedDistinctTokens = 0;
    for (const tok of queryTokens) {
      const df = docFreq.get(tok) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      let tokenMatched = false;

      if (doc.titleTokens.has(tok) || doc.lowerTitle.includes(tok) || doc.lowerFile.includes(tok)) {
        score += 7 * Math.max(0.6, idf);
        tokenMatched = true;
      }
      if (doc.headingTokens.has(tok) || doc.lowerHeadings.includes(tok)) {
        score += 5 * Math.max(0.6, idf);
        tokenMatched = true;
      }
      if (
        doc.tagAndLinkTokens.has(tok) ||
        doc.lowerTags.some((t) => t.includes(tok)) ||
        doc.lowerWikilinks.includes(tok)
      ) {
        score += 5 * Math.max(0.6, idf);
        tokenMatched = true;
      }
      if (doc.folderTokens.has(tok) || doc.lowerFolder.includes(tok)) {
        score += 3;
        tokenMatched = true;
      }

      const tf = doc.bodyTokenCounts.get(tok) || 0;
      if (tf > 0) {
        const denom = tf + BM25_K1 * (1 - BM25_B + BM25_B * (doc.bodyLength / Math.max(1, avgdl)));
        const bm25Term = idf * ((tf * (BM25_K1 + 1)) / Math.max(0.01, denom));
        score += bm25Term * 4;
        tokenMatched = true;
      } else if (doc.lowerContent.includes(tok)) {
        // Substring fallback for compound Thai or code identifiers not split identically
        score += 1.8;
        tokenMatched = true;
      }

      if (tokenMatched) {
        matchedDistinctTokens += 1;
      }
    }

    if (queryTokens.length > 1 && matchedDistinctTokens > 0) {
      score += (matchedDistinctTokens / queryTokens.length) * 4;
    }

    if (score > 0) {
      const snippet = extractBestSearchSnippet(doc.rawContent, cleanQuery, queryTokens);
      hits.push({
        score,
        hit: {
          id: doc.note.id,
          title: doc.title,
          fileName: doc.fileName,
          folderPath: doc.relFolder,
          format: resolveNoteFormatLabel(doc.note),
          isFavorite: Boolean(doc.note.isFavorite),
          tags: doc.cleanTags.slice(0, 10),
          ...(snippet ? { snippet } : {}),
        },
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || a.hit.fileName.localeCompare(b.hit.fileName));
  return hits.slice(0, limit).map((entry) => entry.hit);
}

/**
 * Returns live, authoritative catalog of customization options directly from Luno Note's
 * source-of-truth constants so Luno AI automatically adapts whenever new options are added (LN-AI-01).
 */
export function getAvailableAppOptionsCatalog() {
  return {
    themes: APP_THEMES.map((t) => t.id),
    appearanceStyles: APPEARANCE_STYLE_OPTIONS.map((s) => s.id),
    appearanceStyleTones: [...VALID_APPEARANCE_STYLE_TONES],
    colorSchemes: ["light", "dark", "system"] as const,
    fonts: FONT_OPTIONS.map((f) => f.id),
    iconPacks: ICON_PACK_OPTIONS.map((p) => p.id),
    toolbarPresets: TOOLBAR_PRESETS.map((p) => p.id),
    templates: Object.keys(NOTE_TEMPLATE_METADATA),
    systemTabs: SYSTEM_TAB_IDS.filter((id) => id !== "luno-ai"),
    floatingTools: ["calculator", "clock", "translator", "audio-recorder"] as const,
  };
}
