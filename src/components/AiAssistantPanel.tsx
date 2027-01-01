import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Check,
  Plus,
  Minimize2,
  Maximize2,
  BookOpen,
  MessageCircle,
  Languages,
  ArrowRight,
} from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";
import { WandSparklesIcon } from "@/components/icons/WandSparklesIcon";
import { SpellCheckIcon } from "@/components/icons/SpellCheckIcon";
import { BriefcaseBusinessIcon } from "@/components/icons/BriefcaseBusinessIcon";
import { PenLineIcon } from "@/components/icons/PenLineIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AiActionType } from "@/components/Editor";
import { useAppSettings } from "@/hooks/useAppSettings";
import { renderLunoAiMarkdown } from "@/lib/lunoAiMarkdown";
import { formatModelName, type AiActionContentFormat } from "@/lib/geminiApi";
import { useMarkdownCodeCopyTooltip, MarkdownFloatingTooltip } from "@/components/shared/useMarkdownCodeCopyTooltip";
import { AiModelIcon } from "@/components/shared/AiModelIcon";

export interface AiDiffState {
  from: number;
  to: number;
  originalText: string;
  proposedText: string;
  action: AiActionType;
  modelUsed?: string;
  contentFormat?: AiActionContentFormat;
}

interface AiAssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  diffState: AiDiffState | null;
  onAccept: () => void;
  onReject: () => void;
  onInsertBelow: () => void;
}

const ACTION_LABELS: Record<AiActionType, string> = {
  improve: "aiImprove",
  fix_grammar: "aiFixGrammar",
  make_shorter: "aiMakeShorter",
  make_longer: "aiMakeLonger",
  simplify: "aiSimplify",
  formalize: "aiFormalize",
  make_casual: "aiMakeCasual",
  translate: "aiTranslate",
  continue_writing: "aiContinueWriting",
  rewrite: "aiRewrite",
};

const ACTION_ICONS: Record<AiActionType, React.ComponentType<{ className?: string }>> = {
  improve: WandSparklesIcon,
  fix_grammar: SpellCheckIcon,
  make_shorter: Minimize2,
  make_longer: Maximize2,
  simplify: BookOpen,
  formalize: BriefcaseBusinessIcon,
  make_casual: MessageCircle,
  translate: Languages,
  continue_writing: ArrowRight,
  rewrite: PenLineIcon,
};

