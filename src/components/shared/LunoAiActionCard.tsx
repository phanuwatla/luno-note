import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  Folder,
  FolderPlus,
  Globe,
  History,
  Loader2,
  PencilLine,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
  SlidersHorizontal,
  Tag,
  Trash2,
  XCircle,
} from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NoteIcon } from "@/components/shared/NoteIcon";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { formatDisplayFileName, getFileFormatLabel } from "@/lib/fileIconUtils";
import { parseFrontmatterAndTags } from "@/lib/frontmatter";
import type { LunoAiActionKind, ValidatedAiAction } from "@/lib/lunoAiActions";
import { renderLunoAiMarkdown } from "@/lib/lunoAiMarkdown";

export interface LunoAiActionCardProps {
  action: ValidatedAiAction;
  isSidebar?: boolean;
  onConfirm?: (action: ValidatedAiAction) => Promise<void> | void;
  onCancel?: (action: ValidatedAiAction) => void;
  onUndo?: (action: ValidatedAiAction) => Promise<void> | void;
}

const DOCUMENT_ARTIFACT_KINDS = new Set<LunoAiActionKind>([
  "create_note",
  "create_daily_note",
  "create_note_from_template",
  "create_canvas_board",
  "append_to_note",
  "propose_note_edit",
  "patch_note_section",
  "toggle_note_task_item",
  "add_wikilinks_to_note",
  "export_note",
]);

const FULL_MARKDOWN_PAYLOAD_KINDS = new Set<LunoAiActionKind>([
  "create_note",
  "create_daily_note",
  "create_note_from_template",
  "append_to_note",
  "patch_note_section",
  "add_wikilinks_to_note",
]);

const CREATION_KINDS = new Set<LunoAiActionKind>([
  "create_note",
  "create_daily_note",
  "create_note_from_template",
  "create_canvas_board",
]);

function getRawTargetFileName(action: ValidatedAiAction): string {
  const fromPayload =
    typeof action.payload.fileName === "string" ? action.payload.fileName.trim() : "";
  if (fromPayload) return fromPayload;
  const fromVars =
    typeof action.summaryVars?.name === "string" ? action.summaryVars.name.trim() : "";
  return fromVars;
}

function getTargetFolderPath(action: ValidatedAiAction): string {
  const fromPayload =
    typeof action.payload.folderPath === "string" ? action.payload.folderPath.trim() : "";
  if (fromPayload) return fromPayload;
  const fromVars =
    typeof action.summaryVars?.folder === "string" ? action.summaryVars.folder.trim() : "";
  return fromVars;
}

function getPreviewSourceText(action: ValidatedAiAction): string {
  if (action.kind === "create_canvas_board") {
    return (action.previewText || "").trim();
  }
  if (FULL_MARKDOWN_PAYLOAD_KINDS.has(action.kind)) {
    const fullContent =
      typeof action.payload.content === "string" ? action.payload.content.trim() : "";
    if (fullContent) return fullContent;
  }
  return (action.previewText || "").trim();
}

function getConfirmLabelKey(kind: LunoAiActionKind): string {
  switch (kind) {
    case "create_note":
    case "create_daily_note":
    case "create_note_from_template":
      return "lunoAi.actionConfirmCreateNote";
    case "create_canvas_board":
      return "lunoAi.actionConfirmCreateCanvas";
    case "append_to_note":
    case "add_wikilinks_to_note":
      return "lunoAi.actionConfirmAppend";
    case "propose_note_edit":
    case "patch_note_section":
    case "toggle_note_task_item":
      return "lunoAi.actionConfirmApplyEdit";
    case "export_note":
      return "lunoAi.actionConfirmExport";
    case "move_note_to_trash":
      return "lunoAi.actionConfirmMoveToTrash";
    default:
      return "lunoAi.actionConfirm";
  }
}

