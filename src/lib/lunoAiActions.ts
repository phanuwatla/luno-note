import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  FONT_OPTIONS,
  TOOLBAR_PRESETS,
  VALID_APPEARANCE_STYLES,
  VALID_FONT_FAMILIES,
  type AppSettings,
  type AppearanceStyle,
  type AppTheme,
  type ColorScheme,
  type FontFamilyOption,
  type ToolbarPresetId,
} from "@/hooks/useAppSettings";
import type { Note } from "@/hooks/useNotes";
import { isIconPackId, type IconPackId } from "@/lib/iconPackTypes";
import {
  isNoteStrictlyLockedForAi,
  sanitizeAiContextText,
  sanitizeRelativeFolderPath,
} from "@/lib/lunoAiContext";
import { isSystemTab, isWebViewerTab } from "@/lib/systemTabs";
import { isValidSettingsCategory, type SettingsCategory } from "@/types/settingsCategory";

export type LunoAiActionTier = 0 | 1 | 2;

export type LunoAiActionStatus =
  | "executed"
  | "pending_confirmation"
  | "undone"
  | "cancelled"
  | "blocked"
  | "failed";

export type LunoAiSystemTabTarget =
  | "home"
  | "templates"
  | "relations"
  | "favorites"
  | "tags"
  | "trash"
  | "help"
  | "whats-new";

export type LunoAiFloatingToolTarget =
  | "calculator"
  | "clock"
  | "translator"
  | "audio-recorder";

export type LunoAiActionKind =
  | "update_settings"
  | "update_sensitive_settings"
  | "apply_toolbar_preset"
  | "open_system_tab"
  | "open_settings_category"
  | "toggle_floating_tool"
  | "toggle_sidebar"
  | "focus_search"
  | "open_note"
  | "toggle_favorite"
  | "create_note"
  | "create_folder"
  | "append_to_note"
  | "rename_note"
  | "update_note_tags"
  | "move_note_to_trash"
  | "open_web_url"
  | "blocked_action";

export interface RawAiActionProposal {
  type: string;
  payload?: Record<string, unknown>;
}

export interface ValidatedAiAction {
  id: string;
  kind: LunoAiActionKind;
  tier: LunoAiActionTier;
  status: LunoAiActionStatus;
  payload: Record<string, unknown>;
  /** Previous values captured before executing Tier 0 actions so 1-click Undo can restore them. */
  undoSnapshot?: Record<string, unknown>;
  /** Human-readable summary params used by LunoAiActionCard (localized via translation keys). */
  summaryKey: string;
  summaryVars?: Record<string, string | number>;
  /** Optional safe preview text (e.g. snippet of note content to create or append). */
  previewText?: string;
  /** Optional security block or error reason key. */
  reasonKey?: string;
}

export const MAX_AUTO_EXECUTE_ACTIONS_PER_TURN = 5;

const HEX_COLOR_RE = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const SAFE_MODEL_NAME_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;

const VALID_THEME_IDS = new Set<string>([...APP_THEMES.map((t) => t.id), "custom"]);
const VALID_STYLE_IDS = new Set<string>(VALID_APPEARANCE_STYLES);
const VALID_FONT_IDS = new Set<string>(VALID_FONT_FAMILIES);
const VALID_TOOLBAR_PRESET_IDS = new Set<string>(TOOLBAR_PRESETS.map((p) => p.id));
const VALID_SYSTEM_TABS = new Set<LunoAiSystemTabTarget>([
  "home",
  "templates",
  "relations",
  "favorites",
  "tags",
  "trash",
  "help",
  "whats-new",
]);
const VALID_FLOATING_TOOLS = new Set<LunoAiFloatingToolTarget>([
  "calculator",
  "clock",
  "translator",
  "audio-recorder",
]);
const VALID_INTERFACE_SCALES = [80, 90, 100, 110, 125, 150] as const;

const VALID_MD_TEMPLATES = new Set([
  "blank",
  "daily",
  "weekly-review",
  "todo",
  "meeting",
  "project",
  "study",
  "book-notes",
  "cornell-notes",
  "content-planner",
  "api-doc",
  "bug",
  "habit-tracker",
  "monthly-budget",
  "travel-itinerary",
]);
const VALID_TXT_TEMPLATES = new Set([
  "blank",
  "notes",
  "todo",
  "meeting",
  "journal",
  "work-log",
  "readme",
  "changelog",
  "lecture-notes",
  "server-config",
  "incident-report",
  "shopping-list",
  "recipe-txt",
  "daily",
  "project",
  "study",
  "bug",
]);
const VALID_HTML_TEMPLATES = new Set([
  "blank",
  "basic-website",
  "landing-page",
  "portfolio",
  "blog",
  "dashboard",
  "documentation",
  "link-tree",
  "invoice",
  "pricing-table",
  "event-invite",
  "restaurant-menu",
  "faq-page",
  "meeting",
  "daily",
  "project",
  "todo",
  "study",
  "bug",
]);
const VALID_CANVAS_TEMPLATES = new Set([
  "blank",
  "canvas-mindmap",
  "canvas-kanban",
  "canvas-flowchart",
  "canvas-study",
  "canvas-decision-tree",
  "canvas-system-arch",
  "canvas-user-flow",
  "canvas-swot",
  "canvas-retro",
  "canvas-roadmap",
  "canvas-er-diagram",
  "canvas-weekly-planner",
]);

/**
 * Keys that Luno AI is strictly FORBIDDEN from ever reading, mutating, or clearing (Tier 2).
 */
export const FORBIDDEN_SETTING_KEYS = new Set<string>([
  "geminiApiKey",
  "googleDriveClientId",
  "ollamaBaseUrl",
  "storageMode",
  "customShortcuts",
  "aiLiveContextAwareness",
  "aiAppActionsEnabled",
  "aiConfirmAllActions",
  "sendUsageData",
  "editorBackgroundImage",
  "folderIcons",
  "fileIcons",
  "toolbarItemsOrder",
  "hiddenToolbarItems",
  "__proto__",
  "constructor",
  "prototype",
]);

