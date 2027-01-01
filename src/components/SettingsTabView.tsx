import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  SlidersHorizontal,
  Palette,
  Pencil,
  Folder,
  FileCode,
  LayoutTemplate,
  Keyboard,
  Database,
  Cloud,
  Lock,
  Info,
  Sun,
  Moon,
  Monitor,
  Eye,
  EyeOff,
  ExternalLink,
  RotateCcw,
  Check,
  X,
  Download,
  Key,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  Plug,
  Unplug,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  ChevronsDownUp,
  CodeXml,
  SquareCode,
  Quote,
  Minus,
  Table as TableIcon,
  Smile,
  Sticker,
  Calculator,
  Languages,
  Clock,
  Link2,
  ImagePlus,
  Video,
  Mic,
  Wrench,
  Underline as UnderlineIcon,
  Highlighter,
  Sparkles,
  Layers,
  Feather,
  BookOpen,
  LayoutGrid,
  Superscript as SuperscriptIcon,
  Subscript as SubscriptIcon,
  QrCode,
  Heading,
  Baseline,
  Type,
  ALargeSmall,
  AlignLeft,
  MoreHorizontal,
} from "@/components/shared/AppIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Heading1Icon } from "@/components/icons/Heading1Icon";
import { Heading2Icon } from "@/components/icons/Heading2Icon";
import { Heading3Icon } from "@/components/icons/Heading3Icon";
import { Heading4Icon } from "@/components/icons/Heading4Icon";
import { Heading5Icon } from "@/components/icons/Heading5Icon";
import { Heading6Icon } from "@/components/icons/Heading6Icon";
import { ListTodoIcon } from "@/components/icons/ListTodoIcon";
import { FootnoteIcon } from "@/components/icons/FootnoteIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import { requestGoogleDriveAuth, disconnectGoogleDrive, isGoogleDriveConnected, saveStoredClientId, getStoredClientId, getStoredUserProfile, getValidAccessToken, fetchGoogleUserProfile } from "@/lib/googleDriveAuth";
import { ensureWorkspacesRootOnly } from "@/lib/googleDriveApi";
import { useGoogleDriveSync } from "@/hooks/useGoogleDriveSync";
import { syncEngine, type OnNotesUpdatedCallback } from "@/lib/googleDriveSync";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { APP_THEMES, APPEARANCE_STYLE_OPTIONS, DEFAULT_HIDDEN_TOOLBAR_ITEMS, DEFAULT_TOOLBAR_ORDER, TOOLBAR_PRESETS, FONT_OPTIONS, applyCustomAccentCssVars, applyCustomTextColorCssVars, useAppSettings, useCustomFonts, useEditorBackground, type AppSettings, type AppTheme, type AppearanceStyle, type AppearanceStyleTone } from "@/hooks/useAppSettings";
import {
  TRICOLOR_THEME_PRESETS,
  harmonizeVisualThemePreviewStyle,
  harmonizeVisualThemePreviewValue,
  isTriColorTheme,
  resolveTriColorSet,
  resolveVisualThemeToneTarget,
  supportsVisualThemeTone,
} from "@/lib/visualThemeHarmony";
import { ColorPickerPanel } from "@/components/shared/ColorPickerPanel";
import { saveCustomFont, renameCustomFont, deleteCustomFont, getFontDisplayFileSize, type CustomFont } from "@/lib/customFontStore";
import {
  saveEditorBackgroundImage,
  clearEditorBackgroundImage,
  resolveWorkspaceImageBlob,
  getEditorBackgroundWorkspaceHandle,
} from "@/lib/editorBackgroundStore";
import { EditorBackgroundLayer } from "@/components/shared/EditorBackgroundLayer";
import { AiModelIcon } from "@/components/shared/AiModelIcon";
import { WorkspaceImagePickerDialog } from "@/components/editor/WorkspaceImagePickerDialog";
import { ICON_PACK_OPTIONS, IconPackId, TOOLBAR_ICON_MAP, getToolbarIcon } from "@/lib/iconPacks";
import { useTranslation } from "@/hooks/useTranslation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import { formatDate, formatTime, getDatePatternLabel } from "@/lib/dateTimeFormatter";
import {
  APP_VERSION,
  APP_AUTHOR,
  APP_AUTHOR_URL,
  APP_ABOUT_CREDIT,
  openExternalUrl,
} from "@/lib/appVersion";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { ShortcutsSection, ShortcutKeyRecorder } from "@/components/shared/ShortcutsSection";
import { formatShortcutDisplay, getEffectiveShortcut } from "@/lib/shortcuts";
import { AboutUpdateCard } from "@/components/shared/AboutUpdateCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { useCollectionSearchShortcut } from "@/components/shared/NoteCollectionPrimitives";
import { getScrollBehavior } from "@/lib/motion";
import { isSecretLikeMemory } from "@/lib/lunoAiActions";
import {
  buildSettingsSearchCatalog,
  searchSettingsCatalog,
  highlightTextSegments,
  type SettingsSearchItem,
} from "@/lib/settingsSearch";
import { exportWorkspaceBackupZip } from "@/lib/backupExporter";
import {
  fetchAvailableModels,
  clearExhaustedModels,
  clearStoredSupportedModels,
  getExhaustedModelsMap,
  pickLowerTierAvailableModel,
  type AvailableModelOption,
} from "@/lib/geminiApi";
import {
  fetchOllamaModels,
  sortOllamaModelsForDisplay,
  DEFAULT_OLLAMA_BASE_URL,
  RECOMMENDED_OLLAMA_MODELS,
  groupRecommendedOllamaModels,
  checkOllamaSystemInstalled,
  installAndSetupOllama,
  pullOllamaModel,
  cancelOllamaModelPull,
  deleteOllamaModel,
  getActiveOllamaPulls,
  type OllamaModelOption,
  type RecommendedOllamaModel,
} from "@/lib/ollamaApi";
import { cn } from "@/lib/utils";
import type { GlobalFixLanguageStatus, OllamaSetupProgressPayload } from "@/vite-env";

const TOOLBAR_TOOL_DEFS: Record<
  string,
  { labelKey: string; icon: any; categoryKey: string; locked?: boolean }
> = {
  undo: { labelKey: "editor.undo", icon: Undo2, categoryKey: "settings.toolCategoryHistory", locked: true },
  redo: { labelKey: "editor.redo", icon: Redo2, categoryKey: "settings.toolCategoryHistory", locked: true },
  heading: { labelKey: "editor.headings", icon: Heading, categoryKey: "settings.toolCategoryHeading" },
  fontFamily: { labelKey: "editor.fontFamily", icon: Type, categoryKey: "settings.toolCategoryInline" },
  fontSize: { labelKey: "editor.fontSize", icon: ALargeSmall, categoryKey: "settings.toolCategoryInline" },
  bold: { labelKey: "editor.bold", icon: Bold, categoryKey: "settings.toolCategoryInline" },
  italic: { labelKey: "editor.italic", icon: Italic, categoryKey: "settings.toolCategoryInline" },
  underline: { labelKey: "editor.underline", icon: UnderlineIcon, categoryKey: "settings.toolCategoryInline" },
  strike: { labelKey: "editor.strikethrough", icon: Strikethrough, categoryKey: "settings.toolCategoryInline" },
  highlight: { labelKey: "editor.highlight", icon: Highlighter, categoryKey: "settings.toolCategoryInline" },
  textColor: { labelKey: "editor.textColor", icon: Baseline, categoryKey: "settings.toolCategoryInline" },
  align: { labelKey: "editor.textAlign", icon: AlignLeft, categoryKey: "settings.toolCategoryInline" },
  superscript: { labelKey: "editor.superscript", icon: SuperscriptIcon, categoryKey: "settings.toolCategoryInline" },
  subscript: { labelKey: "editor.subscript", icon: SubscriptIcon, categoryKey: "settings.toolCategoryInline" },
  list: { labelKey: "editor.list", icon: List, categoryKey: "settings.toolCategoryList" },
  toggle: { labelKey: "editor.toggle", icon: ChevronsDownUp, categoryKey: "settings.toolCategoryBlock" },
  code: { labelKey: "editor.code", icon: CodeXml, categoryKey: "settings.toolCategoryBlock" },
  blockquote: { labelKey: "editor.blockquote", icon: Quote, categoryKey: "settings.toolCategoryBlock" },
  horizontalRule: { labelKey: "editor.horizontalRule", icon: Minus, categoryKey: "settings.toolCategoryBlock" },
  footnote: { labelKey: "editor.footnote", icon: FootnoteIcon, categoryKey: "settings.toolCategoryBlock" },
  table: { labelKey: "editor.insertTable", icon: TableIcon, categoryKey: "settings.toolCategoryBlock" },
  emoji: { labelKey: "editor.insertEmoji", icon: Smile, categoryKey: "settings.toolCategoryMedia" },
  sticker: { labelKey: "sticker.insertSticker", icon: Sticker, categoryKey: "settings.toolCategoryMedia" },
  calculator: { labelKey: "editor.calculator", icon: Calculator, categoryKey: "settings.toolCategoryMedia" },
  translator: { labelKey: "editor.translator", icon: Languages, categoryKey: "settings.toolCategoryMedia" },
  clock: { labelKey: "editor.clock", icon: Clock, categoryKey: "settings.toolCategoryMedia" },
  link: { labelKey: "editor.link", icon: Link2, categoryKey: "settings.toolCategoryMedia" },
  image: { labelKey: "editor.image", icon: ImagePlus, categoryKey: "settings.toolCategoryMedia" },
  video: { labelKey: "editor.video", icon: Video, categoryKey: "settings.toolCategoryMedia" },
  qrCode: { labelKey: "editor.qrCode", icon: QrCode, categoryKey: "settings.toolCategoryMedia" },
  audio: { labelKey: "editor.recordAudio", icon: Mic, categoryKey: "settings.toolCategoryMedia" },
  fixLanguage: { labelKey: "editor.fixLanguage", icon: Wrench, categoryKey: "settings.toolCategoryMedia" },
  aiAssistant: { labelKey: "settings.aiAssistant", icon: LunoAIIcon, categoryKey: "settings.toolCategoryAi" },
};

const FONT_SIZE_OPTIONS = Array.from({ length: 10 }, (_, i) => 13 + i);

const CUSTOM_TEXT_COLOR_PRESETS = [
  "#0f172a",
  "#1e293b",
  "#334155",
  "#3f3f46",
  "#451a03",
  "#14532d",
  "#1e3a8a",
  "#3b0764",
  "#f8fafc",
  "#e2e8f0",
  "#fef3c7",
  "#dcfce7",
  "#dbeafe",
  "#f3e8ff",
] as const;

import {
  type SettingsCategory,
  SETTINGS_CATEGORIES,
  isValidSettingsCategory,
} from "@/types/settingsCategory";

export {
  type SettingsCategory,
  SETTINGS_CATEGORIES,
  isValidSettingsCategory,
};

interface CategoryMeta {
  id: SettingsCategory;
  label: string;
  icon: any;
  isPro?: boolean;
  desc: string;
}

import type { Note } from "@/hooks/useNotes";

const VISUAL_THEMES_PER_PAGE = 8;
const ICON_PACKS_PER_PAGE = 3;
const SETTINGS_SELECT_TRIGGER_CLASS =
  "w-36 @xs:w-44 @sm:w-52 shrink-0 h-9 text-[13px] font-medium";

interface SettingsPaginationBarProps {
  testId: string;
  page: number;
  totalPages: number;
  statusLabel: string;
  prevLabel: string;
  nextLabel: string;
  prevIcon: React.ComponentType<{ className?: string }>;
  nextIcon: React.ComponentType<{ className?: string }>;
  getPageLabel: (pageNumber: number) => string;
  onPageChange: (nextPage: number) => void;
}