export function LunoAiActionCard({
  action,
  isSidebar = false,
  onConfirm,
  onCancel,
  onUndo,
}: LunoAiActionCardProps) {
  const { t, language } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const settings = appSettings?.settings;
  const [isBusy, setIsBusy] = useState(false);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);

  const showFileExtensions = settings ? settings.showFileExtensions === true : true;
  const isPending = action.status === "pending_confirmation";
  const isDestructivePending = isPending && action.kind === "move_note_to_trash";
  const isDocumentArtifactPending = isPending && DOCUMENT_ARTIFACT_KINDS.has(action.kind);

  const canUndo =
    action.status === "executed" &&
    Boolean(action.undoSnapshot) &&
    typeof onUndo === "function";

  const summaryText = t(action.summaryKey, action.summaryVars);
  const reasonText = action.reasonKey ? t(action.reasonKey) : null;

  const rawFileName = getRawTargetFileName(action);
  const displayFileName = rawFileName
    ? formatDisplayFileName(rawFileName, showFileExtensions)
    : summaryText;
  const folderPath = getTargetFolderPath(action);

  const hasDiffPreview = Boolean(action.diffPreview && action.diffPreview.length > 0);
  const rawPreviewSourceText = isDocumentArtifactPending && !hasDiffPreview
    ? getPreviewSourceText(action)
    : "";
  const previewSourceText = useMemo(() => {
    if (!rawPreviewSourceText) return "";
    const parsedFrontmatter = parseFrontmatterAndTags(rawPreviewSourceText);
    if (parsedFrontmatter.hasFrontmatter && parsedFrontmatter.bodyContent.trim().length > 0) {
      return parsedFrontmatter.bodyContent.trim();
    }
    return rawPreviewSourceText;
  }, [rawPreviewSourceText]);
  const previewLineCount = useMemo(() => {
    if (!previewSourceText) return 0;
    return previewSourceText.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
  }, [previewSourceText]);

  const canExpandPreview =
    previewSourceText.length > 220 || previewSourceText.split(/\r?\n/).length > 5;

  const renderedPreviewHtml = useMemo(() => {
    if (!previewSourceText) return "";
    return renderLunoAiMarkdown(previewSourceText, {
      showCodeLineNumbers: settings?.showCodeLineNumbers,
      accentHeadings: settings?.accentHeadings,
      copyButtonText: t("lunoAi.copyCode"),
      skipCache: true,
      stripFrontmatter: true,
      renderHashtags: true,
      theme: settings?.theme,
      tagColorStyle: settings?.tagColorStyle,
    });
  }, [
    previewSourceText,
    settings?.showCodeLineNumbers,
    settings?.accentHeadings,
    settings?.theme,
    settings?.tagColorStyle,
    t,
  ]);

  const statusTitle =
    action.status === "executed"
      ? t("lunoAi.actionCardTitleExecuted")
      : action.status === "pending_confirmation"
        ? t("lunoAi.actionCardTitlePending")
        : action.status === "undone"
          ? t("lunoAi.actionCardTitleUndone")
          : action.status === "cancelled"
            ? t("lunoAi.actionCardTitleCancelled")
            : action.status === "blocked"
              ? t("lunoAi.actionCardTitleBlocked")
              : t("lunoAi.actionCardTitleFailed");

  const handleConfirmClick = async () => {
    if (!onConfirm || isBusy) return;
    setIsBusy(true);
    try {
      await onConfirm(action);
    } finally {
      setIsBusy(false);
    }
  };

  const handleUndoClick = async () => {
    if (!onUndo || isBusy) return;
    setIsBusy(true);
    try {
      await onUndo(action);
    } finally {
      setIsBusy(false);
    }
  };

  const renderConfirmButtonIcon = () => {
    if (isBusy) {
      return <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />;
    }
    if (isDestructivePending) {
      return <Trash2 className="h-3.5 w-3.5 shrink-0" />;
    }
    if (CREATION_KINDS.has(action.kind)) {
      return <FilePlus2 className="h-3.5 w-3.5 shrink-0" />;
    }
    if (action.kind === "export_note") {
      return <Download className="h-3.5 w-3.5 shrink-0" />;
    }
    return <Check className="h-3.5 w-3.5 shrink-0" />;
  };

  // 1. Document Artifact Card (pending note/canvas creation, edit, append, or export)
  if (isDocumentArtifactPending) {
    const isCanvas =
      action.kind === "create_canvas_board" || rawFileName.toLowerCase().endsWith(".canvas");
    const isCreation = CREATION_KINDS.has(action.kind);
    const fileFormatLabel = getFileFormatLabel(
      {
        fileName: rawFileName || (isCanvas ? "board.canvas" : "note.md"),
        contentFormat: isCanvas ? "canvas" : undefined,
      },
      language
    );

    const addedCount =
      typeof action.summaryVars?.added === "number" ? action.summaryVars.added : null;
    const removedCount =
      typeof action.summaryVars?.removed === "number" ? action.summaryVars.removed : null;

    const destinationLabel = folderPath
      ? t("lunoAi.actionDestinationFolder", { folder: folderPath })
      : t("lunoAi.actionDestinationRoot");
    const lineCountLabel =
      previewLineCount > 0 ? t("lunoAi.actionPreviewLines", { count: previewLineCount }) : null;

    const footerMetaText = hasDiffPreview
      ? t("lunoAi.diffSnapshotHint")
      : isCreation
        ? lineCountLabel
          ? `${destinationLabel} · ${lineCountLabel}`
          : destinationLabel
        : action.kind === "append_to_note" || action.kind === "add_wikilinks_to_note"
          ? lineCountLabel || summaryText
          : summaryText;

    return (
      <div
        data-luno-ai-notice="true"
        data-luno-ai-action-card={action.kind}
        data-luno-ai-action-status={action.status}
        className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-colors luno-section-enter"
      >
        {/* Document Header */}
        <div
          className={`flex items-center justify-between gap-2.5 border-b border-border/50 bg-muted/25 ${
            isSidebar ? "px-3 py-2" : "px-3.5 py-2.5"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <NoteIcon
              alwaysShow
              note={{
                id: action.id,
                fileName: rawFileName || (isCanvas ? "board.canvas" : "note.md"),
                folderPath,
                contentFormat: isCanvas ? "canvas" : "markdown",
              }}
              className="h-4 w-4 shrink-0"
              colorClassName="text-primary"
            />
            <h4 className="text-[13px] font-semibold text-foreground leading-snug truncate">
              {displayFileName}
            </h4>
          </div>

          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            {fileFormatLabel}
          </span>
        </div>

        {/* Optional Reason Notice */}
        {reasonText && (
          <div className="px-3.5 py-2 border-b border-border/40 bg-muted/15 text-xs text-muted-foreground break-words">
            {reasonText}
          </div>
        )}

        {/* Integrated Diff Preview */}
        {hasDiffPreview && action.diffPreview && (
          <div data-luno-ai-diff-preview="true">
            <div
              className={`flex items-center justify-between gap-2 border-b border-border/40 bg-muted/15 text-[11px] text-muted-foreground ${
                isSidebar ? "px-3 py-1.5" : "px-3.5 py-1.5"
              }`}
            >
              <span className="font-medium text-foreground/85">
                {t("lunoAi.diffPreviewLabel")}
              </span>
              {addedCount !== null && removedCount !== null && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] shrink-0">
                  <span className="text-emerald-600 dark:text-emerald-400">+{addedCount}</span>
                  <span className="text-destructive">-{removedCount}</span>
                </span>
              )}
            </div>
            <div className="max-h-52 overflow-y-auto py-1.5 text-[11.5px] font-mono leading-relaxed [scrollbar-width:thin]">
              {action.diffPreview.map((line, idx) => (
                <div
                  key={idx}
                  className={`px-3.5 py-0.5 whitespace-pre-wrap break-words ${
                    line.type === "added"
                      ? "bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300"
                      : line.type === "removed"
                        ? "bg-destructive/[0.12] text-destructive line-through decoration-destructive/50"
                        : "text-muted-foreground"
                  }`}
                >
                  <span className="select-none inline-block w-4 opacity-70">
                    {line.type === "added" ? "+" : line.type === "removed" ? "-" : " "}
                  </span>
                  {line.text || " "}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Rendered Document Markdown Preview */}
        {!hasDiffPreview && renderedPreviewHtml && (
          <div data-luno-ai-doc-preview="true">
            <div
              className={`relative ${
                isPreviewExpanded
                  ? "max-h-80 overflow-y-auto [scrollbar-width:thin]"
                  : canExpandPreview
                    ? "max-h-36 overflow-hidden"
                    : ""
              } ${isSidebar ? "px-3 py-2.5" : "px-4 py-3"}`}
            >
              <div
                data-accent-headings={settings?.accentHeadings ? "true" : "false"}
                className="editor-markdown-content text-xs leading-relaxed text-foreground/90 break-words [&_h1]:text-[15px] [&_h1]:font-semibold [&_h1]:mt-0 [&_h1]:mb-1.5 [&_h2]:text-[13.5px] [&_h2]:font-semibold [&_h2]:mt-2.5 [&_h2]:mb-1 [&_h3]:text-[12.5px] [&_h3]:font-semibold [&_h3]:mt-2 [&_h3]:mb-1 [&_p]:my-1 [&_ul]:my-1 [&_ul]:pl-4 [&_ol]:my-1 [&_ol]:pl-4 [&_li]:my-0.5 [&_blockquote]:my-1.5 [&_pre]:my-1.5 [&_table]:my-2 [&_a]:pointer-events-none [&_.luno-code-copy-btn]:hidden"
                dangerouslySetInnerHTML={{ __html: renderedPreviewHtml }}
              />
              {!isPreviewExpanded && canExpandPreview && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card via-card/85 to-transparent"
                />
              )}
            </div>

            {canExpandPreview && (
              <button
                type="button"
                aria-expanded={isPreviewExpanded}
                onClick={() => setIsPreviewExpanded((prev) => !prev)}
                className="w-full border-t border-border/40 bg-muted/15 hover:bg-muted/35 px-3.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {isPreviewExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    <span>{t("lunoAi.actionPreviewCollapse")}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    <span>{t("lunoAi.actionPreviewExpand")}</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Action Footer */}
        <div
          className={`flex items-center justify-between gap-2.5 flex-wrap border-t border-border/50 bg-muted/20 ${
            isSidebar ? "px-3 py-2" : "px-3.5 py-2.5"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[11px] text-muted-foreground">
            {hasDiffPreview ? (
              <History className="h-3.5 w-3.5 shrink-0 opacity-80" />
            ) : isCreation ? (
              <Folder className="h-3.5 w-3.5 shrink-0 opacity-80" />
            ) : null}
            <span className="truncate">{footerMetaText}</span>
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => onCancel?.(action)}
              className="h-8 rounded-xl px-3 text-xs border-border/70 bg-background text-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              {t("lunoAi.actionCancel")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleConfirmClick()}
              className="h-8 rounded-xl px-3.5 text-xs font-medium shadow-sm cursor-pointer"
            >
              {renderConfirmButtonIcon()}
              <span>{t(getConfirmLabelKey(action.kind))}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Destructive Pending Card (Move to Trash)
  if (isDestructivePending) {
    const destructiveFileFormatLabel = getFileFormatLabel(
      { fileName: rawFileName || "note.md" },
      language
    );

    return (
      <div
        data-luno-ai-notice="true"
        data-luno-ai-action-card={action.kind}
        data-luno-ai-action-status={action.status}
        className="overflow-hidden rounded-2xl border border-destructive/35 bg-card shadow-sm transition-colors luno-section-enter"
      >
        <div
          className={`flex items-center justify-between gap-2.5 border-b border-border/50 bg-muted/20 ${
            isSidebar ? "px-3 py-2" : "px-3.5 py-2.5"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Trash2 className="h-4 w-4 text-destructive shrink-0" />
            <h4 className="text-[13px] font-semibold text-foreground leading-snug truncate">
              {displayFileName}
            </h4>
          </div>

          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            {destructiveFileFormatLabel}
          </span>
        </div>

        <div
          className={`flex items-center justify-between gap-2.5 flex-wrap ${
            isSidebar ? "px-3 py-2" : "px-3.5 py-2.5"
          }`}
        >
          <p className="text-xs text-muted-foreground leading-relaxed break-words min-w-0 flex-1">
            {summaryText}
          </p>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => onCancel?.(action)}
              className="h-8 rounded-xl px-3 text-xs border-border/70 bg-background text-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              {t("lunoAi.actionCancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleConfirmClick()}
              className="h-8 rounded-xl px-3.5 text-xs font-medium shadow-sm cursor-pointer"
            >
              {renderConfirmButtonIcon()}
              <span>{t("lunoAi.actionConfirmMoveToTrash")}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Generic Pending Action Card (folder, rename, tags, sensitive settings, web URL)
  if (isPending) {
    const renderPendingIcon = () => {
      switch (action.kind) {
        case "create_folder":
          return <FolderPlus className="h-4 w-4 shrink-0" />;
        case "rename_note":
          return <PencilLine className="h-4 w-4 shrink-0" />;
        case "update_note_tags":
          return <Tag className="h-4 w-4 shrink-0" />;
        case "open_web_url":
          return <Globe className="h-4 w-4 shrink-0" />;
        case "update_sensitive_settings":
          return <SlidersHorizontal className="h-4 w-4 shrink-0" />;
        default:
          return <ShieldAlert className="h-4 w-4 shrink-0" />;
      }
    };

    return (
      <div
        data-luno-ai-notice="true"
        data-luno-ai-action-card={action.kind}
        data-luno-ai-action-status={action.status}
        className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-colors luno-section-enter"
      >
        <div
          className={`flex items-start justify-between gap-2.5 ${
            isSidebar ? "px-3 py-2.5" : "px-3.5 py-3"
          }`}
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <span className="text-primary mt-0.5 shrink-0">{renderPendingIcon()}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-foreground leading-relaxed break-words">
                {summaryText}
              </p>
              {reasonText && (
                <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5 break-words">
                  {reasonText}
                </p>
              )}
            </div>
          </div>

          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            {t("lunoAi.actionBadgePending")}
          </span>
        </div>

        <div
          className={`flex items-center justify-end gap-2 border-t border-border/50 bg-muted/20 ${
            isSidebar ? "px-3 py-2" : "px-3.5 py-2"
          }`}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onCancel?.(action)}
            className="h-8 rounded-xl px-3 text-xs border-border/70 bg-background text-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            {t("lunoAi.actionCancel")}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isBusy}
            onClick={() => void handleConfirmClick()}
            className="h-8 rounded-xl px-3.5 text-xs font-medium shadow-sm cursor-pointer"
          >
            {renderConfirmButtonIcon()}
            <span>{t("lunoAi.actionConfirm")}</span>
          </Button>
        </div>
      </div>
    );
  }

  // 4. Compact Receipt Strip (executed, undone, cancelled, blocked, failed)
  const renderReceiptIcon = () => {
    if (action.status === "executed") {
      return <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />;
    }
    if (action.status === "undone") {
      return <RotateCcw className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />;
    }
    if (action.status === "cancelled") {
      return <XCircle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />;
    }
    if (action.status === "blocked") {
      return <ShieldOff className="h-4 w-4 text-primary shrink-0 mt-0.5" />;
    }
    return <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />;
  };

  const descriptionText =
    action.status === "blocked" && reasonText ? reasonText : summaryText;
  const secondaryReasonText =
    action.status !== "blocked" && reasonText ? reasonText : null;

  return (
    <div
      data-luno-ai-notice="true"
      data-luno-ai-action-card={action.kind}
      data-luno-ai-action-status={action.status}
      className={`rounded-2xl border border-border/60 bg-card shadow-sm transition-colors luno-section-enter ${
        isSidebar ? "px-3 py-2.5" : "px-3.5 py-2.5"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {renderReceiptIcon()}
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-semibold text-foreground leading-snug">
              {statusTitle}
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 break-words">
              {descriptionText}
            </p>
            {secondaryReasonText && (
              <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5 break-words">
                {secondaryReasonText}
              </p>
            )}
          </div>
        </div>

        {canUndo && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleUndoClick()}
                className="h-7 rounded-xl px-2.5 text-[11.5px] font-medium border-border/70 bg-background text-foreground hover:bg-muted hover:text-foreground [&_svg]:size-3 shrink-0 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                ) : (
                  <RotateCcw className="h-3 w-3 shrink-0" />
                )}
                <span>{t("lunoAi.actionUndo")}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("lunoAi.actionUndoTooltip")}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export default LunoAiActionCard;