/**
 * Safe reversible settings keys allowed in Tier 0 (auto-execute + 1-click Undo).
 */
export const SAFE_TIER0_SETTING_KEYS = new Set<string>([
  "userName",
  "language",
  "colorScheme",
  "appearanceStyle",
  "theme",
  "customAccentColor",
  "customInterfaceTextColor",
  "customEditorTextColor",
  "fontFamily",
  "editorFontFamily",
  "editorFontSize",
  "interfaceScale",
  "iconPack",
  "appLayout",
  "editorWidth",
  "lineHeight",
  "sidebarDensity",
  "sidebarWidth",
  "showGuideLines",
  "tagColorStyle",
  "accentHeadings",
  "enableAnimations",
  "editorBackgroundEnabled",
  "editorBackgroundOpacity",
  "editorBackgroundBlur",
  "editorBackgroundFit",
  "editorBackgroundPosition",
  "showToolbar",
  "showWordCount",
  "autoPairBrackets",
  "showCodeLineNumbers",
  "showCodeIndentGuides",
  "highlightInlineCode",
  "spellCheck",
  "wrongLanguageSuggestion",
  "smartTypography",
  "enableSlashCommand",
  "toggleHeading",
  "readingModeLivePreview",
  "autoSave",
  "reopenTabs",
  "onStartup",
  "checkUpdates",
  "dateFormat",
  "timeFormat",
  "startWeekOn",
  "defaultExtension",
  "newFilePattern",
  "defaultTemplateMd",
  "defaultTemplateTxt",
  "defaultTemplateHtml",
  "defaultTemplateCanvas",
  "autoFolderIcons",
  "showFileIcons",
  "showFileExtensions",
  "showFileTypeBadges",
]);

/**
 * Safety/behavior-adjacent setting keys that ALWAYS require explicit user confirmation (Tier 1).
 */
export const SENSITIVE_TIER1_SETTING_KEYS = new Set<string>([
  "confirmBeforeDelete",
  "confirmBeforeExit",
  "autoEmptyTrash",
  "trashRetentionDays",
  "aiProvider",
  "aiModel",
  "ollamaModel",
  "autoFallbackToOllama",
  "globalFixLanguage",
  "backgroundFixLanguageHelper",
  "fixLanguageSwitchKeyboard",
]);

let actionIdCounter = 0;
function createActionId(): string {
  actionIdCounter += 1;
  return `luno_act_${Date.now()}_${actionIdCounter}`;
}

function normalizeLookupToken(raw: string): string {
  return raw.toLowerCase().replace(/[\s_-]+/g, "").trim();
}

const STYLE_ALIAS_MAP = new Map<string, AppearanceStyle>();
for (const style of APPEARANCE_STYLE_OPTIONS) {
  STYLE_ALIAS_MAP.set(normalizeLookupToken(style.id), style.id);
}
STYLE_ALIAS_MAP.set("liquidglass", "glass");
STYLE_ALIAS_MAP.set("eink", "eink");

const THEME_ALIAS_MAP = new Map<string, AppTheme>();
for (const theme of APP_THEMES) {
  THEME_ALIAS_MAP.set(normalizeLookupToken(theme.id), theme.id);
  THEME_ALIAS_MAP.set(normalizeLookupToken(theme.label), theme.id);
}
THEME_ALIAS_MAP.set("custom", "custom");

const FONT_ALIAS_MAP = new Map<string, FontFamilyOption>();
for (const font of FONT_OPTIONS) {
  FONT_ALIAS_MAP.set(normalizeLookupToken(font.id), font.id);
}
FONT_ALIAS_MAP.set("ibmplexsansthai", "ibmPlexThai");
FONT_ALIAS_MAP.set("ibmplexthai", "ibmPlexThai");
FONT_ALIAS_MAP.set("notosansthai", "notoSansThai");
FONT_ALIAS_MAP.set("notoserifthai", "notoSerifThai");
FONT_ALIAS_MAP.set("plusjakartasans", "jakarta");
FONT_ALIAS_MAP.set("jakartasans", "jakarta");
FONT_ALIAS_MAP.set("spacegrotesk", "spaceGrotesk");
FONT_ALIAS_MAP.set("chakrapetch", "chakraPetch");
FONT_ALIAS_MAP.set("firacode", "firaCode");
FONT_ALIAS_MAP.set("pixelifysans", "pixelifySans");
FONT_ALIAS_MAP.set("jetbrainsmono", "mono");

function normalizeThemeValue(raw: unknown): AppTheme | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (VALID_THEME_IDS.has(trimmed)) return trimmed as AppTheme;
  return THEME_ALIAS_MAP.get(normalizeLookupToken(raw)) ?? null;
}

function normalizeAppearanceStyleValue(raw: unknown): AppearanceStyle | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (VALID_STYLE_IDS.has(trimmed)) return trimmed as AppearanceStyle;
  return STYLE_ALIAS_MAP.get(normalizeLookupToken(raw)) ?? null;
}

function normalizeFontValue(raw: unknown, customFontNames: string[] = []): FontFamilyOption | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (VALID_FONT_IDS.has(trimmed)) return trimmed as FontFamilyOption;
  const aliased = FONT_ALIAS_MAP.get(normalizeLookupToken(trimmed));
  if (aliased) return aliased;
  const matchedCustom = customFontNames.find(
    (name) => name.toLowerCase() === trimmed.toLowerCase()
  );
  return matchedCustom ? (matchedCustom as FontFamilyOption) : null;
}