export default function AiAssistantPanel({
  isOpen,
  onClose,
  diffState,
  onAccept,
  onReject,
  onInsertBelow,
}: AiAssistantPanelProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();

  const {
    markdownTooltip,
    handleContentMouseOver,
    handleContentMouseOut,
    handleContentClick,
  } = useMarkdownCodeCopyTooltip({
    copiedLabel: t("lunoAi.copied"),
    copyLabel: t("lunoAi.copyCode"),
  });

  if (!isOpen || !diffState) return null;

  const actionKey = ACTION_LABELS[diffState.action];
  const actionLabel = actionKey ? t(`settings.${actionKey}` as any) : diffState.action;
  const ActionIcon = ACTION_ICONS[diffState.action] || WandSparklesIcon;
  const isPlainText = diffState.contentFormat === "plain";
  const plainTextFontStyle = settings.plainTextMonospace
    ? undefined
    : { fontFamily: "var(--editor-font-family, var(--app-font-family, inherit))" };

  return (
    <motion.aside
      data-ai-panel="true"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 268, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="h-full w-[268px] shrink-0 border-l border-border bg-background flex flex-col select-none overflow-hidden"
    >
      {/* Header Bar */}
      <div className="flex h-10 items-center justify-between border-b border-border/50 px-3.5 shrink-0">
        <div className="flex items-center gap-2 text-[13px] font-bold text-foreground">
          <LunoAIIcon className="h-4 w-4 text-primary" />
          <span>{t("settings.aiAssistant")}</span>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("rightPanel.closePanel")}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("rightPanel.closePanel")}</TooltipContent>
        </Tooltip>
      </div>

      {/* Content Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs luno-section-enter">
        {/* Action Title & Model Badge */}
        <div className="flex items-center justify-between font-medium text-foreground gap-2">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <ActionIcon className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="font-semibold text-xs text-foreground whitespace-nowrap">{actionLabel}</span>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-flex items-center gap-1 text-[10px] text-muted-foreground/80 bg-muted/60 px-1.5 py-0.5 rounded border border-border/50 select-none max-w-[135px] whitespace-nowrap shrink cursor-default"
                aria-label={formatModelName(diffState.modelUsed)}
              >
                <AiModelIcon
                  modelId={diffState.modelUsed || "gemini"}
                  className="h-3 w-3 shrink-0"
                />
                <span className="truncate">{formatModelName(diffState.modelUsed)}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {formatModelName(diffState.modelUsed)}
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Original Text Section */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground">
            {t("common.originalText")}
          </div>
          <div className="rounded-lg bg-muted/60 p-2.5 text-foreground/80 border border-border/80 leading-relaxed max-h-48 overflow-y-auto">
            {isPlainText ? (
              <div
                data-ai-plain-text="original"
                className={`whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/75 line-through ${
                  settings.plainTextMonospace ? "font-mono" : ""
                }`}
                style={plainTextFontStyle}
              >
                {diffState.originalText}
              </div>
            ) : (
              <div
                className="editor-markdown-content text-xs leading-relaxed text-foreground/75 line-through break-words"
                onClick={handleContentClick}
                onMouseOver={handleContentMouseOver}
                onMouseOut={handleContentMouseOut}
                dangerouslySetInnerHTML={{
                  __html: renderLunoAiMarkdown(diffState.originalText, {
                    showCodeLineNumbers: settings.showCodeLineNumbers,
                    accentHeadings: false,
                    copyButtonText: t("lunoAi.copyCode"),
                  }),
                }}
              />
            )}
          </div>
        </div>

        {/* AI Suggestion Section */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-primary">
            {t("common.aiSuggestion")}
          </div>
          <div className="rounded-lg bg-primary/10 p-2.5 text-foreground border border-primary/20 leading-relaxed max-h-60 overflow-y-auto">
            {isPlainText ? (
              <div
                data-ai-plain-text="proposed"
                className={`whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground ${
                  settings.plainTextMonospace ? "font-mono" : ""
                }`}
                style={plainTextFontStyle}
              >
                {diffState.proposedText}
              </div>
            ) : (
              <div
                className="editor-markdown-content text-xs leading-relaxed text-foreground break-words"
                data-accent-headings={settings.accentHeadings ? "true" : undefined}
                onClick={handleContentClick}
                onMouseOver={handleContentMouseOver}
                onMouseOut={handleContentMouseOut}
                dangerouslySetInnerHTML={{
                  __html: renderLunoAiMarkdown(diffState.proposedText, {
                    showCodeLineNumbers: settings.showCodeLineNumbers,
                    accentHeadings: settings.accentHeadings,
                    copyButtonText: t("lunoAi.copyCode"),
                  }),
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Footer Action Buttons */}
      <div className="border-t border-border/50 p-3 space-y-1.5 bg-transparent shrink-0">
        <Button
          type="button"
          onClick={onAccept}
          className="w-full h-8 gap-1.5 rounded-lg bg-primary text-primary-foreground font-medium text-[12.5px] shadow-sm hover:opacity-90 active:scale-[0.98] transition-all"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{t("settings.aiAccept")}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onReject}
          className="w-full h-8 gap-1.5 rounded-lg font-medium text-[12.5px] border border-border/80 bg-background hover:bg-muted hover:text-foreground active:scale-[0.98] transition-all"
        >
          <X className="h-3.5 w-3.5" />
          <span>{t("settings.aiReject")}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onInsertBelow}
          className="w-full h-8 gap-1.5 rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground font-medium text-[12.5px] active:scale-[0.98] transition-all"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("settings.aiInsertBelow")}</span>
        </Button>
      </div>

      <MarkdownFloatingTooltip tooltip={markdownTooltip} />
    </motion.aside>
  );
}