/** Shared pagination bar for Visual Theme and Icon Pack grids in SettingsTabView. */
function SettingsPaginationBar({
  testId,
  page,
  totalPages,
  statusLabel,
  prevLabel,
  nextLabel,
  prevIcon: PrevIcon,
  nextIcon: NextIcon,
  getPageLabel,
  onPageChange,
}: SettingsPaginationBarProps) {
  return (
    <div
      data-testid={testId}
      className="flex items-center justify-between gap-2 pt-3 mt-1"
    >
      <span className="text-[11px] text-muted-foreground tabular-nums">
        {statusLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(0, page - 1))}
          disabled={page === 0}
          className="h-6 w-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          aria-label={prevLabel}
        >
          <PrevIcon className="h-3.5 w-3.5" />
        </button>
        <div className="flex items-center gap-1.5 px-1.5">
          {Array.from({ length: totalPages }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onPageChange(idx)}
              className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                page === idx
                  ? "w-5 bg-primary"
                  : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60"
              }`}
              aria-label={getPageLabel(idx + 1)}
              aria-current={page === idx ? "page" : undefined}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages - 1, page + 1))}
          disabled={page === totalPages - 1}
          className="h-6 w-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          aria-label={nextLabel}
        >
          <NextIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface ThemeCardTonePopoverProps {
  style: (typeof APPEARANCE_STYLE_OPTIONS)[number];
  themeName: string;
  isSelected: boolean;
  activeTone: AppearanceStyleTone;
  accentTheme: AppTheme;
  customAccentColor: string;
  isEffectiveDark: boolean;
  onSelectTone: (styleId: AppearanceStyle, tone: AppearanceStyleTone) => void;
  t: ReturnType<typeof useTranslation>["t"];
}

function ThemeCardTonePopover({
  style,
  themeName,
  isSelected,
  activeTone,
  accentTheme,
  customAccentColor,
  isEffectiveDark,
  onSelectTone,
  t,
}: ThemeCardTonePopoverProps) {
  const [open, setOpen] = useState(false);
  const popoverContentRef = useRef<HTMLDivElement>(null);

  const modeKey = isEffectiveDark ? "dark" : "light";
  const triStyleId = isTriColorTheme(style.id) ? style.id : null;
  const triPalette = triStyleId ? TRICOLOR_THEME_PRESETS[triStyleId] : null;
  const recommendedColor =
    APP_THEMES.find((th) => th.id === style.recommendedTheme)?.color || style.accentPreview;
  const defaultTriColors = triPalette ? triPalette[style.recommendedTheme][modeKey] : null;

  const resolvedTone = isSelected
    ? resolveVisualThemeToneTarget(style.id, activeTone, accentTheme, customAccentColor)
    : { toneTheme: null };

  const effectiveDisplayPreset: AppTheme | null = !isSelected
    ? style.recommendedTheme
    : resolvedTone.toneTheme === "custom"
    ? null
    : resolvedTone.toneTheme ?? style.recommendedTheme;

  const triggerTriColors = triStyleId
    ? resolvedTone.toneTheme
      ? resolveTriColorSet(triStyleId, resolvedTone.toneTheme, resolvedTone.customHex, modeKey)
      : defaultTriColors
    : null;
  const triggerSolidColor =
    isSelected && resolvedTone.toneTheme
      ? resolvedTone.toneTheme === "custom"
        ? resolvedTone.customHex || customAccentColor
        : APP_THEMES.find((th) => th.id === resolvedTone.toneTheme)?.color || recommendedColor
      : recommendedColor;

  const hasOverriddenToneOnCard = isSelected && resolvedTone.toneTheme !== null;
  const activeToneLabel =
    activeTone === "default"
      ? t("settings.visualThemeToneDefault")
      : activeTone === "match-accent"
      ? t("settings.visualThemeToneFollowAccent")
      : t(`settings.theme${activeTone.charAt(0).toUpperCase() + activeTone.slice(1)}` as any);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-testid={`theme-card-tone-trigger-${style.id}`}
              data-tone-preview={triggerTriColors ? "tricolor" : "solid"}
              aria-label={`${themeName} - ${t("settings.visualThemeTone")}`}
              aria-expanded={open}
              onClick={(e) => e.stopPropagation()}
              style={triggerTriColors ? undefined : { backgroundColor: triggerSolidColor }}
              className={`absolute bottom-2.5 right-2.5 z-10 h-5 w-5 rounded-full overflow-hidden border border-black/15 dark:border-white/20 shadow-sm transition-all cursor-pointer ${
                isSelected || open
                  ? "opacity-100 hover:scale-110"
                  : "opacity-75 group-hover:opacity-100 focus-visible:opacity-100 hover:scale-110"
              }`}
            >
              {triggerTriColors && (
                <span className="flex h-full w-full -rotate-45 scale-125 pointer-events-none">
                  <span style={{ width: "46%", backgroundColor: triggerTriColors[0] }} />
                  <span style={{ width: "30%", backgroundColor: triggerTriColors[1] }} />
                  <span style={{ width: "24%", backgroundColor: triggerTriColors[2] }} />
                </span>
              )}
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          {isSelected
            ? `${t("settings.visualThemeTone")}: ${activeToneLabel}`
            : t("settings.visualThemeTone")}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        ref={popoverContentRef}
        tabIndex={-1}
        align="end"
        side="bottom"
        sideOffset={6}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          popoverContentRef.current?.focus({ preventScroll: true });
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
      >
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-foreground truncate">{themeName}</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              {t("settings.visualThemeTone")}
            </div>
          </div>
          {hasOverriddenToneOnCard && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-testid={`theme-card-tone-reset-${style.id}`}
                  aria-label={t("settings.resetToThemeDefault")}
                  onClick={() => onSelectTone(style.id, "default")}
                  className="h-6 w-6 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("settings.resetToThemeDefault")}</TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {APP_THEMES.map((th) => {
            const presetId = th.id as Exclude<typeof th.id, "custom">;
            const swatchLabel = t(
              `settings.theme${th.id.charAt(0).toUpperCase() + th.id.slice(1)}` as any
            );
            const triSet = triPalette ? triPalette[presetId]?.[modeKey] : null;
            const isToneSelected = effectiveDisplayPreset === presetId;

            return (
              <Tooltip key={th.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-testid={`theme-card-tone-${style.id}-${th.id}`}
                    data-tone-preview={triSet ? "tricolor" : "solid"}
                    aria-label={swatchLabel}
                    aria-pressed={isToneSelected}
                    style={triSet ? undefined : { backgroundColor: th.color }}
                    onClick={() => onSelectTone(style.id, presetId)}
                    className={`h-6 w-6 rounded-full overflow-hidden transition-all cursor-pointer border border-black/10 dark:border-white/15 justify-self-center ${
                      isToneSelected
                        ? "ring-2 ring-foreground ring-offset-2 ring-offset-popover scale-110 shadow-sm"
                        : "opacity-85 hover:opacity-100 hover:scale-105"
                    }`}
                  >
                    {triSet && (
                      <span className="flex h-full w-full -rotate-45 scale-125 pointer-events-none">
                        <span style={{ width: "46%", backgroundColor: triSet[0] }} />
                        <span style={{ width: "30%", backgroundColor: triSet[1] }} />
                        <span style={{ width: "24%", backgroundColor: triSet[2] }} />
                      </span>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{swatchLabel}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface SettingsTabViewProps {
  onClose?: () => void;
  initialCategory?: SettingsCategory;
  onCategoryChange?: (category: SettingsCategory) => void;
  notes?: Note[];
  onNotesUpdated?: OnNotesUpdatedCallback;
  openedFolderName?: string | null;
  folderPaths?: string[];
  onFoldersUpdated?: (folderPaths: string[]) => void;
  isCloudWorkspace?: boolean;
  onCloseWorkspace?: () => void;
  onOpenWebTab?: (url: string, initialTitle?: string) => void;
  onOpenWhatsNew?: () => void;
}

export default function SettingsTabView({
  onClose,
  initialCategory = "general",
  onCategoryChange,
  notes = [],
  onNotesUpdated,
  openedFolderName,
  folderPaths,
  onFoldersUpdated,
  isCloudWorkspace = false,
  onCloseWorkspace,
  onOpenWebTab,
  onOpenWhatsNew,
}: SettingsTabViewProps) {
  const { settings, updateSetting, updateSettings, applyAppearanceStyle, resetSettings } = useAppSettings();
  const handleSelectThemeCardTone = useCallback(
    (styleId: AppearanceStyle, tone: AppearanceStyleTone) => {
      const currentStyle = settings.appearanceStyle || "default";
      if (currentStyle === styleId) {
        updateSetting("appearanceStyleTone", tone);
        return;
      }

      const opt = APPEARANCE_STYLE_OPTIONS.find((o) => o.id === styleId);
      const update: Partial<AppSettings> = {
        appearanceStyle: styleId,
        appearanceStyleTone: tone,
        customInterfaceTextColor: "",
        customEditorTextColor: "",
      };
      if (opt?.recommendedColorScheme) {
        update.colorScheme = opt.recommendedColorScheme;
      }
      if (opt?.recommendedFontFamily) {
        update.fontFamily = opt.recommendedFontFamily;
        update.editorFontFamily = opt.recommendedEditorFontFamily || opt.recommendedFontFamily;
      }
      updateSettings(update);
    },
    [settings.appearanceStyle, updateSetting, updateSettings]
  );
  const { customFonts, refresh: refreshCustomFonts } = useCustomFonts();
  const { imageUrl: editorBgUrl, meta: editorBgMeta } = useEditorBackground(settings.editorBackgroundImage);
  const fontFileInputRef = useRef<HTMLInputElement>(null);
  const bgImageFileInputRef = useRef<HTMLInputElement>(null);
  const [fontToRename, setFontToRename] = useState<CustomFont | null>(null);
  const [fontRenameValue, setFontRenameValue] = useState("");
  const [fontToDelete, setFontToDelete] = useState<CustomFont | null>(null);
  const [isUploadingFont, setIsUploadingFont] = useState(false);
  const [isUploadingBgImage, setIsUploadingBgImage] = useState(false);
  const [bgWorkspacePickerOpen, setBgWorkspacePickerOpen] = useState(false);
  const [draftBgOpacity, setDraftBgOpacity] = useState<number | null>(null);
  const [draftBgBlur, setDraftBgBlur] = useState<number | null>(null);
  const effectiveBgOpacity = draftBgOpacity ?? settings.editorBackgroundOpacity;
  const effectiveBgBlur = draftBgBlur ?? settings.editorBackgroundBlur;

  const handleEditorBgFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploadingBgImage(true);
    try {
      const saved = await saveEditorBackgroundImage(file, file.name);
      updateSettings({
        editorBackgroundImage: saved.token,
        editorBackgroundEnabled: true,
      });
      toast({
        title: t("settings.editorBgSavedSuccess"),
        description: saved.meta.fileName,
      });
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : "";
      const descKey =
        code === "IMAGE_TOO_LARGE"
          ? "settings.editorBgTooLargeDesc"
          : code === "UNSUPPORTED_IMAGE_FORMAT"
          ? "settings.editorBgUnsupportedDesc"
          : "settings.editorBgSaveFailedDesc";
      toast({
        title: t("settings.editorBgSaveFailed"),
        description: t(descKey),
        variant: "destructive",
      });
    } finally {
      setIsUploadingBgImage(false);
      if (bgImageFileInputRef.current) {
        bgImageFileInputRef.current.value = "";
      }
    }
  };

  const handleSelectWorkspaceBgImage = async (targetNote: Note, relativePath: string, blobUrl?: string) => {
    setBgWorkspacePickerOpen(false);
    setIsUploadingBgImage(true);
    try {
      const fileName = targetNote.fileName || targetNote.title || "background.png";
      const fullPath = (targetNote as Note & { fullPath?: string }).fullPath;
      const blob = await resolveWorkspaceImageBlob({
        fileName,
        folderPath: targetNote.folderPath,
        relativePath,
        fullPath,
        content: targetNote.content,
        blobUrl,
        noteId: targetNote.id,
      });
      if (!blob) {
        throw new Error("LOAD_FAILED");
      }
      const saved = await saveEditorBackgroundImage(blob, fileName);
      updateSettings({
        editorBackgroundImage: saved.token,
        editorBackgroundEnabled: true,
      });
      toast({
        title: t("settings.editorBgSavedSuccess"),
        description: saved.meta.fileName,
      });
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : "";
      const descKey =
        code === "IMAGE_TOO_LARGE"
          ? "settings.editorBgTooLargeDesc"
          : code === "UNSUPPORTED_IMAGE_FORMAT"
          ? "settings.editorBgUnsupportedDesc"
          : "settings.editorBgSaveFailedDesc";
      toast({
        title: t("settings.editorBgSaveFailed"),
        description: t(descKey),
        variant: "destructive",
      });
    } finally {
      setIsUploadingBgImage(false);
    }
  };

  const handleRemoveEditorBgImage = async () => {
    await clearEditorBackgroundImage();
    updateSettings({
      editorBackgroundImage: "",
      editorBackgroundEnabled: false,
    });
    toast({
      title: t("settings.editorBgRemovedSuccess"),
      description: t("settings.editorBgRemovedSuccessDesc"),
    });
  };

  const handleFontFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploadingFont(true);
    try {
      const saved = await saveCustomFont(file);
      await refreshCustomFonts();
      toast({
        title: t("settings.fontUploadedSuccess"),
        description: (t("settings.fontUploadedSuccessDesc")).replace("{name}", saved.name),
      });
    } catch (err: any) {
      console.error("[CustomFont] Upload error:", err);
      toast({
        title: t("settings.fontUploadFailed"),
        description: err?.message || t("settings.fontUploadFailedDesc"),
        variant: "destructive",
      });
    } finally {
      setIsUploadingFont(false);
      if (event.target) event.target.value = "";
    }
  };

  const handleConfirmFontRename = async () => {
    if (!fontToRename) return;
    const newName = fontRenameValue.trim();
    if (!newName) return;

    try {
      await renameCustomFont(fontToRename.id, newName);
      await refreshCustomFonts();
      toast({
        title: t("settings.fontRenameSuccess"),
        description: (t("settings.fontRenameSuccessDesc")).replace("{name}", newName),
      });
      setFontToRename(null);
    } catch (err: any) {
      toast({
        title: t("settings.fontRenameFailed"),
        description: err?.message || t("settings.fontRenameFailedDesc"),
        variant: "destructive",
      });
    }
  };

  const handleConfirmFontDelete = async () => {
    if (!fontToDelete) return;
    const deletedName = fontToDelete.name;
    try {
      await deleteCustomFont(fontToDelete.id);
      if (settings.fontFamily === fontToDelete.id) {
        updateSetting("fontFamily", "inter");
      }
      if (settings.editorFontFamily === fontToDelete.id) {
        updateSetting("editorFontFamily", "inter");
      }
      await refreshCustomFonts();
      toast({
        title: t("settings.fontDeletedSuccess"),
        description: (t("settings.fontDeletedSuccessDesc")).replace("{name}", deletedName),
      });
      setFontToDelete(null);
    } catch (err: any) {
      toast({
        title: t("settings.fontDeleteFailed"),
        description: err?.message || t("settings.fontDeleteFailedDesc"),
        variant: "destructive",
      });
    }
  };
  const { t, language } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(() => {
    if (isValidSettingsCategory(initialCategory) && initialCategory !== "general") return initialCategory;
    try {
      const saved = localStorage.getItem("luno_last_settings_category");
      if (isValidSettingsCategory(saved)) return saved;
    } catch { /* ignore */ }
    return isValidSettingsCategory(initialCategory) ? initialCategory : "general";
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [highlightedSettingId, setHighlightedSettingId] = useState<string | null>(null);
  const [showAllThemes, setShowAllThemes] = useState(false);
  const [themePage, setThemePage] = useState(() => {
    const idx = APPEARANCE_STYLE_OPTIONS.findIndex(
      (s) => s.id === (settings.appearanceStyle || "default")
    );
    return idx >= 0 ? Math.floor(idx / VISUAL_THEMES_PER_PAGE) : 0;
  });
  const [showAllIconPacks, setShowAllIconPacks] = useState(false);
  const [iconPackPage, setIconPackPage] = useState(() => {
    const idx = ICON_PACK_OPTIONS.findIndex(
      (p) => p.id === (settings.iconPack || "lucide")
    );
    return idx >= 0 ? Math.floor(idx / ICON_PACKS_PER_PAGE) : 0;
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const idx = APPEARANCE_STYLE_OPTIONS.findIndex(
      (s) => s.id === (settings.appearanceStyle || "default")
    );
    if (idx >= 0) {
      setThemePage(Math.floor(idx / VISUAL_THEMES_PER_PAGE));
    }
  }, [settings.appearanceStyle]);

  useEffect(() => {
    const idx = ICON_PACK_OPTIONS.findIndex(
      (p) => p.id === (settings.iconPack || "lucide")
    );
    if (idx >= 0) {
      setIconPackPage(Math.floor(idx / ICON_PACKS_PER_PAGE));
    }
  }, [settings.iconPack]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const prevInitialCategoryRef = useRef<SettingsCategory>(initialCategory);

  useCollectionSearchShortcut(searchInputRef);

  useEffect(() => {
    if (isValidSettingsCategory(initialCategory)) {
      setActiveCategory(initialCategory);
      try {
        localStorage.setItem("luno_last_settings_category", initialCategory);
      } catch { /* ignore */ }
      if (prevInitialCategoryRef.current !== initialCategory) {
        prevInitialCategoryRef.current = initialCategory;
        setSearchQuery("");
      }
    }
  }, [initialCategory]);

  const handleSelectCategory = useCallback(
    (catId: SettingsCategory, options?: { keepHighlight?: boolean }) => {
      if (!isValidSettingsCategory(catId)) return;
      setActiveCategory(catId);
      setSearchQuery("");
      if (!options?.keepHighlight) {
        setHighlightedSettingId(null);
      }
      try {
        localStorage.setItem("luno_last_settings_category", catId);
      } catch { /* ignore */ }
      onCategoryChange?.(catId);
    },
    [onCategoryChange]
  );
  const [showApiKey, setShowApiKey] = useState(false);
  const [showPollinationsApiKey, setShowPollinationsApiKey] = useState(false);
  const [newAiMemoryInput, setNewAiMemoryInput] = useState("");
  const [editingAiMemoryIndex, setEditingAiMemoryIndex] = useState<number | null>(null);
  const [editingAiMemoryValue, setEditingAiMemoryValue] = useState("");
  const [clearAiMemoryDialogOpen, setClearAiMemoryDialogOpen] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [resetDefaultsDialogOpen, setResetDefaultsDialogOpen] = useState(false);
  const [ollamaModelToDelete, setOllamaModelToDelete] = useState<string | null>(null);
  const [osUsername, setOsUsername] = useState<string>("");
  const [userNameValue, setUserNameValue] = useState<string>(() => settings.userName || "");
  const [globalFixLanguageStatus, setGlobalFixLanguageStatus] = useState<GlobalFixLanguageStatus | null>(null);
  const [fixLangShortcutError, setFixLangShortcutError] = useState<string | null>(null);
  const fixLangShortcutDisplay = formatShortcutDisplay(
    getEffectiveShortcut("fixLanguage", settings.customShortcuts)
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemPrefersDark(mq.matches);
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const effectiveAppIsDark =
    settings.colorScheme === "dark" ||
    (settings.colorScheme === "system" && systemPrefersDark);

  const isElectronDesktop = Boolean(window.electronAPI?.configureGlobalFixLanguage);
  const globalFixLanguageConflict = Boolean(
    globalFixLanguageStatus?.enabled && !globalFixLanguageStatus?.registered
  );

  useEffect(() => {
    const getStatus = window.electronAPI?.getGlobalFixLanguageStatus;
    if (!getStatus) {
      setGlobalFixLanguageStatus(null);
      return;
    }
    let cancelled = false;
    const onStatusEvent = (event: Event) => {
      const customEvent = event as CustomEvent<GlobalFixLanguageStatus>;
      if (!cancelled && customEvent.detail) {
        setGlobalFixLanguageStatus(customEvent.detail);
      }
    };
    window.addEventListener("luno:fix-language-status", onStatusEvent);

    const timer = window.setTimeout(() => {
      void getStatus()
        .then((status) => {
          if (!cancelled) {
            setGlobalFixLanguageStatus(status);
          }
        })
        .catch(() => {
          if (!cancelled) setGlobalFixLanguageStatus(null);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("luno:fix-language-status", onStatusEvent);
    };
  }, [settings.globalFixLanguage, settings.backgroundFixLanguageHelper, settings.customShortcuts?.fixLanguage, activeCategory]);

  useEffect(() => {
    const electronAPI = (window as unknown as { electronAPI?: { getOsUserInfo?: () => Promise<{ username?: string }> } }).electronAPI;
    if (electronAPI?.getOsUserInfo) {
      electronAPI
        .getOsUserInfo()
        .then((info) => {
          if (info?.username) {
            setOsUsername(info.username);
          }
        })
        .catch((err) => {
          console.warn("Failed to get OS user info:", err);
        });
    }
  }, []);

  useEffect(() => {
    setUserNameValue(settings.userName || "");
  }, [settings.userName]);

  const { status: syncStatus, userProfile, lastSyncedAt, folderStructure, triggerSync } = useGoogleDriveSync();
  const appUpdate = useAppUpdate();

  // Whenever user navigates to storage category, ensure userProfile matches latest Google userinfo
  useEffect(() => {
    if (activeCategory === "storage" && isGoogleDriveConnected()) {
      const stored = getStoredUserProfile();
      if (stored?.email && !userProfile?.email) {
        syncEngine.setUserProfile(stored);
      }
      void (async () => {
        try {
          const token = await getValidAccessToken();
          if (token) {
            const freshProfile = await fetchGoogleUserProfile(token);
            if (freshProfile?.email) {
              syncEngine.setUserProfile(freshProfile);
            }
          }
        } catch {
          // ignore
        }
      })();
    }
  }, [activeCategory]);

  // Additional local state matching the design
  const [draggedToolbarIndex, setDraggedToolbarIndex] = useState<number | null>(null);
  const [dragOverToolbarIndex, setDragOverToolbarIndex] = useState<number | null>(null);
  const [availableModels, setAvailableModels] = useState<AvailableModelOption[]>([
    { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", isExhausted: false, isSupported: false },
    { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", isExhausted: false, isSupported: false },
    { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", isExhausted: false, isSupported: false },
    { id: "gemini-2.0-flash-lite", name: "Gemini 2.0 Flash Lite", isExhausted: false, isSupported: false },
    { id: "gemini-1.5-pro", name: "Gemini 1.5 Pro", isExhausted: false, isSupported: false },
    { id: "gemini-1.5-flash", name: "Gemini 1.5 Flash", isExhausted: false, isSupported: false },
  ]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const modelFetchSeqRef = useRef(0);
  const currentAiModelRef = useRef(settings.aiModel);
  currentAiModelRef.current = settings.aiModel;
  const prevGeminiApiKeyRef = useRef(settings.geminiApiKey);
  const [ollamaModels, setOllamaModels] = useState<OllamaModelOption[]>([]);
  const [ollamaConnected, setOllamaConnected] = useState(false);
  const [ollamaInstalled, setOllamaInstalled] = useState(false);
  const [isLoadingOllama, setIsLoadingOllama] = useState(false);
  const [activeOllamaPulls, setActiveOllamaPulls] = useState<Record<string, OllamaSetupProgressPayload>>({});
  const [uninstallingOllamaModels, setUninstallingOllamaModels] = useState<Record<string, boolean>>({});
  const [expandedOllamaGroups, setExpandedOllamaGroups] = useState<Record<string, boolean>>({});
  const recommendedOllamaGroups = useMemo(() => groupRecommendedOllamaModels(RECOMMENDED_OLLAMA_MODELS), []);
  const [isExportingBackup, setIsExportingBackup] = useState(false);

  const loadAiModels = useCallback(async (manualRefresh = false) => {
    const seq = ++modelFetchSeqRef.current;
    setIsLoadingModels(true);
    const startedAt = Date.now();
    try {
      const models = await fetchAvailableModels(settings.geminiApiKey);
      if (models && models.length > 0 && isMountedRef.current && seq === modelFetchSeqRef.current) {
        setAvailableModels(models);

        const selectedModel = currentAiModelRef.current;
        if (selectedModel && selectedModel !== "auto") {
          const selectedOption = models.find((m) => m.id === selectedModel);
          const hasUsableModel = models.some((m) => m.isSupported && !m.isExhausted);
          if (hasUsableModel && (!selectedOption || !selectedOption.isSupported || selectedOption.isExhausted)) {
            const nextModel = pickLowerTierAvailableModel(selectedModel, models);
            if (nextModel && nextModel !== selectedModel) {
              updateSetting("aiModel", nextModel);
            }
          }
        }
      }
    } catch {
      // ignore
    } finally {
      if (manualRefresh && settings.enableAnimations !== false) {
        const remaining = 500 - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise((resolve) => setTimeout(resolve, remaining));
        }
      }
      if (isMountedRef.current && seq === modelFetchSeqRef.current) {
        setIsLoadingModels(false);
      }
    }
  }, [settings.geminiApiKey, settings.enableAnimations, updateSetting]);

  const isMountedRef = useRef(true);
  const attachedActivePullsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadOllamaModels = useCallback(async (customUrl?: string, manualRefresh = false) => {
    setIsLoadingOllama(true);
    const startedAt = Date.now();
    try {
      const [status, installed] = await Promise.all([
        fetchOllamaModels(customUrl ?? settings.ollamaBaseUrl ?? DEFAULT_OLLAMA_BASE_URL),
        checkOllamaSystemInstalled(),
      ]);
      if (!isMountedRef.current) return;
      setOllamaConnected(status.connected);
      setOllamaModels(sortOllamaModelsForDisplay(status.models));
      setOllamaInstalled(status.connected || installed);
    } catch {
      if (!isMountedRef.current) return;
      setOllamaConnected(false);
      setOllamaModels([]);
    } finally {
      if (manualRefresh && settings.enableAnimations !== false) {
        const remaining = 500 - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise((resolve) => setTimeout(resolve, remaining));
        }
      }
      if (isMountedRef.current) {
        setIsLoadingOllama(false);
      }
    }
  }, [settings.ollamaBaseUrl, settings.enableAnimations]);

  const handleOneClickOllamaSetup = useCallback(async (requestedModel: string) => {
    const targetModel = (requestedModel || "qwen2.5:3b").trim();
    if (activeOllamaPulls[targetModel] || attachedActivePullsRef.current.has(targetModel)) return;
    const targetUrl = settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL;
    attachedActivePullsRef.current.add(targetModel);

    setActiveOllamaPulls((prev) => ({
      ...prev,
      [targetModel]: {
        stage: ollamaConnected ? "pulling" : ollamaInstalled ? "starting" : "downloading",
        percent: 0,
        model: targetModel,
      },
    }));

    try {
      const res = ollamaConnected
        ? await pullOllamaModel(targetUrl, targetModel)
        : await installAndSetupOllama(targetUrl, targetModel);

      if (res.canceled || res.error === "CANCELED") {
        return;
      }

      if (!res.ok) {
        const errCode = res.error || "";
        const lowerErr = errCode.toLowerCase();
        const isNetworkInterrupted =
          lowerErr.includes("max retries exceeded") ||
          lowerErr.includes("context canceled") ||
          lowerErr.includes("pull_incomplete") ||
          lowerErr.includes("read tcp") ||
          lowerErr.includes("wsarecv") ||
          lowerErr.includes("eof") ||
          lowerErr.includes("timeout") ||
          lowerErr.includes("reset");
        const friendlyError =
          errCode === "INVALID_URL"
            ? t("settings.ollamaInvalidUrlError")
            : isNetworkInterrupted
            ? t("settings.ollamaNetworkInterruptedDesc", { model: targetModel })
            : errCode === "CONNECTION_FAILED" || errCode === "START_FAILED" || errCode === "INSTALL_FAILED" || !errCode
            ? t("settings.ollamaConnectionError", { url: targetUrl })
            : errCode;
        toast({
          variant: "destructive",
          title: t("settings.ollamaSetupErrorTitle"),
          description: friendlyError,
        });
        return;
      }

      await loadOllamaModels(targetUrl);
      updateSetting("ollamaModel", targetModel);
      updateSetting("aiProvider", "ollama");
      toast({
        title: t("settings.ollamaSetupSuccessTitle"),
        description: t("settings.ollamaSetupSuccessDesc", { model: targetModel }),
      });
    } finally {
      attachedActivePullsRef.current.delete(targetModel);
      if (isMountedRef.current) {
        setActiveOllamaPulls((prev) => {
          const next = { ...prev };
          delete next[targetModel];
          return next;
        });
      }
    }
  }, [
    activeOllamaPulls,
    settings.ollamaBaseUrl,
    ollamaConnected,
    ollamaInstalled,
    loadOllamaModels,
    updateSetting,
    t,
  ]);

  useEffect(() => {
    if (activeCategory !== "ai") return;
    const applyProgress = (progress: OllamaSetupProgressPayload) => {
      if (!progress || !isMountedRef.current) return;
      setActiveOllamaPulls((prev) => {
        if (progress.model) {
          const existing = prev[progress.model];
          if (!existing) return prev;
          const prevPct = existing.stage === progress.stage ? (existing.percent ?? 0) : 0;
          const nextPct = Math.max(prevPct, progress.percent ?? 0);
          return {
            ...prev,
            [progress.model]: {
              ...progress,
              percent: nextPct,
            },
          };
        }
        // System-level stage (downloading / installing / starting Ollama itself): only update models not yet in pulling stage
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        let changed = false;
        const next: Record<string, OllamaSetupProgressPayload> = { ...prev };
        for (const k of keys) {
          const cur = prev[k];
          if (cur.stage === "pulling" || cur.stage === "ready") continue;
          const prevPct = cur.stage === progress.stage ? (cur.percent ?? 0) : 0;
          const nextPct = Math.max(prevPct, progress.percent ?? 0);
          next[k] = {
            ...cur,
            stage: progress.stage,
            percent: nextPct,
          };
          changed = true;
        }
        return changed ? next : prev;
      });
    };

    const unsubscribeIpc = window.electronAPI?.onOllamaSetupProgress?.(applyProgress);
    const handleDevProgress = (e: Event) => {
      const custom = e as CustomEvent<OllamaSetupProgressPayload>;
      if (custom.detail) {
        applyProgress(custom.detail);
      }
    };
    window.addEventListener("luno:ollama-setup-progress", handleDevProgress);

    // Restore any in-flight downloads if the user navigated away from AI Settings and returned
    void getActiveOllamaPulls().then((activeList) => {
      if (!isMountedRef.current || activeList.length === 0) return;
      const targetUrl = settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL;
      setActiveOllamaPulls((prev) => {
        const next = { ...prev };
        for (const item of activeList) {
          if (item.model && !next[item.model]) {
            next[item.model] = item;
          }
        }
        return next;
      });
      for (const item of activeList) {
        const modelId = item.model;
        if (!modelId || attachedActivePullsRef.current.has(modelId)) continue;
        attachedActivePullsRef.current.add(modelId);
        void pullOllamaModel(targetUrl, modelId)
          .then(async (res) => {
            if (!isMountedRef.current) return;
            if (res.ok) {
              await loadOllamaModels(targetUrl);
            }
          })
          .finally(() => {
            attachedActivePullsRef.current.delete(modelId);
            if (!isMountedRef.current) return;
            setActiveOllamaPulls((cur) => {
              const updated = { ...cur };
              delete updated[modelId];
              return updated;
            });
          });
      }
    });

    return () => {
      unsubscribeIpc?.();
      window.removeEventListener("luno:ollama-setup-progress", handleDevProgress);
    };
  }, [activeCategory, settings.ollamaBaseUrl, loadOllamaModels]);

  const handleCancelOllamaPull = useCallback(async (modelId: string) => {
    attachedActivePullsRef.current.delete(modelId);
    setActiveOllamaPulls((prev) => {
      const next = { ...prev };
      delete next[modelId];
      return next;
    });
    await cancelOllamaModelPull(modelId);
  }, []);

  const handleDeleteOllamaModel = useCallback(async (modelId: string) => {
    if (uninstallingOllamaModels[modelId]) return;
    const targetUrl = settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL;
    setUninstallingOllamaModels((prev) => ({ ...prev, [modelId]: true }));
    try {
      const res = await deleteOllamaModel(targetUrl, modelId);
      if (!res.ok) {
        toast({
          variant: "destructive",
          title: t("settings.ollamaUninstallErrorTitle"),
          description: res.error || t("settings.ollamaConnectionError", { url: targetUrl }),
        });
        return;
      }
      await loadOllamaModels(targetUrl);
      if (settings.ollamaModel === modelId) {
        updateSetting("ollamaModel", "auto");
      }
      toast({
        title: t("settings.ollamaUninstallSuccessTitle"),
        description: t("settings.ollamaUninstallSuccessDesc", { model: modelId }),
      });
    } finally {
      setUninstallingOllamaModels((prev) => {
        const next = { ...prev };
        delete next[modelId];
        return next;
      });
    }
  }, [
    uninstallingOllamaModels,
    settings.ollamaBaseUrl,
    settings.ollamaModel,
    loadOllamaModels,
    updateSetting,
    t,
  ]);

  useEffect(() => {
    if (prevGeminiApiKeyRef.current !== settings.geminiApiKey) {
      prevGeminiApiKeyRef.current = settings.geminiApiKey;
      clearExhaustedModels();
      clearStoredSupportedModels();
    }
    if (activeCategory !== "ai") return;
    const timer = setTimeout(() => {
      void loadAiModels();
    }, 250);
    return () => clearTimeout(timer);
  }, [activeCategory, settings.geminiApiKey, loadAiModels]);

  useEffect(() => {
    if (activeCategory === "ai") {
      void loadOllamaModels();
    }
  }, [activeCategory, loadOllamaModels]);

  useEffect(() => {
    const handleQuotaChange = (event: Event) => {
      const detail = (event as CustomEvent<{ model?: string; unsupported?: boolean }>).detail;
      const exhaustedMap = getExhaustedModelsMap();
      setAvailableModels((prev) =>
        prev.map((m) => ({
          ...m,
          isExhausted: Boolean(exhaustedMap[m.id]),
          isSupported: detail?.unsupported && detail.model === m.id ? false : m.isSupported,
        }))
      );
      void loadAiModels();
    };
    window.addEventListener("luno_gemini_quota_changed", handleQuotaChange);
    return () => {
      window.removeEventListener("luno_gemini_quota_changed", handleQuotaChange);
    };
  }, [loadAiModels]);

  const handleExportBackup = async () => {
    if (isExportingBackup) return;
    if (!notes || notes.length === 0) {
      toast({
        variant: "destructive",
        title: t("settings.backupFailedTitle"),
        description: t("uiMisc.noNotesToExport"),
      });
      return;
    }

    setIsExportingBackup(true);
    toast({
      title: t("settings.backupStartedTitle"),
      description: t("settings.backupStartedDesc"),
    });

    try {
      const result = await exportWorkspaceBackupZip({
        notes,
        workspaceName: openedFolderName || undefined,
        folderPaths,
        dateFormat: settings.dateFormat,
      });

      if (result.success) {
        toast({
          title: t("settings.backupSuccessTitle"),
          description: t("settings.backupSuccessDesc", { count: result.count }),
        });
      } else if (!result.canceled) {
        toast({
          variant: "destructive",
          title: t("settings.backupFailedTitle"),
          description: result.error || t("settings.backupFailedDesc"),
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: t("settings.backupFailedTitle"),
        description: err?.message || t("settings.backupFailedDesc"),
      });
    } finally {
      setIsExportingBackup(false);
    }
  };

  const pack = settings?.iconPack || "lucide";

  const categories = [
    { id: "general" as SettingsCategory, iconKey: "general", label: t("settings.catGeneralTitle"), desc: t("settings.catGeneralDesc") },
    { id: "appearance" as SettingsCategory, iconKey: "appearance", label: t("settings.catAppearanceTitle"), desc: t("settings.catAppearanceDesc") },
    { id: "editor" as SettingsCategory, iconKey: "editorCat", label: t("settings.catEditorTitle"), desc: t("settings.catEditorDesc") },
    { id: "files" as SettingsCategory, iconKey: "folder", label: t("settings.catFilesTitle"), desc: t("settings.catFilesDesc") },
    { id: "markdown" as SettingsCategory, iconKey: "fileCode", label: t("settings.catMarkdownTitle"), desc: t("settings.catMarkdownDesc") },
    { id: "templates" as SettingsCategory, iconKey: "templates", label: t("settings.catTemplatesTitle"), desc: t("settings.catTemplatesDesc") },
    { id: "ai" as SettingsCategory, iconKey: "ai", label: t("settings.catAiTitle"), desc: t("settings.catAiDesc") },
    { id: "shortcuts" as SettingsCategory, iconKey: "shortcuts", label: t("settings.catShortcutsTitle"), desc: t("settings.catShortcutsDesc") },
    { id: "storage" as SettingsCategory, iconKey: "storage", label: t("settings.catStorageTitle"), desc: t("settings.catStorageDesc") },
    { id: "backup" as SettingsCategory, iconKey: "backup", label: t("settings.catBackupTitle"), desc: t("settings.catBackupDesc") },
    { id: "privacy" as SettingsCategory, iconKey: "privacy", label: t("settings.catPrivacyTitle"), desc: t("settings.catPrivacyDesc") },
    { id: "about" as SettingsCategory, iconKey: "about", label: t("settings.catAboutTitle"), desc: t("settings.catAboutDesc") },
  ];

  const safeActiveCategory: SettingsCategory = isValidSettingsCategory(activeCategory)
    ? activeCategory
    : isValidSettingsCategory(initialCategory)
    ? initialCategory
    : "general";

  const currentCategory = categories.find((c) => c.id === safeActiveCategory) || categories[0];

  useEffect(() => {
    const activeBtn = navScrollRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeBtn?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [safeActiveCategory]);

  const isSearching = searchQuery.trim().length > 0;
  const driveConnected = isGoogleDriveConnected();
  const toolbarToolLabelKeys = useMemo(
    () => Object.values(TOOLBAR_TOOL_DEFS).map((def) => def.labelKey),
    []
  );

  const searchCatalog = useMemo(
    () =>
      buildSettingsSearchCatalog({
        language,
        settings,
        osUsername,
        customFonts,
        isElectronDesktop,
        backgroundHelperSupported: Boolean(globalFixLanguageStatus?.backgroundHelperSupported),
        availableModels,
        ollamaModels,
        isGoogleDriveConnected: driveConnected,
        toolbarToolLabelKeys,
        appVersion: APP_VERSION,
      }),
    [
      language,
      settings,
      osUsername,
      customFonts,
      isElectronDesktop,
      globalFixLanguageStatus?.backgroundHelperSupported,
      availableModels,
      ollamaModels,
      driveConnected,
      toolbarToolLabelKeys,
    ]
  );

  const searchResults = useMemo(
    () => searchSettingsCatalog(searchCatalog, searchQuery),
    [searchCatalog, searchQuery]
  );

  const safeSearchIndex =
    searchResults.orderedMatches.length > 0
      ? Math.max(0, Math.min(activeSearchIndex, searchResults.orderedMatches.length - 1))
      : -1;

  useEffect(() => {
    setActiveSearchIndex(0);
  }, [searchQuery]);

  useEffect(() => {
    if (!highlightedSettingId || isSearching) return;
    let clearTimer: number | undefined;
    const rafId = window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (container) {
        const escapedId =
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(highlightedSettingId)
            : highlightedSettingId.replace(/"/g, '\\"');
        const target = container.querySelector<HTMLElement>(`[data-setting-id="${escapedId}"]`);
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({
            behavior: getScrollBehavior(),
            block: "center",
          });
        }
      }
      clearTimer = window.setTimeout(() => {
        setHighlightedSettingId((prev) => (prev === highlightedSettingId ? null : prev));
      }, 2200);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (clearTimer !== undefined) window.clearTimeout(clearTimer);
    };
  }, [highlightedSettingId, safeActiveCategory, isSearching]);

  const handleSelectSearchResult = useCallback(
    (item: SettingsSearchItem) => {
      if (item.targetId === "appearance-visual-theme") {
        const q = searchQuery.trim().toLowerCase();
        const matchedIdx = q
          ? APPEARANCE_STYLE_OPTIONS.findIndex((s) => {
              const name = t(s.nameKey as any).toLowerCase();
              const desc = t(s.descKey as any).toLowerCase();
              return s.id.toLowerCase().includes(q) || name.includes(q) || desc.includes(q);
            })
          : -1;
        if (matchedIdx >= 0) {
          setShowAllThemes(false);
          setThemePage(Math.floor(matchedIdx / VISUAL_THEMES_PER_PAGE));
        }
      } else if (item.targetId === "appearance-icon-pack") {
        const q = searchQuery.trim().toLowerCase();
        const matchedIdx = q
          ? ICON_PACK_OPTIONS.findIndex((p) => {
              const name = t(p.nameKey as any).toLowerCase();
              const desc = t(p.descKey as any).toLowerCase();
              return (
                p.id.toLowerCase().includes(q) ||
                p.author.toLowerCase().includes(q) ||
                name.includes(q) ||
                desc.includes(q)
              );
            })
          : -1;
        if (matchedIdx >= 0) {
          setShowAllIconPacks(false);
          setIconPackPage(Math.floor(matchedIdx / ICON_PACKS_PER_PAGE));
        }
      }
      setHighlightedSettingId(item.targetId);
      handleSelectCategory(item.category, { keepHighlight: true });
    },
    [handleSelectCategory, searchQuery, t]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = searchResults.orderedMatches.length;
    if (e.key === "ArrowDown" && isSearching && total > 0) {
      e.preventDefault();
      const next = (safeSearchIndex + 1) % total;
      setActiveSearchIndex(next);
      const row = scrollContainerRef.current?.querySelector<HTMLElement>(
        `[data-search-result-index="${next}"]`
      );
      if (row && typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ behavior: getScrollBehavior(), block: "nearest" });
      }
    } else if (e.key === "ArrowUp" && isSearching && total > 0) {
      e.preventDefault();
      const next = (safeSearchIndex - 1 + total) % total;
      setActiveSearchIndex(next);
      const row = scrollContainerRef.current?.querySelector<HTMLElement>(
        `[data-search-result-index="${next}"]`
      );
      if (row && typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ behavior: getScrollBehavior(), block: "nearest" });
      }
    } else if (e.key === "Enter" && isSearching && safeSearchIndex >= 0) {
      const targetMatch = searchResults.orderedMatches[safeSearchIndex];
      if (targetMatch) {
        e.preventDefault();
        handleSelectSearchResult(targetMatch.item);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (searchQuery) {
        setSearchQuery("");
      } else {
        searchInputRef.current?.blur();
      }
    }
  };

  const getSettingHighlightClass = (id: string) =>
    highlightedSettingId === id
      ? "ring-2 ring-primary/60 ring-offset-4 ring-offset-card bg-primary/[0.08] rounded-xl transition-all duration-300"
      : "transition-all duration-300";

  const renderHighlightedText = (text: string) => {
    const segments = highlightTextSegments(text, searchQuery);
    return segments.map((seg, idx) =>
      seg.highlight ? (
        <mark
          key={idx}
          className="bg-primary/[0.18] text-primary font-semibold rounded-sm px-0.5"
        >
          {seg.text}
        </mark>
      ) : (
        <span key={idx}>{seg.text}</span>
      )
    );
  };

  const SearchIcon = getToolbarIcon("search", pack);
  const ClearSearchIcon = getToolbarIcon("x", pack);
  const ChevronRightIcon = getToolbarIcon("chevronRight", pack);
  const ChevronLeftIcon = getToolbarIcon("chevronLeft", pack);
  const ChevronDownIcon = getToolbarIcon("chevronDown", pack);

  const handleSave = () => {
    setSavedSuccess(true);
    toast({
      title: t("settings.saveSuccess"),
      description: t("settings.saveSuccessDesc"),
    });
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleReset = () => {
    setResetDefaultsDialogOpen(false);
    resetSettings();
    toast({
      title: t("settings.resetSuccessTitle"),
      description: t("settings.resetSuccessDesc"),
    });
  };

  return (
    <TooltipProvider delayDuration={150}>
      <div
        data-settings-view="true"
        className="@container flex-1 min-h-0 h-full w-full max-h-full flex flex-col bg-background text-foreground overflow-hidden select-none"
      >
        {/* Main 2-Column Responsive Content View */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col @md:flex-row overflow-hidden">
          {/* Left Navigation Category Column (Collapses to horizontal scrollable nav below @md) */}
          <nav
            data-settings-nav="true"
            aria-label={t("settings.title")}
            className="w-full @md:w-56 border-b @md:border-b-0 @md:border-r border-border/50 bg-card/30 flex flex-col shrink-0 select-none"
          >
            <div className="px-4 py-3 @md:px-5 @md:py-3.5 border-b border-border/40 font-bold text-lg text-foreground flex items-center justify-between">
              <h1 className="text-lg font-bold leading-none">{t("settings.title")}</h1>
            </div>

            {/* Settings Search Box */}
            <div className="px-2 pt-2 pb-0.5 @md:pb-1 shrink-0">
              <div
                data-settings-search-box="true"
                className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3 border border-sidebar-border/40 hover:border-primary/60 focus-within:border-primary transition-all shadow-none group"
              >
                <SearchIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  ref={searchInputRef}
                  data-settings-search="true"
                  type="text"
                  placeholder={t("settings.searchPlaceholder")}
                  aria-label={t("settings.searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full min-w-0 bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    className="p-0.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                    aria-label={t("home.clearSearch")}
                  >
                    <ClearSearchIcon className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div
              ref={navScrollRef}
              data-settings-nav-scroll="true"
              className="flex flex-row @md:flex-col @md:flex-1 w-full min-w-0 min-h-0 overflow-x-auto @md:overflow-x-hidden @md:overflow-y-auto p-2 @md:p-2.5 gap-1 @md:gap-0 @md:space-y-1 nav-strip-scrollbar overscroll-contain"
              onWheel={(e) => {
                const el = e.currentTarget;
                if (e.deltaY !== 0 && Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
                  el.scrollLeft += e.deltaY;
                }
              }}
            >
              {categories.map((cat) => {
                const Icon = getToolbarIcon(cat.iconKey, pack);
                const isActive = !isSearching && safeActiveCategory === cat.id;
                const matchCount = searchResults.countsByCategory[cat.id] || 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`shrink-0 @md:w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                      isActive
                        ? "bg-primary/10 text-primary font-semibold shadow-sm"
                        : isSearching && matchCount === 0
                        ? "text-muted-foreground/50 hover:text-foreground hover:bg-foreground/[0.04]"
                        : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive
                            ? "text-primary"
                            : isSearching && matchCount > 0
                            ? "text-primary/80"
                            : "text-muted-foreground/70"
                        }`}
                      />
                      <span className="truncate">{cat.label}</span>
                    </div>
                    {isSearching && matchCount > 0 && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-primary/[0.12] text-primary text-[10px] font-semibold tabular-nums leading-none">
                        {matchCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Content Panel View */}
          <main
            data-settings-main="true"
            className="@container flex-1 min-h-0 min-w-0 flex flex-col bg-background/50 overflow-hidden"
          >
            {/* Category Header */}
            <div
              data-settings-header="true"
              className="px-4 py-3.5 @sm:px-6 @md:px-8 @md:py-4 border-b border-border/40 bg-card/20 shrink-0"
            >
              <div key={isSearching ? "__search__" : safeActiveCategory} className="luno-section-enter min-w-0">
                <h2 className="text-lg @md:text-xl font-bold tracking-tight text-foreground truncate">
                  {isSearching ? t("settings.searchResultsTitle") : currentCategory.label}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {isSearching
                    ? t("settings.searchResultsDesc", {
                        count: searchResults.orderedMatches.length,
                        query: searchQuery.trim(),
                      })
                    : currentCategory.desc}
                </p>
              </div>
            </div>

            {/* Scrollable Category Options Body */}
            <div
              ref={scrollContainerRef}
              key={isSearching ? "__search__" : safeActiveCategory}
              className={`flex-1 min-h-0 overflow-y-auto p-4 @sm:p-5 @md:p-6 no-scrollbar w-full overscroll-contain luno-section-enter ${
                isSearching && searchResults.orderedMatches.length === 0 ? "flex flex-col" : "space-y-5"
              }`}
            >
              {isSearching ? (
                searchResults.orderedMatches.length === 0 ? (
                  <EmptyState
                    className="min-h-full"
                    icon={<SearchIcon />}
                    title={t("settings.searchNoResultsTitle")}
                    description={t("settings.searchNoResultsDesc", {
                      query: searchQuery.trim(),
                    })}
                    action={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl text-xs"
                        onClick={() => {
                          setSearchQuery("");
                          searchInputRef.current?.focus();
                        }}
                      >
                        {t("home.clearSearch")}
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-5">
                    {(() => {
                      let flatIdx = -1;
                      return searchResults.groupedByCategory.map((group) => {
                        const catMeta = categories.find((c) => c.id === group.category);
                        if (!catMeta) return null;
                        const CatIcon = getToolbarIcon(catMeta.iconKey, pack);

                        return (
                          <div
                            key={group.category}
                            className="rounded-2xl border border-border/60 bg-card p-4 space-y-2.5 shadow-sm"
                          >
                            <div className="flex items-center justify-between gap-2 pb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <CatIcon className="h-4 w-4 text-primary shrink-0" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground truncate">
                                  {catMeta.label}
                                </h3>
                                <span className="px-1.5 py-0.5 rounded-full bg-muted text-[10px] font-semibold text-muted-foreground tabular-nums">
                                  {group.matches.length}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSelectCategory(group.category)}
                                className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <span>{t("settings.searchOpenCategory")}</span>
                                <ChevronRightIcon className="h-3 w-3" />
                              </button>
                            </div>

                            <div className="divide-y divide-border/30">
                              {group.matches.map((match) => {
                                flatIdx += 1;
                                const currentIndex = flatIdx;
                                const isKeyboardActive = currentIndex === safeSearchIndex;

                                return (
                                  <button
                                    key={match.item.id}
                                    type="button"
                                    data-search-result-index={currentIndex}
                                    onClick={() => handleSelectSearchResult(match.item)}
                                    className={`w-full text-left flex items-center justify-between gap-4 py-2.5 px-3 -mx-1 rounded-xl transition-colors cursor-pointer group ${
                                      isKeyboardActive
                                        ? "bg-primary/[0.08]"
                                        : "hover:bg-muted/50"
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      {match.item.groupTitle &&
                                        match.item.groupTitle !== catMeta.label &&
                                        match.item.groupTitle !== match.item.title && (
                                          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 truncate">
                                            {renderHighlightedText(match.item.groupTitle)}
                                          </div>
                                        )}
                                      <div className="text-xs font-semibold text-foreground leading-snug">
                                        {renderHighlightedText(match.item.title)}
                                      </div>
                                      {match.item.description !== match.item.groupTitle && (
                                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                                          {renderHighlightedText(match.item.description)}
                                        </p>
                                      )}
                                      {match.matchedOption && (
                                        <p className="text-[11px] text-primary/90 font-medium pt-0.5 truncate">
                                          {t("settings.searchMatchedOption", {
                                            match: match.matchedOption,
                                          })}
                                        </p>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      {match.item.valuePreview &&
                                        (match.item.isShortcut ? (
                                          <kbd className="px-2 py-0.5 rounded-md bg-muted font-sans text-[11px] font-semibold text-foreground/90">
                                            {match.item.valuePreview}
                                          </kbd>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-lg bg-muted/70 text-[11px] font-medium text-muted-foreground max-w-[160px] truncate">
                                            {match.item.valuePreview}
                                          </span>
                                        ))}
                                      <ChevronRightIcon className="h-3.5 w-3.5 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )
              ) : (
                <>
              {/* 1. GENERAL */}
              {safeActiveCategory === "general" && (
                <div className="space-y-6">
                  {/* User Profile Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.profileGroup")}</h3>

                    <div
                      data-setting-id="general-display-name"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("general-display-name")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.displayName")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.displayNameDesc")}</p>
                      </div>
                      <div className="relative flex items-center w-52 shrink-0">
                        <input
                          type="text"
                          value={userNameValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setUserNameValue(val);
                            updateSetting("userName", val);
                          }}
                          placeholder={osUsername || "User"}
                          maxLength={50}
                          className="w-full h-9 rounded-xl border border-border/80 bg-background px-3.5 py-2 text-[13px] font-medium text-foreground placeholder:text-muted-foreground/50 outline-none transition-all focus:border-primary focus:ring-0 shadow-none pr-8"
                        />
                        {Boolean(settings.userName?.trim()) && (
                          <TooltipProvider delayDuration={150}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUserNameValue("");
                                    updateSetting("userName", "");
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5 rounded-md hover:bg-muted/80"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                <span className="text-xs">{t("settings.resetToDefaultUser")}</span>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Startup Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.startupGroup")}</h3>

                    <div
                      data-setting-id="general-on-startup"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("general-on-startup")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.onStartup")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.onStartupDesc")}</p>
                      </div>
                      <Select value={settings.onStartup || "home"} onValueChange={(v) => updateSetting("onStartup", v)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="home" disabled={settings.appLayout === "compact"}>
                            <span className={settings.appLayout === "compact" ? "line-through opacity-60 text-muted-foreground" : ""}>
                              {t("settings.optOpenHome")}
                            </span>
                          </SelectItem>
                          <SelectItem value="lastNote">{t("settings.optOpenLastNote")}</SelectItem>
                          <SelectItem value="blank">{t("settings.optBlankPage")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="general-reopen-tabs"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("general-reopen-tabs")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.reopenTabs")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.reopenTabsDesc")}</p>
                      </div>
                      <Switch
                        checked={settings.reopenTabs}
                        onCheckedChange={(val) => updateSetting("reopenTabs", val)}
                       
                      />
                    </div>

                    <div
                      data-setting-id="general-check-updates"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("general-check-updates")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.checkUpdates")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.checkUpdatesDesc")}</p>
                      </div>
                      <Switch checked={settings.checkUpdates !== false} onCheckedChange={(val) => updateSetting("checkUpdates", val)} />
                    </div>
                  </div>

                  {/* Language Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.languageGroup")}</h3>

                    <div
                      data-setting-id="general-app-language"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("general-app-language")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.appLanguage")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.appLanguageDesc")}</p>
                      </div>
                      <Select value={settings.language || "en"} onValueChange={(v) => updateSetting("language", v as "en" | "th")}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="en">English</SelectItem>
                          <SelectItem value="th">ภาษาไทย</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Date & Time Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.dateTimeGroup")}</h3>

                    <div
                      data-setting-id="general-date-format"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("general-date-format")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.dateFormat")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.dateFormatDesc")}</p>
                      </div>
                      <Select value={settings.dateFormat || "YYYY-MM-DD"} onValueChange={(v) => updateSetting("dateFormat", v)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="YYYY-MM-DD">{formatDate(new Date(), "YYYY-MM-DD")} (YYYY-MM-DD)</SelectItem>
                          <SelectItem value="DD/MM/YYYY">{formatDate(new Date(), "DD/MM/YYYY")} (DD/MM/YYYY)</SelectItem>
                          <SelectItem value="MM/DD/YYYY">{formatDate(new Date(), "MM/DD/YYYY")} (MM/DD/YYYY)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="general-time-format"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("general-time-format")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.timeFormat")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.timeFormatDesc")}</p>
                      </div>
                      <Select value={settings.timeFormat || "24h"} onValueChange={(v) => updateSetting("timeFormat", v)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="24h">
                            {t("settings.n24Hour")} ({formatTime(new Date(), "24h", settings.language)})
                          </SelectItem>
                          <SelectItem value="12h">
                            {t("settings.n12Hour")} ({formatTime(new Date(), "12h", settings.language)})
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="general-start-week-on"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("general-start-week-on")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.startWeekOn")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.startWeekOnDesc")}</p>
                      </div>
                      <Select value={settings.startWeekOn || "monday"} onValueChange={(v) => updateSetting("startWeekOn", v)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monday">{t("settings.optMonday")}</SelectItem>
                          <SelectItem value="sunday">{t("settings.optSunday")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Other Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.otherGroup")}</h3>

                    <div
                      data-setting-id="general-enable-animations"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("general-enable-animations")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.enableAnimations")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.enableAnimationsDesc")}</p>
                      </div>
                      <Switch checked={settings.enableAnimations !== false} onCheckedChange={(val) => updateSetting("enableAnimations", val)} className="cursor-pointer shrink-0" />
                    </div>

                    <div
                      data-setting-id="general-confirm-before-exit"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("general-confirm-before-exit")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.confirmBeforeExit")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.confirmBeforeExitDesc")}</p>
                      </div>
                      <Switch checked={settings.confirmBeforeExit === true} onCheckedChange={(val) => updateSetting("confirmBeforeExit", val)} className="cursor-pointer shrink-0" />
                    </div>

                    {/* Send anonymous usage data (Temporarily disabled - settings.sendUsageData preserved for future opt-in) */}
                  </div>
                </div>
              )}

              {/* 2. APPEARANCE */}
              {safeActiveCategory === "appearance" && (
                <div className="space-y-6">
                  {/* Theme & Colors */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.colorSchemeGroup")}</h3>

                    {/* Color Scheme Mode */}
                    <div
                      data-setting-id="appearance-color-scheme"
                      className={getSettingHighlightClass("appearance-color-scheme")}
                    >
                      <label className="text-xs font-semibold text-foreground mb-2 block">{t("settings.schemeLabel")}</label>
                      <div className="flex gap-2">
                        {(["light", "dark", "system"] as const).map((scheme) => {
                          const Icon = getToolbarIcon(scheme === "light" ? "sun" : scheme === "dark" ? "moon" : "monitor", pack);
                          const label = scheme === "light" ? t("settings.colorSchemeLight") : scheme === "dark" ? t("settings.colorSchemeDark") : t("settings.colorSchemeSystem");
                          return (
                            <button
                              key={scheme}
                              type="button"
                              onClick={() => updateSetting("colorScheme", scheme)}
                              className={`flex flex-1 h-8 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs transition-all cursor-pointer ${
                                settings.colorScheme === scheme
                                  ? "border-primary bg-primary/10 text-primary font-semibold shadow-sm"
                                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/30"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Visual Appearance Themes / Mood & Tone */}
                    {(() => {
                      const totalThemePages = Math.max(
                        1,
                        Math.ceil(APPEARANCE_STYLE_OPTIONS.length / VISUAL_THEMES_PER_PAGE)
                      );
                      const safeThemePage = Math.min(Math.max(0, themePage), totalThemePages - 1);
                      const visibleAppearanceStyles = showAllThemes
                        ? APPEARANCE_STYLE_OPTIONS
                        : APPEARANCE_STYLE_OPTIONS.slice(
                            safeThemePage * VISUAL_THEMES_PER_PAGE,
                            (safeThemePage + 1) * VISUAL_THEMES_PER_PAGE
                          );

                      return (
                    <div
                      data-setting-id="appearance-visual-theme"
                      className={`pt-3 border-t border-border/30 ${getSettingHighlightClass("appearance-visual-theme")}`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="min-w-0">
                          <label className="text-xs font-semibold text-foreground block">{t("settings.visualAppearanceGroup")}</label>
                          <p className="text-xs text-muted-foreground mt-0.5">{t("settings.visualAppearanceDesc")}</p>
                        </div>
                        {APPEARANCE_STYLE_OPTIONS.length > VISUAL_THEMES_PER_PAGE && (
                          <button
                            type="button"
                            data-testid="appearance-themes-toggle-all"
                            onClick={() => setShowAllThemes((prev) => !prev)}
                            aria-expanded={showAllThemes}
                            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-medium shrink-0 transition-all cursor-pointer ${
                              showAllThemes
                                ? "border-primary bg-primary/10 text-primary font-semibold shadow-sm"
                                : "border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-muted/80"
                            }`}
                          >
                            <span>
                              {showAllThemes
                                ? t("settings.visualAppearanceShowLess")
                                : t("settings.visualAppearanceShowAll", {
                                    count: APPEARANCE_STYLE_OPTIONS.length,
                                  })}
                            </span>
                            <ChevronDownIcon
                              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                showAllThemes ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        )}
                      </div>
                      <div
                        key={showAllThemes ? "all" : safeThemePage}
                        className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 gap-2.5 pt-1 luno-section-enter"
                      >
                        {visibleAppearanceStyles.map((style) => {
                          const isSelected = (settings.appearanceStyle || "default") === style.id;
                          const activeTone = settings.appearanceStyleTone || "match-accent";
                          const isEffectiveDark =
                            settings.colorScheme === "dark" ||
                            (settings.colorScheme === "system" &&
                              typeof window !== "undefined" &&
                              Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches));
                          const isDark = style.recommendedColorScheme === "dark" || (style.id === "default" && settings.colorScheme === "dark");
                          const previewMode: "light" | "dark" = isDark ? "dark" : "light";
                          const resolvedCardTone = isSelected
                            ? resolveVisualThemeToneTarget(
                                style.id,
                                activeTone,
                                settings.theme,
                                settings.customAccentColor
                              )
                            : { toneTheme: null };
                          const hVal = (prop: string, value: string): string =>
                            harmonizeVisualThemePreviewValue(
                              style.id,
                              prop,
                              value,
                              previewMode,
                              resolvedCardTone
                            );
                          const hStyle = (styles: React.CSSProperties): React.CSSProperties =>
                            harmonizeVisualThemePreviewStyle(
                              style.id,
                              styles,
                              previewMode,
                              resolvedCardTone
                            );
                          const bgPreview = hVal("background", isDark ? style.darkBg : style.lightBg);
                          const sbPreview = hVal("background", isDark ? style.darkSidebar : style.lightSidebar);
                          const accentColor =
                            isSelected && resolvedCardTone.toneTheme
                              ? resolvedCardTone.toneTheme === "custom"
                                ? resolvedCardTone.customHex || settings.customAccentColor || style.accentPreview
                                : APP_THEMES.find((th) => th.id === resolvedCardTone.toneTheme)?.color || style.accentPreview
                              : APP_THEMES.find((th) => th.id === style.recommendedTheme)?.color || style.accentPreview;
                          const activeTriPreview = isTriColorTheme(style.id)
                            ? resolvedCardTone.toneTheme
                              ? resolveTriColorSet(
                                  style.id,
                                  resolvedCardTone.toneTheme,
                                  resolvedCardTone.customHex,
                                  previewMode
                                )
                              : TRICOLOR_THEME_PRESETS[style.id][style.recommendedTheme][previewMode]
                            : null;
                          const themeLabel = t(style.nameKey as any);
                          const hasToneControl = supportsVisualThemeTone(style.id);

                          const getInnerRadiusClass = () => {
                            switch (style.id) {
                              case "catppuccin":
                              case "sakura":
                              case "glass":
                              case "clay":
                              case "lavalamp":
                              case "honeybee":
                              case "honeyglass":
                              case "milkshake":
                                return "rounded-full"; // 9999px bubbly pill / liquid pill
                              case "neumorphism":
                              case "matcha":
                              case "holo":
                              case "sunset":
                              case "watercolor":
                              case "aurora":
                              case "terracotta":
                              case "velvet":
                              case "kinetic":
                              case "vellum":
                              case "reef":
                              case "arcade":
                              case "twotone":
                              case "jungle":
                                return "rounded-lg"; // 8px soft curve
                              case "nord":
                              case "solarized":
                              case "journal":
                              case "chalkboard":
                              case "tape":
                              case "stained":
                              case "monoprint":
                              case "washi":
                              case "engraved":
                              case "ruled":
                              case "citrus":
                              case "filetabs":
                                return "rounded-sm"; // 4px smooth
                              case "default":
                                return "rounded-sm"; // 3px standard clean
                              case "paper":
                              case "blueprint":
                              case "eink":
                              case "brutalism":
                              case "mecha":
                              case "artdeco":
                              case "manga":
                                return "rounded-sm"; // 2px crisp
                              case "midnight":
                              case "cyberpunk":
                              case "terminal":
                              case "editorial":
                              case "pixel":
                              case "tactical":
                                return "rounded-none"; // 0px razor-sharp rectangular
                              default:
                                return "rounded-sm";
                            }
                          };

                          const innerRadiusClass = getInnerRadiusClass();

                          return (
                            <div
                              key={style.id}
                              data-theme-card={style.id}
                              className={`group relative flex flex-col rounded-xl border transition-all ${
                                isSelected
                                  ? "border-primary bg-primary/10 shadow-sm"
                                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-foreground/[0.02]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => applyAppearanceStyle(style.id)}
                                className="flex flex-col flex-1 p-2.5 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                              >
                              {/* Mini UI Mockup Preview - Uniform crisp border with signature inner roundness */}
                              <div
                                data-theme-preview="true"
                                className="w-full h-14 overflow-hidden flex mb-2 relative rounded-lg border border-border/40"
                                style={{
                                  background: bgPreview,
                                  ...(style.id === "manga"
                                    ? { backgroundSize: "6px 6px" }
                                    : style.id === "vellum"
                                    ? { backgroundSize: "10px 10px" }
                                    : style.id === "honeybee"
                                    ? { backgroundSize: "12px 10px" }
                                    : style.id === "milkshake"
                                    ? { backgroundSize: "24px 24px" }
                                    : {}),
                                }}
                              >
                                {/* Mini Sidebar */}
                                <div
                                  className="w-1/3 h-full border-r border-border/20 p-1.5 flex flex-col gap-1"
                                  style={
                                    style.id === "glass"
                                      ? hStyle({
                                          backdropFilter: "blur(12px)",
                                          backgroundColor: isDark ? "rgba(15,23,42,0.6)" : "rgba(255,255,255,0.6)",
                                        })
                                      : style.id === "honeyglass"
                                      ? hStyle({
                                          backdropFilter: "blur(12px)",
                                          backgroundColor: isDark ? "rgba(34,22,10,0.62)" : "rgba(255,250,235,0.68)",
                                        })
                                      : {
                                          background: sbPreview,
                                          ...(style.id === "cyberpunk" ? { borderRight: `1px solid ${accentColor}` } : {}),
                                        }
                                  }
                                >
                                  <div className={`h-1.5 w-full ${innerRadiusClass} ${isDark ? "bg-white/35" : "bg-black/25"}`} />
                                  <div className={`h-1 w-3/4 ${innerRadiusClass} ${isDark ? "bg-white/20" : "bg-black/15"}`} />
                                  <div className={`h-1 w-1/2 ${innerRadiusClass} ${isDark ? "bg-white/15" : "bg-black/10"}`} />
                                </div>
                                {/* Mini Content - Prominently displaying unique corner radius & card properties */}
                                <div className="flex-1 p-1.5 flex flex-col gap-1 justify-center">
                                  {style.id === "glass" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark
                                          ? "linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(148,163,184,0.06) 100%)"
                                          : "linear-gradient(135deg, rgba(255,255,255,0.80) 0%, rgba(255,255,255,0.34) 100%)",
                                        border: isDark ? "1px solid rgba(255,255,255,0.32)" : "1px solid rgba(255,255,255,0.90)",
                                        boxShadow: "inset 0 1.5px 1px rgba(255,255,255,0.70)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-full ${isDark ? "bg-white/35" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "cyberpunk" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1"
                                      style={{
                                        border: `1px solid ${accentColor}`,
                                        boxShadow: `inset 0 0 3px ${accentColor}`,
                                        background: hVal("background", "rgba(11, 5, 20, 0.8)"),
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor, boxShadow: `0 0 3px ${accentColor}` }} />
                                      <div className="h-1 w-full rounded-none bg-white/30" />
                                    </div>
                                  ) : style.id === "catppuccin" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1 border border-white/10"
                                      style={hStyle({ background: isDark ? "#181825" : "#e6e9ef" })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-full ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "neumorphism" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#242831" : "#e5e9ef",
                                        boxShadow: isDark
                                          ? "2px 2px 5px rgba(0,0,0,0.5), -2px -2px 5px rgba(255,255,255,0.05)"
                                          : "2px 2px 5px rgba(163,170,181,0.5), -2px -2px 5px rgba(255,255,255,0.9)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-full ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "midnight" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1 border border-zinc-800"
                                      style={{ background: "#050505" }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div className="h-1 w-full rounded-none bg-white/30" />
                                    </div>
                                  ) : style.id === "paper" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#161311" : "#f4ede0",
                                        borderColor: "rgba(120, 53, 15, 0.15)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-sm ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "nord" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#1e222a" : "#e5e9f0",
                                        borderColor: "rgba(51, 65, 85, 0.4)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-sm ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "matcha" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#1b241d" : "#fcfdf9",
                                        borderColor: isDark ? "#2a382d" : "#d6e0cf",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-full ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "blueprint" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#10233d" : "#ffffff",
                                        borderColor: isDark ? "#1f4168" : "#c5d5eb",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(186, 230, 253, 0.3)" : "rgba(12, 74, 110, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "sakura" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#281c25" : "#ffffff",
                                        borderColor: isDark ? "#432e3e" : "#f1d2dc",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(251, 207, 232, 0.3)" : "rgba(136, 19, 55, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "eink" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1 border"
                                      style={{
                                        background: isDark ? "#1c1c1c" : "#fcfcfa",
                                        borderColor: isDark ? "#383836" : "#d4d4d0",
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-none ${isDark ? "bg-white/30" : "bg-black/25"}`} />
                                    </div>
                                  ) : style.id === "solarized" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1 border"
                                      style={hStyle({
                                        background: isDark ? "#073642" : "#fdf9ee",
                                        borderColor: isDark ? "#154e5d" : "#d8d0ba",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(204, 251, 241, 0.3)" : "rgba(51, 65, 85, 0.25)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "terminal" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1 border"
                                      style={{
                                        background: hVal("background", isDark ? "#08140c" : "#f4f3ed"),
                                        borderColor: accentColor,
                                        boxShadow: isDark ? `0 0 3px ${accentColor}` : "none",
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className={`h-1 w-full rounded-none ${isDark ? "" : "bg-black/25"}`}
                                        style={
                                          isDark
                                            ? { backgroundColor: hVal("background-color", "rgba(190, 242, 100, 0.3)") }
                                            : undefined
                                        }
                                      />
                                    </div>
                                  ) : style.id === "brutalism" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={{
                                        ...hStyle({
                                          background: isDark ? "#1f1f1d" : "#ffffff",
                                          border: isDark ? "1.5px solid #fef3c7" : "1.5px solid #111111",
                                        }),
                                        boxShadow: isDark ? `2px 2px 0px ${accentColor}` : "2px 2px 0px #111111",
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className={`h-1 w-full rounded-none ${isDark ? "" : "bg-black/35"}`}
                                        style={
                                          isDark
                                            ? { backgroundColor: hVal("background-color", "rgba(254, 243, 199, 0.4)") }
                                            : undefined
                                        }
                                      />
                                    </div>
                                  ) : style.id === "clay" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#272c43" : "#f4f6ff",
                                        boxShadow: isDark
                                          ? "3px 4px 8px rgba(0,0,0,0.45), inset 0 2px 3px rgba(255,255,255,0.12)"
                                          : "3px 4px 8px rgba(99,102,241,0.18), inset 0 2px 3px rgba(255,255,255,0.95)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(199, 210, 254, 0.3)" : "rgba(30, 27, 75, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "journal" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#22211d" : "#fdfcf8",
                                        border: isDark ? "1.5px dashed #57534e" : "1.5px dashed #a8a29e",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(214, 211, 209, 0.3)" : "rgba(41, 37, 36, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "editorial" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1"
                                      style={{
                                        ...hStyle({
                                          background: isDark ? "#1c1c1a" : "#fbfaf6",
                                          borderTop: isDark ? "1px solid #32322f" : "1px solid #d2cec2",
                                          borderRight: isDark ? "1px solid #32322f" : "1px solid #d2cec2",
                                          borderBottom: isDark ? "1px solid #32322f" : "1px solid #d2cec2",
                                        }),
                                        borderLeft: `2.5px solid ${accentColor}`,
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-none ${isDark ? "bg-white/30" : "bg-black/25"}`} />
                                    </div>
                                  ) : style.id === "holo" ? (
                                    <div
                                      className="p-1 rounded-md flex flex-col gap-1"
                                      style={hStyle({
                                        border: "1.5px solid transparent",
                                        backgroundImage: isDark
                                          ? "linear-gradient(#14171f, #14171f), linear-gradient(125deg, #22d3ee, #a855f7, #f472b6)"
                                          : "linear-gradient(#ffffff, #ffffff), linear-gradient(125deg, #06b6d4, #8b5cf6, #ec4899)",
                                        backgroundOrigin: "border-box",
                                        backgroundClip: "padding-box, border-box",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-full ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  ) : style.id === "pixel" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#221e3e" : "#f4f4f5",
                                        border: isDark ? "1.5px solid #0b0918" : "1.5px solid #27272a",
                                        boxShadow: isDark
                                          ? "inset 1.5px 1.5px 0px #4f4884, inset -1.5px -1.5px 0px #120f24"
                                          : "inset 1.5px 1.5px 0px #ffffff, inset -1.5px -1.5px 0px #a1a1aa",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className={`h-1 w-full rounded-none ${isDark ? "" : "bg-black/30"}`}
                                        style={
                                          isDark
                                            ? { backgroundColor: hVal("background-color", "rgba(199, 210, 254, 0.35)") }
                                            : undefined
                                        }
                                      />
                                    </div>
                                  ) : style.id === "mecha" ? (() => {
                                    const mechaFill = hVal("background", isDark ? "#171d2c" : "#ffffff");
                                    const mechaBorder = hVal("border", isDark ? "1px solid #2b354b" : "1px solid #cbd5e1");
                                    const mechaTri = activeTriPreview ?? (isDark ? ["#3b82f6", "#ef4444", "#facc15"] : ["#2563eb", "#dc2626", "#eab308"]);
                                    return (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={{
                                        borderRight: mechaBorder,
                                        borderBottom: mechaBorder,
                                        borderLeft: mechaBorder,
                                        borderTop: "2.5px solid transparent",
                                        backgroundImage: `linear-gradient(${mechaFill}, ${mechaFill}), linear-gradient(90deg, ${mechaTri[0]} 0%, ${mechaTri[0]} 45%, ${mechaTri[1]} 45%, ${mechaTri[1]} 75%, ${mechaTri[2]} 75%, ${mechaTri[2]} 100%)`,
                                        backgroundOrigin: "border-box",
                                        backgroundClip: "padding-box, border-box",
                                      }}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-sm" style={{ backgroundColor: mechaTri[0] }} />
                                        <div className="h-1.5 w-2 rounded-sm" style={{ backgroundColor: mechaTri[1] }} />
                                        <div className="h-1.5 w-1.5 rounded-sm" style={{ backgroundColor: mechaTri[2] }} />
                                      </div>
                                      <div
                                        className={`h-1 w-full rounded-sm ${isDark ? "bg-white/30" : ""}`}
                                        style={
                                          isDark
                                            ? undefined
                                            : { backgroundColor: hVal("background-color", "rgba(30, 41, 59, 0.2)") }
                                        }
                                      />
                                    </div>
                                    );
                                  })() : style.id === "sunset" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        border: "1.5px solid transparent",
                                        backgroundImage: isDark
                                          ? "linear-gradient(#211424, #211424), linear-gradient(125deg, #fb923c, #f43f5e, #a855f7)"
                                          : "linear-gradient(#ffffff, #ffffff), linear-gradient(125deg, #f59e0b, #f97316, #ec4899)",
                                        backgroundOrigin: "border-box",
                                        backgroundClip: "padding-box, border-box",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: hVal("background-color", "#f97316") }} />
                                        <div className="h-1.5 w-3 rounded-full" style={{ backgroundColor: hVal("background-color", "#ec4899") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(253, 230, 138, 0.35)" : "rgba(136, 19, 55, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "watercolor" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "rgba(27, 24, 40, 0.90)" : "rgba(255, 255, 255, 0.90)",
                                        border: isDark ? "1px solid rgba(167, 139, 250, 0.28)" : "1px solid rgba(139, 92, 246, 0.20)",
                                        boxShadow: isDark
                                          ? "0 2px 8px rgba(0, 0, 0, 0.30)"
                                          : "0 2px 8px rgba(56, 189, 248, 0.12)",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#38bdf8") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#34d399") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#fb923c") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#a78bfa") }} />
                                      </div>
                                      <div
                                        className={`h-1 w-full rounded-full ${isDark ? "bg-white/25" : ""}`}
                                        style={
                                          isDark
                                            ? undefined
                                            : { backgroundColor: hVal("background-color", "rgba(51, 65, 85, 0.18)") }
                                        }
                                      />
                                    </div>
                                  ) : style.id === "aurora" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#0b1920" : "#ffffff",
                                        border: isDark ? "1px solid rgba(45, 212, 191, 0.35)" : "1px solid rgba(16, 185, 129, 0.35)",
                                        boxShadow: "0 2px 6px rgba(16, 185, 129, 0.16)",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: hVal("background-color", "#10b981") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#06b6d4") }} />
                                        <div className="h-1.5 w-2 rounded-full" style={{ backgroundColor: hVal("background-color", "#8b5cf6") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(167, 243, 208, 0.3)" : "rgba(6, 78, 59, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "artdeco" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#161411" : "#fbf8f1",
                                        border: isDark ? "1px solid rgba(212, 168, 83, 0.72)" : "1px solid rgba(180, 125, 25, 0.65)",
                                        boxShadow: isDark
                                          ? "inset 0 0 0 1.5px #161411, inset 0 0 0 2.5px rgba(212, 168, 83, 0.35)"
                                          : "inset 0 0 0 1.5px #fbf8f1, inset 0 0 0 2.5px rgba(180, 125, 25, 0.30)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(253, 230, 138, 0.3)" : "rgba(120, 53, 15, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "chalkboard" ? (
                                    <div
                                      className="p-1 rounded-md flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#1c2c24" : "#f7f9f7",
                                        border: isDark ? "1.5px dashed rgba(226, 232, 224, 0.35)" : "1.5px dashed rgba(52, 92, 72, 0.42)",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: hVal("background-color", "#e2e8e0") }} />
                                        <div className="h-1.5 w-2 rounded-full" style={{ backgroundColor: hVal("background-color", "#fde047") }} />
                                        <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#f9a8d4") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(209, 250, 229, 0.25)" : "rgba(2, 44, 34, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "terracotta" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#251a15" : "#fbf7f2",
                                        border: isDark ? "1px solid #4a3228" : "1px solid #dfc6b0",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: hVal("background-color", "#d97757") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#657a55") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(254, 215, 170, 0.25)" : "rgba(67, 20, 7, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "tape" ? (() => {
                                    const tapeFill = hVal("background", isDark ? "#1e2026" : "#f4efe6");
                                    const tapeBorder = hVal("border", isDark ? "1px solid #323642" : "1px solid #a8a092");
                                    const tapeTri = activeTriPreview ?? (isDark ? ["#fb923c", "#2dd4bf", "#facc15"] : ["#f97316", "#14b8a6", "#eab308"]);
                                    return (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={{
                                        borderRight: tapeBorder,
                                        borderBottom: tapeBorder,
                                        borderLeft: tapeBorder,
                                        borderTop: "2.5px solid transparent",
                                        backgroundImage: `linear-gradient(${tapeFill}, ${tapeFill}), linear-gradient(90deg, ${tapeTri[0]} 0%, ${tapeTri[0]} 40%, ${tapeTri[1]} 40%, ${tapeTri[1]} 74%, ${tapeTri[2]} 74%, ${tapeTri[2]} 100%)`,
                                        backgroundOrigin: "border-box",
                                        backgroundClip: "padding-box, border-box",
                                      }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(231, 229, 228, 0.3)" : "rgba(41, 37, 36, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                    );
                                  })() : style.id === "stained" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#181523" : "#ffffff",
                                        border: isDark ? "2px solid #2e2940" : "2px solid #474159",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: hVal("background-color", "#2563eb") }} />
                                        <div className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: hVal("background-color", "#e11d48") }} />
                                        <div className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: hVal("background-color", "#059669") }} />
                                        <div className="h-1.5 w-2 rounded-sm" style={{ backgroundColor: hVal("background-color", "#d97706") }} />
                                      </div>
                                      <div
                                        className={`h-1 w-full rounded-sm ${isDark ? "bg-white/25" : ""}`}
                                        style={
                                          isDark
                                            ? undefined
                                            : { backgroundColor: hVal("background-color", "rgba(30, 41, 59, 0.2)") }
                                        }
                                      />
                                    </div>
                                  ) : style.id === "velvet" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#201418" : "#fffdfb",
                                        border: isDark ? "1px solid rgba(225, 29, 72, 0.28)" : "1px solid #e2cfc4",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(254, 243, 199, 0.25)" : "rgba(76, 5, 25, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "lavalamp" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "rgba(24, 18, 42, 0.85)" : "rgba(255, 255, 255, 0.85)",
                                        border: isDark ? "1px solid rgba(236, 72, 153, 0.30)" : "1px solid rgba(168, 85, 247, 0.28)",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-3 rounded-full" style={{ backgroundColor: hVal("background-color", "#f97316") }} />
                                        <div className="h-1.5 w-3 rounded-full" style={{ backgroundColor: hVal("background-color", "#ec4899") }} />
                                        <div className="h-1.5 w-2.5 rounded-full" style={{ backgroundColor: hVal("background-color", "#3b82f6") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(233, 213, 255, 0.3)" : "rgba(59, 7, 100, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "monoprint" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#1b202e" : "#fcfaf4",
                                        border: isDark ? "1.5px solid #60a5fa" : "1.5px solid #1d4ed8",
                                        boxShadow: isDark ? "2px 2px 0px rgba(251, 146, 60, 0.78)" : "2px 2px 0px rgba(234, 88, 12, 0.72)",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <div className="h-1.5 w-1/2 rounded-sm" style={{ backgroundColor: hVal("background-color", "#1d4ed8") }} />
                                        <div className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: hVal("background-color", "#ea580c") }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(191, 219, 254, 0.3)" : "rgba(23, 37, 84, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "manga" ? (
                                    <div
                                      className="p-1 rounded-none flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#14161e" : "#ffffff",
                                        backgroundImage: "linear-gradient(135deg, transparent 78%, rgba(244, 63, 94, 0.14) 78%)",
                                        border: isDark ? "1.5px solid #e2e8f0" : "1.5px solid #111827",
                                        boxShadow: isDark ? "2px 2px 0px #e11d48" : "2px 2px 0px #111827",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-none"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(226, 232, 240, 0.35)" : "rgba(15, 23, 42, 0.25)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "tactical" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#0f1722" : "#f8fafc",
                                        clipPath: "polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)",
                                        backgroundImage:
                                          "linear-gradient(135deg, rgba(245, 158, 11, 0.72) 4px, transparent 4.5px), linear-gradient(-45deg, rgba(245, 158, 11, 0.72) 4px, transparent 4.5px)",
                                        boxShadow: "inset 0 0 0 1px rgba(245, 158, 11, 0.45)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-none" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-none"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(125, 211, 252, 0.3)" : "rgba(30, 41, 59, 0.25)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "washi" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#1c221a" : "#fcfaf4",
                                        borderTop: isDark ? "1px solid #2e382b" : "1px solid #d5ccb8",
                                        borderRight: isDark ? "1px solid #2e382b" : "1px solid #d5ccb8",
                                        borderBottom: isDark ? "1px solid #2e382b" : "1px solid #d5ccb8",
                                        borderLeft: isDark ? "2.5px solid #6b8760" : "2.5px solid #7c9070",
                                        borderRadius: "8px 2px 8px 2px",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(254, 243, 199, 0.25)" : "rgba(41, 37, 36, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "engraved" ? (
                                    <div
                                      className="p-1 rounded-md flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark ? "#11161f" : "#eaeff6",
                                        border: isDark ? "1px solid rgba(148,163,184,0.16)" : "1px solid rgba(148,163,184,0.36)",
                                        boxShadow: isDark
                                          ? "inset 1.5px 2px 4px rgba(3,7,18,0.65), inset -1px -1px 0px rgba(148,163,184,0.16)"
                                          : "inset 1.5px 1.5px 4px rgba(100,116,139,0.18), inset -1.5px -1.5px 3px rgba(255,255,255,0.95)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(241, 245, 249, 0.35)" : "rgba(15, 23, 42, 0.25)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "ruled" ? (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#171d2b" : "#ffffff",
                                        backgroundImage:
                                          "repeating-linear-gradient(180deg, transparent, transparent 5px, rgba(59, 130, 246, 0.16) 5px, rgba(59, 130, 246, 0.16) 6px)",
                                        borderTop: isDark ? "1px solid #2b364d" : "1px solid #cbd8ee",
                                        borderRight: isDark ? "1px solid #2b364d" : "1px solid #cbd8ee",
                                        borderBottom: isDark ? "1px solid #2b364d" : "1px solid #cbd8ee",
                                        borderLeft: "2px solid rgba(244, 63, 94, 0.72)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(191, 219, 254, 0.25)" : "rgba(23, 37, 84, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "vellum" ? (
                                    <div
                                      className="p-1 rounded-md flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "rgba(26, 21, 19, 0.76)" : "rgba(255, 252, 246, 0.76)",
                                        backdropFilter: "blur(4px)",
                                        border: isDark ? "1px solid rgba(217, 138, 92, 0.36)" : "1px solid rgba(180, 105, 65, 0.38)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(253, 230, 138, 0.25)" : "rgba(69, 26, 3, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "kinetic" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#0c1522" : "#ffffff",
                                        backgroundImage:
                                          "linear-gradient(115deg, transparent 28%, rgba(45, 212, 191, 0.22) 50%, transparent 72%)",
                                        border: isDark ? "1px solid rgba(45, 212, 191, 0.38)" : "1px solid rgba(6, 182, 212, 0.38)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(165, 243, 252, 0.3)" : "rgba(8, 51, 68, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "honeybee" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1 relative"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#291e12" : "#ffffff",
                                        borderRadius: "10px",
                                        border: isDark ? "1.5px solid #d97706" : "1.5px solid #fcd34d",
                                        boxShadow: isDark ? "0 3px 0 #78350f" : "0 3px 0 #fde68a",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: hVal("background-color", "#f59e0b") }} />
                                        <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(253, 230, 138, 0.3)" : "rgba(69, 26, 3, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "milkshake" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#2a1820" : "#ffffff",
                                        borderRadius: "10px",
                                        borderLeft: isDark ? "1.5px solid rgba(244, 114, 182, 0.5)" : "1.5px solid #fbcfe8",
                                        borderRight: isDark ? "1.5px solid rgba(244, 114, 182, 0.5)" : "1.5px solid #fbcfe8",
                                        borderTop: "2.5px solid #f472b6",
                                        borderBottom: "2.5px solid #5eead4",
                                      })}
                                    >
                                      <div className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: hVal("background-color", "#f472b6") }} />
                                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: hVal("background-color", "#5eead4") }} />
                                        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: accentColor }} />
                                      </div>
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(251, 207, 232, 0.3)" : "rgba(76, 5, 25, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "citrus" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark
                                          ? "linear-gradient(#192112, #192112) padding-box, linear-gradient(135deg, #a3e635, #a855f7) border-box"
                                          : "linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(135deg, #84cc16, #7c3aed) border-box",
                                        border: "1.5px solid transparent",
                                        borderRadius: "3px 10px 3px 10px",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: hVal("background-color", "#84cc16") }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(217, 249, 157, 0.3)" : "rgba(46, 16, 101, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "filetabs" ? (
                                    <div
                                      className="p-1 pt-1.5 rounded flex flex-col gap-1 relative overflow-hidden"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#1d232e" : "#fdfbf7",
                                        border: isDark ? "1px solid #334155" : "1px solid #cbd5e1",
                                        boxShadow: isDark ? "2px 2px 0 #0b0e14" : "2px 2px 0 #d6d3cb",
                                      })}
                                    >
                                      <div
                                        className="absolute top-0 inset-x-0 h-1"
                                        style={{
                                          background: activeTriPreview
                                            ? `linear-gradient(90deg, ${activeTriPreview[0]} 0 42%, ${activeTriPreview[1]} 42% 72%, ${activeTriPreview[2]} 72% 100%)`
                                            : "linear-gradient(90deg, #0284c7 0 42%, #f59e0b 42% 72%, #ea580c 72% 100%)",
                                        }}
                                      />
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(226, 232, 240, 0.25)" : "rgba(15, 23, 42, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "reef" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#0c233d" : "#ffffff",
                                        borderTop: isDark ? "1px solid rgba(56, 189, 248, 0.4)" : "1px solid rgba(14, 165, 233, 0.35)",
                                        borderRight: isDark ? "1px solid rgba(56, 189, 248, 0.4)" : "1px solid rgba(14, 165, 233, 0.35)",
                                        borderBottom: isDark ? "1px solid rgba(56, 189, 248, 0.4)" : "1px solid rgba(14, 165, 233, 0.35)",
                                        borderLeft: "2.5px solid #fb7185",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: hVal("background-color", "#fb7185") }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(186, 230, 253, 0.3)" : "rgba(8, 51, 68, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "arcade" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#191036" : "#ffffff",
                                        border: isDark ? "1.5px solid #38bdf8" : "1.5px solid #a855f7",
                                        boxShadow: isDark ? "inset 0 0 0 1px rgba(232, 121, 249, 0.5)" : "inset 0 0 0 1px rgba(56, 189, 248, 0.4)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-sm"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(245, 208, 254, 0.3)" : "rgba(59, 7, 100, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "twotone" ? (
                                    <div
                                      className="p-1 rounded-lg flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#1d1930" : "#ffffff",
                                        borderTop: "2px solid #8b5cf6",
                                        borderLeft: "2px solid #8b5cf6",
                                        borderRight: "2px solid #34d399",
                                        borderBottom: "2px solid #34d399",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: hVal("background-color", "#8b5cf6") }} />
                                      <div className="h-1 w-full rounded-full" style={{ backgroundColor: hVal("background-color", "#34d399"), opacity: 0.65 }} />
                                    </div>
                                  ) : style.id === "jungle" ? (
                                    <div
                                      className="p-1 flex flex-col gap-1"
                                      style={hStyle({
                                        backgroundColor: isDark ? "#0c281e" : "#ffffff",
                                        borderRight: isDark ? "1px solid #34d399" : "1px solid #10b981",
                                        borderBottom: isDark ? "1px solid #34d399" : "1px solid #10b981",
                                        borderLeft: isDark ? "1px solid #34d399" : "1px solid #10b981",
                                        borderTop: "2.5px solid #fb7185",
                                        borderRadius: "10px 3px 10px 3px",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(167, 243, 208, 0.3)" : "rgba(2, 44, 34, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : style.id === "honeyglass" ? (
                                    <div
                                      className="p-1 rounded-xl flex flex-col gap-1"
                                      style={hStyle({
                                        background: isDark
                                          ? "linear-gradient(135deg, rgba(253,224,138,0.16) 0%, rgba(217,119,6,0.06) 100%)"
                                          : "linear-gradient(135deg, rgba(255,255,255,0.82) 0%, rgba(254,243,199,0.42) 100%)",
                                        border: isDark ? "1px solid rgba(253,224,138,0.32)" : "1px solid rgba(255,250,235,0.92)",
                                        boxShadow: isDark
                                          ? "inset 0 1.5px 1px rgba(254,240,138,0.45)"
                                          : "inset 0 1.5px 1px rgba(255,255,255,0.95)",
                                      })}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: accentColor }} />
                                      <div
                                        className="h-1 w-full rounded-full"
                                        style={{
                                          backgroundColor: hVal(
                                            "background-color",
                                            isDark ? "rgba(253, 230, 138, 0.35)" : "rgba(69, 26, 3, 0.2)"
                                          ),
                                        }}
                                      />
                                    </div>
                                  ) : (
                                    <div
                                      className="p-1 rounded-sm flex flex-col gap-1 border border-border/40"
                                      style={{ background: isDark ? "#090d16" : "#f8fafc" }}
                                    >
                                      <div className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: accentColor }} />
                                      <div className={`h-1 w-full rounded-sm ${isDark ? "bg-white/30" : "bg-black/20"}`} />
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span className={`text-xs font-semibold line-clamp-1 ${hasToneControl ? "pr-7" : ""} ${isSelected ? "text-primary" : "text-foreground"}`}>
                                {themeLabel}
                              </span>
                              <span className={`text-[10px] text-muted-foreground line-clamp-1 mt-0.5 ${hasToneControl ? "pr-7" : ""}`}>
                                {t(style.descKey as any)}
                              </span>
                              </button>
                              {hasToneControl && (
                                <ThemeCardTonePopover
                                  style={style}
                                  themeName={themeLabel}
                                  isSelected={isSelected}
                                  activeTone={activeTone}
                                  accentTheme={settings.theme}
                                  customAccentColor={settings.customAccentColor || "#26A295"}
                                  isEffectiveDark={isEffectiveDark}
                                  onSelectTone={handleSelectThemeCardTone}
                                  t={t}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {!showAllThemes && totalThemePages > 1 && (
                        <SettingsPaginationBar
                          testId="appearance-themes-pagination"
                          page={safeThemePage}
                          totalPages={totalThemePages}
                          statusLabel={t("settings.visualAppearancePageStatus", {
                            page: safeThemePage + 1,
                            total: totalThemePages,
                          })}
                          prevLabel={t("settings.visualAppearancePrevPage")}
                          nextLabel={t("settings.visualAppearanceNextPage")}
                          prevIcon={ChevronLeftIcon}
                          nextIcon={ChevronRightIcon}
                          getPageLabel={(page) =>
                            t("settings.visualAppearanceGoToPage", { page })
                          }
                          onPageChange={setThemePage}
                        />
                      )}
                    </div>
                      );
                    })()}

                    <div
                      data-setting-id="appearance-accent-color"
                      className={`pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-accent-color")}`}
                    >
                      <label className="text-xs font-semibold text-foreground mb-2 block">{t("settings.accentTheme")}</label>
                      <div className="flex flex-wrap items-center gap-3">
                        {APP_THEMES.map((th) => (
                          <Tooltip key={th.id}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                style={{ backgroundColor: th.color }}
                                onClick={() => updateSetting("theme", th.id)}
                                className={`h-8 w-8 rounded-full transition-all cursor-pointer ${
                                  settings.theme === th.id
                                    ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110 shadow-sm"
                                    : "opacity-75 hover:opacity-100 hover:scale-105"
                                }`}
                              />
                            </TooltipTrigger>
                            <TooltipContent>{t(`settings.theme${th.id.charAt(0).toUpperCase() + th.id.slice(1)}` as any) || th.label}</TooltipContent>
                          </Tooltip>
                        ))}

                        {/* Custom Accent Color Picker */}
                        <Popover>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  style={{
                                    backgroundColor: settings.theme === "custom" ? (settings.customAccentColor || "#26A295") : undefined,
                                    backgroundImage: settings.theme !== "custom" ? "conic-gradient(from 0deg, #f43f5e, #fb923c, #facc15, #4ade80, #38bdf8, #818cf8, #c084fc, #f43f5e)" : undefined,
                                  }}
                                  onClick={() => {
                                    if (settings.theme !== "custom") {
                                      updateSetting("theme", "custom");
                                    }
                                  }}
                                  className={`h-8 w-8 rounded-full transition-all cursor-pointer flex items-center justify-center relative shadow-sm ${
                                    settings.theme === "custom"
                                      ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110"
                                      : "opacity-80 hover:opacity-100 hover:scale-105"
                                  }`}
                                >
                                  <Palette className="w-3.5 h-3.5 text-white drop-shadow-md" />
                                </button>
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("settings.themeCustom")}</TooltipContent>
                          </Tooltip>
                          <PopoverContent align="start" className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md">
                            <ColorPickerPanel
                              title={t("settings.customAccentColor")}
                              value={settings.customAccentColor || "#26A295"}
                              fallbackColor="#26A295"
                              commitMode="release"
                              onLiveChange={(hex) =>
                                applyCustomAccentCssVars(
                                  hex,
                                  settings.colorScheme,
                                  settings.appearanceStyle,
                                  settings.appearanceStyleTone
                                )
                              }
                              onChange={(hex) => {
                                updateSettings({
                                  customAccentColor: hex,
                                  theme: "custom",
                                });
                              }}
                              presets={[
                                "#26A295", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6",
                                "#d946ef", "#ec4899", "#f43f5e", "#f97316", "#eab308",
                                "#84cc16", "#10b981", "#14b8a6", "#64748b",
                              ]}
                              showPresetsLabel
                            >
                              <div className="pt-2.5 border-t border-border/40">
                                <span className="text-[10px] font-medium text-muted-foreground mb-1.5 block">
                                  {t("settings.previewExample")}
                                </span>
                                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-muted/40 border border-border/40">
                                  <span className="font-medium text-primary text-xs">
                                    {t("settings.previewAccentText")}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-medium bg-primary text-primary-foreground shadow-sm transition-colors">
                                    {t("settings.previewActive")}
                                  </span>
                                </div>
                              </div>
                            </ColorPickerPanel>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    <div
                      data-setting-id="appearance-interface-text-color"
                      className={`pt-2 border-t border-border/30 flex items-center justify-between gap-4 ${getSettingHighlightClass("appearance-interface-text-color")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.interfaceTextColor")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.interfaceTextColorDesc")}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {settings.customInterfaceTextColor && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                data-testid="reset-interface-text-color-btn"
                                onClick={() => updateSetting("customInterfaceTextColor", "")}
                                aria-label={t("settings.resetToThemeDefault")}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>{t("settings.resetToThemeDefault")}</TooltipContent>
                          </Tooltip>
                        )}
                        <Popover>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  data-testid="interface-text-color-trigger"
                                  aria-label={t("settings.interfaceTextColor")}
                                  className="h-6 w-6 rounded-full border border-border/80 shadow-sm transition-transform hover:scale-105 cursor-pointer shrink-0"
                                  style={{
                                    backgroundColor: settings.customInterfaceTextColor || "hsl(var(--foreground))",
                                  }}
                                />
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent>
                              {settings.customInterfaceTextColor
                                ? settings.customInterfaceTextColor.toUpperCase()
                                : t("settings.themeDefaultColor")}
                            </TooltipContent>
                          </Tooltip>
                          <PopoverContent align="end" className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md">
                            <ColorPickerPanel
                              title={t("settings.interfaceTextColor")}
                              value={settings.customInterfaceTextColor || ""}
                              fallbackColor={
                                typeof document !== "undefined" && document.documentElement.classList.contains("dark")
                                  ? "#e2e8f0"
                                  : "#1e293b"
                              }
                              emptyDisplayLabel={t("settings.themeDefaultColor")}
                              commitMode="release"
                              onLiveChange={(hex) =>
                                applyCustomTextColorCssVars({
                                  interfaceColor: hex,
                                  editorColor: settings.customEditorTextColor,
                                  colorScheme: settings.colorScheme,
                                  appearanceStyle: settings.appearanceStyle || "default",
                                })
                              }
                              onChange={(hex) => updateSetting("customInterfaceTextColor", hex)}
                              onEmptyInput={() => updateSetting("customInterfaceTextColor", "")}
                              resetAction={
                                settings.customInterfaceTextColor
                                  ? {
                                      label: t("settings.resetToThemeDefault"),
                                      icon: "reset",
                                      onClick: () => updateSetting("customInterfaceTextColor", ""),
                                    }
                                  : undefined
                              }
                              presets={CUSTOM_TEXT_COLOR_PRESETS}
                              showPresetsLabel
                            >
                              <div className="pt-2.5 border-t border-border/40">
                                <span className="text-[10px] font-medium text-muted-foreground mb-1.5 block">
                                  {t("settings.previewExample")}
                                </span>
                                <div className="px-3 py-2 rounded-xl bg-background border border-border/50 space-y-0.5">
                                  <p className="text-xs font-semibold text-foreground truncate">
                                    {t("settings.previewInterfaceText")}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground truncate">
                                    {t("settings.interfaceTextColor")}
                                  </p>
                                </div>
                              </div>
                            </ColorPickerPanel>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    <div
                      data-setting-id="appearance-editor-text-color"
                      className={`pt-2 border-t border-border/30 flex items-center justify-between gap-4 ${getSettingHighlightClass("appearance-editor-text-color")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.editorTextColor")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.editorTextColorDesc")}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {settings.customEditorTextColor && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                data-testid="reset-editor-text-color-btn"
                                onClick={() => updateSetting("customEditorTextColor", "")}
                                aria-label={t("settings.resetToThemeDefault")}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>{t("settings.resetToThemeDefault")}</TooltipContent>
                          </Tooltip>
                        )}
                        <Popover>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  data-testid="editor-text-color-trigger"
                                  aria-label={t("settings.editorTextColor")}
                                  className="h-6 w-6 rounded-full border border-border/80 shadow-sm transition-transform hover:scale-105 cursor-pointer shrink-0"
                                  style={{
                                    backgroundColor:
                                      settings.customEditorTextColor ||
                                      "hsl(var(--editor-foreground, var(--foreground)))",
                                  }}
                                />
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent>
                              {settings.customEditorTextColor
                                ? settings.customEditorTextColor.toUpperCase()
                                : t("settings.themeDefaultColor")}
                            </TooltipContent>
                          </Tooltip>
                          <PopoverContent align="end" className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md">
                            <ColorPickerPanel
                              title={t("settings.editorTextColor")}
                              value={settings.customEditorTextColor || ""}
                              fallbackColor={
                                typeof document !== "undefined" && document.documentElement.classList.contains("dark")
                                  ? "#e2e8f0"
                                  : "#1e293b"
                              }
                              emptyDisplayLabel={t("settings.themeDefaultColor")}
                              commitMode="release"
                              onLiveChange={(hex) =>
                                applyCustomTextColorCssVars({
                                  interfaceColor: settings.customInterfaceTextColor,
                                  editorColor: hex,
                                  colorScheme: settings.colorScheme,
                                  appearanceStyle: settings.appearanceStyle || "default",
                                })
                              }
                              onChange={(hex) => updateSetting("customEditorTextColor", hex)}
                              onEmptyInput={() => updateSetting("customEditorTextColor", "")}
                              resetAction={
                                settings.customEditorTextColor
                                  ? {
                                      label: t("settings.resetToThemeDefault"),
                                      icon: "reset",
                                      onClick: () => updateSetting("customEditorTextColor", ""),
                                    }
                                  : undefined
                              }
                              presets={CUSTOM_TEXT_COLOR_PRESETS}
                              showPresetsLabel
                            >
                              <div className="pt-2.5 border-t border-border/40">
                                <span className="text-[10px] font-medium text-muted-foreground mb-1.5 block">
                                  {t("settings.previewExample")}
                                </span>
                                <div className="px-3 py-2 rounded-xl bg-background border border-border/50">
                                  <p
                                    className="text-xs text-editor-foreground leading-relaxed"
                                    style={{ fontFamily: "var(--editor-font-family, var(--app-font-family))" }}
                                  >
                                    {t("settings.previewEditorText")}
                                  </p>
                                </div>
                              </div>
                            </ColorPickerPanel>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    <div
                      data-setting-id="appearance-tag-color-style"
                      className={`pt-2 border-t border-border/30 flex items-center justify-between gap-4 ${getSettingHighlightClass("appearance-tag-color-style")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.tagColorStyle")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.tagStyleDesc")}</p>
                      </div>
                      <Select value={settings.tagColorStyle} onValueChange={(v) => updateSetting("tagColorStyle", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="multicolor">{t("settings.tagColorStyleMulticolor")}</SelectItem>
                          <SelectItem value="accent">{t("settings.tagColorStyleAccent")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-accent-headings"
                      className={`pt-2 border-t border-border/30 flex items-center justify-between ${getSettingHighlightClass("appearance-accent-headings")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.accentHeadings")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.accentHeadingsDesc")}</p>
                      </div>
                      <Switch checked={settings.accentHeadings} onCheckedChange={(v) => updateSetting("accentHeadings", v)} />
                    </div>
                  </div>

                  {/* Editor Background Image Card */}
                  <div
                    data-setting-id="appearance-editor-background"
                    className={`rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm ${getSettingHighlightClass("appearance-editor-background")}`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          {t("settings.editorBackgroundGroup")}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {t("settings.editorBackgroundDesc")}
                        </p>
                      </div>
                      <Switch
                        data-testid="editor-bg-enable-switch"
                        checked={Boolean(settings.editorBackgroundEnabled && settings.editorBackgroundImage)}
                        onCheckedChange={(checked) => {
                          if (checked && !settings.editorBackgroundImage) {
                            bgImageFileInputRef.current?.click();
                            return;
                          }
                          updateSetting("editorBackgroundEnabled", checked);
                        }}
                        aria-label={t("settings.editorBackgroundGroup")}
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    {/* Live Preview Box */}
                    <div className="relative h-28 @sm:h-32 w-full rounded-xl border border-border/60 bg-background overflow-hidden flex items-center justify-center">
                      <EditorBackgroundLayer
                        imageUrlOverride={settings.editorBackgroundImage ? editorBgUrl : null}
                        enabledOverride={Boolean(settings.editorBackgroundImage && editorBgUrl && settings.editorBackgroundEnabled)}
                        opacityOverride={effectiveBgOpacity}
                        blurOverride={effectiveBgBlur}
                        fitOverride={settings.editorBackgroundFit}
                        positionOverride={settings.editorBackgroundPosition}
                      />
                      {settings.editorBackgroundImage && editorBgUrl ? (
                        <div className="relative z-[1] w-full h-full p-3.5 flex flex-col justify-between pointer-events-none select-none">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-card/80 backdrop-blur-sm px-2 py-0.5 text-[11px] font-medium text-foreground max-w-[70%] truncate">
                              {editorBgMeta?.fileName || t("settings.editorBgCustomImage")}
                            </span>
                            <span className="inline-flex items-center rounded-md border border-border/60 bg-card/80 backdrop-blur-sm px-2 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                              {settings.editorBackgroundEnabled
                                ? `${effectiveBgOpacity}%`
                                : t("settings.editorBgDisabledBadge")}
                            </span>
                          </div>
                          <div className="space-y-1 max-w-sm">
                            <p className="text-sm font-semibold text-editor-foreground drop-shadow-sm">
                              {t("settings.editorBgPreviewTitle")}
                            </p>
                            <p className="text-xs text-editor-foreground/80 line-clamp-1">
                              {t("settings.editorBgPreviewBody")}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="relative z-[1] flex flex-col items-center justify-center gap-1.5 text-center px-4">
                          <ImagePlus className="h-5 w-5 text-muted-foreground/60" />
                          <p className="text-xs text-muted-foreground">
                            {t("settings.editorBgEmptyHint")}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Upload / Workspace / Remove Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUploadingBgImage}
                        onClick={() => bgImageFileInputRef.current?.click()}
                        className="h-8 rounded-xl gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        {isUploadingBgImage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {settings.editorBackgroundImage
                            ? t("settings.editorBgChangeImage")
                            : t("settings.editorBgUploadImage")}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUploadingBgImage}
                        onClick={() => setBgWorkspacePickerOpen(true)}
                        className="h-8 rounded-xl gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        <Folder className="h-3.5 w-3.5" />
                        <span>{t("settings.editorBgPickFromWorkspace")}</span>
                      </Button>

                      {settings.editorBackgroundImage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleRemoveEditorBgImage()}
                          className="h-8 rounded-xl gap-1.5 text-xs font-medium text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer ml-auto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t("settings.editorBgRemoveImage")}</span>
                        </Button>
                      )}
                    </div>

                    {/* Fine-Tuning Controls (Opacity, Blur, Fit, Position) */}
                    {settings.editorBackgroundImage && (
                      <div className="pt-2 border-t border-border/30 space-y-3.5">
                        {/* Opacity */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-foreground">
                              {t("settings.editorBgOpacity")}
                            </label>
                            <span className="text-xs font-medium tabular-nums text-muted-foreground">
                              {effectiveBgOpacity}%
                            </span>
                          </div>
                          <Slider
                            value={[effectiveBgOpacity]}
                            min={5}
                            max={100}
                            step={1}
                            onValueChange={([val]) => {
                              if (typeof val === "number") {
                                setDraftBgOpacity(val);
                              }
                            }}
                            onValueCommit={([val]) => {
                              setDraftBgOpacity(null);
                              if (typeof val === "number") {
                                updateSetting("editorBackgroundOpacity", val);
                              }
                            }}
                            aria-label={t("settings.editorBgOpacity")}
                          />
                        </div>

                        {/* Blur */}
                        <div className="space-y-2 pt-2 border-t border-border/30">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-foreground">
                              {t("settings.editorBgBlur")}
                            </label>
                            <span className="text-xs font-medium tabular-nums text-muted-foreground">
                              {effectiveBgBlur}px
                            </span>
                          </div>
                          <Slider
                            value={[effectiveBgBlur]}
                            min={0}
                            max={24}
                            step={1}
                            onValueChange={([val]) => {
                              if (typeof val === "number") {
                                setDraftBgBlur(val);
                              }
                            }}
                            onValueCommit={([val]) => {
                              setDraftBgBlur(null);
                              if (typeof val === "number") {
                                updateSetting("editorBackgroundBlur", val);
                              }
                            }}
                            aria-label={t("settings.editorBgBlur")}
                          />
                        </div>

                        {/* Fit */}
                        <div className="flex items-center justify-between gap-4 pt-2 border-t border-border/30">
                          <div className="min-w-0 flex-1">
                            <label className="text-xs font-semibold text-foreground">
                              {t("settings.editorBgFit")}
                            </label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {t("settings.editorBgFitDesc")}
                            </p>
                          </div>
                          <Select
                            value={settings.editorBackgroundFit || "cover"}
                            onValueChange={(v) =>
                              updateSetting("editorBackgroundFit", v as "cover" | "contain" | "tile")
                            }
                          >
                            <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="cover">{t("settings.editorBgFitCover")}</SelectItem>
                              <SelectItem value="contain">{t("settings.editorBgFitContain")}</SelectItem>
                              <SelectItem value="tile">{t("settings.editorBgFitTile")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Position */}
                        <div className="flex items-center justify-between gap-4 pt-2 border-t border-border/30">
                          <div className="min-w-0 flex-1">
                            <label className="text-xs font-semibold text-foreground">
                              {t("settings.editorBgPosition")}
                            </label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {t("settings.editorBgPositionDesc")}
                            </p>
                          </div>
                          <Select
                            value={settings.editorBackgroundPosition || "center"}
                            onValueChange={(v) =>
                              updateSetting("editorBackgroundPosition", v as "center" | "top" | "bottom")
                            }
                          >
                            <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="center">{t("settings.editorBgPosCenter")}</SelectItem>
                              <SelectItem value="top">{t("settings.editorBgPosTop")}</SelectItem>
                              <SelectItem value="bottom">{t("settings.editorBgPosBottom")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Icon Pack Selection Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    {(() => {
                      const totalIconPackPages = Math.max(
                        1,
                        Math.ceil(ICON_PACK_OPTIONS.length / ICON_PACKS_PER_PAGE)
                      );
                      const safeIconPackPage = Math.min(
                        Math.max(0, iconPackPage),
                        totalIconPackPages - 1
                      );
                      const visibleIconPacks = showAllIconPacks
                        ? ICON_PACK_OPTIONS
                        : ICON_PACK_OPTIONS.slice(
                            safeIconPackPage * ICON_PACKS_PER_PAGE,
                            (safeIconPackPage + 1) * ICON_PACKS_PER_PAGE
                          );

                      return (
                        <div
                          data-setting-id="appearance-icon-pack"
                          className={`space-y-4 ${getSettingHighlightClass("appearance-icon-pack")}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.iconPackGroup")}</h3>
                              <p className="text-xs text-muted-foreground mt-0.5">{t("settings.iconPackDesc")}</p>
                            </div>
                            {ICON_PACK_OPTIONS.length > ICON_PACKS_PER_PAGE && (
                              <button
                                type="button"
                                data-testid="appearance-icon-packs-toggle-all"
                                onClick={() => setShowAllIconPacks((prev) => !prev)}
                                aria-expanded={showAllIconPacks}
                                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-medium shrink-0 transition-all cursor-pointer ${
                                  showAllIconPacks
                                    ? "border-primary bg-primary/10 text-primary font-semibold shadow-sm"
                                    : "border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-muted/80"
                                }`}
                              >
                                <span>
                                  {showAllIconPacks
                                    ? t("settings.visualAppearanceShowLess")
                                    : t("settings.visualAppearanceShowAll", {
                                        count: ICON_PACK_OPTIONS.length,
                                      })}
                                </span>
                                <ChevronDownIcon
                                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                    showAllIconPacks ? "rotate-180" : ""
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          <div
                            key={showAllIconPacks ? "all" : safeIconPackPage}
                            className="grid grid-cols-1 @[460px]:grid-cols-2 @sm:grid-cols-3 gap-3 pt-1 luno-section-enter"
                          >
                            {visibleIconPacks.map((pack) => {
                              const isSelected = (settings.iconPack || "lucide") === pack.id;
                              const FolderIcon = getToolbarIcon("folder", pack.id);
                              const FileIcon = getToolbarIcon("fileText", pack.id);
                              const BoldIcon = getToolbarIcon("bold", pack.id);
                              const SparkleIcon = getToolbarIcon("sparkles", pack.id);
                              const SettingsIcon = getToolbarIcon("settings", pack.id);

                              return (
                                <button
                                  key={pack.id}
                                  type="button"
                                  onClick={() => updateSetting("iconPack", pack.id)}
                                  className={`flex flex-col p-3.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                                    isSelected
                                      ? "border-primary bg-primary/10 shadow-sm"
                                      : "border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-foreground/[0.02]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-2">
                                    <span className={`text-xs font-semibold ${isSelected ? "text-primary font-bold" : "text-foreground"}`}>
                                      {t(pack.nameKey)}
                                    </span>
                                  </div>

                                  {/* Mini Icons Strip Preview */}
                                  <div className="flex items-center gap-2 p-2 rounded-lg bg-background/60 border border-border/40 mb-2">
                                    <FolderIcon className="w-4 h-4 text-amber-500" />
                                    <FileIcon className="w-4 h-4 text-primary" />
                                    <BoldIcon className="w-4 h-4 text-foreground/80" />
                                    <SparkleIcon className="w-4 h-4 text-purple-400" />
                                    <SettingsIcon className="w-4 h-4 text-muted-foreground" />
                                  </div>

                                  <p className="text-[11px] text-muted-foreground line-clamp-2 mt-auto">
                                    {t(pack.descKey as any)}
                                  </p>
                                  <div className="flex items-center justify-between text-[10px] text-muted-foreground/70 mt-2 pt-1.5 border-t border-border/20">
                                    <span>{pack.author}</span>
                                    <span className="tabular-nums">{pack.count}</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {!showAllIconPacks && totalIconPackPages > 1 && (
                            <SettingsPaginationBar
                              testId="appearance-icon-packs-pagination"
                              page={safeIconPackPage}
                              totalPages={totalIconPackPages}
                              statusLabel={t("settings.visualAppearancePageStatus", {
                                page: safeIconPackPage + 1,
                                total: totalIconPackPages,
                              })}
                              prevLabel={t("settings.iconPackPrevPage")}
                              nextLabel={t("settings.iconPackNextPage")}
                              prevIcon={ChevronLeftIcon}
                              nextIcon={ChevronRightIcon}
                              getPageLabel={(page) =>
                                t("settings.iconPackGoToPage", { page })
                              }
                              onPageChange={setIconPackPage}
                            />
                          )}
                        </div>
                      );
                    })()}

                    <div
                      data-setting-id="appearance-show-file-icons"
                      className={`flex items-center justify-between gap-4 pt-3 border-t border-border/30 ${getSettingHighlightClass("appearance-show-file-icons")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showFileIcons")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showFileIconsDesc")}</p>
                      </div>
                      <Switch
                        checked={settings.showFileIcons !== false}
                        onCheckedChange={(checked) => updateSetting("showFileIcons", checked)}
                       
                      />
                    </div>
                  </div>

                    {/* Typography */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.typographyGroup")}</h3>
                      <button
                        type="button"
                        onClick={() => fontFileInputRef.current?.click()}
                        disabled={isUploadingFont}
                        className="h-9 flex items-center gap-1.5 px-3.5 text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-lg transition-colors cursor-pointer border border-border/40 disabled:opacity-50"
                      >
                        {isUploadingFont ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        <span>{t("settings.uploadFont")}</span>
                      </button>
                    </div>

                    {/* Interface Font */}
                    <div
                      data-setting-id="appearance-interface-font"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("appearance-interface-font")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.interfaceFontFamily")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.interfaceFontFamilyDesc")}</p>
                      </div>
                      <Select value={settings.fontFamily} onValueChange={(v) => updateSetting("fontFamily", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-64">
                          {customFonts && customFonts.length > 0 && (
                            <SelectGroup>
                              <SelectLabel>{t("settings.customFonts")}</SelectLabel>
                              {customFonts.map((font) => (
                                <SelectItem key={font.id} value={font.id} style={{ fontFamily: font.css }}>
                                  <span style={{ fontFamily: font.css }}>{font.name}</span>
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          <SelectGroup>
                            {customFonts && customFonts.length > 0 && (
                              <SelectLabel>{t("settings.systemFonts")}</SelectLabel>
                            )}
                            {FONT_OPTIONS.map((font) => (
                              <SelectItem key={font.id} value={font.id} style={{ fontFamily: font.css }}>
                                <span style={{ fontFamily: font.css }}>{t(font.nameKey)}</span>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Editor Font */}
                    <div
                      data-setting-id="appearance-editor-font"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-editor-font")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.editorFontFamily")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.editorFontFamilyDesc")}</p>
                      </div>
                      <Select value={settings.editorFontFamily || settings.fontFamily} onValueChange={(v) => updateSetting("editorFontFamily", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-64">
                          {customFonts && customFonts.length > 0 && (
                            <SelectGroup>
                              <SelectLabel>{t("settings.customFonts")}</SelectLabel>
                              {customFonts.map((font) => (
                                <SelectItem key={font.id} value={font.id} style={{ fontFamily: font.css }}>
                                  <span style={{ fontFamily: font.css }}>{font.name}</span>
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          <SelectGroup>
                            {customFonts && customFonts.length > 0 && (
                              <SelectLabel>{t("settings.systemFonts")}</SelectLabel>
                            )}
                            {FONT_OPTIONS.map((font) => (
                              <SelectItem key={font.id} value={font.id} style={{ fontFamily: font.css }}>
                                <span style={{ fontFamily: font.css }}>{t(font.nameKey)}</span>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-editor-font-size"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-editor-font-size")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.editorFontSize")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.fontSizeDesc")} ({settings.editorFontSize}px)</p>
                      </div>
                      <Select value={String(settings.editorFontSize)} onValueChange={(v) => updateSetting("editorFontSize", Number(v))}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {FONT_SIZE_OPTIONS.map((size) => (
                            <SelectItem key={size} value={String(size)}>
                              {size}px
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Custom Workspace Fonts Management */}
                    {customFonts && customFonts.length > 0 && (
                      <div
                        data-setting-id="appearance-custom-fonts"
                        className={`pt-3 border-t border-border/30 space-y-2.5 ${getSettingHighlightClass("appearance-custom-fonts")}`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-xs font-semibold text-foreground">{t("settings.customFonts")}</label>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{t("settings.manageFontsDesc")}</p>
                          </div>
                          <span className="text-xs font-normal text-muted-foreground">
                            {customFonts.length}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 @sm:grid-cols-2 gap-2">
                          {customFonts.map((font) => {
                            const sizeText = getFontDisplayFileSize(font);
                            return (
                              <div
                                key={font.id}
                                className="group flex items-center justify-between p-2.5 rounded-xl border border-border/60 bg-muted/20 hover:bg-muted/40 transition-colors"
                              >
                                <div className="min-w-0 flex-1 mr-2">
                                  <p
                                    className="text-xs font-medium truncate text-foreground"
                                    style={{ fontFamily: font.css || font.name }}
                                  >
                                    {font.name}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground truncate mt-1">
                                    {font.format.toUpperCase()}{sizeText ? ` · ${sizeText}` : ""}
                                  </p>
                                </div>
                                <div className="flex items-center shrink-0">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-foreground/5 opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 cursor-pointer transition-opacity"
                                      >
                                        <MoreHorizontal className="h-4 w-4" />
                                        <span className="sr-only">Actions</span>
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5 shadow-md">
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setFontToRename(font);
                                          setFontRenameValue(font.name);
                                        }}
                                        className="gap-2.5 py-1.5 px-3 rounded-lg cursor-pointer text-[13px]"
                                      >
                                        <Pencil className="h-4 w-4" />
                                        <span>{t("settings.renameFont")}</span>
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        variant="destructive"
                                        onClick={() => setFontToDelete(font)}
                                        className="gap-2.5 py-1.5 px-3 rounded-lg text-destructive focus:text-destructive cursor-pointer text-[13px]"
                                      >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                        <span>{t("settings.deleteFont")}</span>
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Layout Density */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.layoutGroup")}</h3>

                    <div
                      data-setting-id="appearance-interface-scale"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-interface-scale")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.interfaceScale")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.interfaceScaleDesc")}</p>
                      </div>
                      <Select value={String(settings.interfaceScale || 100)} onValueChange={(v) => updateSetting("interfaceScale", Number(v))}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="80">80%</SelectItem>
                          <SelectItem value="90">90%</SelectItem>
                          <SelectItem value="100">{t("settings.interfaceScaleDefault")}</SelectItem>
                          <SelectItem value="110">110%</SelectItem>
                          <SelectItem value="125">125%</SelectItem>
                          <SelectItem value="150">150%</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-editor-width"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-editor-width")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.editorWidth")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.editorWidthDesc")}</p>
                      </div>
                      <Select value={settings.editorWidth} onValueChange={(v) => updateSetting("editorWidth", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="compact">{t("settings.optCompact640")}</SelectItem>
                          <SelectItem value="standard">{t("settings.optStandard800")}</SelectItem>
                          <SelectItem value="full">{t("settings.optFullWidth")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-line-height"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-line-height")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.lineHeight")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.lineHeightDesc")}</p>
                      </div>
                      <Select value={settings.lineHeight} onValueChange={(v) => updateSetting("lineHeight", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1.4">{t("settings.optLineCompact")}</SelectItem>
                          <SelectItem value="1.6">{t("settings.optLineStandard")}</SelectItem>
                          <SelectItem value="1.8">{t("settings.optLineSpacious")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-sidebar-density"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-sidebar-density")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.sidebarDensity")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.sidebarDensityDesc")}</p>
                      </div>
                      <Select value={settings.sidebarDensity} onValueChange={(v) => updateSetting("sidebarDensity", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="comfortable">{t("settings.densityComfortable")}</SelectItem>
                          <SelectItem value="compact">{t("settings.densityCompact")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="appearance-show-guide-lines"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-show-guide-lines")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showGuideLines")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showGuideLinesDesc")}</p>
                      </div>
                      <Switch
                        data-testid="sidebar-guide-lines-switch"
                        checked={settings.showGuideLines}
                        onCheckedChange={(v) => updateSetting("showGuideLines", v)}
                       
                      />
                    </div>

                    <div
                      data-setting-id="appearance-app-layout"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("appearance-app-layout")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.appLayout")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.appLayoutDesc")}</p>
                      </div>
                      <Select value={settings.appLayout || "default"} onValueChange={(v) => updateSetting("appLayout", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">{t("settings.layoutDefault")}</SelectItem>
                          <SelectItem value="compact">{t("settings.layoutCompact")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. EDITOR */}
              {safeActiveCategory === "editor" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.writingBehaviorGroup")}</h3>

                    <div
                      data-setting-id="editor-auto-save"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("editor-auto-save")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.autoSave")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.autoSaveDesc")}</p>
                      </div>
                      <Switch checked={settings.autoSave} onCheckedChange={(v) => updateSetting("autoSave", v)} />
                    </div>

                    <div
                      data-setting-id="editor-show-toolbar"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-show-toolbar")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showToolbar")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showToolbarDesc")}</p>
                      </div>
                      <Switch checked={settings.showToolbar !== false} onCheckedChange={(v) => updateSetting("showToolbar", v)} />
                    </div>

                    <div
                      data-setting-id="editor-toggle-heading"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-toggle-heading")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.toggleHeading")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.toggleHeadingDesc")}</p>
                      </div>
                      <Switch checked={(settings as any).toggleHeading !== false} onCheckedChange={(v) => updateSetting("toggleHeading" as any, v)} className="cursor-pointer" />
                    </div>

                    <div
                      data-setting-id="editor-show-word-count"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-show-word-count")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showWordCount")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showWordCountDesc")}</p>
                      </div>
                      <Switch checked={settings.showWordCount} onCheckedChange={(v) => updateSetting("showWordCount", v)} />
                    </div>

                    <div
                      data-setting-id="editor-spell-check"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-spell-check")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.spellCheckSetting")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.spellCheckSettingDesc")}</p>
                      </div>
                      <Switch checked={settings.spellCheck !== false} onCheckedChange={(v) => updateSetting("spellCheck", v)} />
                    </div>

                    <div
                      data-setting-id="editor-wrong-language-suggestion"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-wrong-language-suggestion")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.wrongLanguageSuggestion")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.wrongLanguageSuggestionDesc")}</p>
                      </div>
                      <Switch checked={settings.wrongLanguageSuggestion !== false} onCheckedChange={(v) => updateSetting("wrongLanguageSuggestion", v)} />
                    </div>

                    {isElectronDesktop && (
                      <>
                        <div
                          data-setting-id="editor-global-fix-language"
                          className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-global-fix-language")}`}
                        >
                          <div>
                            <label className="text-xs font-semibold text-foreground">
                              {t("settings.globalFixLanguage", { shortcut: fixLangShortcutDisplay })}
                            </label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {t("settings.globalFixLanguageDesc", { shortcut: fixLangShortcutDisplay })}
                            </p>
                            {globalFixLanguageConflict && settings.globalFixLanguage !== false && (
                              <p className="text-xs text-amber-500 mt-1">
                                {t("settings.globalFixLanguageConflict", { shortcut: fixLangShortcutDisplay })}
                              </p>
                            )}
                          </div>
                          <Switch
                            data-testid="global-fix-language-switch"
                            checked={settings.globalFixLanguage !== false}
                            onCheckedChange={(v) => updateSetting("globalFixLanguage", v)}
                           
                          />
                        </div>

                        <div
                          data-setting-id="editor-global-fix-language-shortcut"
                          className={`pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-global-fix-language-shortcut")}`}
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <label className="text-xs font-semibold text-foreground">
                                {t("settings.globalFixLanguageShortcut")}
                              </label>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {t("settings.globalFixLanguageShortcutDesc")}
                              </p>
                            </div>
                            <ShortcutKeyRecorder
                              actionId="fixLanguage"
                              onErrorChange={setFixLangShortcutError}
                            />
                          </div>
                          {fixLangShortcutError && (
                            <p
                              data-testid="editor-fix-language-shortcut-error"
                              className="text-[11px] text-destructive mt-1.5"
                            >
                              {fixLangShortcutError}
                            </p>
                          )}
                        </div>

                        {settings.globalFixLanguage !== false &&
                          globalFixLanguageStatus?.backgroundHelperSupported && (
                            <div
                              data-setting-id="editor-background-fix-language-helper"
                              className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-background-fix-language-helper")}`}
                            >
                              <div>
                                <label className="text-xs font-semibold text-foreground">
                                  {t("settings.backgroundFixLanguageHelper")}
                                </label>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {t("settings.backgroundFixLanguageHelperDesc", { shortcut: fixLangShortcutDisplay })}
                                </p>
                              </div>
                              <Switch
                                data-testid="background-fix-language-helper-switch"
                                checked={settings.backgroundFixLanguageHelper !== false}
                                onCheckedChange={(v) => updateSetting("backgroundFixLanguageHelper", v)}
                               
                              />
                            </div>
                          )}

                        <div
                          data-setting-id="editor-fix-language-switch-keyboard"
                          className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-fix-language-switch-keyboard")}`}
                        >
                          <div>
                            <label className="text-xs font-semibold text-foreground">{t("settings.fixLanguageSwitchKeyboard")}</label>
                            <p className="text-xs text-muted-foreground mt-0.5">{t("settings.fixLanguageSwitchKeyboardDesc")}</p>
                          </div>
                          <Switch
                            data-testid="fix-language-switch-keyboard-switch"
                            checked={settings.fixLanguageSwitchKeyboard !== false}
                            onCheckedChange={(v) => updateSetting("fixLanguageSwitchKeyboard", v)}
                           
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.formattingHelpersGroup")}</h3>

                    <div
                      data-setting-id="editor-auto-pair-brackets"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("editor-auto-pair-brackets")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.autoPairBrackets")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.autoPairBracketsHint")}</p>
                      </div>
                      <Switch checked={settings.autoPairBrackets} onCheckedChange={(v) => updateSetting("autoPairBrackets", v)} />
                    </div>

                    <div
                      data-setting-id="editor-slash-commands"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-slash-commands")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.enableSlashCommands")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.enableSlashCommandsDesc")}</p>
                      </div>
                      <Switch checked={settings.enableSlashCommand !== false} onCheckedChange={(v) => updateSetting("enableSlashCommand", v)} className="cursor-pointer" />
                    </div>

                    <div
                      data-setting-id="editor-code-line-numbers"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-code-line-numbers")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showCodeLineNumbers")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showCodeLineNumbersHint")}</p>
                      </div>
                      <Switch checked={settings.showCodeLineNumbers} onCheckedChange={(v) => updateSetting("showCodeLineNumbers", v)} />
                    </div>

                    <div
                      data-setting-id="editor-code-indent-guides"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-code-indent-guides")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showCodeIndentGuides")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showCodeIndentGuidesHint")}</p>
                      </div>
                      <Switch checked={settings.showCodeIndentGuides !== false} onCheckedChange={(v) => updateSetting("showCodeIndentGuides", v)} />
                    </div>

                    <div
                      data-setting-id="editor-highlight-inline-code"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("editor-highlight-inline-code")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.highlightInlineCode")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.highlightInlineCodeDesc")}</p>
                      </div>
                      <Switch checked={settings.highlightInlineCode} onCheckedChange={(v) => updateSetting("highlightInlineCode", v)} />
                    </div>
                  </div>

                  {/* Custom Toolbar */}
                  <div
                    data-setting-id="editor-custom-toolbar"
                    className={`rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm ${getSettingHighlightClass("editor-custom-toolbar")}`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.customToolbar")}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.customToolbarDesc")}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateSetting("toolbarItemsOrder", DEFAULT_TOOLBAR_ORDER);
                          updateSetting("hiddenToolbarItems", DEFAULT_HIDDEN_TOOLBAR_ITEMS);
                          updateSetting("toolbarConfiguredV3" as any, true);
                          toast({
                            title: t("settings.resetToolbarDefaults"),
                            description: t("settings.resetToolbarDefaultsDesc"),
                          });
                        }}
                        className="h-9 flex items-center gap-1.5 px-3.5 text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-lg transition-colors cursor-pointer border border-border/40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t("settings.resetToolbarDefaults")}</span>
                      </button>
                    </div>

                    {/* Presets Grid */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground">
                        <span className="font-medium">{t("settings.toolbarPresets")}</span>
                      </div>
                      <div className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 gap-2">
                      {TOOLBAR_PRESETS.map((preset) => {
                        const currHidden = settings.hiddenToolbarItems || DEFAULT_HIDDEN_TOOLBAR_ITEMS;
                        const isMatch =
                          preset.hidden.length === currHidden.length &&
                          preset.hidden.every((id) => currHidden.includes(id));

                        const PRESET_ICONS: Record<string, any> = {
                          standard: Layers,
                          minimal: Feather,
                          tasks: ListTodoIcon,
                          academic: BookOpen,
                          technical: SquareCode,
                          all: LayoutGrid,
                        };
                        const PresetIcon = PRESET_ICONS[preset.id] || Layers;

                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              updateSetting("toolbarItemsOrder", preset.order);
                              updateSetting("hiddenToolbarItems", preset.hidden);
                              updateSetting("toolbarConfiguredV3" as any, true);
                              toast({
                                title: t("settings.presetApplied"),
                                description: t(preset.nameKey),
                              });
                            }}
                            className={`flex items-center justify-start gap-2.5 px-3 py-2 rounded-xl text-xs transition-all cursor-pointer select-none border ${
                              isMatch
                                ? "bg-primary/10 border-primary/70 text-primary shadow-sm ring-1 ring-primary/20 font-semibold"
                                : "bg-muted/30 border-border/40 text-foreground/85 hover:text-foreground hover:bg-muted/60 hover:border-border hover:shadow-sm"
                            }`}
                          >
                            <PresetIcon className="h-4 w-4 shrink-0" />
                            <span className="truncate flex-1 text-left">{t(preset.nameKey)}</span>
                          </button>
                        );
                      })}
                      </div>
                    </div>

                    {/* Toolbar Reorder List */}
                    {(() => {
                      const toolbarOrder = settings.toolbarItemsOrder || DEFAULT_TOOLBAR_ORDER;
                      const hiddenSet = new Set(settings.hiddenToolbarItems || []);
                      const activeCount = toolbarOrder.length - hiddenSet.size;

                      const moveItem = (index: number, dir: "up" | "down") => {
                        const targetIdx = dir === "up" ? index - 1 : index + 1;
                        if (targetIdx < 0 || targetIdx >= toolbarOrder.length) return;
                        const newArr = [...toolbarOrder];
                        const [item] = newArr.splice(index, 1);
                        newArr.splice(targetIdx, 0, item);
                        updateSetting("toolbarItemsOrder", newArr);
                        updateSetting("toolbarConfiguredV3" as any, true);
                      };

                      const toggleHidden = (id: string) => {
                        const currHidden = settings.hiddenToolbarItems || [];
                        const nextHidden = currHidden.includes(id)
                          ? currHidden.filter((i) => i !== id)
                          : [...currHidden, id];
                        updateSetting("hiddenToolbarItems", nextHidden);
                        updateSetting("toolbarConfiguredV3" as any, true);
                      };

                      const renderedItems = toolbarOrder.map((id, index) => {
                        const def = TOOLBAR_TOOL_DEFS[id];
                        if (!def) return null;
                        const IconComp = getToolbarIcon(id, pack);
                        const isHidden = hiddenSet.has(id);
                        const isDragging = draggedToolbarIndex === index;
                        const isDragOver = dragOverToolbarIndex === index && draggedToolbarIndex !== index;

                        return (
                            <div
                              key={id}
                              draggable
                              onDragStart={(e) => {
                                setDraggedToolbarIndex(index);
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", id);
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                if (draggedToolbarIndex !== null && draggedToolbarIndex !== index) {
                                  const newArr = [...toolbarOrder];
                                  const [item] = newArr.splice(draggedToolbarIndex, 1);
                                  newArr.splice(index, 0, item);
                                  updateSetting("toolbarItemsOrder", newArr);
                                  setDraggedToolbarIndex(index);
                                }
                                if (dragOverToolbarIndex !== index) {
                                  setDragOverToolbarIndex(index);
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverToolbarIndex === index) {
                                  setDragOverToolbarIndex(null);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDraggedToolbarIndex(null);
                                setDragOverToolbarIndex(null);
                              }}
                              onDragEnd={() => {
                                setDraggedToolbarIndex(null);
                                setDragOverToolbarIndex(null);
                              }}
                              className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-all cursor-grab active:cursor-grabbing select-none ${
                                isDragging
                                  ? "opacity-40 scale-[0.98] border-primary/50 bg-primary/5 shadow-inner"
                                  : isDragOver
                                  ? "border-primary bg-primary/10 shadow-sm"
                                  : isHidden
                                  ? "bg-muted/30 border-border/20 opacity-60 text-muted-foreground hover:border-border/60"
                                  : "bg-background border-border/40 text-foreground hover:border-border shadow-sm"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
                                <GripVertical className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                                <div className="h-7 w-7 rounded-md bg-muted/60 flex items-center justify-center shrink-0">
                                  <IconComp className="h-3.5 w-3.5" />
                                </div>
                                <span className="text-xs font-medium truncate">{t(def.labelKey)}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 hidden @sm:inline">
                                  {t(def.categoryKey)}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      disabled={index === 0}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        moveItem(index, "up");
                                      }}
                                      aria-label={t("settings.moveUp")}
                                      className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                                    >
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" sideOffset={4}>
                                    {t("settings.moveUp")}
                                  </TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      disabled={index === toolbarOrder.length - 1}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        moveItem(index, "down");
                                      }}
                                      aria-label={t("settings.moveDown")}
                                      className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                                    >
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" sideOffset={4}>
                                    {t("settings.moveDown")}
                                  </TooltipContent>
                                </Tooltip>

                                {def.locked ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <div
                                        aria-label={t("settings.toolLocked")}
                                        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground/40 cursor-not-allowed"
                                      >
                                        <Lock className="h-3.5 w-3.5" />
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" sideOffset={4}>
                                      {t("settings.toolLocked")}
                                    </TooltipContent>
                                  </Tooltip>
                                ) : (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleHidden(id);
                                        }}
                                        aria-label={isHidden ? t("settings.showTool") : t("settings.hideTool")}
                                        className={`h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                          isHidden
                                            ? "text-muted-foreground/60 hover:text-foreground hover:bg-muted"
                                            : "text-primary hover:bg-primary/10"
                                        }`}
                                      >
                                        {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" sideOffset={4}>
                                      {isHidden ? t("settings.showTool") : t("settings.hideTool")}
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>
                            </div>
                          );
                        });

                        return (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground">
                              <span className="font-medium">{t("settings.dragToReorder")}</span>
                              <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground font-medium">
                                {activeCount} / {toolbarOrder.length}
                              </span>
                            </div>

                            <div className="space-y-1.5 max-h-[380px] overflow-y-auto no-scrollbar pr-1 border border-border/30 rounded-xl p-2 bg-muted/20">
                              {renderedItems}
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                </div>
              )}
              {safeActiveCategory === "files" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.fileCreationGroup")}</h3>

                    <div
                      data-setting-id="files-default-extension"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("files-default-extension")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.defaultExtension")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.defaultExtensionDesc")}</p>
                      </div>
                      <Select value={settings.defaultExtension} onValueChange={(v) => updateSetting("defaultExtension", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="md">{t("settings.extMd")}</SelectItem>
                          <SelectItem value="txt">{t("settings.optTxtPlain")}</SelectItem>
                          <SelectItem value="html">{t("settings.extHtml")}</SelectItem>
                          <SelectItem value="canvas">{t("settings.extCanvas")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="files-new-file-pattern"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("files-new-file-pattern")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.newFilePattern")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.newFilePatternDesc")}</p>
                      </div>
                      <Select value={settings.newFilePattern} onValueChange={(v) => updateSetting("newFilePattern", v as any)}>
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="untitled">{t("settings.optUntitledPattern")}</SelectItem>
                          <SelectItem value="date">
                            {t("settings.dateNote", { v0: getDatePatternLabel(settings.dateFormat) })}
                          </SelectItem>
                          <SelectItem value="daily">
                            {t("settings.dailyDaily", { v0: getDatePatternLabel(settings.dateFormat) })}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="files-auto-folder-icons"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("files-auto-folder-icons")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.autoFolderIcons")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.autoFolderIconsDesc")}</p>
                      </div>
                      <Switch
                        checked={settings.autoFolderIcons !== false}
                        onCheckedChange={(checked) => updateSetting("autoFolderIcons", checked)}
                       
                      />
                    </div>
                  </div>

                  {/* File Display Settings */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.fileDisplayGroup")}</h3>

                    <div
                      data-setting-id="files-show-extensions"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("files-show-extensions")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showFileExtensions")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showFileExtensionsDesc")}</p>
                      </div>
                      <Switch
                        data-testid="show-file-extensions-switch"
                        checked={settings.showFileExtensions === true}
                        onCheckedChange={(checked) => updateSetting("showFileExtensions", checked)}
                       
                      />
                    </div>

                    <div
                      data-setting-id="files-show-type-badges"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("files-show-type-badges")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.showFileTypeBadges")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.showFileTypeBadgesDesc")}</p>
                      </div>
                      <Switch
                        data-testid="show-file-type-badges-switch"
                        checked={settings.showFileTypeBadges !== false}
                        onCheckedChange={(checked) => updateSetting("showFileTypeBadges", checked)}
                      />
                    </div>
                  </div>

                  {/* Trash & Deletion Settings */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("trash.title")}</h3>

                    <div
                      data-setting-id="files-trash-retention"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("files-trash-retention")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("trash.trashRetention")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("trash.trashRetentionDesc")}</p>
                      </div>
                      <Select
                        value={String(settings.trashRetentionDays ?? 30)}
                        onValueChange={(v) => updateSetting("trashRetentionDays", Number(v))}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="7">{t("trash.retention7Days")}</SelectItem>
                          <SelectItem value="14">{t("trash.retention14Days")}</SelectItem>
                          <SelectItem value="30">{t("trash.retention30Days")}</SelectItem>
                          <SelectItem value="60">{t("trash.retention60Days")}</SelectItem>
                          <SelectItem value="90">{t("trash.retention90Days")}</SelectItem>
                          <SelectItem value="0">{t("trash.retentionNever")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="files-confirm-before-delete"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("files-confirm-before-delete")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.confirmBeforeDelete")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.confirmBeforeDeleteDesc")}</p>
                      </div>
                      <Switch
                        checked={settings.confirmBeforeDelete}
                        onCheckedChange={(v) => updateSetting("confirmBeforeDelete", v)}
                       
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 5. MARKDOWN */}
              {safeActiveCategory === "markdown" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.syntaxGroup")}</h3>

                    <div
                      data-setting-id="markdown-gfm"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("markdown-gfm")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">GitHub Flavored Markdown (GFM)</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.gfmDesc")}</p>
                      </div>
                      <Switch checked={true} disabled />
                    </div>

                    <div
                      data-setting-id="markdown-smart-typography"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("markdown-smart-typography")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.smartTypo")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.smartTypoDesc")}</p>
                      </div>
                      <Switch
                        checked={settings.smartTypography !== false}
                        onCheckedChange={(val) => updateSetting("smartTypography", val)}
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    <div
                      data-setting-id="markdown-live-preview"
                      className={`flex items-center justify-between gap-4 pt-2 border-t border-border/30 ${getSettingHighlightClass("markdown-live-preview")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.readingModeLivePreview")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.readingModeLivePreviewDesc")}</p>
                      </div>
                      <Switch
                        data-testid="markdown-reading-mode-live-preview-switch"
                        checked={settings.readingModeLivePreview === true}
                        onCheckedChange={(val) => updateSetting("readingModeLivePreview", val)}
                        className="cursor-pointer shrink-0"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 6. TEMPLATES */}
              {safeActiveCategory === "templates" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.templatesGroup")}</h3>

                    {/* Markdown (.md) */}
                    <div
                      data-setting-id="templates-md"
                      className={`flex items-center justify-between gap-4 py-2 border-b border-border/40 ${getSettingHighlightClass("templates-md")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.templateMdTitle")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.templateMdDesc")}</p>
                      </div>
                      <Select
                        value={settings.defaultTemplateMd || settings.defaultNoteTemplate || "blank"}
                        onValueChange={(val) => {
                          updateSetting("defaultTemplateMd", val as any);
                          updateSetting("defaultNoteTemplate", val as any);
                        }}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="blank">{t("settings.optBlankDocument")}</SelectItem>
                          <SelectItem value="daily">{t("settings.optDailyNote")}</SelectItem>
                          <SelectItem value="weekly-review">{t("settings.optWeeklyReview")}</SelectItem>
                          <SelectItem value="todo">{t("settings.optTodoList")}</SelectItem>
                          <SelectItem value="meeting">{t("settings.optMeetingNotes")}</SelectItem>
                          <SelectItem value="project">{t("settings.optProjectPlan")}</SelectItem>
                          <SelectItem value="study">{t("settings.optIdeaBrainstorm")}</SelectItem>
                          <SelectItem value="book-notes">{t("settings.optBookNotes")}</SelectItem>
                          <SelectItem value="cornell-notes">{t("settings.optCornellNotes")}</SelectItem>
                          <SelectItem value="content-planner">{t("settings.optContentPlanner")}</SelectItem>
                          <SelectItem value="api-doc">{t("settings.optApiDoc")}</SelectItem>
                          <SelectItem value="bug">{t("settings.optBugReport")}</SelectItem>
                          <SelectItem value="habit-tracker">{t("settings.optHabitTracker")}</SelectItem>
                          <SelectItem value="monthly-budget">{t("settings.optMonthlyBudget")}</SelectItem>
                          <SelectItem value="travel-itinerary">{t("settings.optTravelItinerary")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Plain Text (.txt) */}
                    <div
                      data-setting-id="templates-txt"
                      className={`flex items-center justify-between gap-4 py-2 border-b border-border/40 ${getSettingHighlightClass("templates-txt")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.templateTxtTitle")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.templateTxtDesc")}</p>
                      </div>
                      <Select
                        value={settings.defaultTemplateTxt || "blank"}
                        onValueChange={(val) => updateSetting("defaultTemplateTxt", val as any)}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="blank">{t("settings.optTxtBlank")}</SelectItem>
                          <SelectItem value="notes">{t("settings.optTxtNotes")}</SelectItem>
                          <SelectItem value="todo">{t("settings.optTxtTodoList")}</SelectItem>
                          <SelectItem value="meeting">{t("settings.optTxtMeetingNotes")}</SelectItem>
                          <SelectItem value="journal">{t("settings.optTxtJournal")}</SelectItem>
                          <SelectItem value="work-log">{t("settings.optTxtWorkLog")}</SelectItem>
                          <SelectItem value="readme">{t("settings.optTxtReadme")}</SelectItem>
                          <SelectItem value="changelog">{t("settings.optTxtChangelog")}</SelectItem>
                          <SelectItem value="lecture-notes">{t("settings.optTxtLectureNotes")}</SelectItem>
                          <SelectItem value="server-config">{t("settings.optTxtServerConfig")}</SelectItem>
                          <SelectItem value="incident-report">{t("settings.optTxtIncidentReport")}</SelectItem>
                          <SelectItem value="shopping-list">{t("settings.optTxtShoppingList")}</SelectItem>
                          <SelectItem value="recipe-txt">{t("settings.optTxtRecipe")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* HTML (.html) */}
                    <div
                      data-setting-id="templates-html"
                      className={`flex items-center justify-between gap-4 py-2 border-b border-border/40 ${getSettingHighlightClass("templates-html")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.templateHtmlTitle")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.templateHtmlDesc")}</p>
                      </div>
                      <Select
                        value={settings.defaultTemplateHtml || "blank"}
                        onValueChange={(val) => updateSetting("defaultTemplateHtml", val as any)}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="blank">{t("settings.optHtmlBlank")}</SelectItem>
                          <SelectItem value="basic-website">{t("settings.optHtmlBasic")}</SelectItem>
                          <SelectItem value="landing-page">{t("settings.optHtmlLanding")}</SelectItem>
                          <SelectItem value="portfolio">{t("settings.optHtmlPortfolio")}</SelectItem>
                          <SelectItem value="blog">{t("settings.optHtmlBlog")}</SelectItem>
                          <SelectItem value="dashboard">{t("settings.optHtmlDashboard")}</SelectItem>
                          <SelectItem value="documentation">{t("settings.optHtmlDoc")}</SelectItem>
                          <SelectItem value="link-tree">{t("settings.optHtmlLinks")}</SelectItem>
                          <SelectItem value="invoice">{t("settings.optHtmlInvoice")}</SelectItem>
                          <SelectItem value="pricing-table">{t("settings.optHtmlPricingTable")}</SelectItem>
                          <SelectItem value="event-invite">{t("settings.optHtmlEventInvite")}</SelectItem>
                          <SelectItem value="restaurant-menu">{t("settings.optHtmlRestaurantMenu")}</SelectItem>
                          <SelectItem value="faq-page">{t("settings.optHtmlFaqPage")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Canvas (.canvas) */}
                    <div
                      data-setting-id="templates-canvas"
                      className={`flex items-center justify-between gap-4 py-2 ${getSettingHighlightClass("templates-canvas")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.templateCanvasTitle")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.templateCanvasDesc")}</p>
                      </div>
                      <Select
                        value={settings.defaultTemplateCanvas || "blank"}
                        onValueChange={(val) => updateSetting("defaultTemplateCanvas", val as any)}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="blank">{t("settings.optCanvasBlank")}</SelectItem>
                          <SelectItem value="canvas-mindmap">{t("settings.optCanvasMindmap")}</SelectItem>
                          <SelectItem value="canvas-kanban">{t("settings.optCanvasKanban")}</SelectItem>
                          <SelectItem value="canvas-flowchart">{t("settings.optCanvasFlowchart")}</SelectItem>
                          <SelectItem value="canvas-study">{t("settings.optCanvasStudy")}</SelectItem>
                          <SelectItem value="canvas-decision-tree">{t("settings.optCanvasDecisionTree")}</SelectItem>
                          <SelectItem value="canvas-system-arch">{t("settings.optCanvasSystemArch")}</SelectItem>
                          <SelectItem value="canvas-user-flow">{t("settings.optCanvasUserFlow")}</SelectItem>
                          <SelectItem value="canvas-swot">{t("settings.optCanvasSwot")}</SelectItem>
                          <SelectItem value="canvas-retro">{t("settings.optCanvasRetro")}</SelectItem>
                          <SelectItem value="canvas-roadmap">{t("settings.optCanvasRoadmap")}</SelectItem>
                          <SelectItem value="canvas-er-diagram">{t("settings.optCanvasErDiagram")}</SelectItem>
                          <SelectItem value="canvas-weekly-planner">{t("settings.optCanvasWeeklyPlanner")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {/* 7. AI ASSISTANT */}
              {safeActiveCategory === "ai" && (
                <div className="space-y-6">
                  {/* Active AI Provider Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {t("settings.aiProviderGroup")}
                    </h3>
                    <div
                      data-setting-id="ai-provider"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("ai-provider")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.aiProviderLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiProviderDesc")}</p>
                      </div>
                      <Select
                        value={settings.aiProvider || "gemini"}
                        onValueChange={(val) => updateSetting("aiProvider", val as "gemini" | "ollama")}
                      >
                        <SelectTrigger className={`${SETTINGS_SELECT_TRIGGER_CLASS} gap-1.5`}>
                          <div className="min-w-0 flex-1 [&>span]:flex [&>span]:items-center [&>span]:min-w-0 [&>span]:overflow-hidden">
                            <SelectValue />
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="gemini">
                            <span className="inline-flex items-center gap-2 min-w-0 max-w-full">
                              <AiModelIcon modelId="gemini" className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{t("settings.aiProviderGemini")}</span>
                            </span>
                          </SelectItem>
                          <SelectItem value="ollama">
                            <span className="inline-flex items-center gap-2 min-w-0 max-w-full">
                              <AiModelIcon modelId="ollama" className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{t("settings.aiProviderOllama")}</span>
                            </span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(settings.aiProvider || "gemini") === "gemini" && (
                      <div
                        data-setting-id="ai-auto-fallback"
                        className={`flex items-center justify-between gap-4 pt-3 border-t border-border/40 ${getSettingHighlightClass("ai-auto-fallback")}`}
                      >
                        <div>
                          <label className="text-xs font-semibold text-foreground">{t("settings.aiAutoFallbackLabel")}</label>
                          <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiAutoFallbackDesc")}</p>
                        </div>
                        <Switch
                          data-testid="ai-auto-fallback-switch"
                          checked={settings.autoFallbackToOllama !== false}
                          onCheckedChange={(val) => updateSetting("autoFallbackToOllama", val)}
                          className="cursor-pointer shrink-0"
                        />
                      </div>
                    )}

                    <div
                      data-setting-id="ai-image-fallback-pollinations"
                      className={`flex items-center justify-between gap-4 pt-3 border-t border-border/40 ${getSettingHighlightClass("ai-image-fallback-pollinations")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.aiImageFallbackPollinationsLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiImageFallbackPollinationsDesc")}</p>
                      </div>
                      <Switch
                        data-testid="ai-image-fallback-pollinations-switch"
                        checked={settings.autoFallbackImageToPollinations !== false}
                        onCheckedChange={(val) => updateSetting("autoFallbackImageToPollinations", val)}
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    {settings.autoFallbackImageToPollinations !== false && (
                      <div
                        data-setting-id="ai-pollinations-api-key"
                        className={`pt-3 border-t border-border/40 space-y-2 ${getSettingHighlightClass("ai-pollinations-api-key")}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-foreground">
                            {t("settings.pollinationsApiKeyLabel")}
                          </label>
                          <a
                            href="https://enter.pollinations.ai/keys"
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => {
                              e.preventDefault();
                              openExternalUrl("https://enter.pollinations.ai/keys");
                            }}
                            className="text-xs text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer shrink-0"
                          >
                            {t("settings.getPollinationsKey")} <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        <p className="text-xs text-muted-foreground">{t("settings.pollinationsApiKeyDesc")}</p>
                        <div className="relative flex items-center">
                          <input
                            data-testid="ai-pollinations-api-key-input"
                            type={showPollinationsApiKey ? "text" : "password"}
                            placeholder="sk_... / pk_..."
                            value={settings.pollinationsApiKey || ""}
                            onChange={(e) => updateSetting("pollinationsApiKey", e.target.value)}
                            className="h-9 w-full rounded-xl border border-border/80 bg-background px-3.5 py-2 text-[13px] text-foreground placeholder:text-muted-foreground/50 outline-none transition-all focus:border-primary focus:ring-0 shadow-none pr-9"
                          />
                          <button
                            type="button"
                            aria-label={showPollinationsApiKey ? t("common.close") : t("settings.pollinationsApiKeyLabel")}
                            onClick={() => setShowPollinationsApiKey(!showPollinationsApiKey)}
                            className="absolute right-2.5 text-muted-foreground hover:text-foreground p-1 transition-colors cursor-pointer"
                          >
                            {showPollinationsApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Real-Time App Awareness & Safe In-App Control Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {t("settings.aiAwarenessGroup")}
                    </h3>

                    <div
                      data-setting-id="ai-live-context"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("ai-live-context")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.aiLiveContextLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiLiveContextDesc")}</p>
                      </div>
                      <Switch
                        data-testid="ai-live-context-switch"
                        checked={settings.aiLiveContextAwareness !== false}
                        onCheckedChange={(val) => updateSetting("aiLiveContextAwareness", val)}
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    <div
                      data-setting-id="ai-app-actions"
                      className={`flex items-center justify-between gap-4 pt-3 border-t border-border/40 ${getSettingHighlightClass("ai-app-actions")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.aiAppActionsLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiAppActionsDesc")}</p>
                      </div>
                      <Switch
                        data-testid="ai-app-actions-switch"
                        checked={settings.aiAppActionsEnabled !== false}
                        onCheckedChange={(val) => updateSetting("aiAppActionsEnabled", val)}
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    {settings.aiAppActionsEnabled !== false && (
                      <div
                        data-setting-id="ai-confirm-all-actions"
                        className={`flex items-center justify-between gap-4 pt-3 border-t border-border/40 ${getSettingHighlightClass("ai-confirm-all-actions")}`}
                      >
                        <div>
                          <label className="text-xs font-semibold text-foreground">{t("settings.aiConfirmAllActionsLabel")}</label>
                          <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiConfirmAllActionsDesc")}</p>
                        </div>
                        <Switch
                          data-testid="ai-confirm-all-actions-switch"
                          checked={settings.aiConfirmAllActions === true}
                          onCheckedChange={(val) => updateSetting("aiConfirmAllActions", val)}
                          className="cursor-pointer shrink-0"
                        />
                      </div>
                    )}

                    {settings.aiAppActionsEnabled && (
                      <div
                        data-setting-id="ai-agent-workspace-policy"
                        className={`pt-3 border-t border-border/50 flex flex-col @sm:flex-row @sm:items-center justify-between gap-3 ${getSettingHighlightClass("ai-agent-workspace-policy")}`}
                      >
                        <div>
                          <label className="text-xs font-semibold text-foreground">
                            {t("settings.aiAgentWorkspacePolicyLabel")}
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t("settings.aiAgentWorkspacePolicyDesc")}
                          </p>
                        </div>
                        <Select
                          value={settings.aiAgentWorkspacePolicy || "split-only"}
                          onValueChange={(val: "split-only" | "follow-active" | "minimal") =>
                            updateSetting("aiAgentWorkspacePolicy", val)
                          }
                        >
                          <SelectTrigger
                            data-testid="ai-agent-workspace-policy-select"
                            className="w-full @sm:w-56 h-8 text-xs rounded-xl shrink-0"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="split-only" className="text-xs">
                              {t("settings.aiAgentPolicySplitOnly")}
                            </SelectItem>
                            <SelectItem value="follow-active" className="text-xs">
                              {t("settings.aiAgentPolicyFollowActive")}
                            </SelectItem>
                            <SelectItem value="minimal" className="text-xs">
                              {t("settings.aiAgentPolicyMinimal")}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {settings.aiAppActionsEnabled && settings.aiAgentWorkspacePolicy !== "minimal" && (
                      <div
                        data-setting-id="ai-agent-cursor"
                        className={`pt-3 border-t border-border/50 flex items-center justify-between gap-3 ${getSettingHighlightClass("ai-agent-cursor")}`}
                      >
                        <div>
                          <label className="text-xs font-semibold text-foreground">
                            {t("settings.aiAgentCursorLabel")}
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t("settings.aiAgentCursorDesc")}
                          </p>
                        </div>
                        <Switch
                          data-testid="ai-agent-cursor-switch"
                          checked={settings.aiAgentCursorEnabled !== false}
                          onCheckedChange={(val) => updateSetting("aiAgentCursorEnabled", val)}
                          className="cursor-pointer shrink-0"
                        />
                      </div>
                    )}
                  </div>

                  {/* Opt-in Personal AI Preferences Memory Card (Local-Only) */}
                  <div
                    data-setting-id="ai-memory-notes"
                    className={`rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm ${getSettingHighlightClass("ai-memory-notes")}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            {t("settings.aiMemoryGroup")}
                          </h3>
                          {(settings.aiMemoryNotes || []).length > 0 && (
                            <span className="text-[11px] font-medium text-muted-foreground/80">
                              {(settings.aiMemoryNotes || []).length}/20
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{t("settings.aiMemoryDesc")}</p>
                      </div>
                      {(settings.aiMemoryNotes || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setClearAiMemoryDialogOpen(true)}
                          className="text-xs font-medium text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0 pt-0.5"
                        >
                          {t("settings.aiMemoryClearAll")}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newAiMemoryInput}
                        maxLength={160}
                        placeholder={t("settings.aiMemoryPlaceholder")}
                        onChange={(e) => setNewAiMemoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const trimmed = newAiMemoryInput.trim();
                            if (!trimmed) return;
                            if (isSecretLikeMemory(trimmed)) {
                              toast({
                                title: t("settings.aiMemorySecretBlockedTitle"),
                                description: t("settings.aiMemorySecretBlockedDesc"),
                              });
                              return;
                            }
                            const next = Array.from(
                              new Set([...(settings.aiMemoryNotes || []), trimmed])
                            ).slice(0, 20);
                            updateSetting("aiMemoryNotes", next);
                            setNewAiMemoryInput("");
                          }
                        }}
                        className="h-9 flex-1 rounded-xl border border-border/80 bg-background px-3.5 py-2 text-[13px] text-foreground placeholder:text-muted-foreground/50 outline-none transition-colors focus:border-primary focus:ring-0 shadow-none"
                      />
                      <button
                        type="button"
                        disabled={!newAiMemoryInput.trim()}
                        onClick={() => {
                          const trimmed = newAiMemoryInput.trim();
                          if (!trimmed) return;
                          if (isSecretLikeMemory(trimmed)) {
                            toast({
                              title: t("settings.aiMemorySecretBlockedTitle"),
                              description: t("settings.aiMemorySecretBlockedDesc"),
                            });
                            return;
                          }
                          const next = Array.from(
                            new Set([...(settings.aiMemoryNotes || []), trimmed])
                          ).slice(0, 20);
                          updateSetting("aiMemoryNotes", next);
                          setNewAiMemoryInput("");
                        }}
                        className="h-9 px-3.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-xs font-medium transition-colors cursor-pointer shrink-0"
                      >
                        {t("settings.aiMemoryAdd")}
                      </button>
                    </div>

                    {(settings.aiMemoryNotes || []).length === 0 ? (
                      <p className="text-xs text-muted-foreground/80 leading-relaxed">
                        {t("settings.aiMemoryEmpty")}
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/40 border-t border-border/40">
                        {(settings.aiMemoryNotes || []).map((mem, idx) => {
                          const isEditing = editingAiMemoryIndex === idx;
                          const commitEdit = () => {
                            const trimmed = editingAiMemoryValue.trim();
                            if (!trimmed) {
                              setEditingAiMemoryIndex(null);
                              setEditingAiMemoryValue("");
                              return;
                            }
                            if (isSecretLikeMemory(trimmed)) {
                              toast({
                                title: t("settings.aiMemorySecretBlockedTitle"),
                                description: t("settings.aiMemorySecretBlockedDesc"),
                              });
                              return;
                            }
                            const current = [...(settings.aiMemoryNotes || [])];
                            current[idx] = trimmed;
                            const next = Array.from(new Set(current)).slice(0, 20);
                            updateSetting("aiMemoryNotes", next);
                            setEditingAiMemoryIndex(null);
                            setEditingAiMemoryValue("");
                          };

                          return (
                            <li
                              key={`${idx}-${mem}`}
                              className="group flex items-start justify-between gap-3 py-2.5 last:pb-0.5"
                            >
                              {isEditing ? (
                                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingAiMemoryValue}
                                    maxLength={160}
                                    onChange={(e) => setEditingAiMemoryValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        commitEdit();
                                      } else if (e.key === "Escape") {
                                        e.preventDefault();
                                        setEditingAiMemoryIndex(null);
                                        setEditingAiMemoryValue("");
                                      }
                                    }}
                                    className="h-8 flex-1 min-w-0 rounded-xl border border-primary bg-background px-3 text-[13px] text-foreground outline-none shadow-none"
                                  />
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label={t("common.save")}
                                        onClick={commitEdit}
                                        className="h-7 w-7 rounded-lg text-primary hover:bg-primary/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent>{t("common.save")}</TooltipContent>
                                  </Tooltip>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label={t("common.cancel")}
                                        onClick={() => {
                                          setEditingAiMemoryIndex(null);
                                          setEditingAiMemoryValue("");
                                        }}
                                        className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent>{t("common.cancel")}</TooltipContent>
                                  </Tooltip>
                                </div>
                              ) : (
                                <>
                                  <span className="min-w-0 flex-1 text-[13px] text-foreground break-words leading-relaxed">
                                    {mem}
                                  </span>
                                  <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          aria-label={t("common.edit")}
                                          onClick={() => {
                                            setEditingAiMemoryIndex(idx);
                                            setEditingAiMemoryValue(mem);
                                          }}
                                          className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>{t("common.edit")}</TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          aria-label={t("common.delete")}
                                          onClick={() => {
                                            if (editingAiMemoryIndex === idx) {
                                              setEditingAiMemoryIndex(null);
                                              setEditingAiMemoryValue("");
                                            } else if (editingAiMemoryIndex !== null && idx < editingAiMemoryIndex) {
                                              setEditingAiMemoryIndex(editingAiMemoryIndex - 1);
                                            }
                                            updateSetting(
                                              "aiMemoryNotes",
                                              (settings.aiMemoryNotes || []).filter((_, i) => i !== idx)
                                            );
                                          }}
                                          className="h-7 w-7 rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>{t("common.delete")}</TooltipContent>
                                    </Tooltip>
                                  </div>
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div
                    data-setting-id="ai-gemini-api-key"
                    className={`rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm ${getSettingHighlightClass("ai-gemini-api-key")}`}
                  >
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                        <Key className="h-3.5 w-3.5 text-primary" />
                        <span>Gemini API Key</span>
                      </label>
                      <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          openExternalUrl("https://aistudio.google.com/app/apikey");
                        }}
                        className="text-xs text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
                      >
                        {t("settings.getKeyFree")} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <p className="text-xs text-muted-foreground">{t("settings.getKeyDesc")}</p>

                    <div className="relative flex items-center">
                      <input
                        type={showApiKey ? "text" : "password"}
                        placeholder="AIzaSy..."
                        value={settings.geminiApiKey}
                        onChange={(e) => updateSetting("geminiApiKey", e.target.value)}
                        className="h-9 w-full rounded-xl border border-border/80 bg-background px-3.5 py-2 text-[13px] text-foreground placeholder:text-muted-foreground/50 outline-none transition-all focus:border-primary focus:ring-0 shadow-none pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute right-2.5 text-muted-foreground hover:text-foreground p-1 transition-colors cursor-pointer"
                      >
                        {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.aiModelGroup")}</h3>
                      <div className="flex items-center gap-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => {
                                clearExhaustedModels();
                                void loadAiModels(true);
                              }}
                              disabled={isLoadingModels}
                              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingModels ? "animate-spin" : ""}`} />
                              <span className="sr-only">{t("settings.aiModelRefresh")}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="text-xs">
                            {t("settings.aiModelRefresh")}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>

                    <div
                      data-setting-id="ai-gemini-model"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("ai-gemini-model")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.aiModelLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.aiModelDesc")}</p>
                      </div>
                      <Select
                        value={settings.aiModel || "auto"}
                        onValueChange={(val) => updateSetting("aiModel", val)}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-72 w-auto min-w-[var(--radix-select-trigger-width)]">
                          <SelectItem value="auto">
                            {t("settings.aiModelAuto")}
                          </SelectItem>
                          {availableModels.map((m) => {
                            const isDisabled = m.isExhausted || !m.isSupported;
                            return (
                              <SelectItem key={m.id} value={m.id} disabled={isDisabled}>
                                <span className={isDisabled ? "line-through opacity-60 text-muted-foreground" : ""}>
                                  {m.name}
                                </span>
                                {m.isExhausted ? (
                                  <span className="ml-1.5 text-[11px] text-muted-foreground/80">
                                    ({t("settings.aiModelQuotaExceeded")})
                                  </span>
                                ) : !m.isSupported ? (
                                  <span className="ml-1.5 text-[11px] text-muted-foreground/80">
                                    ({t("settings.aiModelUnavailable")})
                                  </span>
                                ) : null}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Ollama (Local AI) Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        {t("settings.ollamaGroup")}
                      </h3>

                      <div className="flex items-center gap-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => void loadOllamaModels(undefined, true)}
                              disabled={isLoadingOllama}
                              aria-label={t("settings.ollamaTestConnection")}
                              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingOllama ? "animate-spin" : ""}`} />
                              <span className="sr-only">{t("settings.ollamaTestConnection")}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="text-xs">
                            {t("settings.ollamaTestConnection")}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>

                    <div
                      data-setting-id="ai-ollama-model"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("ai-ollama-model")}`}
                    >
                      <div className="min-w-0 flex-1">
                        <label className="text-xs font-semibold text-foreground">{t("settings.ollamaModelLabel")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.ollamaModelDesc")}</p>
                      </div>
                      <Select
                        value={
                          settings.ollamaModel &&
                          settings.ollamaModel !== "auto" &&
                          ollamaModels.some((m) => m.id === settings.ollamaModel)
                            ? settings.ollamaModel
                            : settings.ollamaModel || "auto"
                        }
                        onValueChange={(val) => updateSetting("ollamaModel", val)}
                      >
                        <SelectTrigger className={SETTINGS_SELECT_TRIGGER_CLASS}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-72 w-auto min-w-[var(--radix-select-trigger-width)]">
                          <SelectItem value="auto">{t("settings.ollamaModelAuto")}</SelectItem>
                          {settings.ollamaModel &&
                            settings.ollamaModel !== "auto" &&
                            !ollamaModels.some((m) => m.id === settings.ollamaModel) && (
                              <SelectItem value={settings.ollamaModel}>{settings.ollamaModel}</SelectItem>
                            )}
                          {ollamaModels.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      data-setting-id="ai-ollama-server-url"
                      className={`space-y-2 ${getSettingHighlightClass("ai-ollama-server-url")}`}
                    >
                      <div>
                        <label className="text-xs font-semibold text-foreground">{t("settings.ollamaServerUrl")}</label>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.ollamaServerUrlDesc")}</p>
                      </div>
                      <input
                        type="text"
                        placeholder={DEFAULT_OLLAMA_BASE_URL}
                        value={settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL}
                        onChange={(e) => updateSetting("ollamaBaseUrl", e.target.value)}
                        onBlur={(e) => {
                          const trimmed = e.target.value.trim() || DEFAULT_OLLAMA_BASE_URL;
                          updateSetting("ollamaBaseUrl", trimmed);
                          void loadOllamaModels(trimmed);
                        }}
                        className="h-9 w-full rounded-xl border border-border/80 bg-background px-3.5 py-2 text-[13px] text-foreground placeholder:text-muted-foreground/50 outline-none transition-all focus:border-primary focus:ring-0 shadow-none"
                      />
                    </div>
                  </div>

                  {/* One-Click Model Setup Card (Standalone, no nested card) */}
                  <div
                    data-setting-id="ai-ollama-quick-install"
                    className={`rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm ${getSettingHighlightClass("ai-ollama-quick-install")}`}
                  >
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        {t("settings.ollamaQuickInstallLabel")}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t("settings.ollamaQuickInstallDesc")}
                      </p>
                    </div>

                    <div className="divide-y divide-border/40">
                      {(() => {
                        const animationsEnabled = settings.enableAnimations !== false;
                        const renderRecommendedOllamaModelRow = (
                          rec: RecommendedOllamaModel,
                          options?: { showIcon?: boolean; nested?: boolean }
                        ) => {
                          const showIcon = options?.showIcon !== false;
                          const isNested = options?.nested === true;
                          const isModelInstalled = ollamaModels.some((m) => m.id === rec.id);
                          const activeProgress = activeOllamaPulls[rec.id];
                          const isInstallingThis = Boolean(activeProgress);
                          const isUninstallingThis = Boolean(uninstallingOllamaModels[rec.id]);
                          return (
                            <div
                              key={rec.id}
                              className={
                                isNested
                                  ? "py-2 first:pt-1.5 last:pb-0.5 space-y-2"
                                  : "py-2.5 first:pt-0.5 last:pb-0.5 space-y-2"
                              }
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  {showIcon && (
                                    <AiModelIcon modelId={rec.id} provider="ollama" className="h-4 w-4 shrink-0" />
                                  )}
                                  <span
                                    className={`text-xs ${
                                      isNested ? "font-medium" : "font-semibold"
                                    } text-foreground truncate`}
                                  >
                                    {rec.name}
                                  </span>
                                  <span className="text-xs text-muted-foreground shrink-0">({rec.sizeLabel})</span>
                                </div>

                                {isInstallingThis ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleCancelOllamaPull(rec.id)}
                                    className={`text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 font-medium cursor-pointer shrink-0 ${
                                      animationsEnabled ? "transition-colors duration-150" : "transition-none"
                                    }`}
                                  >
                                    <X className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t("settings.ollamaCancelInstall")}</span>
                                  </button>
                                ) : isModelInstalled ? (
                                  <div className="group/ollama-action grid items-center shrink-0">
                                    {!isUninstallingThis && (
                                      <span
                                        className={`col-start-1 row-start-1 justify-self-end flex items-center gap-1 text-xs text-primary font-medium ${
                                          animationsEnabled
                                            ? "transition-all duration-200 ease-out opacity-100 translate-y-0 scale-100 group-hover/ollama-action:opacity-0 group-hover/ollama-action:-translate-y-1 group-hover/ollama-action:scale-95 group-hover/ollama-action:pointer-events-none group-focus-within/ollama-action:opacity-0 group-focus-within/ollama-action:-translate-y-1 group-focus-within/ollama-action:scale-95 group-focus-within/ollama-action:pointer-events-none"
                                            : "transition-none opacity-100 group-hover/ollama-action:opacity-0 group-hover/ollama-action:pointer-events-none group-focus-within/ollama-action:opacity-0 group-focus-within/ollama-action:pointer-events-none"
                                        }`}
                                      >
                                        <Check className="h-3.5 w-3.5 shrink-0" />
                                        <span>{t("settings.ollamaInstalledShort")}</span>
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isUninstallingThis}
                                      onClick={() => setOllamaModelToDelete(rec.id)}
                                      className={`col-start-1 row-start-1 justify-self-end flex items-center gap-1 text-xs text-destructive hover:text-destructive/80 font-medium cursor-pointer disabled:opacity-50 ${
                                        isUninstallingThis
                                          ? "opacity-100 pointer-events-auto"
                                          : animationsEnabled
                                          ? "transition-all duration-200 ease-out opacity-0 translate-y-1 scale-95 pointer-events-none group-hover/ollama-action:opacity-100 group-hover/ollama-action:translate-y-0 group-hover/ollama-action:scale-100 group-hover/ollama-action:pointer-events-auto group-focus-within/ollama-action:opacity-100 group-focus-within/ollama-action:translate-y-0 group-focus-within/ollama-action:scale-100 group-focus-within/ollama-action:pointer-events-auto"
                                          : "transition-none opacity-0 pointer-events-none group-hover/ollama-action:opacity-100 group-hover/ollama-action:pointer-events-auto group-focus-within/ollama-action:opacity-100 group-focus-within/ollama-action:pointer-events-auto"
                                      }`}
                                    >
                                      {isUninstallingThis ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                                      ) : (
                                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                      )}
                                      <span>{t("settings.ollamaUninstallModel")}</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleOneClickOllamaSetup(rec.id)}
                                    className={`text-xs text-primary hover:text-primary/80 flex items-center gap-1 font-medium cursor-pointer shrink-0 ${
                                      animationsEnabled ? "transition-colors duration-150" : "transition-none"
                                    }`}
                                  >
                                    <Download className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t("settings.ollamaInstallShort")}</span>
                                  </button>
                                )}
                              </div>

                              {isInstallingThis && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                    <span>
                                      {activeProgress?.stage === "downloading"
                                        ? t("settings.ollamaProgressDownloading", {
                                            percent: activeProgress.percent ?? 0,
                                          })
                                        : activeProgress?.stage === "installing"
                                        ? t("settings.ollamaProgressInstalling")
                                        : activeProgress?.stage === "starting"
                                        ? t("settings.ollamaProgressStarting")
                                        : t("settings.ollamaProgressPulling", {
                                            model: rec.name,
                                            percent: activeProgress?.percent ?? 0,
                                          })}
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                    <div
                                      className={`h-full bg-primary rounded-full ${
                                        animationsEnabled ? "transition-all duration-300 ease-out" : "transition-none"
                                      }`}
                                      style={{ width: `${Math.max(0, Math.min(100, activeProgress?.percent ?? 0))}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        };

                        return recommendedOllamaGroups.map((group) => {
                          if (group.models.length === 1) {
                            return renderRecommendedOllamaModelRow(group.models[0]);
                          }

                          const installedCount = group.models.filter((rec) =>
                            ollamaModels.some((m) => m.id === rec.id)
                          ).length;
                          const hasActiveOperation = group.models.some(
                            (rec) => Boolean(activeOllamaPulls[rec.id]) || Boolean(uninstallingOllamaModels[rec.id])
                          );
                          const isExpanded = Boolean(expandedOllamaGroups[group.id]) || hasActiveOperation;

                          return (
                            <div key={group.id} className="py-2.5 first:pt-0.5 last:pb-0.5">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedOllamaGroups((prev) => ({
                                    ...prev,
                                    [group.id]: !prev[group.id],
                                  }))
                                }
                                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group/ollama-group rounded-lg py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <AiModelIcon
                                    modelId={group.iconModelId}
                                    provider="ollama"
                                    className="h-4 w-4 shrink-0"
                                  />
                                  <span className="text-xs font-semibold text-foreground truncate">
                                    {group.name}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-xs ${
                                      installedCount > 0
                                        ? "font-medium text-primary"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {installedCount > 0
                                      ? t("settings.ollamaModelGroupInstalled", {
                                          installed: installedCount,
                                          total: group.models.length,
                                        })
                                      : t("settings.ollamaModelGroupCount", {
                                          count: group.models.length,
                                        })}
                                  </span>
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 text-muted-foreground group-hover/ollama-group:text-foreground shrink-0 ${
                                      animationsEnabled ? "transition-transform duration-200" : "transition-none"
                                    } ${isExpanded ? "rotate-180" : ""}`}
                                  />
                                </div>
                              </button>

                              {isExpanded && (
                                <div className="mt-1.5 ml-2 pl-4 border-l border-border/50 divide-y divide-border/30 luno-tree-reveal">
                                  {group.models.map((rec) =>
                                    renderRecommendedOllamaModelRow(rec, { showIcon: false, nested: true })
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* 8. SHORTCUTS */}
              {safeActiveCategory === "shortcuts" && (
                <ShortcutsSection
                  highlightedSettingId={highlightedSettingId}
                  editable
                  globalFixLanguageConflict={globalFixLanguageConflict && settings.globalFixLanguage !== false}
                />
              )}

              {/* 9. STORAGE */}
              {safeActiveCategory === "storage" && (
                <div className="space-y-6">
                  {/* Local Storage Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.storageGroup")}</h3>
                    <div
                      data-setting-id="storage-local"
                      className={`flex items-center justify-between ${getSettingHighlightClass("storage-local")}`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-foreground">{t("settings.localStorageLabel")}</div>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.localStorageDesc")}</p>
                      </div>
                      {(() => {
                        let isLocalOk = false;
                        try {
                          const testKey = "__luno_test_storage__";
                          localStorage.setItem(testKey, "1");
                          localStorage.removeItem(testKey);
                          isLocalOk = true;
                        } catch {
                          isLocalOk = false;
                        }
                        return isLocalOk ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold shrink-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                            {t("settings.connected")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold shrink-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                            {t("settings.unavailable")}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Google Drive Cloud Storage Card */}
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.cloudSyncGroup")}</h3>
                    <div
                      data-setting-id="storage-google-drive"
                      className={`flex items-center justify-between gap-3 ${getSettingHighlightClass("storage-google-drive")}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-muted/80 border border-border/60 flex items-center justify-center shrink-0">
                          <GoogleDriveIcon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-foreground">Google Drive</div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t("settings.gdriveDesc")}
                          </p>
                        </div>
                      </div>

                      {isGoogleDriveConnected() ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold shrink-0">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                          {t("settings.connected")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isConnectingDrive}
                          onClick={async () => {
                            try {
                              setIsConnectingDrive(true);
                              const authResult = await requestGoogleDriveAuth();
                              updateSetting("storageMode", "gdrive");
                              syncEngine.setUserProfile(authResult.profile);
                              await syncEngine.initializeSync();
                              triggerSync(notes, onNotesUpdated, folderPaths, {
                                pullRemote: true,
                                onFoldersUpdated,
                              });
                              toast({
                                title: t("settings.gdriveConnectedTitle"),
                                description: t("settings.gdriveConnectedDesc"),
                              });
                            } catch (err: any) {
                              toast({
                                title: t("settings.gdriveConnectFailed"),
                                description: err.message || t("settings.gdriveConnectFailedDesc"),
                                variant: "destructive",
                              });
                            } finally {
                              setIsConnectingDrive(false);
                            }
                          }}
                          className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold flex items-center gap-2 shadow-sm cursor-pointer transition-all disabled:opacity-50 shrink-0"
                        >
                          {isConnectingDrive ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Plug className="h-4 w-4" />
                          )}
                          {t("settings.connect")}
                        </button>
                      )}
                    </div>

                    {isGoogleDriveConnected() && (
                      <div className="space-y-4 pt-2 border-t border-border/40 text-xs">
                        <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/40 border border-border/50">
                          <div>
                            <span className="text-muted-foreground font-medium block text-[11px] uppercase tracking-wider">{t("settings.account")}</span>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="font-semibold text-foreground truncate block mt-0.5 cursor-default">
                                  {userProfile?.email || getStoredUserProfile()?.email || "Connected"}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="bottom" align="start" className="text-xs">
                                {userProfile?.email || getStoredUserProfile()?.email || "Connected"}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                          <div>
                            <span className="text-muted-foreground font-medium block text-[11px] uppercase tracking-wider">{t("settings.location")}</span>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    let targetId = folderStructure?.workspacesId || folderStructure?.projectId || folderStructure?.rootId;
                                    if (!targetId) {
                                      const token = await getValidAccessToken();
                                      if (token) {
                                        try {
                                          targetId = await ensureWorkspacesRootOnly(token);
                                        } catch { /* ignore */ }
                                      }
                                    }
                                    const driveUrl = targetId
                                      ? `https://drive.google.com/drive/folders/${targetId}`
                                      : "https://drive.google.com";
                                    openExternalUrl(driveUrl);
                                  }}
                                  className="font-semibold text-foreground hover:text-primary transition-colors flex items-center gap-1.5 mt-0.5 group cursor-pointer text-left no-underline hover:no-underline"
                                >
                                  <span>Luno / Workspaces</span>
                                  <ExternalLink className="h-3 w-3 opacity-60 group-hover:opacity-100 shrink-0" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom" align="start" className="text-xs">
                                Luno / Workspaces
                              </TooltipContent>
                            </Tooltip>
                          </div>
                          <div>
                            <span className="text-muted-foreground font-medium block text-[11px] uppercase tracking-wider">{t("settings.lastSynced")}</span>
                            <span className="font-semibold text-foreground block mt-0.5">
                              {lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString() : (t("settings.justNow"))}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground font-medium block text-[11px] uppercase tracking-wider">{t("settings.syncState")}</span>
                            <span className="font-semibold text-primary capitalize block mt-0.5">
                              {syncStatus === "idle"
                                ? t("settings.syncStatusIdle")
                                : syncStatus === "saving"
                                ? t("settings.syncStatusSaving")
                                : syncStatus === "syncing"
                                ? t("settings.syncStatusSyncing")
                                : syncStatus === "synced"
                                ? t("settings.syncStatusSynced")
                                : syncStatus === "offline"
                                ? t("settings.syncStatusOffline")
                                : syncStatus === "error"
                                ? t("settings.syncStatusError")
                                : syncStatus === "conflict"
                                ? t("settings.syncStatusConflict")
                                : syncStatus}
                            </span>
                          </div>
                        </div>

                        <div
                          data-setting-id="storage-cloud-sync-active"
                          className={`flex items-center justify-between gap-4 pt-1 ${getSettingHighlightClass("storage-cloud-sync-active")}`}
                        >
                          <div>
                            <label className="text-xs font-semibold text-foreground">{t("settings.cloudSyncActive")}</label>
                            <p className="text-xs text-muted-foreground mt-0.5">{t("settings.cloudSyncActiveDesc")}</p>
                          </div>
                          <Switch
                            checked={settings.storageMode === "gdrive"}
                            onCheckedChange={(v) => {
                              const mode = v ? "gdrive" : "local";
                              updateSetting("storageMode", mode);
                              if (v) {
                                triggerSync(notes, onNotesUpdated, folderPaths, {
                                  pullRemote: true,
                                  onFoldersUpdated,
                                });
                              }
                            }}
                            className="cursor-pointer"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/30">
                          <button
                            type="button"
                            onClick={() => {
                              const targetId = folderStructure?.workspacesId || folderStructure?.projectId || folderStructure?.rootId;
                              const driveUrl = targetId
                                ? `https://drive.google.com/drive/folders/${targetId}`
                                : "https://drive.google.com";
                              openExternalUrl(driveUrl);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {t("settings.openFolder")}
                          </button>
                          <button
                            type="button"
                            disabled={syncStatus === "syncing"}
                            onClick={async () => {
                              if (syncStatus === "syncing") return;
                              if (typeof navigator !== "undefined" && !navigator.onLine) {
                                await triggerSync(notes, onNotesUpdated, folderPaths);
                                toast({
                                  variant: "destructive",
                                  title: t("settings.syncOfflineTitle"),
                                  description: t("settings.syncOfflineDesc"),
                                });
                                return;
                              }

                              toast({
                                title: t("settings.syncStartedTitle"),
                                description: t("settings.syncStartedDesc"),
                              });

                              const result = await triggerSync(notes, onNotesUpdated, folderPaths, {
                                pullRemote: true,
                                onFoldersUpdated,
                              });
                              if (result.status === "synced") {
                                toast({
                                  title: t("settings.syncSuccessTitle"),
                                  description: t("settings.syncSuccessDesc"),
                                });
                              } else if (result.status === "offline") {
                                toast({
                                  variant: "destructive",
                                  title: t("settings.syncOfflineTitle"),
                                  description: t("settings.syncOfflineDesc"),
                                });
                              } else if (result.status === "error") {
                                toast({
                                  variant: "destructive",
                                  title: t("settings.syncFailedTitle"),
                                  description: t("settings.syncFailedDesc"),
                                });
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                            {t("settings.syncNow")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDisconnectModalOpen(true)}
                            className="px-3.5 py-2 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                          >
                            <Unplug className="h-3.5 w-3.5" />
                            {t("settings.disconnect")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Disconnect Google Drive Confirmation */}
              <AlertDialog open={disconnectModalOpen} onOpenChange={setDisconnectModalOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("settings.disconnectModalTitle")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("settings.disconnectModalDesc")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>

                  <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setDisconnectModalOpen(false)}>
                      {t("common.cancel")}
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={async () => {
                        const isPureCloud = isCloudWorkspace === true || (openedFolderName === "Google Drive" && (!folderPaths || folderPaths.length === 0));
                        await disconnectGoogleDrive();
                        syncEngine.disconnect();
                        updateSetting("storageMode", "local");
                        setDisconnectModalOpen(false);

                        if (isPureCloud) {
                          if (onCloseWorkspace) {
                            onCloseWorkspace();
                          }
                          toast({
                            title: t("settings.gdriveDisconnectedTitle"),
                            description: t("settings.gdriveDisconnectedWorkspaceDesc"),
                          });
                        } else {
                          toast({
                            title: t("settings.gdriveDisconnectedTitle"),
                            description: t("settings.gdriveDisconnectedDesc"),
                          });
                        }
                      }}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t("settings.disconnect")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {/* 10. BACKUP */}
              {safeActiveCategory === "backup" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.backupGroup")}</h3>

                    <div
                      data-setting-id="backup-export-notes"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("backup-export-notes")}`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-foreground">{t("settings.exportNotes")}</div>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.exportNotesDesc")}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isExportingBackup || !notes || notes.length === 0}
                        onClick={handleExportBackup}
                        className="w-48 h-9 px-3.5 rounded-xl border border-input bg-card hover:bg-muted text-foreground text-xs font-medium transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                      >
                        {isExportingBackup ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        ) : (
                          <Download className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                        <span>
                          {isExportingBackup ? (t("settings.exportingBackup")) : t("settings.exportBackupBtn")}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 11. PRIVACY */}
              {safeActiveCategory === "privacy" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("settings.privacyGroup")}</h3>
                    <div
                      data-setting-id="privacy-local-processing"
                      className={`flex items-center justify-between gap-4 ${getSettingHighlightClass("privacy-local-processing")}`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-foreground">{t("settings.localProcessing")}</div>
                        <p className="text-xs text-muted-foreground mt-0.5">{t("settings.localProcessingDesc")}</p>
                      </div>
                      <Switch checked={true} disabled />
                    </div>
                  </div>
                </div>
              )}

              {/* 12. ABOUT */}
              {safeActiveCategory === "about" && (
                <AboutUpdateCard
                  onOpenWebTab={onOpenWebTab}
                  onOpenWhatsNew={onOpenWhatsNew}
                  appUpdate={appUpdate}
                  highlightedSettingId={highlightedSettingId}
                />
              )}
                </>
              )}
            </div>

            {/* Bottom Sticky Action Bar (Matching Screenshot) */}
            <div
              data-settings-footer="true"
              className="px-4 @sm:px-5 py-2.5 border-t border-border/50 bg-card/80 backdrop-blur-sm flex items-center justify-between shrink-0"
            >
              <button
                type="button"
                onClick={() => setResetDefaultsDialogOpen(true)}
                className="h-9 px-4 rounded-xl border border-border/60 hover:bg-foreground/5 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 text-muted-foreground hover:text-foreground active:scale-95"
              >
                {(() => {
                  const ResetIcon = getToolbarIcon("rotateCcw", pack);
                  return <ResetIcon className="h-3.5 w-3.5" />;
                })()}
                <span>{t("settings.resetDefaults")}</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                className="h-9 px-5 rounded-xl bg-primary text-primary-foreground font-semibold text-xs shadow-sm hover:bg-primary/90 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
              >
                {savedSuccess ? (
                  (() => {
                    const CheckIcon = getToolbarIcon("check", pack);
                    return <CheckIcon className="h-3.5 w-3.5" />;
                  })()
                ) : null}
                <span>{savedSuccess ? t("settings.savedSuccess") : t("settings.saveChanges")}</span>
              </button>
            </div>
          </main>
        </div>
      </div>

      {/* Custom Font File Input */}
      <input
        ref={fontFileInputRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
        className="hidden"
        style={{ display: "none" }}
        onChange={handleFontFileUpload}
      />

      {/* Editor Background Image File Input */}
      <input
        ref={bgImageFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/bmp,image/avif,image/*"
        className="hidden"
        style={{ display: "none" }}
        onChange={handleEditorBgFileUpload}
      />

      {/* Workspace Image Picker for Editor Background */}
      <WorkspaceImagePickerDialog
        isOpen={bgWorkspacePickerOpen}
        onClose={() => setBgWorkspacePickerOpen(false)}
        notes={notes}
        currentNote={null}
        rootDirHandle={getEditorBackgroundWorkspaceHandle()}
        onSelectImage={(targetNote, relPath, blobUrl) => {
          void handleSelectWorkspaceBgImage(targetNote, relPath, blobUrl);
        }}
      />

      {/* Rename Font Dialog */}
      <Dialog open={Boolean(fontToRename)} onOpenChange={(open) => !open && setFontToRename(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("settings.renameFont")}</DialogTitle>
            <DialogDescription>
              {fontToRename?.fileName}
            </DialogDescription>
          </DialogHeader>
          <div className="py-1">
            <label htmlFor="settings-tab-rename-font-name" className="mb-1.5 block text-xs font-medium text-foreground">
              {t("sidebar.fileNameLabel")}
            </label>
            <input
              id="settings-tab-rename-font-name"
              type="text"
              value={fontRenameValue}
              onChange={(e) => setFontRenameValue(e.target.value)}
              placeholder="Font name"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleConfirmFontRename();
                }
              }}
              className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setFontToRename(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmFontRename()}
              disabled={!fontRenameValue.trim()}
            >
              {t("sidebar.renameAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Font Confirmation Dialog */}
      <AlertDialog open={Boolean(fontToDelete)} onOpenChange={(open) => !open && setFontToDelete(null)}>
        <AlertDialogContent className="sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.deleteFont")}</AlertDialogTitle>
            <AlertDialogDescription>
              {(t("settings.deleteFontConfirm")).replace("{name}", fontToDelete?.name || "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setFontToDelete(null)} className="rounded-xl">
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmFontDelete()}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("settings.deleteFont")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear All AI Preferences Memory Confirmation Dialog */}
      <AlertDialog open={clearAiMemoryDialogOpen} onOpenChange={setClearAiMemoryDialogOpen}>
        <AlertDialogContent className="sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.aiMemoryClearAllConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.aiMemoryClearAllConfirmDesc", {
                count: String((settings.aiMemoryNotes || []).length),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                updateSetting("aiMemoryNotes", []);
                setEditingAiMemoryIndex(null);
                setEditingAiMemoryValue("");
                setClearAiMemoryDialogOpen(false);
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("settings.aiMemoryClearAll")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Defaults Confirmation Dialog */}
      <AlertDialog open={resetDefaultsDialogOpen} onOpenChange={setResetDefaultsDialogOpen}>
        <AlertDialogContent className="sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.resetDefaultsConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.resetDefaultsConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReset}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("settings.resetDefaults")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Uninstall Ollama Model Confirmation Dialog */}
      <AlertDialog
        open={Boolean(ollamaModelToDelete)}
        onOpenChange={(open) => !open && setOllamaModelToDelete(null)}
      >
        <AlertDialogContent className="sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.ollamaUninstallConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.ollamaUninstallConfirmDesc", { model: ollamaModelToDelete || "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setOllamaModelToDelete(null)} className="rounded-xl">
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!ollamaModelToDelete) return;
                const modelId = ollamaModelToDelete;
                setOllamaModelToDelete(null);
                void handleDeleteOllamaModel(modelId);
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("settings.ollamaUninstallModel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
}