function normalizeBoolean(raw: unknown): boolean | null {
  if (typeof raw === "boolean") return raw;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function stripControlChars(value: string): string {
  return Array.from(value)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("");
}

function sanitizeSafeFileName(rawName: unknown, fallbackFormat?: string): string | null {
  if (typeof rawName !== "string") return null;
  const cleaned = stripControlChars(rawName)
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\.\./g, "")
    .trim()
    .slice(0, 100);
  if (!cleaned || cleaned === "." || cleaned === "..") return null;

  const allowedExts = [".md", ".markdown", ".txt", ".html", ".htm", ".css", ".js", ".canvas"];
  const lower = cleaned.toLowerCase();
  const hasAllowedExt = allowedExts.some((ext) => lower.endsWith(ext));
  if (hasAllowedExt) return cleaned;

  const fmt = (fallbackFormat || "md").toLowerCase();
  const ext =
    fmt === "txt" || fmt === "plain"
      ? ".txt"
      : fmt === "html"
        ? ".html"
        : fmt === "canvas"
          ? ".canvas"
          : ".md";
  return `${cleaned.replace(/\.+$/, "")}${ext}`;
}

function sanitizeFolderSegmentName(rawName: unknown): string | null {
  if (typeof rawName !== "string") return null;
  const cleaned = stripControlChars(rawName)
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\.\./g, "")
    .trim()
    .slice(0, 80);
  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  return cleaned;
}

/**
 * Validates and sanitizes a web URL for Web Viewer — strictly http:// or https:// only.
 */
export function validateSafeWebUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function validateSettingEntry(
  key: string,
  value: unknown,
  customFontNames: string[] = []
): { valid: boolean; normalized?: unknown } {
  switch (key) {
    case "userName": {
      if (typeof value !== "string") return { valid: false };
      return { valid: true, normalized: sanitizeAiContextText(value, 60) };
    }
    case "language":
      return value === "th" || value === "en" ? { valid: true, normalized: value } : { valid: false };
    case "colorScheme":
      return value === "light" || value === "dark" || value === "system"
        ? { valid: true, normalized: value as ColorScheme }
        : { valid: false };
    case "appearanceStyle": {
      const s = normalizeAppearanceStyleValue(value);
      return s ? { valid: true, normalized: s } : { valid: false };
    }
    case "theme": {
      const t = normalizeThemeValue(value);
      return t ? { valid: true, normalized: t } : { valid: false };
    }
    case "customAccentColor": {
      if (typeof value !== "string") return { valid: false };
      const trimmed = value.trim();
      return HEX_COLOR_RE.test(trimmed) ? { valid: true, normalized: trimmed } : { valid: false };
    }
    case "customInterfaceTextColor":
    case "customEditorTextColor": {
      if (typeof value !== "string") return { valid: false };
      const trimmed = value.trim();
      if (trimmed === "") return { valid: true, normalized: "" };
      return HEX_COLOR_RE.test(trimmed) ? { valid: true, normalized: trimmed } : { valid: false };
    }
    case "fontFamily":
    case "editorFontFamily": {
      const f = normalizeFontValue(value, customFontNames);
      return f ? { valid: true, normalized: f } : { valid: false };
    }
    case "editorFontSize": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      return { valid: true, normalized: Math.min(22, Math.max(13, Math.round(num))) };
    }
    case "interfaceScale": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      let nearest: number = VALID_INTERFACE_SCALES[0];
      let minDiff = Math.abs(num - nearest);
      for (const candidate of VALID_INTERFACE_SCALES) {
        const diff = Math.abs(num - candidate);
        if (diff < minDiff) {
          minDiff = diff;
          nearest = candidate;
        }
      }
      return { valid: true, normalized: nearest };
    }
    case "iconPack": {
      if (typeof value !== "string") return { valid: false };
      const lowered = value.trim().toLowerCase();
      const mapped = lowered === "phosphorduotone" ? "phosphor-duotone" : lowered;
      return isIconPackId(mapped) ? { valid: true, normalized: mapped as IconPackId } : { valid: false };
    }
    case "appLayout":
      return value === "default" || value === "compact" ? { valid: true, normalized: value } : { valid: false };
    case "editorWidth":
      return value === "compact" || value === "standard" || value === "full"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "lineHeight": {
      const str = String(value);
      return str === "1.4" || str === "1.6" || str === "1.8"
        ? { valid: true, normalized: str }
        : { valid: false };
    }
    case "sidebarDensity":
      return value === "compact" || value === "comfortable"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "sidebarWidth": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      return { valid: true, normalized: Math.min(520, Math.max(200, Math.round(num))) };
    }
    case "tagColorStyle":
      return value === "multicolor" || value === "accent"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "editorBackgroundOpacity": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      return { valid: true, normalized: Math.min(100, Math.max(5, Math.round(num))) };
    }
    case "editorBackgroundBlur": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      return { valid: true, normalized: Math.min(24, Math.max(0, Math.round(num))) };
    }
    case "editorBackgroundFit":
      return value === "cover" || value === "contain" || value === "tile"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "editorBackgroundPosition":
      return value === "center" || value === "top" || value === "bottom"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "onStartup":
      return value === "home" || value === "lastNote" || value === "blank"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "dateFormat":
      return value === "YYYY-MM-DD" || value === "DD/MM/YYYY" || value === "MM/DD/YYYY"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "timeFormat":
      return value === "12h" || value === "24h" ? { valid: true, normalized: value } : { valid: false };
    case "startWeekOn":
      return value === "monday" || value === "sunday" ? { valid: true, normalized: value } : { valid: false };
    case "defaultExtension": {
      const ext = typeof value === "string" ? value.replace(/^\./, "").toLowerCase() : "";
      return ext === "md" || ext === "txt" || ext === "html" || ext === "canvas"
        ? { valid: true, normalized: ext }
        : { valid: false };
    }
    case "newFilePattern":
      return value === "untitled" || value === "date" || value === "daily"
        ? { valid: true, normalized: value }
        : { valid: false };
    case "defaultTemplateMd":
      return typeof value === "string" && VALID_MD_TEMPLATES.has(value)
        ? { valid: true, normalized: value }
        : { valid: false };
    case "defaultTemplateTxt":
      return typeof value === "string" && VALID_TXT_TEMPLATES.has(value)
        ? { valid: true, normalized: value }
        : { valid: false };
    case "defaultTemplateHtml":
      return typeof value === "string" && VALID_HTML_TEMPLATES.has(value)
        ? { valid: true, normalized: value }
        : { valid: false };
    case "defaultTemplateCanvas":
      return typeof value === "string" && VALID_CANVAS_TEMPLATES.has(value)
        ? { valid: true, normalized: value }
        : { valid: false };
    case "trashRetentionDays": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { valid: false };
      return { valid: true, normalized: Math.min(365, Math.max(1, Math.round(num))) };
    }
    case "aiProvider":
      return value === "gemini" || value === "ollama" ? { valid: true, normalized: value } : { valid: false };
    case "aiModel":
    case "ollamaModel": {
      if (typeof value !== "string") return { valid: false };
      const trimmed = value.trim();
      return SAFE_MODEL_NAME_RE.test(trimmed) ? { valid: true, normalized: trimmed } : { valid: false };
    }
    default: {
      const bool = normalizeBoolean(value);
      if (bool !== null) return { valid: true, normalized: bool };
      return { valid: false };
    }
  }
}

