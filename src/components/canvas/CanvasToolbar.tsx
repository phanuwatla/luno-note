import React from "react";
import {
  Hand,
  FilePlus2,
  StickyNote,
  SquareDashed,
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
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  Columns3,
  Rows3,
  LayoutGrid,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  StretchHorizontal,
  StretchVertical,
  Image as ImageLucide,
  ImagePlus,
  Images,
  Sticker,
  Upload,
} from "@/components/shared/AppIcon";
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
import { ColorPickerPanel } from "@/components/shared/ColorPickerPanel";
import { TextColorIcon } from "@/components/icons/TextColorIcon";
import { FONT_OPTIONS, useAppSettings, useCustomFonts } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import { formatShortcutCompact, getEffectiveShortcut } from "@/lib/shortcuts";
import {
  ANNOTATION_FONT_SIZES,
  ANNOTATION_HIGHLIGHT_COLORS,
  ANNOTATION_STROKE_COLORS,
  ANNOTATION_TOOL_DEFAULTS,
  ANNOTATION_TOOL_RANGES,
} from "@/lib/annotationPresets";
import { CANVAS_COLOR_PRESETS, type CanvasGroupLayoutAction } from "@/lib/canvas/canvasGeometry";
import { isCanvasStickerNode } from "@/lib/canvas/canvasSchema";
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
  CanvasStroke,
  CanvasTextAlign,
  CanvasVerticalAlign,
} from "@/lib/canvas/canvasTypes";

export type CanvasTool =
  | "select"
  | "hand"
  | "text"
  | "sticky"
  | "group"
  | "shape"
  | "pen"
  | "highlighter"
  | "eraser";

export type CanvasNodeStylePatch = Partial<
  Pick<
    CanvasNode,
    "borderColor" | "borderWidth" | "noStroke" | "fillColor" | "fillOpacity" | "textColor"
  >
>;

export type CanvasStrokeStylePatch = Partial<
  Pick<CanvasStroke, "color" | "width" | "fillColor" | "fillOpacity" | "noStroke">
>;

interface CanvasToolbarProps {
  activeTool: CanvasTool;
  activeInsertShape: CanvasNodeShape;
  onSelectTool: (tool: CanvasTool) => void;
  onSelectInsertShape: (shape: CanvasNodeShape) => void;
  onOpenFilePicker: () => void;
  onOpenImageUrlDialog?: () => void;
  onOpenWorkspaceImagePicker?: () => void;
  onTriggerUploadImage?: () => void;
  isStickerPanelOpen?: boolean;
  onToggleStickerPanel?: () => void;
  onOpenLinkDialog: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  penColor: CanvasColor;
  defaultPenColor: string;
  onPenColorChange: (color: CanvasColor) => void;
  penWidth: number;
  onPenWidthChange: (width: number) => void;
  shapeBorderColor: string | null;
  onShapeBorderColorChange: (color: string | null) => void;
  shapeBorderWidth: number;
  onShapeBorderWidthChange: (width: number) => void;
  shapeNoStroke: boolean;
  onShapeNoStrokeChange: (noStroke: boolean) => void;
  shapeFillColor: string | null;
  onShapeFillColorChange: (color: string | null) => void;
  shapeFillOpacity: number;
  onShapeFillOpacityChange: (opacity: number) => void;
  highlightColor: CanvasColor;
  onHighlightColorChange: (color: CanvasColor) => void;
  highlightWidth: number;
  onHighlightWidthChange: (width: number) => void;
  eraserWidth: number;
  onEraserWidthChange: (width: number) => void;
  activeTextFontSize: number;
  onTextFontSizeChange: (size: number) => void;
  activeFontFamily: string | undefined;
  onFontFamilyChange: (fontId: string | undefined) => void;
  activeTextColor: string | undefined;
  onTextColorChange: (color: string | undefined) => void;
  activeTextAlign: CanvasTextAlign;
  onTextAlignChange: (align: CanvasTextAlign) => void;
  activeVerticalAlign: CanvasVerticalAlign;
  onVerticalAlignChange: (align: CanvasVerticalAlign) => void;
  selectedNodes: CanvasNode[];
  selectedEdge: CanvasEdge | null;
  selectedStroke: CanvasStroke | null;
  onUpdateSelectedStroke: (patch: CanvasStrokeStylePatch) => void;
  onUpdateSelectedNodesStyle: (patch: CanvasNodeStylePatch) => void;
  onSetSelectionColor: (color: CanvasColor | undefined) => void;
  onSetNodesShape: (shape: CanvasNodeShape) => void;
  selectedGroupChildCount: number;
  onArrangeGroupChildren: (action: CanvasGroupLayoutAction) => void;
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
  activeInsertShape,
  onSelectTool,
  onSelectInsertShape,
  onOpenFilePicker,
  onOpenImageUrlDialog,
  onOpenWorkspaceImagePicker,
  onTriggerUploadImage,
  isStickerPanelOpen = false,
  onToggleStickerPanel,
  onOpenLinkDialog,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  penColor,
  defaultPenColor,
  onPenColorChange,
  penWidth,
  onPenWidthChange,
  shapeBorderColor,
  onShapeBorderColorChange,
  shapeBorderWidth,
  onShapeBorderWidthChange,
  shapeNoStroke,
  onShapeNoStrokeChange,
  shapeFillColor,
  onShapeFillColorChange,
  shapeFillOpacity,
  onShapeFillOpacityChange,
  highlightColor,
  onHighlightColorChange,
  highlightWidth,
  onHighlightWidthChange,
  eraserWidth,
  onEraserWidthChange,
  activeTextFontSize,
  onTextFontSizeChange,
  activeFontFamily,
  onFontFamilyChange,
  activeTextColor,
  onTextColorChange,
  activeTextAlign,
  onTextAlignChange,
  activeVerticalAlign,
  onVerticalAlignChange,
  selectedNodes,
  selectedEdge,
  selectedStroke,
  onUpdateSelectedStroke,
  onUpdateSelectedNodesStyle,
  onSetSelectionColor,
  onSetNodesShape,
  selectedGroupChildCount,
  onArrangeGroupChildren,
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
  const { customFonts } = useCustomFonts();
  const pack = settings.iconPack || "lucide";

