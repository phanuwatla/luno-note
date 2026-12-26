import { SETTINGS_CATEGORIES, type SettingsCategory } from "@/types/settingsCategory";
import {
  APP_THEMES,
  APPEARANCE_STYLE_OPTIONS,
  FONT_OPTIONS,
  TOOLBAR_PRESETS,
  type AppSettings,
} from "@/hooks/useAppSettings";
import { ICON_PACK_OPTIONS } from "@/lib/iconPacks";
import {
  DEFAULT_OLLAMA_BASE_URL,
  RECOMMENDED_OLLAMA_MODELS,
  type OllamaModelOption,
} from "@/lib/ollamaApi";
import type { AvailableModelOption } from "@/lib/geminiApi";
import type { CustomFont } from "@/lib/customFontStore";
import { SHORTCUT_GROUPS } from "@/components/shared/ShortcutsSection";
import {
  formatShortcutDisplay,
  getEffectiveShortcut,
  getShortcutDisplay,
} from "@/lib/shortcuts";
import { translate, type AppLanguage } from "@/translation/translate";

export interface SettingsSearchOptionEntry {
  display: string;
  search: string;
}

export interface SettingsSearchItem {
  id: string;
  targetId: string;
  category: SettingsCategory;
  groupTitle: string;
  title: string;
  description: string;
  valuePreview?: string;
  isShortcut?: boolean;
  optionEntries: SettingsSearchOptionEntry[];
  titleSearch: string;
  descSearch: string;
  groupSearch: string;
  categorySearch: string;
  optionsSearch: string;
  keywordsSearch: string;
  searchText: string;
  compactSearchText: string;
}

export interface SettingsSearchMatch {
  item: SettingsSearchItem;
  score: number;
  matchedOption?: string;
}

export interface SettingsSearchCategoryGroup {
  category: SettingsCategory;
  matches: SettingsSearchMatch[];
  bestScore: number;
}

export interface SettingsSearchResult {
  orderedMatches: SettingsSearchMatch[];
  groupedByCategory: SettingsSearchCategoryGroup[];
  countsByCategory: Record<SettingsCategory, number>;
}

export interface BuildSettingsSearchCatalogParams {
  language: AppLanguage | string;
  settings: AppSettings;
  osUsername?: string;
  customFonts?: CustomFont[];
  isElectronDesktop?: boolean;
  backgroundHelperSupported?: boolean;
  availableModels?: AvailableModelOption[];
  ollamaModels?: OllamaModelOption[];
  isGoogleDriveConnected?: boolean;
  toolbarToolLabelKeys?: string[];
  appVersion?: string;
}

interface TextSpec {
  key?: string;
  literal?: string;
  vars?: Record<string, string | number>;
}

const LANGUAGE_NATIVE_LABELS: Record<string, string> = {
  en: "English",
  th: "ภาษาไทย",
};

const CATEGORY_TITLE_KEYS: Record<SettingsCategory, string> = {
  general: "settings.catGeneralTitle",
  appearance: "settings.catAppearanceTitle",
  editor: "settings.catEditorTitle",
  files: "settings.catFilesTitle",
  markdown: "settings.catMarkdownTitle",
  templates: "settings.catTemplatesTitle",
  ai: "settings.catAiTitle",
  shortcuts: "settings.catShortcutsTitle",
  storage: "settings.catStorageTitle",
  backup: "settings.catBackupTitle",
  privacy: "settings.catPrivacyTitle",
  about: "settings.catAboutTitle",
};

const MD_TEMPLATE_OPTION_KEYS = [
  "settings.optBlankDocument",
  "settings.optDailyNote",
  "settings.optWeeklyReview",
  "settings.optTodoList",
  "settings.optMeetingNotes",
  "settings.optProjectPlan",
  "settings.optIdeaBrainstorm",
  "settings.optBookNotes",
  "settings.optCornellNotes",
  "settings.optContentPlanner",
  "settings.optApiDoc",
  "settings.optBugReport",
  "settings.optHabitTracker",
  "settings.optMonthlyBudget",
  "settings.optTravelItinerary",
];

const TXT_TEMPLATE_OPTION_KEYS = [
  "settings.optTxtBlank",
  "settings.optTxtNotes",
  "settings.optTxtTodoList",
  "settings.optTxtMeetingNotes",
  "settings.optTxtJournal",
  "settings.optTxtWorkLog",
  "settings.optTxtReadme",
  "settings.optTxtChangelog",
  "settings.optTxtLectureNotes",
  "settings.optTxtServerConfig",
  "settings.optTxtIncidentReport",
  "settings.optTxtShoppingList",
  "settings.optTxtRecipe",
];

const HTML_TEMPLATE_OPTION_KEYS = [
  "settings.optHtmlBlank",
  "settings.optHtmlBasic",
  "settings.optHtmlLanding",
  "settings.optHtmlPortfolio",
  "settings.optHtmlBlog",
  "settings.optHtmlDashboard",
  "settings.optHtmlDoc",
  "settings.optHtmlLinks",
  "settings.optHtmlInvoice",
  "settings.optHtmlPricingTable",
  "settings.optHtmlEventInvite",
  "settings.optHtmlRestaurantMenu",
  "settings.optHtmlFaqPage",
];

const CANVAS_TEMPLATE_OPTION_KEYS = [
  "settings.optCanvasBlank",
  "settings.optCanvasMindmap",
  "settings.optCanvasKanban",
  "settings.optCanvasFlowchart",
  "settings.optCanvasStudy",
  "settings.optCanvasDecisionTree",
  "settings.optCanvasSystemArch",
  "settings.optCanvasUserFlow",
  "settings.optCanvasSwot",
  "settings.optCanvasRetro",
  "settings.optCanvasRoadmap",
  "settings.optCanvasErDiagram",
  "settings.optCanvasWeeklyPlanner",
];

function resolveSpec(lang: AppLanguage | string, spec?: TextSpec): string {
  if (!spec) return "";
  if (spec.key) return translate(lang, spec.key, spec.vars);
  return spec.literal || "";
}

function resolveBilingual(activeLang: AppLanguage | string, spec?: TextSpec) {
  const display = resolveSpec(activeLang, spec);
  const en = resolveSpec("en", spec);
  const th = resolveSpec("th", spec);
  const search = Array.from(new Set([display, en, th].filter(Boolean)))
    .join(" ")
    .toLowerCase();
  return { display, search };
}