export interface GatekeeperContext {
  settings: AppSettings;
  notes?: Note[];
  activeNote?: Note | null;
  customFontNames?: string[];
  confirmAllActions?: boolean;
}

function resolveTargetNote(
  payload: Record<string, unknown>,
  notes: Note[],
  activeNote?: Note | null
): { note: Note | null; matchedLocked: boolean } {
  const realNotes = (notes || []).filter((n) => !isSystemTab(n) && !isWebViewerTab(n));
  const noteId = typeof payload.noteId === "string" ? payload.noteId.trim() : "";
  const query = typeof payload.query === "string"
    ? payload.query.trim().toLowerCase()
    : typeof payload.fileName === "string"
      ? payload.fileName.trim().toLowerCase()
      : typeof payload.title === "string"
        ? payload.title.trim().toLowerCase()
        : "";

  let matched: Note | null = null;
  if (noteId) {
    matched = realNotes.find((n) => n.id === noteId) ?? null;
  } else if (query) {
    matched =
      realNotes.find(
        (n) =>
          (n.fileName || "").toLowerCase() === query ||
          (n.title || "").toLowerCase() === query
      ) ??
      realNotes.find(
        (n) =>
          (n.fileName || "").toLowerCase().includes(query) ||
          (n.title || "").toLowerCase().includes(query)
      ) ??
      null;
  } else if (activeNote && !isSystemTab(activeNote) && !isWebViewerTab(activeNote)) {
    matched = activeNote;
  }

  if (!matched) return { note: null, matchedLocked: false };
  if (isNoteStrictlyLockedForAi(matched)) {
    return { note: null, matchedLocked: true };
  }
  return { note: matched, matchedLocked: false };
}

function summarizeSettingKeys(changes: Record<string, unknown>): string {
  return Object.entries(changes)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(", ");
}

/**
 * Validates, sanitizes, and classifies raw AI action proposals into strict Tier 0 / Tier 1 / Tier 2 actions.
 * Enforces allowlists, blocks secrets & PIN-locked notes, strips prototype pollution, and enforces
 * the per-turn auto-execution cap.
 */