  const SelectIcon = getToolbarIcon("select", pack, MousePointer2);
  const TextIcon = getToolbarIcon("textBox", pack, Type);
  const ImageIcon = getToolbarIcon("image", pack, ImageLucide);
  const StickerIcon = getToolbarIcon("sticker", pack, Sticker);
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
    `h-8 w-8 rounded-lg ${active ? "text-primary font-medium" : "text-foreground"}`;

  const sliderCls =
    "py-1 cursor-pointer [&>span:first-child]:h-1.5 [&>span:first-child]:bg-border [&_[role=slider]]:h-4 [&_[role=slider]]:w-4 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:shadow-sm";

  const isInsertShapeToolContext = activeTool === "shape";

  const hasSelection =
    selectedNodes.length > 0 || Boolean(selectedEdge) || Boolean(selectedStroke);
  const isDrawOrEraseTool =
    activeTool === "pen" ||
    activeTool === "highlighter" ||
    activeTool === "eraser" ||
    isInsertShapeToolContext;

  const isHighlighterContext =
    activeTool === "highlighter" ||
    (activeTool === "select" && selectedStroke?.tool === "highlighter");
  const isEraserContext = activeTool === "eraser";
  const isTextToolContext = activeTool === "text";
  const isStrokeOrVectorShapeContext =
    activeTool === "pen" ||
    (activeTool === "select" &&
      Boolean(selectedStroke) &&
      selectedStroke?.tool !== "highlighter");
  const isFillableVectorShapeContext =
    activeTool === "select" &&
    (selectedStroke?.tool === "rectangle" || selectedStroke?.tool === "circle");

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
            data-active={active ? "true" : "false"}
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

  const resolvePresetHex = (colorId: CanvasColor | undefined | null): string | null => {
    if (!colorId || colorId === "none") return null;
    return CANVAS_COLOR_PRESETS.find((c) => c.id === colorId)?.hex || colorId;
  };

  const isSelectedStrokeEditable =
    activeTool === "select" && Boolean(selectedStroke) && selectedStroke?.tool !== "highlighter";

  const activeStrokeColorHex =
    resolvePresetHex(isSelectedStrokeEditable ? selectedStroke?.color : penColor) || defaultPenColor;
  const activeStrokeWidth = isSelectedStrokeEditable
    ? Math.max(ANNOTATION_TOOL_RANGES.penWidth.min, Math.round(selectedStroke!.width))
    : penWidth;
  const activeNoStroke = isSelectedStrokeEditable
    ? Boolean(selectedStroke?.noStroke)
    : shapeNoStroke;
  const activeFillColorHex = isSelectedStrokeEditable
    ? resolvePresetHex(selectedStroke?.fillColor)
    : shapeFillColor;
  const activeFillOpacity = isSelectedStrokeEditable
    ? selectedStroke?.fillOpacity ?? 100
    : shapeFillOpacity;

  const activeHighlightColorHex =
    resolvePresetHex(
      activeTool === "select" && selectedStroke?.tool === "highlighter"
        ? selectedStroke.color
        : highlightColor
    ) || ANNOTATION_TOOL_DEFAULTS.highlightColor;
  const activeHighlightWidth =
    activeTool === "select" && selectedStroke?.tool === "highlighter"
      ? Math.max(ANNOTATION_TOOL_RANGES.highlightWidth.min, Math.round(selectedStroke.width))
      : highlightWidth;

  const handleStrokeColorSelect = (color: string) => {
    onPenColorChange(color);
    onShapeNoStrokeChange(false);
    if (isSelectedStrokeEditable) {
      onUpdateSelectedStroke({ color, noStroke: false });
    }
  };

  const handleStrokeWidthSelect = (width: number) => {
    onPenWidthChange(width);
    if (isSelectedStrokeEditable) {
      onUpdateSelectedStroke({ width });
    }
  };

  const handleVectorNoStroke = () => {
    onShapeNoStrokeChange(true);
    if (isSelectedStrokeEditable) {
      onUpdateSelectedStroke({ noStroke: true });
    }
  };

  const handleVectorFillColor = (color: string | null) => {
    onShapeFillColorChange(color);
    if (isSelectedStrokeEditable) {
      onUpdateSelectedStroke({ fillColor: color });
    }
  };

  const handleVectorFillOpacity = (opacity: number) => {
    onShapeFillOpacityChange(opacity);
    if (isSelectedStrokeEditable) {
      onUpdateSelectedStroke({ fillOpacity: opacity });
    }
  };

  const handleHighlightColorSelect = (color: string) => {
    onHighlightColorChange(color);
    if (activeTool === "select" && selectedStroke?.tool === "highlighter") {
      onUpdateSelectedStroke({ color });
    }
  };

  const handleHighlightWidthSelect = (width: number) => {
    onHighlightWidthChange(width);
    if (activeTool === "select" && selectedStroke?.tool === "highlighter") {
      onUpdateSelectedStroke({ width });
    }
  };

  const allSelectedAreStickers =
    selectedNodes.length > 0 && selectedNodes.every((n) => isCanvasStickerNode(n));
  const colorableSelectedNodes = selectedNodes.filter((n) => !isCanvasStickerNode(n));
  const sharedNodeColor: CanvasColor | undefined =
    colorableSelectedNodes.length > 0 &&
    colorableSelectedNodes.every((n) => n.color === colorableSelectedNodes[0].color)
      ? colorableSelectedNodes[0].color
      : undefined;
  const activeNodeColorHex = resolvePresetHex(sharedNodeColor);
  const activeEdgeColorHex = resolvePresetHex(selectedEdge?.color);
  const allSelectedAreText =
    selectedNodes.length > 0 && selectedNodes.every((n) => n.type === "text");
  const allSelectedAreShapeCards =
    allSelectedAreText &&
    selectedNodes.every((n) => n.shape && n.shape !== "card" && n.shape !== "sticky");
  const currentTextShape: CanvasNodeShape =
    allSelectedAreText &&
    selectedNodes.every((n) => (n.shape || "card") === (selectedNodes[0].shape || "card"))
      ? selectedNodes[0].shape || "card"
      : "card";