function normalizeCompact(text: string): string {
  return text.toLowerCase().replace(/\s*\+\s*/g, "+").replace(/\s+/g, " ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function createItemBuilder(activeLang: AppLanguage | string) {
  const onLabel = translate(activeLang, "settings.searchStateOn");
  const offLabel = translate(activeLang, "settings.searchStateOff");

  const makeItem = (input: {
    id: string;
    targetId?: string;
    category: SettingsCategory;
    group: TextSpec;
    title: TextSpec;
    description: TextSpec;
    valuePreview?: string;
    isShortcut?: boolean;
    options?: TextSpec[];
    keywordKeys?: string[];
    keywordLiterals?: string[];
  }): SettingsSearchItem => {
    const catKey = CATEGORY_TITLE_KEYS[input.category];
    const cat = resolveBilingual(activeLang, { key: catKey });
    const grp = resolveBilingual(activeLang, input.group);
    const ttl = resolveBilingual(activeLang, input.title);
    const desc = resolveBilingual(activeLang, input.description);

    const optionEntries: SettingsSearchOptionEntry[] = (input.options || []).map((opt) =>
      resolveBilingual(activeLang, opt)
    );
    const optionsSearch = optionEntries.map((o) => o.search).join(" ");

    const kwParts: string[] = [];
    for (const k of input.keywordKeys || []) {
      kwParts.push(translate("en", k), translate("th", k));
    }
    for (const lit of input.keywordLiterals || []) {
      kwParts.push(lit);
    }
    const keywordsSearch = kwParts.join(" ").toLowerCase();

    const combined = [
      ttl.search,
      desc.search,
      grp.search,
      cat.search,
      optionsSearch,
      keywordsSearch,
      input.valuePreview ? input.valuePreview.toLowerCase() : "",
    ]
      .filter(Boolean)
      .join(" ");

    return {
      id: input.id,
      targetId: input.targetId || input.id,
      category: input.category,
      groupTitle: grp.display,
      title: ttl.display,
      description: desc.display,
      valuePreview: input.valuePreview,
      isShortcut: input.isShortcut,
      optionEntries,
      titleSearch: ttl.search,
      descSearch: desc.search,
      groupSearch: grp.search,
      categorySearch: cat.search,
      optionsSearch,
      keywordsSearch,
      searchText: combined,
      compactSearchText: normalizeCompact(combined),
    };
  };

  return { makeItem, onLabel, offLabel };
}

/**
 * Builds the complete bilingual searchable catalog for SettingsTabView.
 */
export function buildSettingsSearchCatalog({
  language,
  settings,
  osUsername = "",
  customFonts = [],
  isElectronDesktop = false,
  backgroundHelperSupported = false,
  availableModels = [],
  ollamaModels = [],
  isGoogleDriveConnected = false,
  toolbarToolLabelKeys = [],
  appVersion = "",
}: BuildSettingsSearchCatalogParams): SettingsSearchItem[] {
  const { makeItem, onLabel, offLabel } = createItemBuilder(language);
  const items: SettingsSearchItem[] = [];

  const boolLabel = (val: boolean) => (val ? onLabel : offLabel);

  // ==================== 1. GENERAL ====================
  const startupMap: Record<string, string> = {
    home: translate(language, "settings.optOpenHome"),
    lastNote: translate(language, "settings.optOpenLastNote"),
    blank: translate(language, "settings.optBlankPage"),
  };
  const activeSchemeMap: Record<string, string> = {
    light: translate(language, "settings.colorSchemeLight"),
    dark: translate(language, "settings.colorSchemeDark"),
    system: translate(language, "settings.colorSchemeSystem"),
  };
  const fontLabelById = (id: string) => {
    const custom = customFonts.find((f) => f.id === id);
    if (custom) return custom.name;
    const preset = FONT_OPTIONS.find((f) => f.id === id);
    return preset ? translate(language, preset.nameKey) : id;
  };

  items.push(
    makeItem({
      id: "general-display-name",
      category: "general",
      group: { key: "settings.profileGroup" },
      title: { key: "settings.displayName" },
      description: { key: "settings.displayNameDesc" },
      valuePreview: settings.userName?.trim() || osUsername || translate(language, "settings.defaultDeviceUser"),
      keywordLiterals: ["profile", "username", "greeting"],
    }),
    makeItem({
      id: "general-on-startup",
      category: "general",
      group: { key: "settings.startupGroup" },
      title: { key: "settings.onStartup" },
      description: { key: "settings.onStartupDesc" },
      valuePreview: startupMap[settings.onStartup || "home"] || startupMap.home,
      options: [
        { key: "settings.optOpenHome" },
        { key: "settings.optOpenLastNote" },
        { key: "settings.optBlankPage" },
      ],
    }),
    makeItem({
      id: "general-reopen-tabs",
      category: "general",
      group: { key: "settings.startupGroup" },
      title: { key: "settings.reopenTabs" },
      description: { key: "settings.reopenTabsDesc" },
      valuePreview: boolLabel(Boolean(settings.reopenTabs)),
    }),
    makeItem({
      id: "general-check-updates",
      category: "general",
      group: { key: "settings.startupGroup" },
      title: { key: "settings.checkUpdates" },
      description: { key: "settings.checkUpdatesDesc" },
      valuePreview: boolLabel(settings.checkUpdates !== false),
      keywordKeys: ["settings.searchKwUpdate"],
    }),
    makeItem({
      id: "general-app-language",
      category: "general",
      group: { key: "settings.languageGroup" },
      title: { key: "settings.appLanguage" },
      description: { key: "settings.appLanguageDesc" },
      valuePreview: LANGUAGE_NATIVE_LABELS[settings.language] || "English",
      options: [{ literal: "English" }, { literal: "ภาษาไทย" }],
      keywordLiterals: ["english", "thai", "locale", "i18n"],
    }),
    makeItem({
      id: "general-date-format",
      category: "general",
      group: { key: "settings.dateTimeGroup" },
      title: { key: "settings.dateFormat" },
      description: { key: "settings.dateFormatDesc" },
      valuePreview: settings.dateFormat || "YYYY-MM-DD",
      options: [
        { literal: "YYYY-MM-DD" },
        { literal: "DD/MM/YYYY" },
        { literal: "MM/DD/YYYY" },
      ],
    }),
    makeItem({
      id: "general-time-format",
      category: "general",
      group: { key: "settings.dateTimeGroup" },
      title: { key: "settings.timeFormat" },
      description: { key: "settings.timeFormatDesc" },
      valuePreview:
        settings.timeFormat === "12h"
          ? translate(language, "settings.n12Hour")
          : translate(language, "settings.n24Hour"),
      options: [{ key: "settings.n24Hour" }, { key: "settings.n12Hour" }],
    }),
    makeItem({
      id: "general-start-week-on",
      category: "general",
      group: { key: "settings.dateTimeGroup" },
      title: { key: "settings.startWeekOn" },
      description: { key: "settings.startWeekOnDesc" },
      valuePreview:
        settings.startWeekOn === "sunday"
          ? translate(language, "settings.optSunday")
          : translate(language, "settings.optMonday"),
      options: [{ key: "settings.optMonday" }, { key: "settings.optSunday" }],
    }),
    makeItem({
      id: "general-enable-animations",
      category: "general",
      group: { key: "settings.otherGroup" },
      title: { key: "settings.enableAnimations" },
      description: { key: "settings.enableAnimationsDesc" },
      valuePreview: boolLabel(settings.enableAnimations !== false),
      keywordLiterals: ["motion", "reduced motion", "transition"],
    }),
    makeItem({
      id: "general-confirm-before-exit",
      category: "general",
      group: { key: "settings.otherGroup" },
      title: { key: "settings.confirmBeforeExit" },
      description: { key: "settings.confirmBeforeExitDesc" },
      valuePreview: boolLabel(settings.confirmBeforeExit === true),
      keywordLiterals: ["quit", "close app"],
    }),
  );

  // ==================== 2. APPEARANCE ====================
  const activeStyleOpt = APPEARANCE_STYLE_OPTIONS.find(
    (s) => s.id === (settings.appearanceStyle || "default")
  );
  const activeThemeKey =
    settings.theme === "custom"
      ? "settings.themeCustom"
      : `settings.theme${settings.theme.charAt(0).toUpperCase()}${settings.theme.slice(1)}`;
  const activeStyleTone = settings.appearanceStyleTone || "match-accent";
  const activeStyleToneKey =
    activeStyleTone === "default"
      ? "settings.visualThemeToneDefault"
      : activeStyleTone === "match-accent"
      ? "settings.visualThemeToneFollowAccent"
      : `settings.theme${activeStyleTone.charAt(0).toUpperCase()}${activeStyleTone.slice(1)}`;
  const activePackOpt = ICON_PACK_OPTIONS.find((p) => p.id === (settings.iconPack || "lucide"));
  const widthMap: Record<string, string> = {
    compact: translate(language, "settings.optCompact640"),
    standard: translate(language, "settings.optStandard800"),
    full: translate(language, "settings.optFullWidth"),
  };
  const lineHeightMap: Record<string, string> = {
    "1.4": translate(language, "settings.optLineCompact"),
    "1.6": translate(language, "settings.optLineStandard"),
    "1.8": translate(language, "settings.optLineSpacious"),
  };

  items.push(
    makeItem({
      id: "appearance-color-scheme",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.schemeLabel" },
      description: { key: "settings.colorSchemeGroup" },
      valuePreview: activeSchemeMap[settings.colorScheme || "system"] || activeSchemeMap.system,
      options: [
        { key: "settings.colorSchemeLight" },
        { key: "settings.colorSchemeDark" },
        { key: "settings.colorSchemeSystem" },
      ],
      keywordKeys: ["settings.searchKwDarkMode"],
    }),
    makeItem({
      id: "appearance-visual-theme",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.visualAppearanceGroup" },
      description: { key: "settings.visualAppearanceDesc" },
      valuePreview: activeStyleOpt ? translate(language, activeStyleOpt.nameKey) : undefined,
      options: APPEARANCE_STYLE_OPTIONS.flatMap((s) => [{ key: s.nameKey }, { key: s.descKey }]),
      keywordKeys: ["settings.searchKwDarkMode"],
    }),
    makeItem({
      id: "appearance-visual-theme-tone",
      targetId: "appearance-visual-theme",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.visualThemeTone" },
      description: { key: "settings.visualThemeToneDesc" },
      valuePreview: translate(language, activeStyleToneKey),
      options: [
        { key: "settings.visualThemeToneDefault" },
        { key: "settings.visualThemeToneFollowAccent" },
        ...APP_THEMES.map((th) => ({
          key: `settings.theme${th.id.charAt(0).toUpperCase()}${th.id.slice(1)}`,
        })),
      ],
      keywordKeys: ["settings.searchKwDarkMode"],
      keywordLiterals: ["sub-tone", "surface tone", "theme tone", "tricolor", "โทนสี", "พื้นหลังธีม"],
    }),
    makeItem({
      id: "appearance-accent-color",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.accentTheme" },
      description: { key: "settings.customAccentColorDesc" },
      valuePreview: translate(language, activeThemeKey),
      options: [
        ...APP_THEMES.map((th) => ({
          key: `settings.theme${th.id.charAt(0).toUpperCase()}${th.id.slice(1)}`,
        })),
        { key: "settings.themeCustom" },
      ],
      keywordKeys: ["settings.searchKwDarkMode"],
      keywordLiterals: ["hex", "color picker"],
    }),
    makeItem({
      id: "appearance-interface-text-color",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.interfaceTextColor" },
      description: { key: "settings.interfaceTextColorDesc" },
      valuePreview: settings.customInterfaceTextColor
        ? settings.customInterfaceTextColor.toUpperCase()
        : translate(language, "settings.themeDefaultColor"),
      keywordKeys: ["settings.searchKwFonts", "settings.searchKwDarkMode"],
      keywordLiterals: ["text color", "interface color", "foreground", "hex", "color picker", "สีตัวอักษร"],
    }),
    makeItem({
      id: "appearance-editor-text-color",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.editorTextColor" },
      description: { key: "settings.editorTextColorDesc" },
      valuePreview: settings.customEditorTextColor
        ? settings.customEditorTextColor.toUpperCase()
        : translate(language, "settings.themeDefaultColor"),
      keywordKeys: ["settings.searchKwFonts", "settings.searchKwDarkMode"],
      keywordLiterals: ["text color", "editor color", "foreground", "hex", "color picker", "สีตัวอักษร"],
    }),
    makeItem({
      id: "appearance-tag-color-style",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.tagColorStyle" },
      description: { key: "settings.tagStyleDesc" },
      valuePreview:
        settings.tagColorStyle === "accent"
          ? translate(language, "settings.tagColorStyleAccent")
          : translate(language, "settings.tagColorStyleMulticolor"),
      options: [
        { key: "settings.tagColorStyleMulticolor" },
        { key: "settings.tagColorStyleAccent" },
      ],
    }),
    makeItem({
      id: "appearance-accent-headings",
      category: "appearance",
      group: { key: "settings.colorSchemeGroup" },
      title: { key: "settings.accentHeadings" },
      description: { key: "settings.accentHeadingsDesc" },
      valuePreview: boolLabel(Boolean(settings.accentHeadings)),
      keywordLiterals: ["h1", "h2", "h3", "heading"],
    }),
    makeItem({
      id: "appearance-editor-background",
      category: "appearance",
      group: { key: "settings.editorBackgroundGroup" },
      title: { key: "settings.editorBackgroundGroup" },
      description: { key: "settings.editorBackgroundDesc" },
      valuePreview: boolLabel(Boolean(settings.editorBackgroundEnabled && settings.editorBackgroundImage)),
      options: [
        { key: "settings.editorBgFitCover" },
        { key: "settings.editorBgFitContain" },
        { key: "settings.editorBgFitTile" },
        { key: "settings.editorBgOpacity" },
        { key: "settings.editorBgBlur" },
      ],
      keywordLiterals: ["background", "wallpaper", "image", "opacity", "blur", "พื้นหลัง", "รูปพื้นหลัง", "วอลเปเปอร์"],
    }),
    makeItem({
      id: "appearance-icon-pack",
      category: "appearance",
      group: { key: "settings.iconPackGroup" },
      title: { key: "settings.iconPackGroup" },
      description: { key: "settings.iconPackDesc" },
      valuePreview: activePackOpt ? translate(language, activePackOpt.nameKey) : undefined,
      options: ICON_PACK_OPTIONS.flatMap((p) => [{ key: p.nameKey }, { key: p.descKey }]),
    }),
    makeItem({
      id: "appearance-show-file-icons",
      category: "appearance",
      group: { key: "settings.iconPackGroup" },
      title: { key: "settings.showFileIcons" },
      description: { key: "settings.showFileIconsDesc" },
      valuePreview: boolLabel(settings.showFileIcons !== false),
    }),
    makeItem({
      id: "appearance-interface-font",
      category: "appearance",
      group: { key: "settings.typographyGroup" },
      title: { key: "settings.interfaceFontFamily" },
      description: { key: "settings.interfaceFontFamilyDesc" },
      valuePreview: fontLabelById(settings.fontFamily),
      options: [
        ...FONT_OPTIONS.map((f) => ({ key: f.nameKey })),
        ...customFonts.map((f) => ({ literal: f.name })),
        { key: "settings.uploadFont" },
      ],
      keywordKeys: ["settings.searchKwFonts"],
      keywordLiterals: [".ttf", ".otf", ".woff", ".woff2"],
    }),
    makeItem({
      id: "appearance-editor-font",
      category: "appearance",
      group: { key: "settings.typographyGroup" },
      title: { key: "settings.editorFontFamily" },
      description: { key: "settings.editorFontFamilyDesc" },
      valuePreview: fontLabelById(settings.editorFontFamily || settings.fontFamily),
      options: [
        ...FONT_OPTIONS.map((f) => ({ key: f.nameKey })),
        ...customFonts.map((f) => ({ literal: f.name })),
      ],
      keywordKeys: ["settings.searchKwFonts"],
    }),
    makeItem({
      id: "appearance-editor-font-size",
      category: "appearance",
      group: { key: "settings.typographyGroup" },
      title: { key: "settings.editorFontSize" },
      description: { key: "settings.fontSizeDesc" },
      valuePreview: `${settings.editorFontSize}px`,
      keywordKeys: ["settings.searchKwFonts"],
    }),
  );

  if (customFonts.length > 0) {
    items.push(
      makeItem({
        id: "appearance-custom-fonts",
        category: "appearance",
        group: { key: "settings.typographyGroup" },
        title: { key: "settings.customFonts" },
        description: { key: "settings.manageFontsDesc" },
        valuePreview: String(customFonts.length),
        options: customFonts.map((f) => ({ literal: f.name })),
        keywordKeys: ["settings.searchKwFonts"],
      })
    );
  }

  items.push(
    makeItem({
      id: "appearance-interface-scale",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.interfaceScale" },
      description: { key: "settings.interfaceScaleDesc" },
      valuePreview: `${settings.interfaceScale || 100}%`,
      keywordLiterals: ["zoom", "scale"],
    }),
    makeItem({
      id: "appearance-editor-width",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.editorWidth" },
      description: { key: "settings.editorWidthDesc" },
      valuePreview: widthMap[settings.editorWidth] || widthMap.standard,
      options: [
        { key: "settings.optCompact640" },
        { key: "settings.optStandard800" },
        { key: "settings.optFullWidth" },
      ],
    }),
    makeItem({
      id: "appearance-line-height",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.lineHeight" },
      description: { key: "settings.lineHeightDesc" },
      valuePreview: lineHeightMap[settings.lineHeight] || lineHeightMap["1.6"],
      options: [
        { key: "settings.optLineCompact" },
        { key: "settings.optLineStandard" },
        { key: "settings.optLineSpacious" },
      ],
    }),
    makeItem({
      id: "appearance-sidebar-density",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.sidebarDensity" },
      description: { key: "settings.sidebarDensityDesc" },
      valuePreview:
        settings.sidebarDensity === "compact"
          ? translate(language, "settings.densityCompact")
          : translate(language, "settings.densityComfortable"),
      options: [
        { key: "settings.densityComfortable" },
        { key: "settings.densityCompact" },
      ],
    }),
    makeItem({
      id: "appearance-show-guide-lines",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.showGuideLines" },
      description: { key: "settings.showGuideLinesDesc" },
      valuePreview: boolLabel(Boolean(settings.showGuideLines)),
    }),
    makeItem({
      id: "appearance-app-layout",
      category: "appearance",
      group: { key: "settings.layoutGroup" },
      title: { key: "settings.appLayout" },
      description: { key: "settings.appLayoutDesc" },
      valuePreview:
        settings.appLayout === "compact"
          ? translate(language, "settings.layoutCompact")
          : translate(language, "settings.layoutDefault"),
      options: [{ key: "settings.layoutDefault" }, { key: "settings.layoutCompact" }],
    }),
  );

  // ==================== 3. EDITOR ====================
  items.push(
    makeItem({
      id: "editor-auto-save",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.autoSave" },
      description: { key: "settings.autoSaveDesc" },
      valuePreview: boolLabel(Boolean(settings.autoSave)),
      keywordKeys: ["settings.searchKwAutoSave"],
    }),
    makeItem({
      id: "editor-show-toolbar",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.showToolbar" },
      description: { key: "settings.showToolbarDesc" },
      valuePreview: boolLabel(settings.showToolbar !== false),
    }),
    makeItem({
      id: "editor-toggle-heading",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.toggleHeading" },
      description: { key: "settings.toggleHeadingDesc" },
      valuePreview: boolLabel(settings.toggleHeading !== false),
      keywordLiterals: ["collapse", "fold"],
    }),
    makeItem({
      id: "editor-show-word-count",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.showWordCount" },
      description: { key: "settings.showWordCountDesc" },
      valuePreview: boolLabel(Boolean(settings.showWordCount)),
      keywordLiterals: ["character", "reading time"],
    }),
    makeItem({
      id: "editor-spell-check",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.spellCheckSetting" },
      description: { key: "settings.spellCheckSettingDesc" },
      valuePreview: boolLabel(settings.spellCheck !== false),
      keywordLiterals: ["spelling", "dictionary"],
    }),
    makeItem({
      id: "editor-wrong-language-suggestion",
      category: "editor",
      group: { key: "settings.writingBehaviorGroup" },
      title: { key: "settings.wrongLanguageSuggestion" },
      description: { key: "settings.wrongLanguageSuggestionDesc" },
      valuePreview: boolLabel(settings.wrongLanguageSuggestion !== false),
      keywordLiterals: ["ghost text", "keyboard layout"],
    }),
  );

  if (isElectronDesktop) {
    const fixLangDisplay = formatShortcutDisplay(
      getEffectiveShortcut("fixLanguage", settings.customShortcuts)
    );
    items.push(
      makeItem({
        id: "editor-global-fix-language",
        category: "editor",
        group: { key: "settings.writingBehaviorGroup" },
        title: { key: "settings.globalFixLanguage", vars: { shortcut: fixLangDisplay } },
        description: { key: "settings.globalFixLanguageDesc", vars: { shortcut: fixLangDisplay } },
        valuePreview: boolLabel(settings.globalFixLanguage !== false),
        keywordLiterals: ["ctrl+shift+l", fixLangDisplay.toLowerCase(), "fix language"],
      }),
      makeItem({
        id: "editor-global-fix-language-shortcut",
        category: "editor",
        group: { key: "settings.writingBehaviorGroup" },
        title: { key: "settings.globalFixLanguageShortcut" },
        description: { key: "settings.globalFixLanguageShortcutDesc" },
        valuePreview: fixLangDisplay,
        isShortcut: true,
        keywordKeys: ["settings.searchKwShortcuts"],
        keywordLiterals: ["ctrl+shift+l", fixLangDisplay.toLowerCase(), "fix language"],
      })
    );

    if (settings.globalFixLanguage !== false && backgroundHelperSupported) {
      items.push(
        makeItem({
          id: "editor-background-fix-language-helper",
          category: "editor",
          group: { key: "settings.writingBehaviorGroup" },
          title: { key: "settings.backgroundFixLanguageHelper" },
          description: {
            key: "settings.backgroundFixLanguageHelperDesc",
            vars: { shortcut: fixLangDisplay },
          },
          valuePreview: boolLabel(settings.backgroundFixLanguageHelper !== false),
          keywordLiterals: ["system tray", "autostart", "windows"],
        })
      );
    }

    items.push(
      makeItem({
        id: "editor-fix-language-switch-keyboard",
        category: "editor",
        group: { key: "settings.writingBehaviorGroup" },
        title: { key: "settings.fixLanguageSwitchKeyboard" },
        description: { key: "settings.fixLanguageSwitchKeyboardDesc" },
        valuePreview: boolLabel(settings.fixLanguageSwitchKeyboard !== false),
      })
    );
  }

  items.push(
    makeItem({
      id: "editor-auto-pair-brackets",
      category: "editor",
      group: { key: "settings.formattingHelpersGroup" },
      title: { key: "settings.autoPairBrackets" },
      description: { key: "settings.autoPairBracketsHint" },
      valuePreview: boolLabel(Boolean(settings.autoPairBrackets)),
    }),
    makeItem({
      id: "editor-slash-commands",
      category: "editor",
      group: { key: "settings.formattingHelpersGroup" },
      title: { key: "settings.enableSlashCommands" },
      description: { key: "settings.enableSlashCommandsDesc" },
      valuePreview: boolLabel(settings.enableSlashCommand !== false),
    }),
    makeItem({
      id: "editor-code-line-numbers",
      category: "editor",
      group: { key: "settings.formattingHelpersGroup" },
      title: { key: "settings.showCodeLineNumbers" },
      description: { key: "settings.showCodeLineNumbersHint" },
      valuePreview: boolLabel(Boolean(settings.showCodeLineNumbers)),
    }),
    makeItem({
      id: "editor-code-indent-guides",
      category: "editor",
      group: { key: "settings.formattingHelpersGroup" },
      title: { key: "settings.showCodeIndentGuides" },
      description: { key: "settings.showCodeIndentGuidesHint" },
      valuePreview: boolLabel(settings.showCodeIndentGuides !== false),
    }),
    makeItem({
      id: "editor-highlight-inline-code",
      category: "editor",
      group: { key: "settings.formattingHelpersGroup" },
      title: { key: "settings.highlightInlineCode" },
      description: { key: "settings.highlightInlineCodeDesc" },
      valuePreview: boolLabel(Boolean(settings.highlightInlineCode)),
    }),
    makeItem({
      id: "editor-custom-toolbar",
      category: "editor",
      group: { key: "settings.customToolbar" },
      title: { key: "settings.customToolbar" },
      description: { key: "settings.customToolbarDesc" },
      options: [
        ...TOOLBAR_PRESETS.map((p) => ({ key: p.nameKey })),
        ...toolbarToolLabelKeys.map((k) => ({ key: k })),
      ],
    }),
  );

  // ==================== 4. FILES & TRASH ====================
  const extMap: Record<string, string> = {
    md: translate(language, "settings.extMd"),
    txt: translate(language, "settings.optTxtPlain"),
    html: translate(language, "settings.extHtml"),
    canvas: translate(language, "settings.extCanvas"),
  };
  const patternMap: Record<string, string> = {
    untitled: translate(language, "settings.optUntitledPattern"),
    date: "Note_YYYY-MM-DD",
    daily: "Daily-YYYY-MM-DD",
  };
  const retentionDays = settings.trashRetentionDays ?? 30;
  const retentionLabelMap: Record<number, string> = {
    7: translate(language, "trash.retention7Days"),
    14: translate(language, "trash.retention14Days"),
    30: translate(language, "trash.retention30Days"),
    60: translate(language, "trash.retention60Days"),
    90: translate(language, "trash.retention90Days"),
    0: translate(language, "trash.retentionNever"),
  };

  items.push(
    makeItem({
      id: "files-default-extension",
      category: "files",
      group: { key: "settings.fileCreationGroup" },
      title: { key: "settings.defaultExtension" },
      description: { key: "settings.defaultExtensionDesc" },
      valuePreview: extMap[settings.defaultExtension] || extMap.md,
      options: [
        { key: "settings.extMd" },
        { key: "settings.optTxtPlain" },
        { key: "settings.extHtml" },
        { key: "settings.extCanvas" },
      ],
    }),
    makeItem({
      id: "files-new-file-pattern",
      category: "files",
      group: { key: "settings.fileCreationGroup" },
      title: { key: "settings.newFilePattern" },
      description: { key: "settings.newFilePatternDesc" },
      valuePreview: patternMap[settings.newFilePattern] || patternMap.untitled,
      options: [
        { key: "settings.optUntitledPattern" },
        { key: "settings.optDatePattern" },
        { key: "settings.optDailyPattern" },
      ],
    }),
    makeItem({
      id: "files-auto-folder-icons",
      category: "files",
      group: { key: "settings.fileCreationGroup" },
      title: { key: "settings.autoFolderIcons" },
      description: { key: "settings.autoFolderIconsDesc" },
      valuePreview: boolLabel(settings.autoFolderIcons !== false),
    }),
    makeItem({
      id: "files-show-extensions",
      category: "files",
      group: { key: "settings.fileDisplayGroup" },
      title: { key: "settings.showFileExtensions" },
      description: { key: "settings.showFileExtensionsDesc" },
      valuePreview: boolLabel(settings.showFileExtensions === true),
    }),
    makeItem({
      id: "files-show-type-badges",
      category: "files",
      group: { key: "settings.fileDisplayGroup" },
      title: { key: "settings.showFileTypeBadges" },
      description: { key: "settings.showFileTypeBadgesDesc" },
      valuePreview: boolLabel(settings.showFileTypeBadges !== false),
    }),
    makeItem({
      id: "files-trash-retention",
      category: "files",
      group: { key: "trash.title" },
      title: { key: "trash.trashRetention" },
      description: { key: "trash.trashRetentionDesc" },
      valuePreview: retentionLabelMap[retentionDays] || `${retentionDays}`,
      options: [
        { key: "trash.retention7Days" },
        { key: "trash.retention14Days" },
        { key: "trash.retention30Days" },
        { key: "trash.retention60Days" },
        { key: "trash.retention90Days" },
        { key: "trash.retentionNever" },
      ],
    }),
    makeItem({
      id: "files-confirm-before-delete",
      category: "files",
      group: { key: "trash.title" },
      title: { key: "settings.confirmBeforeDelete" },
      description: { key: "settings.confirmBeforeDeleteDesc" },
      valuePreview: boolLabel(Boolean(settings.confirmBeforeDelete)),
    }),
  );

  // ==================== 5. MARKDOWN ====================
  items.push(
    makeItem({
      id: "markdown-gfm",
      category: "markdown",
      group: { key: "settings.syntaxGroup" },
      title: { literal: "GitHub Flavored Markdown (GFM)" },
      description: { key: "settings.gfmDesc" },
      valuePreview: onLabel,
      keywordLiterals: ["tables", "task list", "strikethrough", "autolink"],
    }),
    makeItem({
      id: "markdown-smart-typography",
      category: "markdown",
      group: { key: "settings.syntaxGroup" },
      title: { key: "settings.smartTypo" },
      description: { key: "settings.smartTypoDesc" },
      valuePreview: boolLabel(settings.smartTypography !== false),
    }),
    makeItem({
      id: "markdown-live-preview",
      category: "markdown",
      group: { key: "settings.syntaxGroup" },
      title: { key: "settings.readingModeLivePreview" },
      description: { key: "settings.readingModeLivePreviewDesc" },
      valuePreview: boolLabel(settings.readingModeLivePreview === true),
    }),
  );

  // ==================== 6. TEMPLATES ====================
  items.push(
    makeItem({
      id: "templates-md",
      category: "templates",
      group: { key: "settings.templatesGroup" },
      title: { key: "settings.templateMdTitle" },
      description: { key: "settings.templateMdDesc" },
      options: MD_TEMPLATE_OPTION_KEYS.map((key) => ({ key })),
    }),
    makeItem({
      id: "templates-txt",
      category: "templates",
      group: { key: "settings.templatesGroup" },
      title: { key: "settings.templateTxtTitle" },
      description: { key: "settings.templateTxtDesc" },
      options: TXT_TEMPLATE_OPTION_KEYS.map((key) => ({ key })),
    }),
    makeItem({
      id: "templates-html",
      category: "templates",
      group: { key: "settings.templatesGroup" },
      title: { key: "settings.templateHtmlTitle" },
      description: { key: "settings.templateHtmlDesc" },
      options: HTML_TEMPLATE_OPTION_KEYS.map((key) => ({ key })),
    }),
    makeItem({
      id: "templates-canvas",
      category: "templates",
      group: { key: "settings.templatesGroup" },
      title: { key: "settings.templateCanvasTitle" },
      description: { key: "settings.templateCanvasDesc" },
      options: CANVAS_TEMPLATE_OPTION_KEYS.map((key) => ({ key })),
    }),
  );

  // ==================== 7. AI ASSISTANT ====================
  const activeAiProvider = settings.aiProvider || "gemini";
  const selectedGeminiName =
    settings.aiModel && settings.aiModel !== "auto"
      ? availableModels.find((m) => m.id === settings.aiModel)?.name || settings.aiModel
      : translate(language, "settings.aiModelAuto");
  const selectedOllamaName =
    settings.ollamaModel && settings.ollamaModel !== "auto"
      ? ollamaModels.find((m) => m.id === settings.ollamaModel)?.name || settings.ollamaModel
      : translate(language, "settings.ollamaModelAuto");

  items.push(
    makeItem({
      id: "ai-provider",
      category: "ai",
      group: { key: "settings.aiProviderGroup" },
      title: { key: "settings.aiProviderLabel" },
      description: { key: "settings.aiProviderDesc" },
      valuePreview:
        activeAiProvider === "ollama"
          ? translate(language, "settings.aiProviderOllama")
          : translate(language, "settings.aiProviderGemini"),
      options: [
        { key: "settings.aiProviderGemini" },
        { key: "settings.aiProviderOllama" },
      ],
      keywordKeys: ["settings.searchKwAi"],
    })
  );

  if (activeAiProvider === "gemini") {
    items.push(
      makeItem({
        id: "ai-auto-fallback",
        category: "ai",
        group: { key: "settings.aiProviderGroup" },
        title: { key: "settings.aiAutoFallbackLabel" },
        description: { key: "settings.aiAutoFallbackDesc" },
        valuePreview: boolLabel(settings.autoFallbackToOllama !== false),
        keywordKeys: ["settings.searchKwAi"],
      })
    );
  }

  items.push(
    makeItem({
      id: "ai-image-fallback-pollinations",
      category: "ai",
      group: { key: "settings.aiProviderGroup" },
      title: { key: "settings.aiImageFallbackPollinationsLabel" },
      description: { key: "settings.aiImageFallbackPollinationsDesc" },
      valuePreview: boolLabel(settings.autoFallbackImageToPollinations !== false),
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["pollinations", "gen.pollinations.ai", "image generation", "สร้างภาพ", "ฟรี"],
    })
  );

  if (settings.autoFallbackImageToPollinations !== false) {
    items.push(
      makeItem({
        id: "ai-pollinations-api-key",
        category: "ai",
        group: { key: "settings.aiProviderGroup" },
        title: { key: "settings.pollinationsApiKeyLabel" },
        description: { key: "settings.pollinationsApiKeyDesc" },
        valuePreview: settings.pollinationsApiKey?.trim() ? "••••••••" : undefined,
        keywordKeys: ["settings.searchKwAi"],
        keywordLiterals: ["pollinations", "gen.pollinations.ai", "enter.pollinations.ai", "pollen", "สร้างภาพ"],
      })
    );
  }

  items.push(
    makeItem({
      id: "ai-live-context",
      category: "ai",
      group: { key: "settings.aiAwarenessGroup" },
      title: { key: "settings.aiLiveContextLabel" },
      description: { key: "settings.aiLiveContextDesc" },
      valuePreview: boolLabel(settings.aiLiveContextAwareness !== false),
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["realtime", "live context", "awareness", "เรียลไทม์", "รับรู้"],
    }),
    makeItem({
      id: "ai-app-actions",
      category: "ai",
      group: { key: "settings.aiAwarenessGroup" },
      title: { key: "settings.aiAppActionsLabel" },
      description: { key: "settings.aiAppActionsDesc" },
      valuePreview: boolLabel(settings.aiAppActionsEnabled !== false),
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["actions", "control", "agent", "จัดการแอป", "ควบคุม"],
    })
  );

  if (settings.aiAppActionsEnabled !== false) {
    items.push(
      makeItem({
        id: "ai-confirm-all-actions",
        category: "ai",
        group: { key: "settings.aiAwarenessGroup" },
        title: { key: "settings.aiConfirmAllActionsLabel" },
        description: { key: "settings.aiConfirmAllActionsDesc" },
        valuePreview: boolLabel(settings.aiConfirmAllActions === true),
        keywordKeys: ["settings.searchKwAi"],
        keywordLiterals: ["confirm", "approval", "security", "ยืนยัน", "ความปลอดภัย"],
      })
    );
  }

  items.push(
    makeItem({
      id: "ai-memory-notes",
      category: "ai",
      group: { key: "settings.aiMemoryGroup" },
      title: { key: "settings.aiMemoryLabel" },
      description: { key: "settings.aiMemoryDesc" },
      valuePreview: `${(settings.aiMemoryNotes || []).length}`,
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["memory", "instructions", "preferences", "ความจำ", "สไตล์ส่วนตัว"],
    })
  );

  items.push(
    makeItem({
      id: "ai-gemini-api-key",
      category: "ai",
      group: { literal: "Gemini API Key" },
      title: { literal: "Gemini API Key" },
      description: { key: "settings.getKeyDesc" },
      valuePreview: settings.geminiApiKey?.trim() ? "••••••••" : undefined,
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["google ai studio", "aizasy"],
    }),
    makeItem({
      id: "ai-gemini-model",
      category: "ai",
      group: { key: "settings.aiModelGroup" },
      title: { key: "settings.aiModelLabel" },
      description: { key: "settings.aiModelDesc" },
      valuePreview: selectedGeminiName,
      options: [
        { key: "settings.aiModelAuto" },
        ...availableModels.map((m) => ({ literal: m.name })),
      ],
      keywordKeys: ["settings.searchKwAi"],
    }),
    makeItem({
      id: "ai-ollama-model",
      category: "ai",
      group: { key: "settings.ollamaGroup" },
      title: { key: "settings.ollamaModelLabel" },
      description: { key: "settings.ollamaModelDesc" },
      valuePreview: selectedOllamaName,
      options: [
        { key: "settings.ollamaModelAuto" },
        ...ollamaModels.map((m) => ({ literal: m.name })),
      ],
      keywordKeys: ["settings.searchKwAi"],
    }),
    makeItem({
      id: "ai-ollama-server-url",
      category: "ai",
      group: { key: "settings.ollamaGroup" },
      title: { key: "settings.ollamaServerUrl" },
      description: { key: "settings.ollamaServerUrlDesc" },
      valuePreview: settings.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
      keywordKeys: ["settings.searchKwAi"],
      keywordLiterals: ["localhost", "11434"],
    }),
    makeItem({
      id: "ai-ollama-quick-install",
      category: "ai",
      group: { key: "settings.ollamaQuickInstallLabel" },
      title: { key: "settings.ollamaQuickInstallLabel" },
      description: { key: "settings.ollamaQuickInstallDesc" },
      options: RECOMMENDED_OLLAMA_MODELS.map((m) => ({ literal: `${m.name} (${m.id})` })),
      keywordKeys: ["settings.searchKwAi"],
    }),
  );

  // ==================== 8. SHORTCUTS ====================
  for (const group of SHORTCUT_GROUPS) {
    for (const sc of group.items) {
      const activeKeys = sc.id
        ? getShortcutDisplay(sc.id, settings.customShortcuts)
        : sc.keys;
      items.push(
        makeItem({
          id: `shortcut-${sc.labelKey}`,
          category: "shortcuts",
          group: { key: group.titleKey },
          title: { key: sc.labelKey },
          description: { key: group.titleKey },
          valuePreview: activeKeys,
          isShortcut: true,
          keywordKeys: ["settings.searchKwShortcuts"],
          keywordLiterals: activeKeys === sc.keys ? [activeKeys] : [activeKeys, sc.keys],
        })
      );
    }
  }

  // ==================== 9. STORAGE ====================
  items.push(
    makeItem({
      id: "storage-local",
      category: "storage",
      group: { key: "settings.storageGroup" },
      title: { key: "settings.localStorageLabel" },
      description: { key: "settings.localStorageDesc" },
    }),
    makeItem({
      id: "storage-google-drive",
      category: "storage",
      group: { key: "settings.cloudSyncGroup" },
      title: { literal: "Google Drive" },
      description: { key: "settings.gdriveDesc" },
      valuePreview: isGoogleDriveConnected
        ? translate(language, "settings.connected")
        : translate(language, "settings.notConnected"),
      keywordKeys: ["settings.searchKwSync"],
    }),
  );

  if (isGoogleDriveConnected) {
    items.push(
      makeItem({
        id: "storage-cloud-sync-active",
        category: "storage",
        group: { key: "settings.cloudSyncGroup" },
        title: { key: "settings.cloudSyncActive" },
        description: { key: "settings.cloudSyncActiveDesc" },
        valuePreview: boolLabel(settings.storageMode === "gdrive"),
        keywordKeys: ["settings.searchKwSync"],
      })
    );
  }

  // ==================== 10. BACKUP ====================
  items.push(
    makeItem({
      id: "backup-export-notes",
      category: "backup",
      group: { key: "settings.backupGroup" },
      title: { key: "settings.exportNotes" },
      description: { key: "settings.exportNotesDesc" },
      keywordKeys: ["settings.searchKwBackup"],
    })
  );

  // ==================== 11. PRIVACY ====================
  items.push(
    makeItem({
      id: "privacy-local-processing",
      category: "privacy",
      group: { key: "settings.privacyGroup" },
      title: { key: "settings.localProcessing" },
      description: { key: "settings.localProcessingDesc" },
      valuePreview: onLabel,
      keywordKeys: ["settings.searchKwPrivacy"],
    })
  );

  // ==================== 12. ABOUT ====================
  items.push(
    makeItem({
      id: "about-luno-note",
      category: "about",
      group: { key: "settings.catAboutTitle" },
      title: { literal: "Luno Note" },
      description: { key: "settings.aboutAppDesc" },
      valuePreview: appVersion ? `v${appVersion}` : undefined,
      options: [{ key: "settings.checkUpdatesNow" }],
      keywordKeys: ["settings.searchKwUpdate"],
      keywordLiterals: ["phanuwatla", "github", "release notes", "what's new"],
    })
  );

  return items;
}

/**
 * Filters and ranks settings search items by relevance across EN + TH strings.
 */
export function searchSettingsCatalog(
  catalog: SettingsSearchItem[],
  query: string
): SettingsSearchResult {
  const countsByCategory = SETTINGS_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = 0;
      return acc;
    },
    {} as Record<SettingsCategory, number>
  );

  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return {
      orderedMatches: [],
      groupedByCategory: [],
      countsByCategory,
    };
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const compactQuery = normalizeCompact(trimmed);
  const categoryMatchesMap = new Map<SettingsCategory, SettingsSearchMatch[]>();

  for (const item of catalog) {
    let matchesAllTokens = true;
    let score = 0;

    for (const token of tokens) {
      const compactToken = normalizeCompact(token);
      const inRegular = item.searchText.includes(token);
      const inCompact = compactToken.includes("+") && item.compactSearchText.includes(compactToken);

      if (!inRegular && !inCompact) {
        matchesAllTokens = false;
        break;
      }

      if (item.titleSearch === token || item.title.toLowerCase() === token) {
        score += 120;
      } else if (
        item.title.toLowerCase().startsWith(token) ||
        item.titleSearch.split(/\s+/).some((w) => w.startsWith(token))
      ) {
        score += 80;
      } else if (item.titleSearch.includes(token)) {
        score += 55;
      } else if (
        item.optionsSearch.includes(token) ||
        (item.valuePreview && item.valuePreview.toLowerCase().includes(token)) ||
        (inCompact && item.valuePreview && normalizeCompact(item.valuePreview).includes(compactToken))
      ) {
        score += 38;
      } else if (item.groupSearch.includes(token) || item.categorySearch.includes(token)) {
        score += 24;
      } else if (item.descSearch.includes(token)) {
        score += 18;
      } else {
        score += 10;
      }
    }

    if (!matchesAllTokens) continue;

    if (item.title.toLowerCase().includes(trimmed) || item.titleSearch.includes(trimmed)) {
      score += 35;
    } else if (compactQuery.includes("+") && item.valuePreview && normalizeCompact(item.valuePreview).includes(compactQuery)) {
      score += 35;
    }

    // Slightly de-prioritize individual shortcut rows vs core settings unless query explicitly mentions shortcut/key terms
    if (item.isShortcut && !item.titleSearch.includes(trimmed) && !compactQuery.includes("+")) {
      score -= 4;
    }

    let matchedOption: string | undefined;
    if (!item.titleSearch.includes(trimmed) && !item.descSearch.includes(trimmed)) {
      const hitOption = item.optionEntries.find(
        (opt) =>
          opt.search.includes(trimmed) ||
          tokens.some((tok) => opt.search.includes(tok))
      );
      if (hitOption) {
        matchedOption = hitOption.display;
      }
    }

    countsByCategory[item.category] += 1;
    const list = categoryMatchesMap.get(item.category);
    const matchEntry: SettingsSearchMatch = { item, score, matchedOption };
    if (list) {
      list.push(matchEntry);
    } else {
      categoryMatchesMap.set(item.category, [matchEntry]);
    }
  }

  const groupedByCategory: SettingsSearchCategoryGroup[] = [];
  for (const cat of SETTINGS_CATEGORIES) {
    const matches = categoryMatchesMap.get(cat);
    if (!matches || matches.length === 0) continue;
    matches.sort((a, b) => b.score - a.score);
    groupedByCategory.push({
      category: cat,
      matches,
      bestScore: matches[0].score,
    });
  }

  groupedByCategory.sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    return SETTINGS_CATEGORIES.indexOf(a.category) - SETTINGS_CATEGORIES.indexOf(b.category);
  });

  const orderedMatches = groupedByCategory.flatMap((g) => g.matches);

  return {
    orderedMatches,
    groupedByCategory,
    countsByCategory,
  };
}

/**
 * Splits display text into highlighted/non-highlighted segments without dangerouslySetInnerHTML.
 */
export function highlightTextSegments(
  text: string,
  query: string
): { text: string; highlight: boolean }[] {
  if (!text) return [];
  const trimmed = query.trim();
  if (!trimmed) return [{ text, highlight: false }];

  const rawTokens = Array.from(
    new Set(
      trimmed
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
    )
  ).sort((a, b) => b.length - a.length);

  if (rawTokens.length === 0) return [{ text, highlight: false }];

  const pattern = rawTokens.map(escapeRegExp).join("|");
  const regex = new RegExp(`(${pattern})`, "gi");
  const parts = text.split(regex);

  return parts
    .filter((part) => part.length > 0)
    .map((part) => {
      const lower = part.toLowerCase();
      const isMatch = rawTokens.some((tok) => tok.toLowerCase() === lower);
      return { text: part, highlight: isMatch };
    });
}