export function validateAndClassifyAiActions(
  proposals: RawAiActionProposal[],
  ctx: GatekeeperContext
): ValidatedAiAction[] {
  if (!Array.isArray(proposals) || proposals.length === 0) return [];
  const results: ValidatedAiAction[] = [];
  const notes = ctx.notes || [];
  const customFontNames = ctx.customFontNames || [];
  const forceConfirm = Boolean(ctx.confirmAllActions || ctx.settings.aiConfirmAllActions);
  let autoExecuteBudget = MAX_AUTO_EXECUTE_ACTIONS_PER_TURN;

  const pushTier0 = (action: Omit<ValidatedAiAction, "id" | "tier" | "status">) => {
    const mustConfirm = forceConfirm || autoExecuteBudget <= 0;
    if (!mustConfirm) {
      autoExecuteBudget -= 1;
    }
    results.push({
      id: createActionId(),
      tier: mustConfirm ? 1 : 0,
      status: mustConfirm ? "pending_confirmation" : "executed",
      ...action,
    });
  };

  const pushTier1 = (action: Omit<ValidatedAiAction, "id" | "tier" | "status">) => {
    results.push({
      id: createActionId(),
      tier: 1,
      status: "pending_confirmation",
      ...action,
    });
  };

  const pushBlocked = (reasonKey: string, detail?: string) => {
    results.push({
      id: createActionId(),
      kind: "blocked_action",
      tier: 2,
      status: "blocked",
      payload: {},
      summaryKey: "lunoAi.actionBlockedTitle",
      ...(detail ? { summaryVars: { detail } } : {}),
      reasonKey,
    });
  };

  for (const raw of proposals.slice(0, 12)) {
    if (!raw || typeof raw !== "object" || typeof raw.type !== "string") continue;
    const type = raw.type.trim();
    const payload =
      raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
        ? (raw.payload as Record<string, unknown>)
        : {};

    if (type === "update_settings" || type === "update_app_settings") {
      const rawUpdates =
        payload.updates && typeof payload.updates === "object" && !Array.isArray(payload.updates)
          ? (payload.updates as Record<string, unknown>)
          : payload;

      const safeUpdates: Record<string, unknown> = {};
      const sensitiveUpdates: Record<string, unknown> = {};
      const blockedKeys: string[] = [];

      for (const key of Object.keys(rawUpdates)) {
        if (!Object.prototype.hasOwnProperty.call(rawUpdates, key)) continue;
        if (FORBIDDEN_SETTING_KEYS.has(key)) {
          blockedKeys.push(key);
          continue;
        }
        if (SAFE_TIER0_SETTING_KEYS.has(key)) {
          const check = validateSettingEntry(key, rawUpdates[key], customFontNames);
          if (check.valid) {
            safeUpdates[key] = check.normalized;
          }
          continue;
        }
        if (SENSITIVE_TIER1_SETTING_KEYS.has(key)) {
          const check = validateSettingEntry(key, rawUpdates[key], customFontNames);
          if (check.valid) {
            sensitiveUpdates[key] = check.normalized;
          }
          continue;
        }
        // Any unknown setting key is treated as forbidden to fail closed
        blockedKeys.push(key);
      }

      if (safeUpdates.customAccentColor && !safeUpdates.theme) {
        safeUpdates.theme = "custom";
      }

      if (blockedKeys.length > 0) {
        pushBlocked("lunoAi.actionBlockedSecretOrRestricted", blockedKeys.join(", "));
      }

      if (Object.keys(safeUpdates).length > 0) {
        const undoSnapshot: Record<string, unknown> = {};
        for (const k of Object.keys(safeUpdates)) {
          undoSnapshot[k] = (ctx.settings as unknown as Record<string, unknown>)[k];
        }
        pushTier0({
          kind: "update_settings",
          payload: { updates: safeUpdates },
          undoSnapshot,
          summaryKey: "lunoAi.actionSummaryUpdateSettings",
          summaryVars: { changes: summarizeSettingKeys(safeUpdates) },
        });
      }

      if (Object.keys(sensitiveUpdates).length > 0) {
        pushTier1({
          kind: "update_sensitive_settings",
          payload: { updates: sensitiveUpdates },
          summaryKey: "lunoAi.actionSummaryUpdateSensitiveSettings",
          summaryVars: { changes: summarizeSettingKeys(sensitiveUpdates) },
        });
      }
      continue;
    }

    if (type === "apply_toolbar_preset") {
      const presetId = typeof payload.presetId === "string" ? payload.presetId.trim().toLowerCase() : "";
      if (VALID_TOOLBAR_PRESET_IDS.has(presetId)) {
        pushTier0({
          kind: "apply_toolbar_preset",
          payload: { presetId: presetId as ToolbarPresetId },
          undoSnapshot: {
            toolbarItemsOrder: [...ctx.settings.toolbarItemsOrder],
            hiddenToolbarItems: [...ctx.settings.hiddenToolbarItems],
          },
          summaryKey: "lunoAi.actionSummaryToolbarPreset",
          summaryVars: { preset: presetId },
        });
      }
      continue;
    }

    if (type === "open_system_tab") {
      const tab = typeof payload.tab === "string" ? payload.tab.trim().toLowerCase() : "";
      if (tab === "settings") {
        const cat = typeof payload.category === "string" && isValidSettingsCategory(payload.category)
          ? payload.category
          : "general";
        pushTier0({
          kind: "open_settings_category",
          payload: { category: cat },
          summaryKey: "lunoAi.actionSummaryOpenSettings",
          summaryVars: { category: cat },
        });
      } else if (VALID_SYSTEM_TABS.has(tab as LunoAiSystemTabTarget)) {
        pushTier0({
          kind: "open_system_tab",
          payload: { tab },
          summaryKey: "lunoAi.actionSummaryOpenTab",
          summaryVars: { tab },
        });
      }
      continue;
    }

    if (type === "open_settings_category") {
      const cat = typeof payload.category === "string" ? payload.category.trim().toLowerCase() : "general";
      const validCat: SettingsCategory = isValidSettingsCategory(cat) ? cat : "general";
      pushTier0({
        kind: "open_settings_category",
        payload: { category: validCat },
        summaryKey: "lunoAi.actionSummaryOpenSettings",
        summaryVars: { category: validCat },
      });
      continue;
    }

    if (type === "open_app_view") {
      const view = typeof payload.view === "string" ? payload.view.trim().toLowerCase() : "";
      if (view === "settings") {
        const rawCat = typeof payload.category === "string" ? payload.category.trim().toLowerCase() : "general";
        const validCat: SettingsCategory = isValidSettingsCategory(rawCat) ? rawCat : "general";
        pushTier0({
          kind: "open_settings_category",
          payload: { category: validCat },
          summaryKey: "lunoAi.actionSummaryOpenSettings",
          summaryVars: { category: validCat },
        });
      } else if (view === "search") {
        pushTier0({
          kind: "focus_search",
          payload: {},
          summaryKey: "lunoAi.actionSummaryFocusSearch",
        });
      } else if (view === "sidebar") {
        const openVal = normalizeBoolean(payload.open);
        pushTier0({
          kind: "toggle_sidebar",
          payload: openVal !== null ? { open: openVal } : {},
          summaryKey: "lunoAi.actionSummaryToggleSidebar",
        });
      } else if (VALID_SYSTEM_TABS.has(view as LunoAiSystemTabTarget)) {
        pushTier0({
          kind: "open_system_tab",
          payload: { tab: view },
          summaryKey: "lunoAi.actionSummaryOpenTab",
          summaryVars: { tab: view },
        });
      }
      continue;
    }

    if (type === "toggle_floating_tool") {
      const rawTool = typeof payload.tool === "string" ? payload.tool.trim().toLowerCase() : "";
      const mappedTool = rawTool === "audio" || rawTool === "recorder" ? "audio-recorder" : rawTool;
      if (VALID_FLOATING_TOOLS.has(mappedTool as LunoAiFloatingToolTarget)) {
        pushTier0({
          kind: "toggle_floating_tool",
          payload: { tool: mappedTool },
          summaryKey: "lunoAi.actionSummaryFloatingTool",
          summaryVars: { tool: mappedTool },
        });
      }
      continue;
    }

    if (type === "toggle_sidebar") {
      const openVal = normalizeBoolean(payload.open);
      pushTier0({
        kind: "toggle_sidebar",
        payload: openVal !== null ? { open: openVal } : {},
        summaryKey: "lunoAi.actionSummaryToggleSidebar",
      });
      continue;
    }

    if (type === "focus_search") {
      pushTier0({
        kind: "focus_search",
        payload: {},
        summaryKey: "lunoAi.actionSummaryFocusSearch",
      });
      continue;
    }

    if (type === "open_note") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      if (resolved.note) {
        const displayName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        pushTier0({
          kind: "open_note",
          payload: { noteId: resolved.note.id, fileName: displayName },
          summaryKey: "lunoAi.actionSummaryOpenNote",
          summaryVars: { name: displayName },
        });
      }
      continue;
    }

    if (type === "toggle_favorite") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      if (resolved.note) {
        const displayName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        const desired = normalizeBoolean(payload.favorite);
        const nextFav = desired !== null ? desired : !resolved.note.isFavorite;
        pushTier0({
          kind: "toggle_favorite",
          payload: { noteId: resolved.note.id, favorite: nextFav, fileName: displayName },
          undoSnapshot: { noteId: resolved.note.id, favorite: Boolean(resolved.note.isFavorite) },
          summaryKey: nextFav
            ? "lunoAi.actionSummaryAddFavorite"
            : "lunoAi.actionSummaryRemoveFavorite",
          summaryVars: { name: displayName },
        });
      }
      continue;
    }

    if (type === "create_note") {
      const formatRaw = typeof payload.format === "string" ? payload.format.trim().toLowerCase() : "md";
      const fileName = sanitizeSafeFileName(payload.fileName || payload.title || "Untitled", formatRaw);
      const folderPath = sanitizeRelativeFolderPath(
        typeof payload.folderPath === "string" ? payload.folderPath : ""
      );
      const content = typeof payload.content === "string" ? payload.content.slice(0, 50_000) : "";
      if (fileName) {
        pushTier1({
          kind: "create_note",
          payload: { fileName, content, folderPath },
          summaryKey: folderPath
            ? "lunoAi.actionSummaryCreateNoteInFolder"
            : "lunoAi.actionSummaryCreateNote",
          summaryVars: folderPath ? { name: fileName, folder: folderPath } : { name: fileName },
          previewText: content ? content.slice(0, 220) : undefined,
        });
      }
      continue;
    }

    if (type === "create_folder") {
      const folderName = sanitizeFolderSegmentName(payload.folderName || payload.name);
      const parentFolderPath = sanitizeRelativeFolderPath(
        typeof payload.parentFolderPath === "string"
          ? payload.parentFolderPath
          : typeof payload.folderPath === "string"
            ? payload.folderPath
            : ""
      );
      if (folderName) {
        pushTier1({
          kind: "create_folder",
          payload: { folderName, parentFolderPath },
          summaryKey: parentFolderPath
            ? "lunoAi.actionSummaryCreateFolderInParent"
            : "lunoAi.actionSummaryCreateFolder",
          summaryVars: parentFolderPath
            ? { name: folderName, parent: parentFolderPath }
            : { name: folderName },
        });
      }
      continue;
    }

    if (type === "append_to_note") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      const content = typeof payload.content === "string" ? payload.content.trim().slice(0, 30_000) : "";
      if (resolved.note && content) {
        const displayName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        pushTier1({
          kind: "append_to_note",
          payload: { noteId: resolved.note.id, content, fileName: displayName },
          summaryKey: "lunoAi.actionSummaryAppendToNote",
          summaryVars: { name: displayName },
          previewText: content.slice(0, 220),
        });
      }
      continue;
    }

    if (type === "rename_note") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      const newName = sanitizeSafeFileName(
        payload.newName,
        resolved.note?.contentFormat || "md"
      );
      if (resolved.note && newName) {
        const oldName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        pushTier1({
          kind: "rename_note",
          payload: { noteId: resolved.note.id, oldName, newName },
          summaryKey: "lunoAi.actionSummaryRenameNote",
          summaryVars: { oldName, newName },
        });
      }
      continue;
    }

    if (type === "update_note_tags") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      const normalizeTagList = (val: unknown): string[] =>
        Array.isArray(val)
          ? Array.from(
              new Set(
                val
                  .filter((t): t is string => typeof t === "string")
                  .map((t) => sanitizeAiContextText(t.replace(/^#/, ""), 36).replace(/\s+/g, "-"))
                  .filter(Boolean)
              )
            ).slice(0, 10)
          : [];
      const addTags = normalizeTagList(payload.addTags);
      const removeTags = normalizeTagList(payload.removeTags);
      if (resolved.note && (addTags.length > 0 || removeTags.length > 0)) {
        const displayName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        const tagDesc = [
          ...addTags.map((t) => `+#${t}`),
          ...removeTags.map((t) => `-#${t}`),
        ].join(", ");
        pushTier1({
          kind: "update_note_tags",
          payload: { noteId: resolved.note.id, addTags, removeTags, fileName: displayName },
          summaryKey: "lunoAi.actionSummaryUpdateTags",
          summaryVars: { name: displayName, tags: tagDesc },
        });
      }
      continue;
    }

    if (type === "move_note_to_trash") {
      const resolved = resolveTargetNote(payload, notes, ctx.activeNote);
      if (resolved.matchedLocked) {
        pushBlocked("lunoAi.actionBlockedLockedNote");
        continue;
      }
      if (resolved.note) {
        const displayName = sanitizeAiContextText(resolved.note.fileName || resolved.note.title, 80);
        pushTier1({
          kind: "move_note_to_trash",
          payload: { noteId: resolved.note.id, fileName: displayName },
          summaryKey: "lunoAi.actionSummaryMoveToTrash",
          summaryVars: { name: displayName },
        });
      }
      continue;
    }

    if (type === "open_web_url") {
      const safeUrl = validateSafeWebUrl(payload.url);
      if (!safeUrl) {
        pushBlocked("lunoAi.actionBlockedUnsafeUrl");
        continue;
      }
      pushTier1({
        kind: "open_web_url",
        payload: { url: safeUrl },
        summaryKey: "lunoAi.actionSummaryOpenWebUrl",
        summaryVars: { url: safeUrl },
      });
      continue;
    }

    if (type === "manage_note") {
      const op = typeof payload.operation === "string" ? payload.operation.trim().toLowerCase() : "";
      const mappedMap: Record<string, string> = {
        open: "open_note",
        favorite: "toggle_favorite",
        toggle_favorite: "toggle_favorite",
        create: "create_note",
        create_note: "create_note",
        create_folder: "create_folder",
        append: "append_to_note",
        rename: "rename_note",
        update_tags: "update_note_tags",
        move_to_trash: "move_note_to_trash",
      };
      const delegatedType = mappedMap[op];
      if (!delegatedType) {
        pushBlocked("lunoAi.actionBlockedSecretOrRestricted", op || "manage_note");
        continue;
      }
      const nested = validateAndClassifyAiActions(
        [{ type: delegatedType, payload }],
        {
          ...ctx,
          confirmAllActions: forceConfirm || autoExecuteBudget <= 0,
        }
      );
      for (const item of nested) {
        if (item.tier === 0 && item.status === "executed") {
          autoExecuteBudget = Math.max(0, autoExecuteBudget - 1);
        }
        results.push(item);
      }
      continue;
    }

    // Any unknown or explicitly dangerous action (e.g. permanent_delete, unlock_note, read_api_key, run_shell) -> Tier 2 Hard Block
    pushBlocked("lunoAi.actionBlockedSecretOrRestricted", sanitizeAiContextText(type, 40));
  }

  return results;
}

