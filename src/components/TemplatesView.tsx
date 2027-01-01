import React, { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { getScrollBehavior } from "@/lib/motion";
import { useTranslation } from "@/hooks/useTranslation";
import { EmptyState } from "@/components/shared/EmptyState";
import { useAppSettings } from "@/hooks/useAppSettings";
import {
  type NoteTemplateType,
  NOTE_TEMPLATE_METADATA,
  getNoteTemplateContent,
  getNoteTemplateMetadata,
  getTemplateIcon,
  replaceFirstH1InMarkdown,
} from "@/lib/templates";
import { formatDateForFileName } from "@/lib/dateTimeFormatter";
import type { Note } from "@/hooks/useNotes";
import { renderCustomIcon, getToolbarIcon } from "@/lib/iconPacks";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import { Check, Copy, Plus, Code, Eye, Monitor, Smartphone, Tablet, RotateCcw, X, ArrowLeft, ChevronRight } from "@/components/shared/AppIcon";
import { marked } from "marked";
import { parseFrontmatterAndTags } from "@/lib/frontmatter";
import { renderMarkdownToEditorHtml, EDITOR_CLASSES } from "@/components/Editor";
import NoteEditorPreview from "@/components/NoteEditorPreview";
import { CanvasEditorPreview } from "@/components/canvas/CanvasEditorPreview";
import { TemplateMiniPreview } from "@/components/shared/TemplateMiniPreview";

export {
  type TemplateItemDef,
  TEMPLATE_CATEGORIES,
  TEMPLATE_DEFINITIONS,
  type PendingTemplatePreview,
  setPendingTemplatePreview,
  getPendingTemplatePreview,
} from "@/lib/templateDefinitions";
import {
  type TemplateItemDef,
  TEMPLATE_CATEGORIES,
  TEMPLATE_DEFINITIONS,
  getPendingTemplatePreview,
  setPendingTemplatePreview,
} from "@/lib/templateDefinitions";

interface TemplatesViewProps {
  onCreateWithTemplate: (
    templateType: NoteTemplateType,
    format?: "markdown" | "html" | "plain" | "canvas",
    templateIcon?: string,
    templateColor?: string
  ) => void;
  notes?: Note[];
}

export default function TemplatesView({
  onCreateWithTemplate,
  notes,
}: TemplatesViewProps) {
  const { settings } = useAppSettings();
  const { t } = useTranslation();
  const isTh = settings.language === "th";
  const pack = settings?.iconPack || "lucide";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [previewItem, setPreviewItem] = useState<TemplateItemDef | null>(() => {
    const pending = getPendingTemplatePreview();
    if (pending?.type) {
      setPendingTemplatePreview(null);
      const found =
        TEMPLATE_DEFINITIONS.find((item) => item.type === pending.type && (!pending.formatExt || item.formatExt === pending.formatExt)) ||
        TEMPLATE_DEFINITIONS.find((item) => item.type === pending.type);
      if (found) return found;
    }
    return null;
  });
  const [previewTab, setPreviewTab] = useState<"rendered" | "code">("rendered");
  const [deviceMode, setDeviceMode] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [iframeKey, setIframeKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const catalogScrollTopRef = useRef<number>(0);
  const previewScrollTopRef = useRef<number>(0);
  const pendingCatalogRestoreRef = useRef<number | null>(null);
  const previewItemRef = useRef<TemplateItemDef | null>(previewItem);
  previewItemRef.current = previewItem;
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [containerHeight, setContainerHeight] = useState<number>(0);

  // Restore saved catalog scroll position immediately after exiting preview (before paint)
  useLayoutEffect(() => {
    if (previewItem || pendingCatalogRestoreRef.current === null) return;
    const targetTop = pendingCatalogRestoreRef.current;
    pendingCatalogRestoreRef.current = null;
    const el = mainScrollRef.current;
    if (!el) return;
    el.scrollTop = targetTop;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: targetTop, behavior: "instant" as ScrollBehavior });
    }
    const rafId = requestAnimationFrame(() => {
      if (mainScrollRef.current && !previewItemRef.current && mainScrollRef.current.scrollTop !== targetTop) {
        mainScrollRef.current.scrollTop = targetTop;
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [previewItem]);

  // Preserve scroll position when the Templates tab is hidden via display:none and shown again
  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let wasHidden = el.clientHeight <= 0;
    const observer = new ResizeObserver(() => {
      const isHidden = el.clientHeight <= 0;
      if (wasHidden && !isHidden) {
        const savedTop = previewItemRef.current
          ? previewScrollTopRef.current
          : catalogScrollTopRef.current;
        if (savedTop > 0 && el.scrollTop === 0) {
          el.scrollTop = savedTop;
        }
      }
      wasHidden = isHidden;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleMainScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // Ignore transient scroll events while restoring catalog scroll or while hidden (display: none)
    if (pendingCatalogRestoreRef.current !== null) return;
    if (el.clientHeight <= 0 && el.scrollTop === 0) return;
    if (previewItemRef.current) {
      previewScrollTopRef.current = el.scrollTop;
    } else {
      catalogScrollTopRef.current = el.scrollTop;
    }
  }, []);

  const handleExitPreview = useCallback(() => {
    pendingCatalogRestoreRef.current = catalogScrollTopRef.current;
    previewScrollTopRef.current = 0;
    setPreviewItem(null);
  }, []);

  // Monitor preview viewport container size for responsive iframe scaling
  useEffect(() => {
    if (!previewContainerRef.current) return;
    const el = previewContainerRef.current;
    const updateSize = () => {
      if (el) {
        setContainerWidth(el.clientWidth);
        setContainerHeight(el.clientHeight);
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [previewItem, previewTab, deviceMode]);

  const deviceViewport = useMemo(() => {
    const pad = 16;
    const availW = Math.max((containerWidth || 720) - pad, 280);
    const availH = Math.max((containerHeight || 450) - pad, 200);

    if (deviceMode === "mobile") {
      const targetW = 375;
      const scale = availW < targetW ? availW / targetW : 1;
      return {
        targetW,
        scale,
        wrapperW: `${targetW * scale}px`,
        wrapperH: `${availH}px`,
        iframeH: `${availH / scale}px`,
        isScaled: scale < 1,
      };
    }

    if (deviceMode === "tablet") {
      const targetW = 768;
      const scale = availW < targetW ? availW / targetW : 1;
      return {
        targetW,
        scale,
        wrapperW: `${targetW * scale}px`,
        wrapperH: `${availH}px`,
        iframeH: `${availH / scale}px`,
        isScaled: scale < 1,
      };
    }

    // desktop: 100%
    return {
      targetW: 0,
      scale: 1,
      wrapperW: "100%",
      wrapperH: "100%",
      iframeH: "100%",
      isScaled: false,
    };
  }, [deviceMode, containerWidth, containerHeight]);

  const renderIcon = (key: string, cls = "h-4 w-4") => {
    const IconComp = getToolbarIcon(key, pack);
    return <IconComp className={cls} />;
  };

  // Keyboard shortcut Ctrl+K / Ctrl+F for templates search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key.toLowerCase();

      if (isCmdOrCtrl && (key === "k" || key === "f" || key === "า" || key === "ด")) {
        const active = document.activeElement;
        const isEditing =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active?.getAttribute("contenteditable") === "true";

        if (!isEditing) {
          e.preventDefault();
          e.stopPropagation();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Listen to template preview selection from sidebar or other components
  useEffect(() => {
    const applyPending = () => {
      const pending = getPendingTemplatePreview();
      if (pending?.type) {
        setPendingTemplatePreview(null);
        const found =
          TEMPLATE_DEFINITIONS.find((item) => item.type === pending.type && (!pending.formatExt || item.formatExt === pending.formatExt)) ||
          TEMPLATE_DEFINITIONS.find((item) => item.type === pending.type);
        if (found) {
          setPreviewItem(found);
          setSelectedCategory("all");
          setSearchQuery("");
        }
      }
    };

    applyPending();

    const handleOpenPreview = (e: Event) => {
      const custom = e as CustomEvent<{ type?: string; format?: string; formatExt?: string }>;
      const { type, formatExt } = custom.detail || {};
      if (!type) return;
      const found =
        TEMPLATE_DEFINITIONS.find((item) => item.type === type && (!formatExt || item.formatExt === formatExt)) ||
        TEMPLATE_DEFINITIONS.find((item) => item.type === type);
      if (found) {
        if (!previewItemRef.current && mainScrollRef.current) {
          catalogScrollTopRef.current = mainScrollRef.current.scrollTop;
        }
        previewItemRef.current = found;
        previewScrollTopRef.current = 0;
        setPreviewItem(found);
        setSelectedCategory("all");
        setSearchQuery("");
      }
    };
    window.addEventListener("luno:open-template-preview", handleOpenPreview);
    return () => {
      window.removeEventListener("luno:open-template-preview", handleOpenPreview);
    };
  }, []);

  const categories = useMemo(
    () => [
      { id: "all", label: t("favorites.all") },
      { id: "md", label: "Markdown" },
      { id: "html", label: "HTML" },
      { id: "txt", label: t("favorites.text") },
      { id: "canvas", label: t("canvas.label") },
      { id: "study", label: t("templates.studyResearch") },
      { id: "dev", label: t("templates.devTech") },
      { id: "work", label: t("templates.workBusiness") },
      { id: "daily", label: t("templates.dailyWellness") },
      { id: "web", label: t("templates.webUi") },
    ],
    [t]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: TEMPLATE_DEFINITIONS.length,
      md: 0,
      html: 0,
      txt: 0,
      canvas: 0,
      study: 0,
      dev: 0,
      work: 0,
      daily: 0,
      web: 0,
    };

    TEMPLATE_DEFINITIONS.forEach((item) => {
      if (item.formatExt === "md") counts.md++;
      if (item.formatExt === "html") counts.html++;
      if (item.formatExt === "txt") counts.txt++;
      if (item.formatExt === "canvas") counts.canvas++;
      if (item.category === "study") counts.study++;
      if (item.category === "dev") counts.dev++;
      if (item.category === "work") counts.work++;
      if (item.category === "daily") counts.daily++;
      if (item.category === "web") counts.web++;
    });

    return counts;
  }, []);

  const filterItem = (item: TemplateItemDef) => {
    if (selectedCategory === "md" && item.formatExt !== "md") return false;
    if (selectedCategory === "html" && item.formatExt !== "html") return false;
    if (selectedCategory === "txt" && item.formatExt !== "txt") return false;
    if (selectedCategory === "canvas" && item.formatExt !== "canvas") return false;
    if (selectedCategory === "study" && item.category !== "study") return false;
    if (selectedCategory === "dev" && item.category !== "dev") return false;
    if (selectedCategory === "work" && item.category !== "work") return false;
    if (selectedCategory === "daily" && item.category !== "daily") return false;
    if (selectedCategory === "web" && item.category !== "web") return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = item.titleEn.toLowerCase().includes(q) || item.titleTh.toLowerCase().includes(q);
      const matchDesc = item.descEn.toLowerCase().includes(q) || item.descTh.toLowerCase().includes(q);
      const matchExt = item.formatExt.toLowerCase().includes(q);
      return matchTitle || matchDesc || matchExt;
    }
    return true;
  };

  const mdGroup = useMemo(() => TEMPLATE_DEFINITIONS.filter((item) => item.formatExt === "md" && filterItem(item)), [selectedCategory, searchQuery]);
  const htmlGroup = useMemo(() => TEMPLATE_DEFINITIONS.filter((item) => item.formatExt === "html" && filterItem(item)), [selectedCategory, searchQuery]);
  const txtGroup = useMemo(() => TEMPLATE_DEFINITIONS.filter((item) => item.formatExt === "txt" && filterItem(item)), [selectedCategory, searchQuery]);
  const canvasGroup = useMemo(() => TEMPLATE_DEFINITIONS.filter((item) => item.formatExt === "canvas" && filterItem(item)), [selectedCategory, searchQuery]);

  const allFiltered = useMemo(() => TEMPLATE_DEFINITIONS.filter(filterItem), [selectedCategory, searchQuery]);

  const previewContent = useMemo(() => {
    if (!previewItem) return "";
    return getNoteTemplateContent(
      previewItem.type,
      settings.language,
      previewItem.format,
      settings.dateFormat,
      settings.timeFormat,
      settings.iconPack
    );
  }, [previewItem, settings]);

  /**
   * Title that will be displayed in the editor when this template is created and opened.
   * Matches handleCreateFromHomeTemplate and getBaseTitle 100%.
   */
  const appliedTitle = useMemo(() => {
    if (!previewItem || previewItem.format !== "markdown") return "";
    const meta = getNoteTemplateMetadata(previewItem.type);
    const dateStr = formatDateForFileName(new Date(), settings.dateFormat);
    const prefix = meta?.filePrefix || (previewItem.type === "daily" ? "Daily" : "Note");
    const defaultExt = previewItem.formatExt || "md";
    const desiredFileName = `${prefix}-${dateStr}.${defaultExt}`;

    const currentNotes = notes || [];
    if (currentNotes.length > 0) {
      const existingNames = new Set(
        currentNotes
          .filter((n) => !n.folderPath && n.fileName)
          .map((n) => n.fileName!.toLowerCase())
      );
      if (!existingNames.has(desiredFileName.toLowerCase())) {
        return `${prefix}-${dateStr}`;
      }
      let index = 1;
      while (true) {
        const candidate = `${prefix}-${dateStr}-${index}.${defaultExt}`;
        if (!existingNames.has(candidate.toLowerCase())) {
          return `${prefix}-${dateStr}-${index}`;
        }
        index += 1;
      }
    }

    return `${prefix}-${dateStr}`;
  }, [previewItem, settings.dateFormat, notes]);

  /**
   * Preview markdown content with the H1 heading replaced by the exact appliedTitle,
   * guaranteeing 100% WYSIWYG consistency with the editor when applied.
   */
  const displayPreviewContent = useMemo(() => {
    if (!previewItem || previewItem.format !== "markdown" || !appliedTitle || !previewContent) {
      return previewContent;
    }
    return replaceFirstH1InMarkdown(previewContent, appliedTitle);
  }, [previewItem, appliedTitle, previewContent]);

  const renderedMarkdownHtml = useMemo(() => {
    if (!previewItem || previewItem.format !== "markdown" || !displayPreviewContent) return "";
    return renderMarkdownToEditorHtml(displayPreviewContent, {
      isReadingMode: false,
      theme: settings.theme,
      tagColorStyle: settings.tagColorStyle,
    });
  }, [previewItem, displayPreviewContent, settings.theme, settings.tagColorStyle]);

  const safeHtmlPreviewContent = useMemo(() => {
    if (!previewItem || previewItem.format !== "html" || !previewContent) return "";
    const interceptorScript = `
<script>
  (function() {
    document.addEventListener('click', function(e) {
      var link = e.target.closest('a');
      if (!link) return;
      var href = link.getAttribute('href');
      if (!href) return;
      if (href === '#' || href === 'javascript:void(0)' || href === 'javascript:;') {
        e.preventDefault();
        return;
      }
      if (href.indexOf('#') === 0) {
        e.preventDefault();
        var targetId = href.substring(1);
        if (targetId) {
          var targetEl = document.getElementById(targetId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth' });
          }
        }
        return;
      }
      if (href.indexOf('http://') === 0 || href.indexOf('https://') === 0 || href.indexOf('mailto:') === 0) {
        e.preventDefault();
        if (href.indexOf('mailto:') === 0) {
          window.open(href, '_blank');
        } else {
          window.open(href, '_blank', 'noopener,noreferrer');
        }
      }
    }, true);
  })();
</script>
`;
    if (previewContent.includes("</body>")) {
      return previewContent.replace("</body>", `${interceptorScript}</body>`);
    }
    return previewContent + interceptorScript;
  }, [previewItem, previewContent]);

  const handleCopyPreview = () => {
    const textToCopy = previewItem?.format === "markdown" ? displayPreviewContent : previewContent;
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopied(true);
      toast({
        title: t("templates.copiedToClipboard"),
        description: t("templates.templateContentCopiedToClipboard"),
      });
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Escape key to exit in-tab preview
  useEffect(() => {
    if (!previewItem || settings.appLayout === "compact") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleExitPreview();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewItem, settings.appLayout, handleExitPreview]);

  const relatedTemplates = useMemo(() => {
    if (!previewItem) return [];

    // Filter STRICTLY to templates that are genuinely related:
    // - Based on functional category (e.g. "work", "dev", "study", "daily", "web") — NOT file extension (.md, .html, .txt)
    // - OR same template type in an alternative format (e.g. Markdown Todo vs Text Todo)
    // - OR shared functional non-extension tags
    const filtered = TEMPLATE_DEFINITIONS.filter((item) => {
      // Exclude the currently opened template
      if (item.type === previewItem.type && item.formatExt === previewItem.formatExt) {
        return false;
      }

      // 1. Same template type in another format (e.g. Markdown Todo vs Plain Text Todo)
      if (item.type === previewItem.type) return true;

      // 2. Same functional category tag (Work, Dev, Study, Daily, Web)
      if (item.category === previewItem.category) return true;

      // 3. Shared functional tags (excluding file extensions)
      if (item.tags && previewItem.tags) {
        const shared = item.tags.filter(
          (t) => previewItem.tags?.includes(t) && t !== item.formatExt && t !== previewItem.formatExt
        );
        if (shared.length > 0) return true;
      }

      return false;
    });

    // Sort: Same template type first (alternative format), then same category
    return filtered
      .sort((a, b) => {
        const aSameType = a.type === previewItem.type ? 20 : 0;
        const bSameType = b.type === previewItem.type ? 20 : 0;
        const aSameCategory = a.category === previewItem.category ? 10 : 0;
        const bSameCategory = b.category === previewItem.category ? 10 : 0;
        return (bSameType + bSameCategory) - (aSameType + aSameCategory);
      })
      .slice(0, 12); // Maximum 12 items (not forced to reach 12)
  }, [previewItem]);

  const handleSelectTemplate = (tmpl: TemplateItemDef) => {
    // Save catalog scroll position only when entering preview from the catalog view
    const wasInCatalog = !previewItemRef.current;
    if (wasInCatalog && mainScrollRef.current) {
      catalogScrollTopRef.current = mainScrollRef.current.scrollTop;
    }
    previewItemRef.current = tmpl;
    previewScrollTopRef.current = 0;
    setPreviewItem(tmpl);
    setPreviewTab("rendered");
    setDeviceMode("desktop");
    const behavior: ScrollBehavior = wasInCatalog ? "instant" : getScrollBehavior();
    if (typeof mainScrollRef.current?.scrollTo === "function") {
      mainScrollRef.current.scrollTo({ top: 0, behavior });
    } else if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  };

  const getCategoryShortLabel = (category: TemplateItemDef["category"]) => {
    switch (category) {
      case "work":
        return t("templates.catWork");
      case "daily":
        return t("templates.catDaily");
      case "study":
        return t("templates.catStudy");
      case "dev":
        return t("templates.catDev");
      case "web":
        return t("templates.catWeb");
      default:
        return t("templates.catGeneral");
    }
  };

  const renderTemplateCard = (
    tmpl: TemplateItemDef,
    showFormatBadge = false,
    extraClassName = ""
  ) => {
    const meta = NOTE_TEMPLATE_METADATA[tmpl.type];
    const iconStr = getTemplateIcon(tmpl.type, pack) || meta?.icon || tmpl.icon;
    const colorStr = meta?.iconColor || tmpl.color;
    const title = isTh ? tmpl.titleTh : tmpl.titleEn;
    const desc = isTh ? tmpl.descTh : tmpl.descEn;
    const isCurrentPreview =
      previewItem?.type === tmpl.type && previewItem?.formatExt === tmpl.formatExt;

    return (
      <motion.div
        key={`${tmpl.type}-${tmpl.formatExt}`}
        role="button"
        whileTap={{ scale: 0.985 }}
        onClick={() => handleSelectTemplate(tmpl)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleSelectTemplate(tmpl);
          }
        }}
        data-template-card="true"
        data-active={isCurrentPreview ? "true" : undefined}
        className={`flex flex-col text-left rounded-xl bg-card border overflow-hidden transition-all group cursor-pointer focus-visible:border-primary focus:outline-none relative ${
          isCurrentPreview
            ? "border-primary bg-primary/10"
            : "border-border/60 hover:border-foreground/30 hover:bg-foreground/[0.02]"
        } ${extraClassName}`}
      >
        {/* Compact Top Miniature Preview Stage (Theme-harmonized via CSS tokens) */}
        <div
          data-template-preview-stage="true"
          className="relative h-[74px] w-full border-b overflow-hidden shrink-0"
        >
          <TemplateMiniPreview
            type={tmpl.type}
            format={tmpl.format}
            color={colorStr}
            variant="gallery"
          />
        </div>

        {/* Compact Bare-Icon Metadata Body */}
        <div className="px-2.5 py-2.5 flex flex-col flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {renderCustomIcon(
                iconStr,
                "h-3.5 w-3.5 shrink-0 transition-transform group-hover:scale-105",
                { color: colorStr }
              )}
              <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                {title}
              </span>
            </div>

            {showFormatBadge ? (
              <span
                data-template-format-badge="true"
                className="text-[9px] font-bold px-1.5 py-0.5 rounded border border-border/50 bg-sidebar-accent/60 text-muted-foreground uppercase group-hover:border-primary/40 group-hover:text-primary transition-colors shrink-0"
              >
                .{tmpl.formatExt}
              </span>
            ) : (
              <span className="text-[10px] text-muted-foreground/80 truncate shrink-0">
                {getCategoryShortLabel(tmpl.category)}
              </span>
            )}
          </div>

          <span className="text-[10.5px] text-muted-foreground leading-snug mt-1 line-clamp-2">
            {desc}
          </span>
        </div>
      </motion.div>
    );
  };

  return (
      <div
        ref={mainScrollRef}
        onScroll={handleMainScroll}
        data-templates-view="true"
        className="@container flex-1 h-full min-h-0 overflow-y-auto bg-background text-foreground select-none flex flex-col"
      >
        {previewItem ? (
          // ==================== IN-TAB TEMPLATE PREVIEW VIEW ====================
          <div className="flex-1 flex flex-col min-h-0 w-full luno-section-enter">
            {/* Top Breadcrumb Toolbar */}
            <div data-templates-header="true" className="sticky top-0 z-20 flex items-center justify-between bg-background px-3.5 h-9 text-[12.5px] leading-tight text-muted-foreground select-none min-w-0 w-full gap-2 border-b border-border/40 shrink-0">
              {/* Left: ArrowLeft (replaces home icon) + Templates > Template Name */}
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden py-1">
                {settings.appLayout === "compact" ? (
                  <span className="font-normal truncate text-muted-foreground/90 px-1 py-0.5 select-none">
                    {t("sidebar.templatesLabel")}
                  </span>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("templates.backToAllTemplates")}
                        onClick={handleExitPreview}
                        className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 text-muted-foreground/90"
                      >
                        {(() => {
                          const ArrowLeftIcon = getToolbarIcon("arrowLeft", pack);
                          return <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" />;
                        })()}
                        <span className="font-normal truncate">{t("sidebar.templatesLabel")}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={4}>
                      {t("templates.backToAllTemplates")}
                    </TooltipContent>
                  </Tooltip>
                )}
                {(() => {
                  const ChevRightIcon = getToolbarIcon("chevronRight", pack);
                  return <ChevRightIcon className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />;
                })()}
                <span className="flex items-center gap-1.5 min-w-[40px] px-0.5 leading-none shrink truncate font-semibold text-foreground">
                  {renderCustomIcon(
                    getTemplateIcon(previewItem.type, pack) || NOTE_TEMPLATE_METADATA[previewItem.type]?.icon || previewItem.icon,
                    "h-3.5 w-3.5 shrink-0",
                    { color: NOTE_TEMPLATE_METADATA[previewItem.type]?.iconColor || previewItem.color }
                  )}
                  <span className="truncate">{isTh ? previewItem.titleTh : previewItem.titleEn}</span>
                </span>
              </div>

              {/* Right: Action and view buttons (100% matched with Editor controls) */}
              <div className="flex items-center gap-1.5 @sm:gap-2 shrink-0 text-[11.5px] pl-1">
                {/* View Mode Toggle: Live / Formatted vs Source Code (Matching Editor Breadcrumb) */}
                <div className="flex items-center rounded-lg bg-muted/70 p-0.5 text-[11px] font-medium border border-border/50 select-none">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setPreviewTab("rendered")}
                        className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition-all cursor-pointer ${
                          previewTab === "rendered"
                            ? "bg-background text-foreground shadow-sm font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {(() => {
                          const EyeIcon = getToolbarIcon("eye", pack);
                          return <EyeIcon className="h-3 w-3" />;
                        })()}
                        <span className="hidden @sm:inline">
                          {previewItem.format === "html"
                            ? t("templates.liveWebsite")
                            : previewItem.format === "canvas"
                            ? t("canvas.boardPreview")
                            : previewItem.format === "markdown"
                            ? t("templates.formattedDoc")
                            : t("favorites.text")}
                        </span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={4}>
                      {previewItem.format === "html"
                        ? t("templates.liveWebsite")
                        : previewItem.format === "canvas"
                        ? t("canvas.boardPreview")
                        : previewItem.format === "markdown"
                        ? t("templates.formattedDoc")
                        : t("favorites.text")}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setPreviewTab("code")}
                        className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition-all cursor-pointer ${
                          previewTab === "code"
                            ? "bg-background text-foreground shadow-sm font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {(() => {
                          const CodeIcon = getToolbarIcon("code", pack);
                          return <CodeIcon className="h-3 w-3" />;
                        })()}
                        <span className="hidden @sm:inline">{t("templates.sourceCode")}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={4}>
                      {t("templates.viewSourceCode")}
                    </TooltipContent>
                  </Tooltip>
                </div>

                {/* HTML device switcher if HTML & rendered (placed after view mode toggle, exactly like HTML Editor) */}
                {previewItem.format === "html" && previewTab === "rendered" && (
                  <div className="flex items-center rounded-lg bg-muted/70 p-0.5 text-[11px] font-medium border border-border/50 select-none">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setDeviceMode("desktop")}
                          className={`p-1 rounded-md transition-all cursor-pointer ${
                            deviceMode === "desktop"
                              ? "bg-background text-foreground shadow-sm font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label={t("templates.desktop100")}
                        >
                          {(() => {
                            const MonitorIcon = getToolbarIcon("monitor", pack);
                            return <MonitorIcon className="h-3.5 w-3.5" />;
                          })()}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={4}>
                        {t("templates.desktop100")}
                      </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setDeviceMode("tablet")}
                          className={`p-1 rounded-md transition-all cursor-pointer ${
                            deviceMode === "tablet"
                              ? "bg-background text-foreground shadow-sm font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label={t("templates.tablet768px")}
                        >
                          {(() => {
                            const TabletIcon = getToolbarIcon("tablet", pack);
                            return <TabletIcon className="h-3.5 w-3.5" />;
                          })()}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={4}>
                        {t("templates.tablet768px")}
                      </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setDeviceMode("mobile")}
                          className={`p-1 rounded-md transition-all cursor-pointer ${
                            deviceMode === "mobile"
                              ? "bg-background text-foreground shadow-sm font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label={t("templates.mobile375px")}
                        >
                          {(() => {
                            const SmartphoneIcon = getToolbarIcon("smartphone", pack);
                            return <SmartphoneIcon className="h-3.5 w-3.5" />;
                          })()}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={4}>
                        {t("templates.mobile375px")}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                )}

                {/* Copy button - matching Editor Breadcrumb action button style */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handleCopyPreview}
                      className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus:outline-none"
                    >
                      {copied ? (
                        (() => {
                          const CheckIcon = getToolbarIcon("check", pack);
                          return <CheckIcon className="h-3.5 w-3.5 text-primary" />;
                        })()
                      ) : (
                        (() => {
                          const CopyIcon = getToolbarIcon("copy", pack);
                          return <CopyIcon className="h-3.5 w-3.5" />;
                        })()
                      )}
                      <span className="sr-only">
                        {copied ? (t("common.copied")) : (t("lunoAi.copyCode"))}
                      </span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {copied ? (t("common.copied")) : (t("lunoAi.copyCode"))}
                  </TooltipContent>
                </Tooltip>

                {/* Use this template primary button - styled like the image button (comfortable height h-7, slightly more rounded) */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      onClick={() => {
                        const iconVal = getTemplateIcon(previewItem.type, pack) || NOTE_TEMPLATE_METADATA[previewItem.type]?.icon || previewItem.icon;
                        const colorVal = NOTE_TEMPLATE_METADATA[previewItem.type]?.iconColor || previewItem.color;
                        onCreateWithTemplate(previewItem.type, previewItem.format, iconVal, colorVal);
                      }}
                      className="h-8 px-3 rounded-lg text-xs font-medium gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm cursor-pointer shrink-0"
                    >
                      {(() => {
                        const PlusIcon = getToolbarIcon("plus", pack);
                        return <PlusIcon className="h-3.5 w-3.5" />;
                      })()}
                      <span>{t("home.useTemplate")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={4}>
                    {t("home.useTemplate")}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Scrollable Content Container */}
            <div className="max-w-5xl w-full mx-auto px-6 py-5 flex-1 flex flex-col gap-4">
              {/* Template Info Section: Title, Format badge, Category badge & Description */}
              <div className="space-y-1.5 shrink-0 pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg @sm:text-xl font-bold text-foreground truncate">
                    {isTh ? previewItem.titleTh : previewItem.titleEn}
                  </h1>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border border-border/40 bg-sidebar-accent/60 text-muted-foreground uppercase shrink-0">
                    .{previewItem.formatExt}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md border border-border/40 bg-muted/50 text-muted-foreground capitalize shrink-0">
                    {previewItem.category}
                  </span>
                </div>
                <p className="text-xs @sm:text-[13px] text-muted-foreground leading-relaxed">
                  {isTh ? previewItem.descTh : previewItem.descEn}
                </p>
              </div>

            {/* Main Preview Container */}
            <div data-templates-preview="true" className="h-[480px] @lg:h-[560px] rounded-xl border border-border/60 bg-background overflow-hidden flex flex-col relative shadow-sm shrink-0">
              {previewTab === "rendered" ? (
                previewItem.format === "html" ? (
                  // Live HTML Webpage Preview with Simulated Browser Bar & Device Viewport
                  <div className="w-full h-full flex flex-col bg-muted/35 overflow-hidden">
                    {/* Simulated Browser Bar */}
                    <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50 border-b border-border/60 text-xs shrink-0 select-none">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80 inline-block" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80 inline-block" />
                      </div>

                      <div className="flex items-center gap-2 bg-background/80 border border-border/60 rounded-lg px-3 py-0.5 text-[11px] text-muted-foreground max-w-sm w-full mx-4 justify-center shadow-sm">
                        <span>https://preview.luno.local/{previewItem.type}.html</span>
                      </div>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={t("webViewer.reload")}
                            onClick={() => setIframeKey((prev) => prev + 1)}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span className="sr-only">{t("webViewer.reload")}</span>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={4}>
                          {t("webViewer.reload")}
                        </TooltipContent>
                      </Tooltip>
                    </div>

                    {/* Responsive Device Container with High-Fidelity Exact Viewport Simulation */}
                    <div
                      ref={previewContainerRef}
                      className="flex-1 min-h-0 w-full flex items-center justify-center p-2 overflow-hidden bg-muted/10"
                    >
                      {deviceMode === "desktop" ? (
                        <div className="w-full h-full transition-all duration-300 shadow-md rounded-lg overflow-hidden border border-border/50 bg-white">
                          <iframe
                            key={iframeKey}
                            title="Live HTML Preview"
                            srcDoc={safeHtmlPreviewContent}
                            sandbox="allow-scripts allow-popups"
                            className="w-full h-full border-0 bg-white block"
                          />
                        </div>
                      ) : (
                        <div
                          className="transition-all duration-300 shadow-md rounded-lg overflow-hidden border border-border/50 bg-white relative flex-shrink-0"
                          style={{
                            width: deviceViewport.wrapperW,
                            height: deviceViewport.wrapperH,
                          }}
                        >
                          <div
                            style={{
                              width: `${deviceViewport.targetW}px`,
                              height: deviceViewport.iframeH,
                              transform: deviceViewport.isScaled ? `scale(${deviceViewport.scale})` : undefined,
                              transformOrigin: "top left",
                            }}
                          >
                            <iframe
                              key={iframeKey}
                              title="Live HTML Preview"
                              srcDoc={safeHtmlPreviewContent}
                              sandbox="allow-scripts allow-popups"
                              style={{
                                width: `${deviceViewport.targetW}px`,
                                height: deviceViewport.iframeH,
                              }}
                              className="border-0 bg-white block"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : previewItem.format === "canvas" ? (
                  // 100% Editor-Matching Realistic Preview using live Canvas Editor Layers
                  <CanvasEditorPreview
                    content={previewContent}
                    notes={notes}
                    className="h-full"
                  />
                ) : (
                  // 100% Editor-Matching Realistic Preview using live TipTap Editor Renderer for Markdown and Plain Text (.txt)
                  <NoteEditorPreview
                    content={previewItem.format === "markdown" ? displayPreviewContent : previewContent}
                    title={previewItem.format === "markdown" ? appliedTitle : undefined}
                    tags={previewItem.tags}
                    format={previewItem.format}
                    className="h-full select-text"
                  />
                )
              ) : (
                // Raw Source Code
                <div className="flex-1 h-full overflow-auto p-4 font-mono text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed bg-muted/40 selection:bg-primary/20 select-text">
                  {displayPreviewContent}
                </div>
              )}
            </div>

            {/* Related Templates Grid (No horizontal scroll, clean heading without icon, genuinely related, max 12 items) */}
            {relatedTemplates.length > 0 && (
              <div className="space-y-3 pt-2 pb-8 shrink-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t("templates.relatedTemplates")}
                  </h2>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    {relatedTemplates.length} {t("templates.templates")}
                  </span>
                </div>

                {/* Grid matching main catalog layout, max 12 items */}
                <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                  {relatedTemplates.map((item) => renderTemplateCard(item, true))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
          // ==================== CATALOG VIEW (ALL TEMPLATES) ====================
          <div className="max-w-5xl w-full mx-auto px-6 py-5 flex-1 flex flex-col gap-5 luno-section-enter">
            {/* 1. Header Section (Matching HomeView Style) */}
            <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3 shrink-0 pb-1">
              <div className="space-y-0.5">
                <h1 className="text-xl @md:text-2xl font-bold tracking-tight text-foreground">
                  {t("templates.allTemplates")}
                </h1>
                <p className="text-xs text-muted-foreground">
                  {t("templates.choosePreBuiltTemplatesTo")}
                </p>
              </div>

              {/* Functional Search Input Box */}
              <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3.5 border border-sidebar-border/40 hover:border-primary/60 focus-within:border-primary w-full @md:w-64 transition-all shadow-none group">
                {renderIcon("search", "h-4 w-4 shrink-0 text-muted-foreground")}
                <input
                  ref={searchInputRef}
                  data-templates-search="true"
                  type="text"
                  placeholder={t("templates.searchTemplates")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearchQuery("");
                      searchInputRef.current?.blur();
                    }
                  }}
                  className="w-full bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground outline-none"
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
                    {renderIcon("x", "h-3 w-3")}
                  </button>
                )}
              </div>
            </div>

            {/* 2. Filter Pills (Shaded / Outlined Tint Style) */}
            <div
              className="flex items-center gap-1.5 pill-scrollbar w-full min-w-0 shrink-0 pb-1"
              onWheel={(e) => {
                if (e.deltaY !== 0 && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
            >
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                const count = categoryCounts[cat.id] ?? 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 cursor-pointer border ${
                      isSelected
                        ? "border-primary bg-primary/10 text-primary font-semibold shadow-sm"
                        : "border-border bg-card/60 text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-muted/40"
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            {/* 3. Main Templates Showcase */}
            <div key={selectedCategory} className={allFiltered.length === 0 ? "flex-1 flex flex-col items-center justify-center min-h-[240px] luno-section-enter" : "space-y-5 luno-section-enter"}>
              {allFiltered.length === 0 ? (
                <EmptyState
                  className="min-h-full"
                  icon={renderIcon("search", "h-7 w-7")}
                  title={t("templates.noTemplatesFound")}
                  description={
                    t("templates.tryChangingYourSearchKeywords")
                  }
                />
              ) : selectedCategory === "all" && !searchQuery ? (
                // Grouped Sections (Markdown, HTML, Text)
                <>
                  {/* Markdown (.md) Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-foreground">
                        <span>{t("templates.markdownDocumentsMd")}</span>
                      </h2>
                      <span className="text-[11px] text-muted-foreground font-medium">
                        {mdGroup.length} {t("templates.templates")}
                      </span>
                    </div>
                    <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                      {mdGroup.map((item) => renderTemplateCard(item, false))}
                    </div>
                  </div>

                  {/* HTML (.html) Section */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-foreground">
                        <span>{t("templates.webPageTemplatesHtml")}</span>
                      </h2>
                      <span className="text-[11px] text-muted-foreground font-medium">
                        {htmlGroup.length} {t("templates.templates")}
                      </span>
                    </div>
                    <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                      {htmlGroup.map((item) => renderTemplateCard(item, false))}
                    </div>
                  </div>

                  {/* Plain Text (.txt) Section */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-foreground">
                        <span>{t("templates.plainTextDocumentsTxt")}</span>
                      </h2>
                      <span className="text-[11px] text-muted-foreground font-medium">
                        {txtGroup.length} {t("templates.templates")}
                      </span>
                    </div>
                    <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                      {txtGroup.map((item) => renderTemplateCard(item, false))}
                    </div>
                  </div>

                  {/* Canvas (.canvas) Section */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-foreground">
                        <span>{t("canvas.templatesSection")}</span>
                      </h2>
                      <span className="text-[11px] text-muted-foreground font-medium">
                        {canvasGroup.length} {t("templates.templates")}
                      </span>
                    </div>
                    <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                      {canvasGroup.map((item) => renderTemplateCard(item, false))}
                    </div>
                  </div>
                </>
              ) : (
                // Filtered unified grid
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-foreground">
                      <span>
                        {searchQuery
                          ? t("templates.searchResults", { v0: allFiltered.length })
                          : t("templates.selectedTemplates", { v0: allFiltered.length })}
                      </span>
                    </h2>
                  </div>
                  <div data-templates-grid="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-4 @lg:grid-cols-5 gap-2.5">
                    {allFiltered.map((item) =>
                      renderTemplateCard(
                        item,
                        Boolean(searchQuery.trim()) ||
                          !["md", "html", "txt", "canvas"].includes(selectedCategory)
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
  );
}