  // Selected diagram shape card border & fill properties
  const firstSelectedNode = selectedNodes[0];
  const nodeBorderHex =
    resolvePresetHex(firstSelectedNode?.borderColor || firstSelectedNode?.color) || defaultPenColor;
  const nodeNoStroke = Boolean(firstSelectedNode?.noStroke);
  const nodeBorderWidth = Math.max(1, Math.round(firstSelectedNode?.borderWidth ?? 2));
  const nodeFillHex =
    firstSelectedNode?.fillColor === "none"
      ? null
      : resolvePresetHex(firstSelectedNode?.fillColor || firstSelectedNode?.color);
  const nodeFillOpacity = firstSelectedNode?.fillOpacity ?? 100;

  const resolvedTextColorHex = resolvePresetHex(activeTextColor) || defaultPenColor;

  const insertShapeBorderHex = resolvePresetHex(shapeBorderColor) || defaultPenColor;
  const insertShapeFillHex = shapeFillColor === "none" ? null : resolvePresetHex(shapeFillColor);

  const hasContextualControls =
    isInsertShapeToolContext ||
    isStrokeOrVectorShapeContext ||
    isHighlighterContext ||
    isEraserContext ||
    isTextToolContext ||
    hasSelection;

  const renderFontFamilyDropdown = () => {
    const defaultFontId = settings.editorFontFamily || settings.fontFamily || "inter";
    const resolvedFontId = activeFontFamily || defaultFontId;
    const matchedBuiltIn = FONT_OPTIONS.find((f) => f.id === resolvedFontId);
    const matchedCustom = customFonts?.find((f) => f.id === resolvedFontId);
    const activeFontLabel = matchedCustom
      ? matchedCustom.name
      : matchedBuiltIn
      ? t(matchedBuiltIn.nameKey)
      : resolvedFontId;

    return (
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={t("editor.fontFamily")}
                className="h-8 max-w-[104px] shrink-0 px-2 py-0 flex items-center justify-center gap-1 rounded-lg text-xs font-normal text-foreground"
                onMouseDown={(e) => e.preventDefault()}
              >
                <span className="truncate text-xs font-normal">{activeFontLabel}</span>
                <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("editor.fontFamily")}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent
          align="start"
          className="w-56 max-h-80 overflow-y-auto rounded-xl p-1.5 shadow-md"
        >
          {customFonts && customFonts.length > 0 && (
            <div className="mb-1.5 pb-1.5 border-b border-border/60">
              <div className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {t("settings.customFonts")}
              </div>
              {customFonts.map((font) => {
                const isCurrent = resolvedFontId === font.id;
                return (
                  <DropdownMenuItem
                    key={font.id}
                    onClick={() => onFontFamilyChange(font.id)}
                    style={{ fontFamily: font.css }}
                    className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
                      isCurrent
                        ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                        : ""
                    }`}
                  >
                    <span className="truncate">{font.name}</span>
                    {isCurrent && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
                  </DropdownMenuItem>
                );
              })}
            </div>
          )}
          {FONT_OPTIONS.map((font) => {
            const isCurrent = resolvedFontId === font.id;
            return (
              <DropdownMenuItem
                key={font.id}
                onClick={() =>
                  onFontFamilyChange(font.id === defaultFontId ? undefined : font.id)
                }
                style={{ fontFamily: font.css }}
                className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
                  isCurrent
                    ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                    : ""
                }`}
              >
                <span className="truncate">{t(font.nameKey)}</span>
                {isCurrent && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderFontSizeDropdown = () => (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              aria-label={t("editor.fontSize")}
              className="h-8 w-[44px] shrink-0 px-1 py-0 flex items-center justify-center gap-1 rounded-lg text-xs font-normal text-foreground"
              onMouseDown={(e) => e.preventDefault()}
            >
              <span className="text-xs font-normal tabular-nums">{activeTextFontSize}</span>
              <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t("editor.fontSize")}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-40 max-h-72 overflow-y-auto rounded-xl p-1.5 shadow-md"
      >
        {ANNOTATION_FONT_SIZES.map((sz) => {
          const isCurrent = sz === activeTextFontSize;
          return (
            <DropdownMenuItem
              key={sz}
              onClick={() => onTextFontSizeChange(sz)}
              className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
                isCurrent
                  ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                  : ""
              }`}
            >
              <span>{`${sz}px`}</span>
              {isCurrent && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const renderTextColorPopover = () => (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("editor.textColor")}
              className="h-8 w-8 rounded-lg text-foreground"
              onMouseDown={(e) => e.preventDefault()}
            >
              <TextColorIcon color={activeTextColor} className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t("editor.textColor")}</TooltipContent>
      </Tooltip>
      <PopoverContent
        data-canvas-popover="true"
        align="start"
        sideOffset={8}
        className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
      >
        <ColorPickerPanel
          title={t("editor.textColor")}
          value={activeTextColor ? resolvedTextColorHex : ""}
          fallbackColor={defaultPenColor}
          emptyDisplayLabel={t("editor.defaultColor")}
          placeholder={defaultPenColor.toUpperCase()}
          onChange={(hex) => onTextColorChange(hex)}
          onEmptyInput={() => onTextColorChange(undefined)}
          presets={ANNOTATION_STROKE_COLORS}
          showPresetsLabel
          resetAction={{
            label: t("editor.defaultColor"),
            onClick: () => onTextColorChange(undefined),
          }}
        />
      </PopoverContent>
    </Popover>
  );

  const renderTextAlignPopover = () => {
    const ActiveAlignIcon =
      activeTextAlign === "left"
        ? AlignLeft
        : activeTextAlign === "right"
        ? AlignRight
        : AlignCenter;

    const horizontalOptions: Array<{
      value: CanvasTextAlign;
      label: string;
      icon: React.ReactNode;
    }> = [
      { value: "left", label: t("editor.alignLeft"), icon: <AlignLeft className="h-3.5 w-3.5" /> },
      { value: "center", label: t("editor.alignCenter"), icon: <AlignCenter className="h-3.5 w-3.5" /> },
      { value: "right", label: t("editor.alignRight"), icon: <AlignRight className="h-3.5 w-3.5" /> },
    ];

    const verticalOptions: Array<{
      value: CanvasVerticalAlign;
      label: string;
      icon: React.ReactNode;
    }> = [
      {
        value: "top",
        label: t("canvas.alignTop"),
        icon: <AlignVerticalJustifyStart className="h-3.5 w-3.5" />,
      },
      {
        value: "middle",
        label: t("canvas.alignMiddle"),
        icon: <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />,
      },
      {
        value: "bottom",
        label: t("canvas.alignBottom"),
        icon: <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />,
      },
    ];

    return (
      <Popover>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={t("editor.textAlign")}
                className="h-8 w-[40px] shrink-0 px-1 py-0 flex items-center justify-center gap-0.5 rounded-lg text-foreground"
                onMouseDown={(e) => e.preventDefault()}
              >
                <ActiveAlignIcon className="h-4 w-4" />
                <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("editor.textAlign")}</TooltipContent>
        </Tooltip>
        <PopoverContent
          data-canvas-popover="true"
          align="center"
          sideOffset={8}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="w-44 p-2.5 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-2.5"
        >
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-muted-foreground">
              {t("editor.textAlign")}
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-0.5">
              {horizontalOptions.map((opt) => {
                const isActive = activeTextAlign === opt.value;
                return (
                  <Tooltip key={opt.value}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onTextAlignChange(opt.value)}
                        aria-label={opt.label}
                        aria-pressed={isActive}
                        className={`flex h-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary/15 text-primary shadow-sm"
                            : "text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        }`}
                      >
                        {opt.icon}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{opt.label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-border/60 pt-2">
            <div className="text-[11px] font-medium text-muted-foreground">
              {t("canvas.verticalAlign")}
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-0.5">
              {verticalOptions.map((opt) => {
                const isActive = activeVerticalAlign === opt.value;
                return (
                  <Tooltip key={opt.value}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onVerticalAlignChange(opt.value)}
                        aria-label={opt.label}
                        aria-pressed={isActive}
                        className={`flex h-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary/15 text-primary shadow-sm"
                            : "text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        }`}
                      >
                        {opt.icon}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{opt.label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    );
  };

  const isSingleGroupSelected =
    selectedNodes.length === 1 && selectedNodes[0].type === "group";

  const renderGroupArrangePopover = () => {
    const sections: Array<{
      key: string;
      label: string;
      cols: 2 | 3;
      minItems: number;
      items: Array<{ action: CanvasGroupLayoutAction; label: string; icon: React.ReactNode }>;
    }> = [
      {
        key: "align-h",
        label: t("editor.textAlign"),
        cols: 3,
        minItems: 1,
        items: [
          { action: "alignLeft", label: t("editor.alignLeft"), icon: <AlignStartVertical className="h-3.5 w-3.5" /> },
          { action: "alignCenter", label: t("editor.alignCenter"), icon: <AlignCenterVertical className="h-3.5 w-3.5" /> },
          { action: "alignRight", label: t("editor.alignRight"), icon: <AlignEndVertical className="h-3.5 w-3.5" /> },
        ],
      },
      {
        key: "align-v",
        label: t("canvas.verticalAlign"),
        cols: 3,
        minItems: 1,
        items: [
          { action: "alignTop", label: t("canvas.alignTop"), icon: <AlignStartHorizontal className="h-3.5 w-3.5" /> },
          { action: "alignMiddle", label: t("canvas.alignMiddle"), icon: <AlignCenterHorizontal className="h-3.5 w-3.5" /> },
          { action: "alignBottom", label: t("canvas.alignBottom"), icon: <AlignEndHorizontal className="h-3.5 w-3.5" /> },
        ],
      },
      {
        key: "arrange",
        label: t("canvas.arrange"),
        cols: 3,
        minItems: 1,
        items: [
          { action: "arrangeRow", label: t("canvas.arrangeRow"), icon: <Columns3 className="h-3.5 w-3.5" /> },
          { action: "arrangeColumn", label: t("canvas.arrangeColumn"), icon: <Rows3 className="h-3.5 w-3.5" /> },
          { action: "arrangeGrid", label: t("canvas.arrangeGrid"), icon: <LayoutGrid className="h-3.5 w-3.5" /> },
        ],
      },
      {
        key: "distribute",
        label: t("canvas.distribute"),
        cols: 2,
        minItems: 2,
        items: [
          { action: "distributeHorizontal", label: t("canvas.distributeHorizontal"), icon: <AlignHorizontalSpaceAround className="h-3.5 w-3.5" /> },
          { action: "distributeVertical", label: t("canvas.distributeVertical"), icon: <AlignVerticalSpaceAround className="h-3.5 w-3.5" /> },
        ],
      },
      {
        key: "justify",
        label: t("canvas.justify"),
        cols: 2,
        minItems: 1,
        items: [
          { action: "justifyHorizontally", label: t("canvas.justifyHorizontally"), icon: <StretchHorizontal className="h-3.5 w-3.5" /> },
          { action: "justifyVertically", label: t("canvas.justifyVertically"), icon: <StretchVertical className="h-3.5 w-3.5" /> },
        ],
      },
    ];

    return (
      <Popover>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={t("canvas.groupArrange")}
                className="h-8 w-[40px] shrink-0 px-1 py-0 flex items-center justify-center gap-0.5 rounded-lg text-foreground"
                onMouseDown={(e) => e.preventDefault()}
              >
                <AlignCenterVertical className="h-4 w-4" />
                <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("canvas.groupArrange")}</TooltipContent>
        </Tooltip>
        <PopoverContent
          data-canvas-popover="true"
          align="center"
          sideOffset={8}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="w-48 p-2.5 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-2.5"
        >
          {sections.map((section, idx) => (
            <div
              key={section.key}
              className={idx > 0 ? "space-y-1.5 border-t border-border/60 pt-2" : "space-y-1.5"}
            >
              <div className="text-[11px] font-medium text-muted-foreground">{section.label}</div>
              <div
                className={`grid gap-1 rounded-lg bg-muted/60 p-0.5 ${
                  section.cols === 2 ? "grid-cols-2" : "grid-cols-3"
                }`}
              >
                {section.items.map((item) => {
                  const isDisabled = selectedGroupChildCount < section.minItems;
                  return (
                    <Tooltip key={item.action}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          disabled={isDisabled}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => onArrangeGroupChildren(item.action)}
                          aria-label={item.label}
                          className="flex h-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
                        >
                          {item.icon}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">{item.label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          ))}
        </PopoverContent>
      </Popover>
    );
  };

  const renderStrokeAndBorderPopover = ({
    fillable,
    colorHex,
    noStroke,
    width,
    onColor,
    onNoStroke,
    onWidth,
  }: {
    fillable: boolean;
    colorHex: string;
    noStroke: boolean;
    width: number;
    onColor: (color: string) => void;
    onNoStroke: () => void;
    onWidth: (w: number) => void;
  }) => (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={fillable ? t("editor.borderColorWidth") : t("editor.strokeColorWidth")}
              className="h-8 w-8 rounded-lg text-foreground"
              onMouseDown={(e) => e.preventDefault()}
            >
              {fillable ? (
                <div
                  className="h-4 w-4 rounded-full bg-transparent shadow-sm relative flex items-center justify-center overflow-hidden"
                  style={{
                    borderWidth: "2.5px",
                    borderStyle: noStroke ? "none" : "solid",
                    borderColor: colorHex === "#ffffff" ? "hsl(var(--border))" : colorHex,
                  }}
                >
                  {noStroke && (
                    <span className="block w-5 h-[1.5px] bg-destructive/80 -rotate-45 pointer-events-none" />
                  )}
                </div>
              ) : (
                <div
                  className="h-4 w-4 rounded-full border border-border shadow-sm"
                  style={{ backgroundColor: colorHex }}
                />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {fillable ? t("editor.borderColorWidth") : t("editor.strokeColorWidth")}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        data-canvas-popover="true"
        align="center"
        sideOffset={8}
        className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
      >
        <ColorPickerPanel
          title={fillable ? t("editor.borderColor") : t("editor.strokeColor")}
          value={noStroke ? "" : colorHex}
          fallbackColor={defaultPenColor}
          emptyDisplayLabel={t("editor.noStroke")}
          placeholder={defaultPenColor.toUpperCase()}
          onChange={onColor}
          presets={ANNOTATION_STROKE_COLORS}
          suppressPresetSelection={noStroke}
          leadingSwatch={
            fillable
              ? {
                  label: t("editor.noStroke"),
                  isActive: noStroke,
                  onClick: onNoStroke,
                }
              : undefined
          }
          resetAction={{
            label: t("editor.defaultColor"),
            onClick: () => onColor(defaultPenColor),
          }}
        >
          <div className="space-y-2.5 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {t("editor.strokeWidth")}
              </span>
              <span className="text-[11px] font-medium text-foreground tabular-nums">
                {width}px
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div
                className="h-3.5 w-3.5 rounded-full border border-border/70 shadow-sm shrink-0"
                style={{ backgroundColor: colorHex }}
              />
              <Slider
                min={ANNOTATION_TOOL_RANGES.penWidth.min}
                max={ANNOTATION_TOOL_RANGES.penWidth.max}
                step={ANNOTATION_TOOL_RANGES.penWidth.step}
                value={[width]}
                onValueChange={([w]) => onWidth(w)}
                className={sliderCls}
              />
            </div>
          </div>
        </ColorPickerPanel>
      </PopoverContent>
    </Popover>
  );

  const renderFillPopover = ({
    fillHex,
    fillOpacity,
    onFillColor,
    onFillOpacity,
  }: {
    fillHex: string | null;
    fillOpacity: number;
    onFillColor: (color: string | null) => void;
    onFillOpacity: (opacity: number) => void;
  }) => (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("editor.shapeFillColor")}
              className="h-8 w-8 rounded-lg text-foreground"
              onMouseDown={(e) => e.preventDefault()}
            >
              <div
                className="h-4 w-4 rounded-[4px] border border-border shadow-sm relative overflow-hidden flex items-center justify-center bg-background"
                style={
                  fillHex
                    ? {
                        backgroundColor: fillHex,
                        opacity: Math.max(0.2, fillOpacity / 100),
                      }
                    : undefined
                }
              >
                {!fillHex && (
                  <span className="block w-5 h-[1.5px] bg-destructive/80 -rotate-45 pointer-events-none" />
                )}
              </div>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t("editor.shapeFillColor")}</TooltipContent>
      </Tooltip>
      <PopoverContent
        data-canvas-popover="true"
        align="center"
        sideOffset={8}
        className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
      >
        <ColorPickerPanel
          title={t("editor.fillColor")}
          value={fillHex}
          fallbackColor="#000000"
          emptyDisplayLabel={t("editor.noFill")}
          placeholder={t("editor.noFill2")}
          onChange={(hex) => onFillColor(hex)}
          onEmptyInput={() => onFillColor(null)}
          leadingSwatch={{
            label: t("editor.noFill2"),
            isActive: !fillHex,
            onClick: () => onFillColor(null),
          }}
          presets={ANNOTATION_STROKE_COLORS}
          resetAction={{
            label: t("editor.noFillTransparent"),
            icon: "clear",
            onClick: () => onFillColor(null),
          }}
        >
          {fillHex && (
            <div className="space-y-2.5 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("editor.fillOpacity")}
                </span>
                <span className="text-[11px] font-medium text-foreground tabular-nums">
                  {fillOpacity}%
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div
                  className="h-3.5 w-3.5 rounded-[3px] border border-border/70 shadow-sm shrink-0"
                  style={{
                    backgroundColor: fillHex,
                    opacity: Math.max(0.2, fillOpacity / 100),
                  }}
                />
                <Slider
                  min={10}
                  max={100}
                  step={1}
                  value={[fillOpacity]}
                  onValueChange={([op]) => onFillOpacity(op)}
                  className={sliderCls}
                />
              </div>
            </div>
          )}
        </ColorPickerPanel>
      </PopoverContent>
    </Popover>
  );

  return (
    <div
      data-canvas-toolbar-wrapper="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 px-[clamp(0.75rem,2.5%,1.5rem)] py-2 bg-transparent select-none"
      style={{ fontFamily: "var(--app-font-family, inherit)" }}
    >
      <div
        data-editor-toolbar="true"
        data-canvas-toolbar="true"
        className="pointer-events-auto flex w-fit max-w-full items-center gap-0.5 overflow-x-auto no-scrollbar rounded-xl border border-border bg-secondary p-1"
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
                  className="h-8 w-8 rounded-lg"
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
                  className="h-8 w-8 rounded-lg"
                >
                  <RedoIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{`${t("canvas.redo")} (Ctrl+Y)`}</TooltipContent>
            </Tooltip>

            <div className="h-4 w-px shrink-0 bg-border" />
          </>
        )}

        {renderToolBtn("select", <SelectIcon className="h-4 w-4" />, t("canvas.toolSelect"), formatShortcutCompact(getEffectiveShortcut("canvasSelect", settings.customShortcuts)))}
        {renderToolBtn("hand", <Hand className="h-4 w-4" />, t("canvas.toolHand"), formatShortcutCompact(getEffectiveShortcut("canvasHand", settings.customShortcuts)))}

        {!readOnly && (
          <>
            <div className="h-4 w-px shrink-0 bg-border" />

            {renderToolBtn("text", <TextIcon className="h-4 w-4" />, t("canvas.toolTextCard"), formatShortcutCompact(getEffectiveShortcut("canvasTextCard", settings.customShortcuts)))}
            {renderToolBtn("sticky", <StickyNote className="h-4 w-4" />, t("canvas.toolSticky"), formatShortcutCompact(getEffectiveShortcut("canvasSticky", settings.customShortcuts)))}
            {renderToolBtn("group", <SquareDashed className="h-4 w-4" />, t("canvas.toolGroup"), formatShortcutCompact(getEffectiveShortcut("canvasGroup", settings.customShortcuts)))}

            <Popover open={shapePickerOpen} onOpenChange={setShapePickerOpen}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label={t("canvas.toolInsertShape")}
                      aria-pressed={isInsertShapeToolContext}
                      data-active={isInsertShapeToolContext ? "true" : "false"}
                      className={`h-8 w-[42px] shrink-0 px-1 py-0 flex items-center justify-center gap-1 rounded-lg text-xs ${
                        isInsertShapeToolContext || shapePickerOpen
                          ? "text-primary font-medium"
                          : "font-normal text-foreground"
                      }`}
                    >
                      <CanvasShapeGlyph shape={activeInsertShape} className="h-4 w-4 shrink-0" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("canvas.toolInsertShape")}</TooltipContent>
              </Tooltip>
              <PopoverContent
                data-canvas-popover="true"
                align="center"
                sideOffset={8}
                onCloseAutoFocus={(e) => e.preventDefault()}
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
                      {CANVAS_SHAPE_CATALOG.filter((item) => item.category === category).map((item) => {
                        const isItemActive = isInsertShapeToolContext && activeInsertShape === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setShapePickerOpen(false);
                              onSelectInsertShape(item.id);
                            }}
                            aria-label={t(`canvas.shape_${item.id}`)}
                            aria-pressed={isItemActive}
                            className={`group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-none cursor-pointer ${
                              isItemActive
                                ? "bg-primary/15 text-primary font-semibold hover:bg-primary/[0.18]"
                                : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <CanvasShapeGlyph
                                shape={item.id}
                                className="h-[18px] w-[18px] shrink-0 opacity-85 transition-opacity group-hover:opacity-100"
                              />
                              <span className="truncate font-medium">{t(`canvas.shape_${item.id}`)}</span>
                            </span>
                            {isItemActive && (
                              <Check className="h-3.5 w-3.5 stroke-[2.5] text-primary shrink-0" />
                            )}
                          </button>
                        );
                      })}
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

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label={t("editor.image")}
                      className={toolBtnCls(false)}
                    >
                      <ImageIcon className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("editor.image")}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuItem onClick={onOpenImageUrlDialog}>
                  <ImagePlus className="h-4 w-4" />
                  <span>{t("editor.insertImageByUrl")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onOpenWorkspaceImagePicker}>
                  <Images className="h-4 w-4" />
                  <span>{t("editor.insertImageFromWorkspace")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onTriggerUploadImage}>
                  <Upload className="h-4 w-4" />
                  <span>{t("editor.uploadImage")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {onToggleStickerPanel && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onToggleStickerPanel}
                    aria-label={t("sticker.insertSticker")}
                    aria-pressed={isStickerPanelOpen}
                    className={toolBtnCls(isStickerPanelOpen)}
                  >
                    <StickerIcon className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("sticker.insertSticker")}</TooltipContent>
              </Tooltip>
            )}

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

            {/* Annotation & Drawing Tools */}
            {renderToolBtn("pen", <PenIcon className="h-4 w-4" />, t("canvas.toolPen"), formatShortcutCompact(getEffectiveShortcut("canvasPen", settings.customShortcuts)))}
            {renderToolBtn("highlighter", <HighlightIcon className="h-4 w-4" />, t("canvas.toolHighlighter"), formatShortcutCompact(getEffectiveShortcut("canvasHighlighter", settings.customShortcuts)))}
            {renderToolBtn("eraser", <EraserIcon className="h-4 w-4" />, t("canvas.toolEraser"), formatShortcutCompact(getEffectiveShortcut("canvasEraser", settings.customShortcuts)))}

            {/* Contextual Controls: Insert Shape / Text / Highlighter / Eraser / Stroke / Card & Edge Selection */}
            {hasContextualControls && <div className="h-4 w-px shrink-0 bg-border" />}

            {isInsertShapeToolContext && (
              <>
                {renderStrokeAndBorderPopover({
                  fillable: true,
                  colorHex: insertShapeBorderHex,
                  noStroke: shapeNoStroke,
                  width: shapeBorderWidth,
                  onColor: (color) => {
                    onShapeBorderColorChange(color);
                    onShapeNoStrokeChange(false);
                  },
                  onNoStroke: () => onShapeNoStrokeChange(true),
                  onWidth: onShapeBorderWidthChange,
                })}
                {renderFillPopover({
                  fillHex: insertShapeFillHex,
                  fillOpacity: shapeFillOpacity,
                  onFillColor: (color) => onShapeFillColorChange(color === null ? "none" : color),
                  onFillOpacity: onShapeFillOpacityChange,
                })}
                {renderFontFamilyDropdown()}
                {renderTextAlignPopover()}
              </>
            )}

            {isTextToolContext && (
              <>
                {renderFontFamilyDropdown()}
                {renderFontSizeDropdown()}
                {renderTextColorPopover()}
                {renderTextAlignPopover()}
              </>
            )}

            {isStrokeOrVectorShapeContext && (
              <>
                {renderStrokeAndBorderPopover({
                  fillable: isFillableVectorShapeContext,
                  colorHex: activeStrokeColorHex,
                  noStroke: activeNoStroke,
                  width: activeStrokeWidth,
                  onColor: handleStrokeColorSelect,
                  onNoStroke: handleVectorNoStroke,
                  onWidth: handleStrokeWidthSelect,
                })}
                {isFillableVectorShapeContext &&
                  renderFillPopover({
                    fillHex: activeFillColorHex,
                    fillOpacity: activeFillOpacity,
                    onFillColor: handleVectorFillColor,
                    onFillOpacity: handleVectorFillOpacity,
                  })}
              </>
            )}

            {isHighlighterContext && (
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("editor.highlightColorSize")}
                        className="h-8 w-8 rounded-lg text-foreground"
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        <div
                          className="h-4 w-4 rounded-full border border-border shadow-sm"
                          style={{ backgroundColor: activeHighlightColorHex, opacity: 0.85 }}
                        />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("editor.highlightColorWidth")}</TooltipContent>
                </Tooltip>
                <PopoverContent
                  data-canvas-popover="true"
                  align="center"
                  sideOffset={8}
                  className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
                >
                  <ColorPickerPanel
                    title={t("editor.highlightColor")}
                    value={activeHighlightColorHex}
                    fallbackColor={ANNOTATION_TOOL_DEFAULTS.highlightColor}
                    onChange={handleHighlightColorSelect}
                    presets={ANNOTATION_HIGHLIGHT_COLORS}
                    resetAction={{
                      label: t("editor.defaultColor"),
                      onClick: () =>
                        handleHighlightColorSelect(ANNOTATION_TOOL_DEFAULTS.highlightColor),
                    }}
                  >
                    <div className="space-y-2.5 pt-2 border-t border-border/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t("editor.freehandWidth")}
                        </span>
                        <span className="text-[11px] font-medium text-foreground tabular-nums">
                          {activeHighlightWidth}px
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div
                          className="h-3.5 w-3.5 rounded-full border border-border/70 shadow-sm shrink-0"
                          style={{ backgroundColor: activeHighlightColorHex, opacity: 0.85 }}
                        />
                        <Slider
                          min={ANNOTATION_TOOL_RANGES.highlightWidth.min}
                          max={ANNOTATION_TOOL_RANGES.highlightWidth.max}
                          step={ANNOTATION_TOOL_RANGES.highlightWidth.step}
                          value={[activeHighlightWidth]}
                          onValueChange={([w]) => handleHighlightWidthSelect(w)}
                          className={sliderCls}
                        />
                      </div>
                    </div>
                  </ColorPickerPanel>
                </PopoverContent>
              </Popover>
            )}

            {isEraserContext && (
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={t("editor.eraserSize")}
                        className="h-8 px-2.5 rounded-lg text-xs text-foreground flex items-center gap-1.5"
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        <span
                          className="rounded-full border border-foreground/70 bg-background shrink-0"
                          style={{
                            width: `${Math.max(6, Math.min(16, Math.round(eraserWidth / 3)))}px`,
                            height: `${Math.max(6, Math.min(16, Math.round(eraserWidth / 3)))}px`,
                          }}
                        />
                        <span className="tabular-nums text-xs">{eraserWidth}</span>
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("editor.eraserSize")}</TooltipContent>
                </Tooltip>
                <PopoverContent
                  data-canvas-popover="true"
                  align="center"
                  sideOffset={8}
                  className="w-56 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {t("editor.eraserSize")}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                      {eraserWidth}px
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="h-3.5 w-3.5 rounded-full border border-foreground/60 bg-muted shrink-0" />
                    <Slider
                      min={ANNOTATION_TOOL_RANGES.eraserWidth.min}
                      max={ANNOTATION_TOOL_RANGES.eraserWidth.max}
                      step={ANNOTATION_TOOL_RANGES.eraserWidth.step}
                      value={[eraserWidth]}
                      onValueChange={([w]) => onEraserWidthChange(w)}
                      className={sliderCls}
                    />
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {selectedStroke && activeTool === "select" && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onDuplicateSelection}
                    aria-label={t("canvas.duplicate")}
                    className="h-8 w-8 rounded-lg text-foreground"
                  >
                    <CopyPlus className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{`${t("canvas.duplicate")} (Ctrl+D)`}</TooltipContent>
              </Tooltip>
            )}

            {selectedNodes.length > 0 && !isDrawOrEraseTool && (
              <>
                {allSelectedAreShapeCards ? (
                  <>
                    {renderStrokeAndBorderPopover({
                      fillable: true,
                      colorHex: nodeBorderHex,
                      noStroke: nodeNoStroke,
                      width: nodeBorderWidth,
                      onColor: (color) =>
                        onUpdateSelectedNodesStyle({ borderColor: color, noStroke: false }),
                      onNoStroke: () => onUpdateSelectedNodesStyle({ noStroke: true }),
                      onWidth: (w) => onUpdateSelectedNodesStyle({ borderWidth: w }),
                    })}
                    {renderFillPopover({
                      fillHex: nodeFillHex,
                      fillOpacity: nodeFillOpacity,
                      onFillColor: (color) =>
                        onUpdateSelectedNodesStyle({ fillColor: color === null ? "none" : color }),
                      onFillOpacity: (op) => onUpdateSelectedNodesStyle({ fillOpacity: op }),
                    })}
                  </>
                ) : !allSelectedAreStickers ? (
                  <Popover>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t("canvas.color")}
                            className="h-8 w-8 rounded-lg text-foreground"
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
                      data-canvas-popover="true"
                      align="center"
                      sideOffset={8}
                      className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
                    >
                      <ColorPickerPanel
                        title={t("canvas.color")}
                        value={activeNodeColorHex || ""}
                        fallbackColor="#3b82f6"
                        placeholder="#3B82F6"
                        headerAction={
                          sharedNodeColor ? (
                            <button
                              type="button"
                              onClick={() => onSetSelectionColor(undefined)}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                              <span>{t("canvas.clearColor")}</span>
                            </button>
                          ) : undefined
                        }
                        onChange={(hex) => onSetSelectionColor(hex)}
                        onEmptyInput={() => onSetSelectionColor(undefined)}
                        leadingSwatch={{
                          label: t("canvas.clearColor"),
                          isActive: !sharedNodeColor,
                          onClick: () => onSetSelectionColor(undefined),
                        }}
                        presets={CANVAS_COLOR_PRESETS.map((preset) => ({
                          value: preset.id,
                          color: preset.hex,
                          label: `${t("canvas.color")} ${preset.id}`,
                        }))}
                        activePresetValue={sharedNodeColor}
                        onPresetSelect={(presetId) => onSetSelectionColor(presetId)}
                      />
                    </PopoverContent>
                  </Popover>
                ) : null}

                {isSingleGroupSelected && renderGroupArrangePopover()}

                {allSelectedAreText && (
                  <>
                    {renderFontFamilyDropdown()}
                    {renderFontSizeDropdown()}
                    {renderTextColorPopover()}
                    {renderTextAlignPopover()}
                    <DropdownMenu>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              className={`h-8 px-2.5 shrink-0 flex items-center justify-center gap-1 rounded-lg text-xs ${
                                currentTextShape !== "card"
                                  ? "text-primary font-medium"
                                  : "font-normal text-foreground"
                              }`}
                              onMouseDown={(e) => e.preventDefault()}
                            >
                              <CanvasShapeGlyph
                                shape={currentTextShape}
                                className="h-3.5 w-3.5 shrink-0 opacity-80"
                              />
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
                                <CanvasShapeGlyph
                                  shape={shape}
                                  className="h-4 w-4 shrink-0 text-current opacity-85"
                                />
                                <span className="truncate">{t(`canvas.shape_${shape}`)}</span>
                              </span>
                              {isItemActive && (
                                <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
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
                      className="h-8 w-8 rounded-lg text-foreground"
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
                      className="h-8 w-8 rounded-lg text-foreground"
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
                      className="h-8 w-8 rounded-lg text-foreground"
                    >
                      <CopyPlus className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{`${t("canvas.duplicate")} (Ctrl+D)`}</TooltipContent>
                </Tooltip>
              </>
            )}

            {selectedEdge && !isDrawOrEraseTool && (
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
                          className="h-8 w-8 rounded-lg text-foreground"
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
                    data-canvas-popover="true"
                    align="center"
                    sideOffset={8}
                    className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md"
                  >
                    <ColorPickerPanel
                      title={t("canvas.color")}
                      value={activeEdgeColorHex || ""}
                      fallbackColor="#3b82f6"
                      placeholder="#3B82F6"
                      onChange={(hex) => onSetEdgeColor(hex)}
                      onEmptyInput={() => onSetEdgeColor(undefined)}
                      leadingSwatch={{
                        label: t("canvas.clearColor"),
                        isActive: !selectedEdge.color,
                        onClick: () => onSetEdgeColor(undefined),
                      }}
                      presets={CANVAS_COLOR_PRESETS.map((preset) => ({
                        value: preset.id,
                        color: preset.hex,
                        label: `${t("canvas.color")} ${preset.id}`,
                      }))}
                      activePresetValue={selectedEdge.color}
                      onPresetSelect={(presetId) => onSetEdgeColor(presetId)}
                    />
                  </PopoverContent>
                </Popover>

                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          className={`h-8 px-2.5 shrink-0 flex items-center justify-center gap-1.5 rounded-lg text-xs ${
                            selectedEdge.style && selectedEdge.style !== "bezier"
                              ? "text-primary font-medium"
                              : "font-normal text-foreground"
                          }`}
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          {(() => {
                            const activeStyle = selectedEdge.style || "bezier";
                            return (
                              <svg
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.65"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="h-3.5 w-3.5 shrink-0 opacity-85"
                                aria-hidden="true"
                              >
                                {activeStyle === "straight" ? (
                                  <path d="M2.5 13.5 L13.5 2.5" />
                                ) : activeStyle === "step" ? (
                                  <path d="M2.5 13.5 H8 V2.5 H13.5" />
                                ) : (
                                  <path d="M2.5 13.5 C8 13.5 8 2.5 13.5 2.5" />
                                )}
                              </svg>
                            );
                          })()}
                          <span>{t(`canvas.edge_${selectedEdge.style || "bezier"}`)}</span>
                          <ChevronDown className="h-2.5 w-2.5 opacity-50 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("canvas.edgeStyle")}</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent
                    align="start"
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    className="w-48 rounded-xl p-1.5 shadow-md"
                  >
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
                          <span className="flex min-w-0 items-center gap-2.5">
                            <svg
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.65"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-4 w-4 shrink-0 opacity-85"
                              aria-hidden="true"
                            >
                              {style === "straight" ? (
                                <path d="M2.5 13.5 L13.5 2.5" />
                              ) : style === "step" ? (
                                <path d="M2.5 13.5 H8 V2.5 H13.5" />
                              ) : (
                                <path d="M2.5 13.5 C8 13.5 8 2.5 13.5 2.5" />
                              )}
                            </svg>
                            <span className="truncate">{t(`canvas.edge_${style}`)}</span>
                          </span>
                          {isItemActive && (
                            <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />
                          )}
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
                      data-active={selectedEdge.dashed ? "true" : "false"}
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
                  className="h-8 w-8 rounded-lg text-foreground"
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