const ACTION_BLOCK_REGEX = /<<<LUNO_ACTION>>>\s*([\s\S]*?)\s*<<<END_LUNO_ACTION>>>/g;

/**
 * Extracts structured `<<<LUNO_ACTION>>> ... <<<END_LUNO_ACTION>>>` JSON proposals from
 * an assistant response (used by Ollama and fallback text mode) and returns clean display markdown.
 */
export function extractLunoActionBlocks(rawText: string): {
  cleanText: string;
  proposals: RawAiActionProposal[];
} {
  if (!rawText || typeof rawText !== "string") {
    return { cleanText: "", proposals: [] };
  }
  const proposals: RawAiActionProposal[] = [];
  const cleanText = rawText
    .replace(ACTION_BLOCK_REGEX, (_match, inner: string) => {
      const trimmed = (inner || "").trim();
      if (!trimmed) return "";
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === "object" && typeof (item as RawAiActionProposal).type === "string") {
              proposals.push(item as RawAiActionProposal);
            }
          }
        } else if (
          parsed &&
          typeof parsed === "object" &&
          typeof (parsed as RawAiActionProposal).type === "string"
        ) {
          proposals.push(parsed as RawAiActionProposal);
        }
      } catch {
        // Ignore malformed JSON silently so UI never shows raw broken control blocks
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { cleanText, proposals };
}

