import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import {
  SHORTCUT_DEFINITION_MAP,
  findShortcutConflict,
  formatShortcutDisplay,
  getEffectiveShortcut,
  getShortcutDisplay,
  isShortcutCustomized,
  keyboardEventToShortcut,
  setShortcutRecordingActive,
  validateShortcutBinding,
  type CustomShortcutsMap,
  type ShortcutActionId,
} from "@/lib/shortcuts";

export interface ShortcutItem {
  id?: ShortcutActionId;
  labelKey: string;
  keys: string;
}

export interface ShortcutGroup {
  titleKey: string;
  items: ShortcutItem[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKey: "settings.kbGroupGeneral",
    items: [
      { id: "newNote", labelKey: "settings.kbNewNote", keys: "Ctrl + N" },
      { id: "openFolder", labelKey: "settings.kbOpenFolder", keys: "Ctrl + O" },
      { id: "save", labelKey: "settings.kbSave", keys: "Ctrl + S" },
      { id: "closeTab", labelKey: "settings.kbCloseTab", keys: "Ctrl + W" },
      { labelKey: "settings.kbCycleTabs", keys: "Ctrl + Tab / Ctrl + Shift + Tab" },
      { id: "toggleSidebar", labelKey: "settings.kbToggleSidebar", keys: "Ctrl + \\" },
      { id: "openSettings", labelKey: "settings.kbOpenSettings", keys: "Ctrl + ," },
      { id: "search", labelKey: "settings.kbSearch", keys: "Ctrl + K / Ctrl + F" },
    ],
  },
  {
    titleKey: "settings.kbGroupFormatting",
    items: [
      { id: "bold", labelKey: "settings.kbBold", keys: "Ctrl + B" },
      { id: "italic", labelKey: "settings.kbItalic", keys: "Ctrl + I" },
      { id: "underline", labelKey: "settings.kbUnderline", keys: "Ctrl + U" },
      { id: "strike", labelKey: "settings.kbStrike", keys: "Ctrl + Shift + X" },
      { id: "highlight", labelKey: "settings.kbHighlight", keys: "Ctrl + Shift + H" },
      { id: "superscript", labelKey: "settings.kbSuperscript", keys: "Ctrl + ." },
      { id: "subscript", labelKey: "settings.kbSubscript", keys: "Ctrl + Shift + ," },
      { id: "inlineCode", labelKey: "settings.kbInlineCode", keys: "Ctrl + Shift + E / Ctrl + `" },
      { id: "insertLink", labelKey: "settings.kbInsertLink", keys: "Ctrl + K" },
      { id: "clearFormatting", labelKey: "settings.kbClearFormatting", keys: "Ctrl + Shift + N" },
    ],
  },
  {
    titleKey: "settings.kbGroupListsAndBlocks",
    items: [
      { id: "bulletList", labelKey: "settings.kbBulletList", keys: "Ctrl + Shift + 8" },
      { id: "orderedList", labelKey: "settings.kbOrderedList", keys: "Ctrl + Shift + 7" },
      { id: "taskList", labelKey: "settings.kbTaskList", keys: "Ctrl + Shift + 9" },
      { id: "blockquote", labelKey: "settings.kbBlockquote", keys: "Ctrl + Shift + Q" },
      { id: "codeBlock", labelKey: "settings.kbCodeBlock", keys: "Ctrl + Alt + C" },
      { labelKey: "settings.kbIndent", keys: "Tab / Shift + Tab" },
    ],
  },
  {
    titleKey: "settings.kbGroupTools",
    items: [
      { id: "fixLanguage", labelKey: "settings.kbFixLang", keys: "Ctrl + Shift + L" },
      { id: "openAi", labelKey: "settings.kbOpenAi", keys: "Ctrl + Shift + A" },
      { id: "toggleCalculator", labelKey: "settings.kbToggleCalc", keys: "Ctrl + Shift + C" },
      { id: "toggleClock", labelKey: "settings.kbToggleClock", keys: "Ctrl + Shift + T" },
      { labelKey: "settings.kbSlashCommands", keys: "/" },
    ],
  },
  {
    titleKey: "settings.kbGroupCanvas",
    items: [
      { id: "canvasSelect", labelKey: "canvas.toolSelect", keys: "V" },
      { id: "canvasHand", labelKey: "canvas.toolHand", keys: "H" },
      { id: "canvasTextCard", labelKey: "canvas.toolTextCard", keys: "T" },
      { id: "canvasSticky", labelKey: "canvas.toolSticky", keys: "S" },
      { id: "canvasGroup", labelKey: "canvas.toolGroup", keys: "G" },
      { id: "canvasPen", labelKey: "canvas.toolPen", keys: "P" },
      { id: "canvasHighlighter", labelKey: "canvas.toolHighlighter", keys: "M" },
      { id: "canvasEraser", labelKey: "canvas.toolEraser", keys: "E" },
      { id: "pdfRectangle", labelKey: "editor.rectangle", keys: "R" },
      { id: "pdfCircle", labelKey: "editor.circleEllipse", keys: "O" },
      { id: "pdfLine", labelKey: "editor.line", keys: "L" },
      { id: "pdfArrow", labelKey: "editor.arrow", keys: "A" },
      { id: "canvasFitToScreen", labelKey: "canvas.fitToScreen", keys: "Ctrl + 0" },
      { id: "canvasDuplicate", labelKey: "canvas.duplicate", keys: "Ctrl + D" },
    ],
  },
];

