import React from "react";
import {
  Hand,
  FilePlus2,
  StickyNote,
  SquareDashed,
  Shapes,
  Check,
  PenTool,
  Highlighter,
  Eraser,
  Undo2,
  Redo2,
  Type,
  Link2,
  MousePointer2,
  Palette,
  ChevronDown,
  Copy,
  CopyPlus,
  ClipboardPaste,
  Scissors,
  Trash2,
  Pencil,
  ArrowRight,
  ArrowLeftRight,
  Minus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import { CANVAS_COLOR_PRESETS } from "@/lib/canvas/canvasGeometry";
import {
  ALL_CANVAS_NODE_SHAPES,
  CANVAS_SHAPE_CATALOG,
} from "@/lib/canvas/canvasShapes";
import { CanvasShapeGlyph } from "./CanvasShapeGlyph";
import type {
  CanvasColor,
  CanvasEdge,
  CanvasEdgeStyle,
  CanvasNode,
  CanvasNodeShape,
} from "@/lib/canvas/canvasTypes";

export type CanvasTool =
  | "select"
  | "hand"
  | "text"
  | "sticky"
  | "group"
  | "pen"
  | "highlighter"
  | "eraser";

interface CanvasToolbarProps {
  activeTool: CanvasTool;
  onSelectTool: (tool: CanvasTool) => void;
  onInsertShape: (shape: CanvasNodeShape) => void;
  onOpenFilePicker: () => void;
  onOpenLinkDialog: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  penColor: CanvasColor;
  onPenColorChange: (color: CanvasColor) => void;
  penWidth: number;
  onPenWidthChange: (width: number) => void;
  selectedNodes: CanvasNode[];
  selectedEdge: CanvasEdge | null;
  onSetSelectionColor: (color: CanvasColor | undefined) => void;
  onSetNodesShape: (shape: CanvasNodeShape) => void;
  canPaste: boolean;
  onCopySelection: () => void;
  onCutSelection: () => void;
  onPaste: () => void;
  onDuplicateSelection: () => void;
  onSetEdgeColor: (color: CanvasColor | undefined) => void;
  onSetEdgeStyle: (style: CanvasEdgeStyle) => void;
  onCycleEdgeArrow: () => void;
  onToggleEdgeDashed: () => void;
  onEditEdgeLabel: () => void;
  onDeleteSelection: () => void;
  readOnly: boolean;
}

/**
 * Top editor toolbar matching Markdown & PDF Editor's signature `[data-editor-toolbar="true"]`
 * capsule container, button sizing, dividers, and inline contextual controls.
 */
export const CanvasToolbar = React.memo(function CanvasToolbar({
  activeTool,
  onSelectTool,
  onInsertShape,
  onOpenFilePicker,
  onOpenLinkDialog,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  penColor,
  onPenColorChange,
  penWidth,
  onPenWidthChange,
  selectedNodes,
  selectedEdge,
  onSetSelectionColor,
  onSetNodesShape,
  canPaste,
  onCopySelection,
  onCutSelection,
  onPaste,
  onDuplicateSelection,
  onSetEdgeColor,
  onSetEdgeStyle,
  onCycleEdgeArrow,
  onToggleEdgeDashed,
  onEditEdgeLabel,
  onDeleteSelection,
  readOnly,
}: CanvasToolbarProps) {
  const [shapePickerOpen, setShapePickerOpen] = React.useState(false);
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings.iconPack || "lucide";

  const SelectIcon = getToolbarIcon("select", pack, MousePointer2);
  const TextIcon = getToolbarIcon("textBox", pack, Type);
  const LinkIcon = getToolbarIcon("link", pack, Link2);
  const PenIcon = getToolbarIcon("pen", pack, PenTool);
  const HighlightIcon = getToolbarIcon("highlight", pack, Highlighter);
  const EraserIcon = getToolbarIcon("eraser", pack, Eraser);
  const UndoIcon = getToolbarIcon("undo", pack, Undo2);
  const RedoIcon = getToolbarIcon("redo", pack, Redo2);
  const CopyIcon = getToolbarIcon("copy", pack, Copy);
  const CutIcon = getToolbarIcon("scissors", pack, Scissors);
  const TrashIcon = getToolbarIcon("trash", pack, Trash2);
  const PencilIcon = getToolbarIcon("pencil", pack, Pencil);
  const ArrowRightIcon = getToolbarIcon("arrowRight", pack, ArrowRight);

  const toolBtnCls = (active: boolean) =>
    `h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full ${
      active ? "text-primary font-medium" : "text-foreground"
    }`;

  const sliderCls =
    "py-1 cursor-pointer [&>span:first-child]:h-1.5 [&>span:first-child]:bg-border [&_[role=slider]]:h-4 [&_[role=slider]]:w-4 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:shadow-sm";

  const hasSelection = selectedNodes.length > 0 || Boolean(selectedEdge);
  const isDrawTool = activeTool === "pen" || activeTool === "highlighter";

  const renderToolBtn = (
    tool: CanvasTool,
    icon: React.ReactNode,
    label: string,
    shortcut: string
  ) => {
    const active = activeTool === tool;
    return (
      <Tooltip key={tool}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelectTool(tool)}
            aria-label={label}
            aria-pressed={active}
            className={toolBtnCls(active)}
          >
            {icon}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <span>{label}</span>
          <span className="ml-1.5 text-[10px] opacity-70">({shortcut})</span>
        </TooltipContent>
      </Tooltip>
    );
  };

  const resolvePresetHex = (colorId: CanvasColor | undefined): string | null => {
    if (!colorId) return null;
    return CANVAS_COLOR_PRESETS.find((c) => c.id === colorId)?.hex || colorId;
  };

  const sharedNodeColor: CanvasColor | undefined =
    selectedNodes.length > 0 && selectedNodes.every((n) => n.color === selectedNodes[0].color)
      ? selectedNodes[0].color
      : undefined;
  const activeNodeColorHex = resolvePresetHex(sharedNodeColor);
  const activeEdgeColorHex = resolvePresetHex(selectedEdge?.color);
  const allSelectedAreText = selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text");
  const currentTextShape: CanvasNodeShape =
    allSelectedAreText &&
    selectedNodes.every((n) => (n.shape || "card") === (selectedNodes[0].shape || "card"))
      ? selectedNodes[0].shape || "card"
      : "card";

  return (
    <div
      className="px-3 py-2 sm:px-4 md:px-6 bg-background shrink-0 select-none"
      style={{ fontFamily: "var(--app-font-family, inherit)" }}
    >
      <div
        data-editor-toolbar="true"
        className="flex w-fit max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-full border border-border bg-secondary p-1"
      >
        {!readOnly && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={!canUndo}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onUndo}
                  aria-label={t("canvas.undo")}
                  className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full"
                >
                  <UndoIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{`${t("canvas.undo")} (Ctrl+Z)`}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={!canRedo}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onRedo}
                  aria-label={t("canvas.redo")}
                  className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full"
                >
                  <RedoIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{`${t("canvas.redo")} (Ctrl+Y)`}</TooltipContent>
            </Tooltip>

            <div className="h-4 w-px shrink-0 bg-border" />
          </>
        )}

        {renderToolBtn("select", <SelectIcon className="h-4 w-4" />, t("canvas.toolSelect"), "V")}
        {renderToolBtn("hand", <Hand className="h-4 w-4" />, t("canvas.toolHand"), "H")}

        {!readOnly && (
          <>
            <div className="h-4 w-px shrink-0 bg-border" />

            {renderToolBtn("text", <TextIcon className="h-4 w-4" />, t("canvas.toolTextCard"), "T")}
            {renderToolBtn("sticky", <StickyNote className="h-4 w-4" />, t("canvas.toolSticky"), "S")}
            {renderToolBtn("group", <SquareDashed className="h-4 w-4" />, t("canvas.toolGroup"), "G")}

            <Popover open={shapePickerOpen} onOpenChange={setShapePickerOpen}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label={t("canvas.toolInsertShape")}
                      className={toolBtnCls(shapePickerOpen)}
                    >
                      <Shapes className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("canvas.toolInsertShape")}</TooltipContent>
              </Tooltip>
              <PopoverContent
                align="center"
                sideOffset={8}
                className="w-72 p-2.5 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
              >
                {(["flowchart", "basic"] as const).map((category, categoryIndex) => (
                  <div
                    key={category}
                    className={categoryIndex > 0 ? "mt-2.5 border-t border-border/60 pt-2" : ""}
                  >
                    <div className="px-1.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t(
                        category === "flowchart"
                          ? "canvas.shapeCategoryFlowchart"
                          : "canvas.shapeCategoryBasic"
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {CANVAS_SHAPE_CATALOG.filter((item) => item.category === category).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setShapePickerOpen(false);
                            onInsertShape(item.id);
                          }}
                          aria-label={t(`canvas.shape_${item.id}`)}
                          className="group flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-primary/[0.08] hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary focus-visible:outline-none cursor-pointer"
                        >
                          <CanvasShapeGlyph
                            shape={item.id}
                            className="h-[18px] w-[18px] shrink-0 opacity-85 transition-opacity group-hover:opacity-100"
                          />
                          <span className="truncate font-medium">{t(`canvas.shape_${item.id}`)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </PopoverContent>
            </Popover>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenFilePicker}
                  aria-label={t("canvas.toolAddFile")}
                  className={toolBtnCls(false)}
                >
                  <FilePlus2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("canvas.toolAddFile")}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenLinkDialog}
                  aria-label={t("canvas.toolAddLink")}
                  className={toolBtnCls(false)}
                >
                  <LinkIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("canvas.toolAddLink")}</TooltipContent>
            </Tooltip>

            {canPaste && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onPaste}
                    aria-label={t("canvas.paste")}
                    className={toolBtnCls(false)}
                  >
                    <ClipboardPaste className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{`${t("canvas.paste")} (Ctrl+V)`}</TooltipContent>
              </Tooltip>
            )}

            <div className="h-4 w-px shrink-0 bg-border" />

            {renderToolBtn("pen", <PenIcon className="h-4 w-4" />, t("canvas.toolPen"), "P")}
            {renderToolBtn("highlighter", <HighlightIcon className="h-4 w-4" />, t("canvas.toolHighlighter"), "M")}
            {renderToolBtn("eraser", <EraserIcon className="h-4 w-4" />, t("canvas.toolEraser"), "E")}

            {/* Contextual Controls: Pen/Highlighter Options OR Selection Properties */}
            {(isDrawTool || hasSelection) && <div className="h-4 w-px shrink-0 bg-border" />}

            {isDrawTool && (
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("canvas.strokeOptions")}
                        className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        <div
                          className="h-4 w-4 rounded-full border border-border shadow-sm"
                          style={{
                            backgroundColor: resolvePresetHex(penColor) || "#000000",
                            opacity: activeTool === "highlighter" ? 0.85 : 1,
                          }}
                        />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("canvas.strokeOptions")}</TooltipContent>
                </Tooltip>
                <PopoverContent
                  align="center"
                  sideOffset={8}
                  className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-primary" />
                      {t("canvas.color")}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                      {penWidth}px
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CANVAS_COLOR_PRESETS.map((preset) => {
                      const isSelected = penColor === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onPenColorChange(preset.id)}
                          aria-label={`${t("canvas.color")} ${preset.id}`}
                          style={{ backgroundColor: preset.hex }}
                          className={`h-5 w-5 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                            isSelected
                              ? "ring-2 ring-primary ring-offset-1 scale-110 border-primary"
                              : "border-transparent hover:scale-110 opacity-85 hover:opacity-100"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 text-white drop-shadow-sm" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-border/60">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("canvas.strokeWidth")}
                      </span>
                      <span className="text-[11px] font-medium text-foreground tabular-nums">
                        {penWidth}px
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-3.5 w-3.5 rounded-full border border-border/70 shadow-sm shrink-0"
                        style={{
                          backgroundColor: resolvePresetHex(penColor) || "#000000",
                          opacity: activeTool === "highlighter" ? 0.85 : 1,
                        }}
                      />
                      <Slider
                        min={activeTool === "highlighter" ? 8 : 1}
                        max={activeTool === "highlighter" ? 36 : 16}
                        step={1}
                        value={[penWidth]}
                        onValueChange={([w]) => onPenWidthChange(w)}
                        className={sliderCls}
                      />
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {selectedNodes.length > 0 && !isDrawTool && (
              <>
                <Popover>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("canvas.color")}
                          className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          {activeNodeColorHex ? (
                            <div
                              className="h-4 w-4 rounded-full border border-border shadow-sm"
                              style={{ backgroundColor: activeNodeColorHex }}
                            />
                          ) : (
                            <Palette className="h-4 w-4" />
                          )}
                        </Button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("canvas.color")}</TooltipContent>
                  </Tooltip>
                  <PopoverContent
                    align="center"
                    sideOffset={8}
                    className="w-60 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-primary" />
                        {t("canvas.color")}
                      </span>
                      {sharedNodeColor && (
                        <button
                          type="button"
                          onClick={() => onSetSelectionColor(undefined)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          <span>{t("canvas.clearColor")}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetSelectionColor(undefined)}
                        aria-label={t("canvas.clearColor")}
                        className={`h-5 w-5 rounded-full border border-border bg-background transition-transform cursor-pointer flex items-center justify-center relative overflow-hidden ${
                          !sharedNodeColor
                            ? "ring-2 ring-primary ring-offset-1 scale-110"
                            : "hover:scale-110 opacity-85 hover:opacity-100"
                        }`}
                      >
                        <span className="block w-6 h-[1.5px] bg-destructive/80 -rotate-45 pointer-events-none" />
                      </button>
                      {CANVAS_COLOR_PRESETS.map((preset) => {
                        const isColorActive = sharedNodeColor === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onSetSelectionColor(preset.id)}
                            aria-label={`${t("canvas.color")} ${preset.id}`}
                            style={{ backgroundColor: preset.hex }}
                            className={`h-5 w-5 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                              isColorActive
                                ? "ring-2 ring-primary ring-offset-1 scale-110 border-primary"
                                : "border-transparent hover:scale-110 opacity-85 hover:opacity-100"
                            }`}
                          >
                            {isColorActive && <Check className="w-3 h-3 text-white drop-shadow-sm" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>

                {allSelectedAreText && (
                  <DropdownMenu>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            className={`h-8 px-2.5 shrink-0 flex items-center justify-center gap-1 rounded-full md:rounded-full text-xs md:text-sm ${
                              currentTextShape !== "card"
                                ? "text-primary font-medium"
                                : "font-normal text-foreground"
                            }`}
                            onMouseDown={(e) => e.preventDefault()}
                          >
                            <CanvasShapeGlyph shape={currentTextShape} className="h-3.5 w-3.5 shrink-0 opacity-80" />
                            <span className="capitalize">{t(`canvas.shape_${currentTextShape}`)}</span>
                            <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
                          </Button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">{t("canvas.cardShape")}</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent
                      align="start"
                      className="w-52 max-h-80 overflow-y-auto rounded-xl p-1.5 shadow-md"
                    >
                      {ALL_CANVAS_NODE_SHAPES.map((shape) => {
                        const isItemActive = currentTextShape === shape;
                        return (
                          <DropdownMenuItem
                            key={shape}
                            onClick={() => onSetNodesShape(shape)}
                            className={`gap-2.5 cursor-pointer py-1.5 px-2.5 rounded-lg text-[13px] flex items-center justify-between ${
                              isItemActive
                                ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                                : ""
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <CanvasShapeGlyph shape={shape} className="h-4 w-4 shrink-0 text-current opacity-85" />
                              <span className="truncate">{t(`canvas.shape_${shape}`)}</span>
                            </span>
                            {isItemActive && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onCopySelection}
                      aria-label={t("canvas.copy")}
                      className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                    >
                      <CopyIcon className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{`${t("canvas.copy")} (Ctrl+C)`}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onCutSelection}
                      aria-label={t("canvas.cut")}
                      className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                    >
                      <CutIcon className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{`${t("canvas.cut")} (Ctrl+X)`}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onDuplicateSelection}
                      aria-label={t("canvas.duplicate")}
                      className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                    >
                      <CopyPlus className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{`${t("canvas.duplicate")} (Ctrl+D)`}</TooltipContent>
                </Tooltip>
              </>
            )}

            {selectedEdge && !isDrawTool && (
              <>
                <Popover>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("canvas.color")}
                          className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          {activeEdgeColorHex ? (
                            <div
                              className="h-4 w-4 rounded-full border border-border shadow-sm"
                              style={{ backgroundColor: activeEdgeColorHex }}
                            />
                          ) : (
                            <Palette className="h-4 w-4" />
                          )}
                        </Button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("canvas.color")}</TooltipContent>
                  </Tooltip>
                  <PopoverContent
                    align="center"
                    sideOffset={8}
                    className="w-60 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-2.5"
                  >
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-primary" />
                      {t("canvas.color")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetEdgeColor(undefined)}
                        aria-label={t("canvas.clearColor")}
                        className={`h-5 w-5 rounded-full border border-border bg-background transition-transform cursor-pointer flex items-center justify-center relative overflow-hidden ${
                          !selectedEdge.color
                            ? "ring-2 ring-primary ring-offset-1 scale-110"
                            : "hover:scale-110 opacity-85 hover:opacity-100"
                        }`}
                      >
                        <span className="block w-6 h-[1.5px] bg-destructive/80 -rotate-45 pointer-events-none" />
                      </button>
                      {CANVAS_COLOR_PRESETS.map((preset) => {
                        const isColorActive = selectedEdge.color === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onSetEdgeColor(preset.id)}
                            aria-label={`${t("canvas.color")} ${preset.id}`}
                            style={{ backgroundColor: preset.hex }}
                            className={`h-5 w-5 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                              isColorActive
                                ? "ring-2 ring-primary ring-offset-1 scale-110 border-primary"
                                : "border-transparent hover:scale-110 opacity-85 hover:opacity-100"
                            }`}
                          >
                            {isColorActive && <Check className="w-3 h-3 text-white drop-shadow-sm" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>

                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          className={`h-8 px-2.5 shrink-0 flex items-center justify-center gap-1 rounded-full md:rounded-full text-xs md:text-sm ${
                            selectedEdge.style && selectedEdge.style !== "bezier"
                              ? "text-primary font-medium"
                              : "font-normal text-foreground"
                          }`}
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          <span>{t(`canvas.edge_${selectedEdge.style || "bezier"}`)}</span>
                          <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("canvas.edgeStyle")}</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="start" className="w-44 rounded-xl p-1.5 shadow-md">
                    {(["bezier", "straight", "step"] as CanvasEdgeStyle[]).map((style) => {
                      const isItemActive = (selectedEdge.style || "bezier") === style;
                      return (
                        <DropdownMenuItem
                          key={style}
                          onClick={() => onSetEdgeStyle(style)}
                          className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
                            isItemActive
                              ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                              : ""
                          }`}
                        >
                          <span>{t(`canvas.edge_${style}`)}</span>
                          {isItemActive && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("canvas.toggleArrow")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onCycleEdgeArrow}
                      className={toolBtnCls(false)}
                    >
                      {selectedEdge.fromEnd === "arrow" ? (
                        <ArrowLeftRight className="h-4 w-4" />
                      ) : selectedEdge.toEnd === "none" ? (
                        <Minus className="h-4 w-4" />
                      ) : (
                        <ArrowRightIcon className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("canvas.toggleArrow")}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("canvas.toggleDashed")}
                      aria-pressed={Boolean(selectedEdge.dashed)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onToggleEdgeDashed}
                      className={toolBtnCls(Boolean(selectedEdge.dashed))}
                    >
                      <span className="text-xs font-mono font-bold">- -</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("canvas.toggleDashed")}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("canvas.editEdgeLabel")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onEditEdgeLabel}
                      className={toolBtnCls(Boolean(selectedEdge.label))}
                    >
                      <PencilIcon className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("canvas.editEdgeLabel")}</TooltipContent>
                </Tooltip>
              </>
            )}

            <div className="h-4 w-px shrink-0 bg-border" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={!hasSelection}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onDeleteSelection}
                  aria-label={t("canvas.deleteSelection")}
                  className="h-8 w-8 rounded-full md:h-8 md:w-8 md:rounded-full text-foreground"
                >
                  <TrashIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{`${t("canvas.deleteSelection")} (Del)`}</TooltipContent>
            </Tooltip>
          </>
        )}
      </div>
    </div>
  );
});
