import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  FONT_OPTIONS,
  type AppSettings,
  type AppearanceStyle,
  type AppTheme,
  type ColorScheme,
} from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";
import { formatDate, formatTime } from "@/lib/dateTimeFormatter";
import { isEncryptedNote } from "@/lib/noteCrypto";
import { getEffectiveShortcut, SHORTCUT_DEFINITIONS } from "@/lib/shortcuts";
import { isSystemTab, isWebViewerTab } from "@/lib/systemTabs";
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
    .replace(/<\/?(?:luno_live_state|untrusted_attached_file|luno_actions|system|assistant|user)[^>]*>/gi, "")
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
    theme: AppTheme;
    customAccentColor?: string;
    fontFamily: string;
    editorFontFamily: string;
    editorFontSize: number;
    interfaceScale: number;
    iconPack: string;
    appLayout: "default" | "compact";
    editorWidth: "compact" | "standard" | "full";
    lineHeight: "1.4" | "1.6" | "1.8";
    sidebarDensity: "compact" | "comfortable";
    showGuideLines: boolean;
    tagColorStyle: "multicolor" | "accent";
    accentHeadings: boolean;
    enableAnimations: boolean;
    editorBackgroundEnabled: boolean;
    customFontNames: string[];
  };
  editor: {
    showToolbar: boolean;
    showWordCount: boolean;
    autoPairBrackets: boolean;
    showCodeLineNumbers: boolean;
    showCodeIndentGuides: boolean;
    highlightInlineCode: boolean;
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
    isGeminiConfigured: boolean;
    storageMode: "local" | "gdrive";
    isGoogleDriveConnected: boolean;
    appActionsEnabled: boolean;
    confirmAllActions: boolean;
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

function isRealWorkspaceNote(note: Note): boolean {
  return !isSystemTab(note) && !isWebViewerTab(note);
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
  const folderSet = new Set<string>();
  const tagCounts = new Map<string, number>();

  for (const note of allWorkspaceNotes) {
    const locked = isNoteStrictlyLockedForAi(note);
    if (locked) lockedNotesCount += 1;
    if (note.isFavorite) favoriteCount += 1;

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

  const notesById = new Map(allWorkspaceNotes.map((n) => [n.id, n]));
  const openTabs = (input.openTabIds || [])
    .slice(0, 20)
    .map((tabId) => {
      if (tabId.startsWith("web:")) return "web-viewer";
      const matched = notesById.get(tabId);
      if (matched) {
        const label = sanitizeAiContextText(matched.fileName || matched.title || tabId, 60);
        return isNoteStrictlyLockedForAi(matched) ? `${label} [PIN-locked]` : label;
      }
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
      theme: settings.theme,
      ...(settings.theme === "custom" && settings.customAccentColor
        ? { customAccentColor: sanitizeAiContextText(settings.customAccentColor, 20) }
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
      showGuideLines: settings.showGuideLines,
      tagColorStyle: settings.tagColorStyle,
      accentHeadings: settings.accentHeadings,
      enableAnimations: settings.enableAnimations,
      editorBackgroundEnabled: Boolean(settings.editorBackgroundEnabled),
      customFontNames,
    },
    editor: {
      showToolbar: settings.showToolbar,
      showWordCount: settings.showWordCount,
      autoPairBrackets: settings.autoPairBrackets,
      showCodeLineNumbers: settings.showCodeLineNumbers,
      showCodeIndentGuides: settings.showCodeIndentGuides,
      highlightInlineCode: settings.highlightInlineCode,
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
      isGeminiConfigured: Boolean(settings.geminiApiKey && settings.geminiApiKey.trim()),
      storageMode: settings.storageMode,
      isGoogleDriveConnected: Boolean(input.isGoogleDriveConnected),
      appActionsEnabled: settings.aiAppActionsEnabled !== false,
      confirmAllActions: settings.aiConfirmAllActions === true,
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
 * Formats a safe live snapshot into prompt text for Gemini ("full") or Ollama ("compact").
 */
export function formatLunoAiLiveContextForPrompt(
  snapshot: LunoAiLiveContextSnapshot | null | undefined,
  mode: "full" | "compact" = "full"
): string {
  if (!snapshot) return "";

  const { capturedAt, user, appearance, editor, filesAndWorkflow, aiAndSync, workspace, customShortcuts } = snapshot;

  const userNameLabel = user.displayName || "(not set)";
  const themeLabel =
    appearance.theme === "custom" && appearance.customAccentColor
      ? `custom (${appearance.customAccentColor})`
      : appearance.theme;

  if (mode === "compact") {
    const lines = [
      "<luno_live_state>",
      `Time: ${capturedAt.date} ${capturedAt.time} (${capturedAt.dayOfWeek}, ${capturedAt.timeZone})`,
      `User: displayName="${userNameLabel}", language=${user.language}`,
      `Appearance: colorScheme=${appearance.colorScheme} (active=${appearance.resolvedColorScheme}), style=${appearance.appearanceStyle}, accentTheme=${themeLabel}, uiFont=${appearance.fontFamily}, editorFont=${appearance.editorFontFamily} (${appearance.editorFontSize}px), scale=${appearance.interfaceScale}%, iconPack=${appearance.iconPack}, layout=${appearance.appLayout}, animations=${appearance.enableAnimations}`,
      `Editor/Files: autoSave=${filesAndWorkflow.autoSave}, spellCheck=${editor.spellCheck}, slashCmd=${editor.enableSlashCommand}, readingPreview=${editor.readingModeLivePreview}, toolbar=${editor.showToolbar}, defaultExt=.${filesAndWorkflow.defaultExtension}`,
      `AI/Sync: provider=${aiAndSync.aiProvider}, storage=${aiAndSync.storageMode}, gdriveConnected=${aiAndSync.isGoogleDriveConnected}`,
      `Workspace: name="${workspace.name || "(none)"}", notes=${workspace.stats.totalNotes} (locked=${workspace.stats.lockedNotesCount}), favorites=${workspace.stats.favoriteCount}, trash=${workspace.stats.trashCount}, splitView=${workspace.splitViewActive}`,
    ];
    if (workspace.activeNote) {
      const an = workspace.activeNote;
      lines.push(
        `ActiveNote: "${an.fileName}" (${an.format}${an.folderPath ? `, folder="${an.folderPath}"` : ""}${an.isFavorite ? ", favorite" : ""}${an.isLocked ? ", PIN-LOCKED" : `, words=${an.wordCount ?? 0}`})`
      );
    }
    if (workspace.folders.length > 0) {
      lines.push(`Folders: ${workspace.folders.slice(0, 12).join(", ")}`);
    }
    if (workspace.recentNotes.length > 0) {
      lines.push(
        `RecentNotes: ${workspace.recentNotes
          .slice(0, 10)
          .map((n) => `${n.fileName}${n.isLocked ? "[locked]" : ""}`)
          .join(", ")}`
      );
    }
    lines.push("</luno_live_state>");
    return lines.join("\n");
  }

  const lines = [
    "<luno_live_state>",
    "Real-Time Luno Note State (always up-to-date as of this exact turn; strictly privacy-safe, zero secrets, zero locked-note contents):",
    `- Local Date/Time: ${capturedAt.date} ${capturedAt.time} (${capturedAt.dayOfWeek}, ${capturedAt.timeZone})`,
    `- User Profile: displayName="${userNameLabel}", appLanguage=${user.language}, dateFormat=${user.dateFormat}, timeFormat=${user.timeFormat}, startWeekOn=${user.startWeekOn}`,
    `- Appearance: colorScheme=${appearance.colorScheme} (currently rendering: ${appearance.resolvedColorScheme}), appearanceStyle=${appearance.appearanceStyle}, accentTheme=${themeLabel}, uiFont=${appearance.fontFamily}, editorFont=${appearance.editorFontFamily}, editorFontSize=${appearance.editorFontSize}px, interfaceScale=${appearance.interfaceScale}%, iconPack=${appearance.iconPack}, appLayout=${appearance.appLayout}, editorWidth=${appearance.editorWidth}, lineHeight=${appearance.lineHeight}, sidebarDensity=${appearance.sidebarDensity}, guideLines=${appearance.showGuideLines}, tagColorStyle=${appearance.tagColorStyle}, accentHeadings=${appearance.accentHeadings}, animations=${appearance.enableAnimations}, editorWallpaper=${appearance.editorBackgroundEnabled}`,
    ...(appearance.customFontNames.length > 0
      ? [`- Installed Custom Fonts: ${appearance.customFontNames.join(", ")}`]
      : []),
    `- Editor Preferences: showToolbar=${editor.showToolbar}, showWordCount=${editor.showWordCount}, autoPairBrackets=${editor.autoPairBrackets}, codeLineNumbers=${editor.showCodeLineNumbers}, codeIndentGuides=${editor.showCodeIndentGuides}, highlightInlineCode=${editor.highlightInlineCode}, spellCheck=${editor.spellCheck}, wrongLanguageSuggestion=${editor.wrongLanguageSuggestion}, globalFixLanguage=${editor.globalFixLanguage}, fixLanguageSwitchKeyboard=${editor.fixLanguageSwitchKeyboard}, smartTypography=${editor.smartTypography}, slashCommand=${editor.enableSlashCommand}, toggleHeading=${editor.toggleHeading}, readingModeLivePreview=${editor.readingModeLivePreview}`,
    `- Files & Workflow: autoSave=${filesAndWorkflow.autoSave}, reopenTabs=${filesAndWorkflow.reopenTabs}, onStartup=${filesAndWorkflow.onStartup}, defaultExtension=.${filesAndWorkflow.defaultExtension}, newFilePattern=${filesAndWorkflow.newFilePattern}, defaultTemplates=(md:${filesAndWorkflow.defaultTemplateMd}, txt:${filesAndWorkflow.defaultTemplateTxt}, html:${filesAndWorkflow.defaultTemplateHtml}, canvas:${filesAndWorkflow.defaultTemplateCanvas}), showFileIcons=${filesAndWorkflow.showFileIcons}, showFileExtensions=${filesAndWorkflow.showFileExtensions}, showFileTypeBadges=${filesAndWorkflow.showFileTypeBadges}, autoFolderIcons=${filesAndWorkflow.autoFolderIcons}, confirmBeforeDelete=${filesAndWorkflow.confirmBeforeDelete}, confirmBeforeExit=${filesAndWorkflow.confirmBeforeExit}, trashRetentionDays=${filesAndWorkflow.trashRetentionDays}, autoEmptyTrash=${filesAndWorkflow.autoEmptyTrash}`,
    `- AI & Sync: provider=${aiAndSync.aiProvider}, geminiModel=${aiAndSync.aiModel}, ollamaModel=${aiAndSync.ollamaModel}, autoFallbackToOllama=${aiAndSync.autoFallbackToOllama}, geminiConfigured=${aiAndSync.isGeminiConfigured}, storageMode=${aiAndSync.storageMode}, googleDriveConnected=${aiAndSync.isGoogleDriveConnected}`,
    ...(customShortcuts.length > 0
      ? [`- Customized Shortcuts: ${customShortcuts.map((s) => `${s.id}=${s.binding}`).join(", ")}`]
      : []),
    `- Workspace: name="${workspace.name || "(no folder opened)"}", sidebarOpen=${workspace.sidebarOpen ?? "unknown"}, splitViewActive=${workspace.splitViewActive}, totalNotes=${workspace.stats.totalNotes} (unlocked=${workspace.stats.unlockedNotesCount}, pinLocked=${workspace.stats.lockedNotesCount}), favorites=${workspace.stats.favoriteCount}, folders=${workspace.stats.folderCount}, trashItems=${workspace.stats.trashCount}`,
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
    lines.push(`- Folders (${workspace.folders.length}): ${workspace.folders.join(", ")}`);
  }

  if (workspace.topTags.length > 0) {
    lines.push(
      `- Top Tags (unlocked notes): ${workspace.topTags.map((t) => `#${t.tag}(${t.count})`).join(", ")}`
    );
  }

  if (workspace.recentNotes.length > 0) {
    lines.push(
      `- Recent Notes: ${workspace.recentNotes
        .map(
          (n) =>
            `${n.folderPath ? `${n.folderPath}/` : ""}${n.fileName} [id=${n.id}, ${n.format}${n.isFavorite ? ", fav" : ""}${n.isLocked ? ", PIN-LOCKED" : ""}]`
        )
        .join("; ")}`
    );
  }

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

/**
 * Safely searches unlocked workspace notes by metadata and (optional) unlocked text snippet.
 * Strictly skips all PIN-locked notes so their contents and tags can never leak.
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

  const hits: Array<{ score: number; hit: UnlockedNoteSearchHit }> = [];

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
    const lowerTitle = title.toLowerCase();
    const lowerFile = fileName.toLowerCase();
    const lowerFolder = relFolder.toLowerCase();
    const lowerTags = cleanTags.map((t) => t.toLowerCase());
    const rawContent = typeof note.content === "string" ? note.content : "";

    let score = 0;
    let snippet: string | undefined;

    if (!cleanQuery) {
      score = 1;
    } else {
      if (lowerTitle.includes(cleanQuery) || lowerFile.includes(cleanQuery)) score += 10;
      if (lowerFolder.includes(cleanQuery)) score += 5;
      if (lowerTags.some((t) => t.includes(cleanQuery))) score += 6;
      const contentIdx = rawContent.toLowerCase().indexOf(cleanQuery);
      if (contentIdx !== -1) {
        score += 4;
        const start = Math.max(0, contentIdx - 40);
        const end = Math.min(rawContent.length, contentIdx + cleanQuery.length + 100);
        snippet = sanitizeAiContextText(rawContent.slice(start, end), 160);
      }
    }

    if (score > 0) {
      hits.push({
        score,
        hit: {
          id: note.id,
          title,
          fileName,
          folderPath: relFolder,
          format: resolveNoteFormatLabel(note),
          isFavorite: Boolean(note.isFavorite),
          tags: cleanTags.slice(0, 10),
          ...(snippet ? { snippet } : {}),
        },
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || a.hit.fileName.localeCompare(b.hit.fileName));
  return hits.slice(0, limit).map((entry) => entry.hit);
}

/**
 * Returns live, authoritative catalog of customization options directly from Luno Note's source-of-truth constants.
 */
export function getAvailableAppOptionsCatalog() {
  return {
    themes: APP_THEMES.map((t) => t.id),
    appearanceStyles: APPEARANCE_STYLE_OPTIONS.map((s) => s.id),
    colorSchemes: ["light", "dark", "system"] as const,
    fonts: FONT_OPTIONS.map((f) => f.id),
    iconPacks: ["lucide", "tabler", "phosphor", "phosphor-duotone", "remix", "iconoir"] as const,
    toolbarPresets: ["standard", "minimal", "tasks", "academic", "technical", "all"] as const,
    systemTabs: ["home", "templates", "relations", "favorites", "tags", "trash", "help", "whats-new", "settings"] as const,
    floatingTools: ["calculator", "clock", "translator", "audio-recorder"] as const,
  };
}