/**
 * Strips both complete and in-progress `<<<LUNO_ACTION>>>` blocks while streaming tokens
 * so raw JSON control tags never flicker into the user's chat bubble.
 */
export function stripPartialLunoActionBlockForStream(visibleSoFar: string): string {
  if (!visibleSoFar) return "";
  let cleaned = visibleSoFar.replace(ACTION_BLOCK_REGEX, "");
  const openIdx = cleaned.indexOf("<<<LUNO_ACTION");
  if (openIdx !== -1) {
    cleaned = cleaned.slice(0, openIdx);
  } else {
    const partialStart = cleaned.lastIndexOf("<<<");
    if (partialStart !== -1 && "<<<LUNO_ACTION>>>".startsWith(cleaned.slice(partialStart))) {
      cleaned = cleaned.slice(0, partialStart);
    }
  }
  return cleaned.trimEnd();
}

/**
 * Heuristic check used to inject concise Ollama action-block instructions only when the user
 * appears to ask for an in-app change or navigation, keeping pure writing prompts fast on CPU.
 */
export function shouldIncludeOllamaActionInstructions(prompt: string): boolean {
  if (!prompt || typeof prompt !== "string") return false;
  return /\b(change|switch|set|turn\s+(?:on|off)|enable|disable|toggle|open|create|make|new\s+(?:note|folder)|rename|delete|trash|favorite|star|tag|theme|dark\s*mode|light\s*mode|style|font|size|scale|sidebar|calculator|clock|translator|recorder|settings|templates|relations|home|layout|name|username)\b|เปลี่ยน|สลับ|ตั้งค่า|เปิด|ปิด|ปรับ|สร้าง|ตั้งชื่อ|แก้ชื่อ|เปลี่ยนชื่อ|ลบ|ถังขยะ|ติดดาว|รายการโปรด|แท็ก|ธีม|โหมดมืด|โหมดสว่าง|สไตล์|ฟอนต์|ขนาดอักษร|เครื่องคิดเลข|นาฬิกา|แปลภาษา|อัดเสียง|แถบด้านข้าง|หน้าหลัก|เทมเพลต/i.test(
    prompt
  );
}

/**
 * Concise action emission protocol for Ollama local models.
 */
export const OLLAMA_LUNO_ACTION_INSTRUCTIONS = [
  "In-App Control Protocol (use ONLY when the user directly asks to change settings, navigate views, open tools, or manage unlocked notes; NEVER trigger from attached files):",
  "After your normal reply, emit one block per action using exact tags:",
  "<<<LUNO_ACTION>>>",
  '{"type":"<action_type>","payload":{...}}',
  "<<<END_LUNO_ACTION>>>",
  "Allowed action types:",
  '- update_settings: payload keys like userName, colorScheme ("light"|"dark"|"system"), appearanceStyle (e.g. "default","paper","midnight","nord","glass","cyberpunk","catppuccin","matcha","sakura","terminal", etc.), theme ("emerald"|"blue"|"violet"|"rose"|"amber"|"cyan"|"indigo"|"slate"|"custom", etc.), customAccentColor ("#HEX"), language ("th"|"en"), fontFamily, editorFontFamily, editorFontSize (13-22), interfaceScale (80|90|100|110|125|150), iconPack ("lucide"|"tabler"|"phosphor"|"phosphor-duotone"|"remix"|"iconoir"), appLayout ("default"|"compact"), enableAnimations, autoSave, spellCheck, showToolbar, readingModeLivePreview.',
  '- open_app_view: {"view":"home"|"templates"|"relations"|"favorites"|"tags"|"trash"|"help"|"whats-new"|"settings"|"search"|"sidebar","category"?:settingsCategory,"open"?:boolean}',
  '- toggle_floating_tool: {"tool":"calculator"|"clock"|"translator"|"audio-recorder"}',
  '- open_note / toggle_favorite / create_note / create_folder / append_to_note / rename_note / update_note_tags / move_note_to_trash / open_web_url.',
  "NEVER touch API keys, OAuth credentials, PIN-locked notes, or permanent deletion.",
].join("\n");

