import { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTranslation } from "@/hooks/useTranslation";
import type { ValidatedAiAction } from "@/lib/lunoAiActions";

export interface LunoAiActionCardProps {
  action: ValidatedAiAction;
  isSidebar?: boolean;
  onConfirm?: (action: ValidatedAiAction) => Promise<void> | void;
  onCancel?: (action: ValidatedAiAction) => void;
  onUndo?: (action: ValidatedAiAction) => Promise<void> | void;
}

export function LunoAiActionCard({
  action,
  isSidebar = false,
  onConfirm,
  onCancel,
  onUndo,
}: LunoAiActionCardProps) {
  const { t } = useTranslation();
  const [isBusy, setIsBusy] = useState(false);

  const isDestructivePending =
    action.status === "pending_confirmation" && action.kind === "move_note_to_trash";

  const canUndo =
    action.status === "executed" &&
    Boolean(action.undoSnapshot) &&
    typeof onUndo === "function";

  const summaryText = t(action.summaryKey, action.summaryVars);
  const reasonText = action.reasonKey ? t(action.reasonKey) : null;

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

  const renderStatusIcon = () => {
    if (action.status === "executed") {
      return <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />;
    }
    if (action.status === "pending_confirmation") {
      return isDestructivePending ? (
        <Trash2 className="h-4 w-4 text-destructive shrink-0" />
      ) : (
        <ShieldAlert className="h-4 w-4 text-primary shrink-0" />
      );
    }
    if (action.status === "undone") {
      return <RotateCcw className="h-4 w-4 text-muted-foreground shrink-0" />;
    }
    if (action.status === "cancelled") {
      return <XCircle className="h-4 w-4 text-muted-foreground shrink-0" />;
    }
    if (action.status === "blocked") {
      return <ShieldOff className="h-4 w-4 text-primary shrink-0" />;
    }
    return <AlertCircle className="h-4 w-4 text-destructive shrink-0" />;
  };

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

  const descriptionText =
    action.status === "blocked" && reasonText ? reasonText : summaryText;
  const secondaryReasonText =
    action.status !== "blocked" && reasonText ? reasonText : null;

  return (
    <div
      data-luno-ai-notice="true"
      data-luno-ai-action-card={action.kind}
      data-luno-ai-action-status={action.status}
      className={`rounded-2xl border border-border/60 bg-card ${isSidebar ? "p-3" : "p-4"} shadow-sm transition-colors`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {renderStatusIcon()}
            <h4 className="text-xs font-semibold text-foreground leading-snug">
              {statusTitle}
            </h4>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed mt-1 break-words">
            {descriptionText}
          </p>

          {secondaryReasonText && (
            <p className="text-xs text-muted-foreground leading-relaxed mt-1 break-words">
              {secondaryReasonText}
            </p>
          )}

          {action.previewText && action.status === "pending_confirmation" && (
            <div className="mt-2 rounded-xl border border-border/50 bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground font-mono whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
              {action.previewText}
            </div>
          )}

          {action.status === "pending_confirmation" && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirmClick()}
                className={`h-8 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50 ${
                  isDestructivePending
                    ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                }`}
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{t("lunoAi.actionConfirm")}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onCancel?.(action)}
                className="h-8 px-3 rounded-xl border border-border/60 bg-background hover:bg-muted text-foreground text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>{t("lunoAi.actionCancel")}</span>
              </button>
            </div>
          )}
        </div>

        {canUndo && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleUndoClick()}
                className="h-8 px-3 rounded-xl border border-border/60 bg-background hover:bg-muted text-foreground text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{t("lunoAi.actionUndo")}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("lunoAi.actionUndoTooltip")}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export default LunoAiActionCard;