export interface ShortcutKeyRecorderProps {
  actionId: ShortcutActionId;
  isRecording?: boolean;
  onRecordingChange?: (recording: boolean) => void;
  onErrorChange?: (error: string | null) => void;
}

/**
 * Reusable interactive keyboard shortcut recorder button + per-item reset button (LN-REUSE-01).
 * Shared by Settings -> Shortcuts and Settings -> Editor (Fix Language).
 */
export function ShortcutKeyRecorder({
  actionId,
  isRecording: controlledRecording,
  onRecordingChange,
  onErrorChange,
}: ShortcutKeyRecorderProps) {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const customShortcuts = appSettings?.settings.customShortcuts;
  const updateSetting = appSettings?.updateSetting;

  const [internalRecording, setInternalRecording] = useState(false);
  const [heldPreview, setHeldPreview] = useState<string>("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isControlled = typeof controlledRecording === "boolean";
  const recording = isControlled ? controlledRecording : internalRecording;

  const setRecording = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalRecording(next);
      }
      onRecordingChange?.(next);
      if (!next) {
        setHeldPreview("");
      }
    },
    [isControlled, onRecordingChange]
  );

  const def = SHORTCUT_DEFINITION_MAP[actionId];
  const displayValue = getShortcutDisplay(actionId, customShortcuts);
  const isCustom = isShortcutCustomized(actionId, customShortcuts);
  const defaultDisplay = formatShortcutDisplay(def.defaultBinding);

  const applyBinding = useCallback(
    (normalized: string) => {
      if (!updateSetting) return;
      const next: CustomShortcutsMap = { ...(customShortcuts || {}) };
      if (normalized === def.defaultBinding) {
        delete next[actionId];
      } else {
        next[actionId] = normalized;
      }
      updateSetting("customShortcuts", next);
      onErrorChange?.(null);
      setRecording(false);
      toast({
        title: t("settings.shortcutSavedTitle"),
        description: t("settings.shortcutSavedDesc", {
          action: t(def.labelKey),
          shortcut: formatShortcutDisplay(normalized),
        }),
      });
    },
    [actionId, customShortcuts, def.defaultBinding, def.labelKey, onErrorChange, setRecording, t, updateSetting]
  );

  const handleResetSingle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!updateSetting) return;
      const next: CustomShortcutsMap = { ...(customShortcuts || {}) };
      delete next[actionId];
      updateSetting("customShortcuts", next);
      onErrorChange?.(null);
      setRecording(false);
      toast({
        title: t("settings.shortcutSavedTitle"),
        description: t("settings.shortcutSavedDesc", {
          action: t(def.labelKey),
          shortcut: defaultDisplay,
        }),
      });
    },
    [actionId, customShortcuts, def.labelKey, defaultDisplay, onErrorChange, setRecording, t, updateSetting]
  );

  useEffect(() => {
    if (!recording) return;

    setShortcutRecordingActive(true);

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape" || e.code === "Escape") {
        onErrorChange?.(null);
        setRecording(false);
        return;
      }

      const modParts: string[] = [];
      if (e.ctrlKey || e.metaKey) modParts.push("Ctrl");
      if (e.altKey) modParts.push("Alt");
      if (e.shiftKey) modParts.push("Shift");

      const candidate = keyboardEventToShortcut(e);
      if (!candidate) {
        setHeldPreview(modParts.length > 0 ? `${modParts.join(" + ")} + ...` : "");
        return;
      }

      const validation = validateShortcutBinding(actionId, candidate);
      if (!validation.valid) {
        const errCode = "error" in validation ? validation.error : "needsModifier";
        const errorKey =
          errCode === "reservedSystem"
            ? "settings.shortcutReservedSystem"
            : errCode === "reservedFixLanguage"
              ? "settings.shortcutReservedFixLanguage"
              : "settings.shortcutNeedsModifier";
        onErrorChange?.(t(errorKey));
        setHeldPreview("");
        return;
      }

      const conflict = findShortcutConflict(actionId, validation.normalized, customShortcuts);
      if (conflict) {
        onErrorChange?.(
          t("settings.shortcutConflictError", {
            shortcut: formatShortcutDisplay(validation.normalized),
            action: t(conflict.labelKey),
          })
        );
        setHeldPreview("");
        return;
      }

      applyBinding(validation.normalized);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const modParts: string[] = [];
      if (e.ctrlKey || e.metaKey) modParts.push("Ctrl");
      if (e.altKey) modParts.push("Alt");
      if (e.shiftKey) modParts.push("Shift");
      setHeldPreview(modParts.length > 0 ? `${modParts.join(" + ")} + ...` : "");
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onErrorChange?.(null);
        setRecording(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    window.addEventListener("mousedown", handlePointerDown, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
      window.removeEventListener("mousedown", handlePointerDown, true);
      setShortcutRecordingActive(false);
    };
  }, [actionId, applyBinding, customShortcuts, onErrorChange, recording, setRecording, t]);

  return (
    <div ref={containerRef} className="inline-flex items-center gap-1.5 shrink-0">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={`shortcut-recorder-${actionId}`}
            data-recording={recording ? "true" : "false"}
            aria-label={recording ? t("settings.shortcutRecording") : `${t(def.labelKey)}: ${displayValue}`}
            onClick={() => {
              onErrorChange?.(null);
              setRecording(!recording);
            }}
            className={`h-8 min-w-[84px] inline-flex items-center justify-center px-3 rounded-xl border bg-background font-mono text-[11px] font-semibold transition-colors cursor-pointer select-none focus:outline-none focus-visible:outline-none focus-visible:border-primary ${
              recording
                ? "border-primary text-primary"
                : "border-input text-foreground hover:border-primary/60"
            }`}
          >
            {recording ? heldPreview || t("settings.shortcutRecording") : displayValue}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">
          {recording ? t("settings.shortcutEditHint") : t("settings.shortcutClickToEdit")}
        </TooltipContent>
      </Tooltip>

      {recording && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-testid={`shortcut-cancel-${actionId}`}
              aria-label={t("settings.shortcutCancel")}
              onClick={(e) => {
                e.stopPropagation();
                onErrorChange?.(null);
                setRecording(false);
              }}
              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{t("settings.shortcutCancel")}</TooltipContent>
        </Tooltip>
      )}

      {!recording && isCustom && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-testid={`shortcut-reset-${actionId}`}
              aria-label={t("settings.shortcutResetSingle", { shortcut: defaultDisplay })}
              onClick={handleResetSingle}
              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {t("settings.shortcutResetSingle", { shortcut: defaultDisplay })}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

export interface ShortcutsSectionProps {
  highlightedSettingId?: string | null;
  editable?: boolean;
  globalFixLanguageConflict?: boolean;
}

/**
 * Standardized Keyboard Shortcuts cards (LN-REUSE-01).
 * Shared by SettingsTabView and HelpTabView as a single source of truth.
 */
export function ShortcutsSection({
  highlightedSettingId,
  editable = false,
  globalFixLanguageConflict,
}: ShortcutsSectionProps = {}) {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const customShortcuts = appSettings?.settings.customShortcuts;
  const globalFixEnabled = appSettings?.settings.globalFixLanguage !== false;
  const backgroundHelperEnabled = appSettings?.settings.backgroundFixLanguageHelper !== false;
  const updateSetting = appSettings?.updateSetting;

  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [errorState, setErrorState] = useState<{
    actionId: ShortcutActionId;
    message: string;
  } | null>(null);
  const [detectedFixLangConflict, setDetectedFixLangConflict] = useState(false);

  const isConflictControlled = typeof globalFixLanguageConflict === "boolean";

  useEffect(() => {
    if (!editable || isConflictControlled) return;
    const getStatus = window.electronAPI?.getGlobalFixLanguageStatus;
    if (!getStatus) {
      setDetectedFixLangConflict(false);
      return;
    }
    let cancelled = false;
    const applyStatus = (status: { enabled?: boolean; registered?: boolean } | null | undefined) => {
      if (!cancelled) {
        setDetectedFixLangConflict(Boolean(status?.enabled && !status?.registered));
      }
    };
    const onStatusEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean; registered?: boolean }>).detail;
      if (detail) applyStatus(detail);
    };
    window.addEventListener("luno:fix-language-status", onStatusEvent);
    const timer = window.setTimeout(() => {
      void getStatus()
        .then(applyStatus)
        .catch(() => {
          if (!cancelled) setDetectedFixLangConflict(false);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("luno:fix-language-status", onStatusEvent);
    };
  }, [editable, isConflictControlled, globalFixEnabled, backgroundHelperEnabled, customShortcuts?.fixLanguage]);

  const effectiveFixLangConflict = isConflictControlled
    ? globalFixLanguageConflict
    : detectedFixLangConflict && globalFixEnabled;

  const customizedCount = Object.keys(customShortcuts || {}).length;
  const fixLangDisplay = formatShortcutDisplay(getEffectiveShortcut("fixLanguage", customShortcuts));

  const handleResetAll = () => {
    if (!updateSetting) return;
    setRecordingId(null);
    setErrorState(null);
    updateSetting("customShortcuts", {});
    toast({
      title: t("settings.shortcutResetAllDoneTitle"),
      description: t("settings.shortcutResetAllDoneDesc"),
    });
  };

  return (
    <div className="space-y-5">
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/70 px-4 py-3 shadow-sm">
          <p className="text-xs text-muted-foreground">{t("settings.shortcutEditHint")}</p>
          {customizedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="shortcuts-reset-all-btn"
              onClick={handleResetAll}
              className="h-8 rounded-xl px-3 text-xs gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("settings.shortcutResetAll")}
            </Button>
          )}
        </div>
      )}

      {SHORTCUT_GROUPS.map((group) => (
        <div
          key={group.titleKey}
          className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-3 shadow-sm"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
            {t(group.titleKey)}
          </h3>
          <div className="divide-y divide-border/30 text-xs">
            {group.items.map((item) => {
              const settingId = `shortcut-${item.labelKey}`;
              const isHighlighted = highlightedSettingId === settingId;
              const actionId = item.id;
              const activeDisplay = actionId
                ? getShortcutDisplay(actionId, customShortcuts)
                : item.keys;
              const isCustom = Boolean(actionId && isShortcutCustomized(actionId, customShortcuts));
              const rowError =
                actionId && errorState?.actionId === actionId ? errorState.message : null;
              const showFixLangConflict =
                editable && actionId === "fixLanguage" && effectiveFixLangConflict;

              return (
                <div
                  key={item.labelKey}
                  data-setting-id={settingId}
                  className={`py-2 transition-all duration-300 ${
                    isHighlighted
                      ? "bg-primary/[0.08] ring-2 ring-primary/60 rounded-xl px-2.5 -mx-2.5"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-muted-foreground">{t(item.labelKey)}</span>
                      {editable && isCustom && (
                        <span className="px-1.5 py-0.5 rounded-full bg-primary/[0.12] text-primary text-[10px] font-semibold">
                          {t("settings.shortcutCustomizedBadge")}
                        </span>
                      )}
                    </div>

                    {editable && actionId ? (
                      <ShortcutKeyRecorder
                        actionId={actionId}
                        isRecording={recordingId === actionId}
                        onRecordingChange={(next) => {
                          setRecordingId(next ? actionId : null);
                          if (!next && errorState?.actionId === actionId) {
                            setErrorState(null);
                          }
                        }}
                        onErrorChange={(msg) => {
                          setErrorState(msg ? { actionId, message: msg } : null);
                        }}
                      />
                    ) : (
                      <kbd className="px-2 py-0.5 rounded-md bg-muted font-mono text-[11px] font-semibold shrink-0">
                        {activeDisplay}
                      </kbd>
                    )}
                  </div>

                  {rowError && (
                    <p
                      data-testid={`shortcut-error-${actionId}`}
                      className="text-[11px] text-destructive mt-1.5"
                    >
                      {rowError}
                    </p>
                  )}

                  {showFixLangConflict && !rowError && (
                    <p className="text-[11px] text-amber-500 mt-1.5">
                      {t("settings.globalFixLanguageConflict", { shortcut: fixLangDisplay })}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export default ShortcutsSection;