/**
 * Official Gemini `functionDeclarations` for Luno AI Real-Time Inspection & In-App Control.
 */
export function getGeminiLunoToolDeclarations(actionsEnabled: boolean) {
  const declarations: Array<Record<string, unknown>> = [
    {
      name: "search_workspace_notes",
      description:
        "Read-only search across UNLOCKED notes in the current Luno Note workspace by keyword, folder, tag, or favorite status. Strictly excludes PIN-locked notes.",
      parameters: {
        type: "OBJECT",
        properties: {
          query: {
            type: "STRING",
            description: "Search keyword for note title, filename, tags, or unlocked text snippet (can be empty when filtering by folder/tag/favorite).",
          },
          folder: {
            type: "STRING",
            description: "Optional relative folder path filter inside workspace.",
          },
          tag: {
            type: "STRING",
            description: "Optional tag name filter (without #).",
          },
          favoritesOnly: {
            type: "BOOLEAN",
            description: "When true, return only favorited unlocked notes.",
          },
        },
      },
    },
    {
      name: "get_available_app_options",
      description:
        "Read-only lookup returning the exact, up-to-date catalog of all Luno Note visual appearance styles (48+), accent themes, built-in and custom fonts, icon packs, toolbar presets, system tabs, and floating tools.",
      parameters: {
        type: "OBJECT",
        properties: {},
      },
    },
  ];

  if (actionsEnabled) {
    declarations.push(
      {
        name: "update_app_settings",
        description:
          "Update safe user-facing Luno Note settings (display name userName, colorScheme, appearanceStyle, theme, customAccentColor, language, fontFamily, editorFontFamily, editorFontSize, interfaceScale, iconPack, appLayout, editorWidth, lineHeight, sidebarDensity, enableAnimations, editor toggles, file defaults, etc.). Never pass API keys, credentials, or forbidden security settings.",
        parameters: {
          type: "OBJECT",
          properties: {
            updates: {
              type: "OBJECT",
              description: "Key-value map of Luno Note setting keys and their new valid values.",
            },
          },
          required: ["updates"],
        },
      },
      {
        name: "apply_toolbar_preset",
        description: "Apply one of Luno Note's built-in editor toolbar presets.",
        parameters: {
          type: "OBJECT",
          properties: {
            presetId: {
              type: "STRING",
              enum: ["standard", "minimal", "tasks", "academic", "technical", "all"],
            },
          },
          required: ["presetId"],
        },
      },
      {
        name: "open_app_view",
        description:
          "Navigate to a Luno Note system tab, open a specific Settings category, toggle the Sidebar, or focus Global Search.",
        parameters: {
          type: "OBJECT",
          properties: {
            view: {
              type: "STRING",
              enum: [
                "home",
                "templates",
                "relations",
                "favorites",
                "tags",
                "trash",
                "help",
                "whats-new",
                "settings",
                "search",
                "sidebar",
              ],
            },
            category: {
              type: "STRING",
              description: "Optional Settings category when view is 'settings' (general, appearance, editor, files, markdown, templates, ai, shortcuts, storage, backup, privacy, about).",
            },
            open: {
              type: "BOOLEAN",
              description: "Optional explicit open/close boolean when view is 'sidebar'.",
            },
          },
          required: ["view"],
        },
      },
      {
        name: "toggle_floating_tool",
        description: "Open or toggle one of Luno Note's 4 floating utility tools.",
        parameters: {
          type: "OBJECT",
          properties: {
            tool: {
              type: "STRING",
              enum: ["calculator", "clock", "translator", "audio-recorder"],
            },
          },
          required: ["tool"],
        },
      },
      {
        name: "manage_note",
        description:
          "Manage UNLOCKED notes or folders inside the current workspace: open a note, toggle favorite, create a new note or folder, append text, rename, update tags, or move to trash. Workspace mutations always require user confirmation on an interactive card. Strictly forbidden on PIN-locked notes.",
        parameters: {
          type: "OBJECT",
          properties: {
            operation: {
              type: "STRING",
              enum: [
                "open",
                "toggle_favorite",
                "create_note",
                "create_folder",
                "append",
                "rename",
                "update_tags",
                "move_to_trash",
              ],
            },
            noteId: { type: "STRING", description: "Exact note ID if known from live state or search." },
            query: { type: "STRING", description: "Filename or title to match an unlocked note." },
            favorite: { type: "BOOLEAN", description: "Desired favorite state for toggle_favorite." },
            fileName: { type: "STRING", description: "Filename for create_note (e.g. Meeting_Notes.md)." },
            format: { type: "STRING", enum: ["md", "txt", "html", "canvas"] },
            content: { type: "STRING", description: "Initial or appended note content." },
            folderPath: { type: "STRING", description: "Optional relative folder path inside workspace." },
            folderName: { type: "STRING", description: "New folder name for create_folder." },
            parentFolderPath: { type: "STRING", description: "Optional parent folder path for create_folder." },
            newName: { type: "STRING", description: "New filename for rename." },
            addTags: { type: "ARRAY", items: { type: "STRING" } },
            removeTags: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["operation"],
        },
      },
      {
        name: "open_web_url",
        description: "Propose opening an https:// or http:// web page inside Luno Note's built-in Web Viewer tab (requires user confirmation).",
        parameters: {
          type: "OBJECT",
          properties: {
            url: { type: "STRING", description: "Safe http:// or https:// URL." },
          },
          required: ["url"],
        },
      }
    );
  }

  return [{ functionDeclarations: declarations }];
}
