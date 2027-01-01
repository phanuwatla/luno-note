import React, { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  EMOJI_CATEGORIES,
  ICON_COLOR_PALETTE,
  LUCIDE_ICON_CATEGORIES,
  TABLER_ICON_CATEGORIES,
  PHOSPHOR_ICON_CATEGORIES,
  PHOSPHOR_DUOTONE_ICON_CATEGORIES,
  REMIX_ICON_CATEGORIES,
  ICONOIR_ICON_CATEGORIES,
  formatCustomIconName,
  renderCustomIcon,
  type IconCategoryGroup,
  type IconPackId,
} from "@/lib/iconPacks";
import { Search, X, Check, Trash2, Smile, Palette, ChevronLeft, ChevronRight } from "@/components/shared/AppIcon";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { AppTabs } from "@/components/shared/AppTabs";
import { EmptyState } from "@/components/shared/EmptyState";
import { ColorPickerPanel } from "@/components/shared/ColorPickerPanel";
import { getContrastTextClass } from "@/lib/colorContrast";
import { useTranslation } from "@/hooks/useTranslation";

interface IconPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialIcon?: string;
  initialColor?: string;
  onSelectIcon: (icon: string, color?: string) => void;
  onRemoveIcon?: () => void;
}

type TabKey = "emoji" | IconPackId;

interface VectorPackTabConfig {
  id: IconPackId;
  label: string;
  prefix: string;
  categories: IconCategoryGroup[];
  formatDisplayName?: (rawName: string) => string;
}

const VECTOR_PACK_TABS: VectorPackTabConfig[] = [
  {
    id: "lucide",
    label: "Lucide",
    prefix: "lucide",
    categories: LUCIDE_ICON_CATEGORIES,
  },
  {
    id: "tabler",
    label: "Tabler",
    prefix: "tabler",
    categories: TABLER_ICON_CATEGORIES,
    formatDisplayName: (name) => name.replace(/^Icon(?=[A-Z])/, ""),
  },
  {
    id: "phosphor",
    label: "Phosphor",
    prefix: "ph",
    categories: PHOSPHOR_ICON_CATEGORIES,
  },
  {
    id: "phosphor-duotone",
    label: "Duotone",
    prefix: "ph-duotone",
    categories: PHOSPHOR_DUOTONE_ICON_CATEGORIES,
  },
  {
    id: "remix",
    label: "Remix",
    prefix: "remix",
    categories: REMIX_ICON_CATEGORIES,
    formatDisplayName: (name) => name.replace(/^Ri(?=[A-Z])/, "").replace(/Line$/, ""),
  },
  {
    id: "iconoir",
    label: "Iconoir",
    prefix: "iconoir",
    categories: ICONOIR_ICON_CATEGORIES,
  },
];

function resolveInitialTab(icon?: string): TabKey {
  if (!icon) return "emoji";
  if (icon.startsWith("lucide:")) return "lucide";
  if (icon.startsWith("tabler:")) return "tabler";
  if (icon.startsWith("ph-duotone:") || icon.startsWith("phosphor-duotone:")) return "phosphor-duotone";
  if (icon.startsWith("ph:") || icon.startsWith("phosphor:")) return "phosphor";
  if (icon.startsWith("remix:")) return "remix";
  if (icon.startsWith("iconoir:")) return "iconoir";
  return "emoji";
}

export default function IconPickerDialog({
  open,
  onOpenChange,
  title,
  initialIcon = "",
  initialColor = "",
  onSelectIcon,
  onRemoveIcon,
}: IconPickerDialogProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<TabKey>("emoji");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIcon, setSelectedIcon] = useState<string>(initialIcon);
  const [selectedColor, setSelectedColor] = useState<string>(initialColor);

  // Color Pagination items (20 items: 19 from ICON_COLOR_PALETTE + 1 Custom Palette button)
  const allColorItems = useMemo(() => {
    const items: Array<
      | { type: "preset"; id: string; label: string; color: string }
      | { type: "custom" }
    > = ICON_COLOR_PALETTE.map((pal) => ({
      type: "preset",
      id: pal.id,
      label: pal.label,
      color: pal.color,
    }));
    items.push({ type: "custom" });
    return items;
  }, []);

  const COLOR_ITEMS_PER_PAGE = 10;
  const totalColorPages = Math.ceil(allColorItems.length / COLOR_ITEMS_PER_PAGE);
  const [colorPage, setColorPage] = useState(0);

  // Sync initial state when modal opens
  React.useEffect(() => {
    if (open) {
      setSelectedIcon(initialIcon || "");
      setSelectedColor(initialColor || "");
      setActiveTab(resolveInitialTab(initialIcon));
      setSearchQuery("");

      const foundIdx = allColorItems.findIndex((item) => {
        if (item.type === "preset") {
          return item.color.toLowerCase() === (initialColor || "").toLowerCase();
        }
        return Boolean(
          initialColor &&
            !ICON_COLOR_PALETTE.some(
              (p) => p.color.toLowerCase() === (initialColor || "").toLowerCase()
            )
        );
      });
      if (foundIdx >= 0) {
        setColorPage(Math.floor(foundIdx / COLOR_ITEMS_PER_PAGE));
      } else {
        setColorPage(0);
      }
    }
  }, [open, initialIcon, initialColor, allColorItems]);

  const currentColors = useMemo(() => {
    const start = colorPage * COLOR_ITEMS_PER_PAGE;
    return allColorItems.slice(start, start + COLOR_ITEMS_PER_PAGE);
  }, [allColorItems, colorPage]);

  // Filtered Emojis
  const filteredEmojiCategories = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return EMOJI_CATEGORIES;

    return EMOJI_CATEGORIES.map((cat) => {
      const isCatMatch = cat.nameEn.toLowerCase().includes(q) || t(cat.nameKey).toLowerCase().includes(q);
      if (isCatMatch) return cat;
      return {
        ...cat,
        emojis: cat.emojis.filter((e) => e.includes(q)),
      };
    }).filter((cat) => cat.emojis.length > 0);
  }, [searchQuery, t]);

  const activeVectorPack = useMemo(
    () => VECTOR_PACK_TABS.find((pack) => pack.id === activeTab) || null,
    [activeTab]
  );

  // Filtered Vector Categories for the active icon pack tab
  const filteredVectorCategories = useMemo(() => {
    if (!activeVectorPack) return [];
    const q = searchQuery.toLowerCase().trim();
    if (!q) return activeVectorPack.categories;

    return activeVectorPack.categories
      .map((cat) => {
        const isCatMatch = cat.nameEn.toLowerCase().includes(q) || t(cat.nameKey).toLowerCase().includes(q);
        return {
          ...cat,
          items: cat.items.filter((item) => {
            const displayName = activeVectorPack.formatDisplayName
              ? activeVectorPack.formatDisplayName(item.name)
              : item.name;
            return (
              isCatMatch ||
              item.name.toLowerCase().includes(q) ||
              displayName.toLowerCase().includes(q) ||
              item.tags.some((tag) => tag.toLowerCase().includes(q))
            );
          }),
        };
      })
      .filter((cat) => cat.items.length > 0);
  }, [activeVectorPack, searchQuery, t]);

  const handleApply = () => {
    if (selectedIcon) {
      onSelectIcon(selectedIcon, selectedColor);
    } else {
      onRemoveIcon?.();
    }
    onOpenChange(false);
  };

  const handleClear = () => {
    setSelectedIcon("");
    setSelectedColor("");
    onRemoveIcon?.();
    onOpenChange(false);
  };

  const isEmojiMode = selectedIcon ? selectedIcon.startsWith("emoji:") : activeTab === "emoji";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-[520px] p-4 gap-3 rounded-2xl bg-card border-border/80 shadow-2xl">
          <DialogHeader className="p-0 pb-1">
            <DialogTitle className="text-lg font-semibold leading-none tracking-tight">
              {title || t("iconPicker.title")}
            </DialogTitle>
          </DialogHeader>

          {/* Selected Preview Banner & Color Palette */}
          <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2.5">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl border border-border/60 bg-background flex items-center justify-center shadow-sm text-lg transition-all shrink-0"
                style={{ color: isEmojiMode ? undefined : (selectedColor || undefined) }}
              >
                {selectedIcon ? (
                  renderCustomIcon(selectedIcon, "w-5 h-5", { color: isEmojiMode ? undefined : (selectedColor || undefined) })
                ) : (
                  <Smile className="w-5 h-5 text-muted-foreground/70" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground truncate">
                  {selectedIcon ? formatCustomIconName(selectedIcon) : t("iconPicker.noIconSelected")}
                </p>
                <p className="text-[10.5px] text-muted-foreground">
                  {isEmojiMode
                    ? (selectedIcon ? t("iconPicker.emojiSelected") : t("iconPicker.pickEmojiBelow"))
                    : (selectedIcon ? t("iconPicker.clickColorToTint") : t("iconPicker.pickIconBelow"))}
                </p>
              </div>
            </div>

            {/* Color swatches single-row carousel under preview (hidden for emojis) */}
            {!isEmojiMode && (
              <div className="border-t border-border/40 pt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-1 px-0.5">
                  {/* Left Arrow Button */}
                  <button
                    type="button"
                    onClick={() => setColorPage((p) => Math.max(0, p - 1))}
                    disabled={colorPage === 0}
                    className="h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer shrink-0"
                    aria-label={t("uiMisc.previousColorPage")}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {/* 11 Color Swatches filling full row width */}
                  <div className="flex items-center justify-between gap-1 flex-1 min-w-0 px-1">
                    {currentColors.map((item) => {
                      if (item.type === "preset") {
                        const isSelected = selectedColor === item.color;
                        const themeKey = `settings.theme${item.id.charAt(0).toUpperCase() + item.id.slice(1)}`;
                        const translated = t(themeKey as any);
                        const label = translated && translated !== themeKey ? translated : item.label;
                        return (
                          <Tooltip key={item.id}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={label}
                                onClick={() => setSelectedColor(item.color)}
                                className={`w-5 h-5 rounded-full border transition-all cursor-pointer shrink-0 flex items-center justify-center relative ${
                                  isSelected
                                    ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-105"
                                    : "opacity-80 hover:opacity-100 hover:scale-105 hover:border-primary"
                                }`}
                                style={{
                                  backgroundColor: item.color || "hsl(var(--foreground))",
                                  borderColor: item.color ? "transparent" : "hsl(var(--border))",
                                }}
                              >
                                {isSelected && <Check className={`w-3 h-3 ${getContrastTextClass(item.color || "#111827")} drop-shadow-sm`} />}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              {label}
                            </TooltipContent>
                          </Tooltip>
                        );
                      }

                      // Custom Color Picker Button Popover
                      const isCustomSelected = Boolean(
                        selectedColor &&
                          !ICON_COLOR_PALETTE.some(
                            (pal) => pal.color.toLowerCase() === selectedColor.toLowerCase()
                          )
                      );

                      return (
                        <Popover key="custom-picker">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("settings.themeCustom")}
                                  style={{
                                    backgroundColor: isCustomSelected ? selectedColor : undefined,
                                    backgroundImage: !isCustomSelected
                                      ? "conic-gradient(from 0deg, #f43f5e, #fb923c, #facc15, #4ade80, #38bdf8, #818cf8, #c084fc, #f43f5e)"
                                      : undefined,
                                  }}
                                  className={`w-5 h-5 rounded-full border border-transparent transition-all cursor-pointer shrink-0 flex items-center justify-center relative shadow-sm ${
                                    isCustomSelected
                                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-105"
                                      : "opacity-80 hover:opacity-100 hover:scale-105"
                                  }`}
                                >
                                  <Palette className={`w-2.5 h-2.5 ${isCustomSelected ? getContrastTextClass(selectedColor) : "text-white"} drop-shadow-md`} />
                                </button>
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              {t("settings.themeCustom")}
                            </TooltipContent>
                          </Tooltip>
                          <PopoverContent
                            align="start"
                            className="w-64 p-3 rounded-xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md z-[60]"
                          >
                            <ColorPickerPanel
                              title={t("settings.customAccentColor")}
                              value={selectedColor || "#26A295"}
                              fallbackColor="#26A295"
                              commitMode="throttled"
                              throttleMs={64}
                              onChange={(hex) => setSelectedColor(hex)}
                              presets={[
                                "#26A295",
                                "#0ea5e9",
                                "#3b82f6",
                                "#6366f1",
                                "#8b5cf6",
                                "#d946ef",
                                "#ec4899",
                                "#f43f5e",
                                "#f97316",
                                "#eab308",
                                "#84cc16",
                                "#10b981",
                                "#14b8a6",
                                "#64748b",
                              ]}
                              showPresetsLabel
                            >
                              <div className="pt-2.5 border-t border-border/40">
                                <span className="text-[10px] font-medium text-muted-foreground mb-1.5 block">
                                  {t("settings.previewExample")}
                                </span>
                                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-muted/40 border border-border/40">
                                  <span
                                    className="font-medium text-xs flex items-center gap-1.5"
                                    style={{ color: selectedColor || "inherit" }}
                                  >
                                    {selectedIcon ? (
                                      renderCustomIcon(selectedIcon, "w-5 h-5", {
                                        color: selectedColor || undefined,
                                      })
                                    ) : (
                                      <Smile className="w-4 h-4" />
                                    )}
                                    <span>{t("settings.previewAccentText")}</span>
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-medium shadow-sm transition-colors ${getContrastTextClass(selectedColor || "#26A295")}`}
                                    style={{ backgroundColor: selectedColor || "#26A295" }}
                                  >
                                    {t("settings.previewActive")}
                                  </span>
                                </div>
                              </div>
                            </ColorPickerPanel>
                          </PopoverContent>
                        </Popover>
                      );
                    })}
                  </div>

                  {/* Right Arrow Button */}
                  <button
                    type="button"
                    onClick={() => setColorPage((p) => Math.min(totalColorPages - 1, p + 1))}
                    disabled={colorPage === totalColorPages - 1}
                    className="h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer shrink-0"
                    aria-label={t("uiMisc.nextColorPage")}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Pagination Indicators (Image 2 style: pill capsule for active, round dots for inactive) */}
                <div className="flex items-center justify-center gap-1.5 pt-0.5">
                  {Array.from({ length: totalColorPages }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setColorPage(idx)}
                      className={`h-1.5 transition-all duration-300 rounded-full cursor-pointer ${
                        colorPage === idx
                          ? "w-5 bg-primary"
                          : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60"
                      }`}
                      aria-label={t("uiMisc.colorPage", { page: idx + 1 })}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Search bar */}
          <div className="relative w-full min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              aria-label={t("iconPicker.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApply();
                }
              }}
              placeholder={t("iconPicker.searchPlaceholder")}
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-8 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors min-w-0"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label={t("home.clearSearch")}
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Icon Pack Tabs (Underline Style for >= 4 tabs) */}
          <AppTabs
            variant="underline"
            size="sm"
            fit="scroll"
            ariaLabel={title || t("iconPicker.title")}
            value={activeTab}
            onValueChange={setActiveTab}
            layoutId="iconPickerTab"
            items={[
              {
                id: "emoji" as const,
                icon: <span aria-hidden="true">😊</span>,
                label: t("iconPicker.tabEmoji"),
              },
              ...VECTOR_PACK_TABS.map((packTab) => ({
                id: packTab.id,
                label: packTab.label,
              })),
            ]}
          />

          {/* Scrollable Icon Grid Container */}
          <div
            className={`max-h-[252px] min-h-[152px] overflow-y-auto rounded-xl border border-border bg-muted/30 p-2.5 min-w-0 ${
              (activeTab === "emoji" && filteredEmojiCategories.length === 0) ||
              (Boolean(activeVectorPack) && filteredVectorCategories.length === 0)
                ? "flex flex-col"
                : ""
            }`}
          >
            {activeTab === "emoji" && (
              filteredEmojiCategories.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Search />}
                  title={t("iconPicker.noMatchingIcons")}
                />
              ) : (
              <div key="emoji-grid" className="space-y-3 luno-section-enter">
                {filteredEmojiCategories.map((cat, idx) => (
                  <div key={idx} className="space-y-1">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      {t(cat.nameKey)}
                    </span>
                    <div className="grid grid-cols-8 gap-1.5">
                      {cat.emojis.map((emoji) => {
                        const iconId = `emoji:${emoji}`;
                        const isSelected = selectedIcon === iconId || selectedIcon === emoji;
                        return (
                          <Tooltip key={emoji}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={emoji}
                                onClick={() => {
                                  setSelectedIcon(iconId);
                                  setSelectedColor("");
                                }}
                                className={`h-9 w-9 rounded-xl border flex items-center justify-center text-lg transition-all cursor-pointer ${
                                  isSelected
                                    ? "bg-primary/20 border-primary shadow-sm scale-105"
                                    : "border-border/40 hover:border-primary hover:bg-primary/10 hover:scale-105"
                                }`}
                              >
                                {emoji}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              {emoji}
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              )
            )}

            {activeVectorPack && (
              filteredVectorCategories.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Search />}
                  title={t("iconPicker.noMatchingIcons")}
                />
              ) : (
              <div key={`vector-grid-${activeVectorPack.id}`} className="space-y-3 luno-section-enter">
                {filteredVectorCategories.map((cat, idx) => (
                  <div key={idx} className="space-y-1">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      {t(cat.nameKey)}
                    </span>
                    <div className="grid grid-cols-6 gap-2">
                      {cat.items.map((item) => {
                        const iconId = `${activeVectorPack.prefix}:${item.name}`;
                        const altIconId =
                          activeVectorPack.id === "phosphor"
                            ? `phosphor:${item.name}`
                            : activeVectorPack.id === "phosphor-duotone"
                            ? `phosphor-duotone:${item.name}`
                            : null;
                        const IconComp = item.icon;
                        const isSelected = selectedIcon === iconId || (altIconId !== null && selectedIcon === altIconId);
                        const displayName = activeVectorPack.formatDisplayName
                          ? activeVectorPack.formatDisplayName(item.name)
                          : item.name;
                        return (
                          <Tooltip key={item.name}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={displayName}
                                onClick={() => setSelectedIcon(iconId)}
                                className={`flex flex-col items-center justify-center p-2 rounded-xl border transition-all duration-150 cursor-pointer min-h-[56px] ${
                                  isSelected
                                    ? "bg-primary/20 border-primary text-primary font-semibold shadow-sm"
                                    : "border-border/60 bg-card hover:border-primary hover:bg-primary/10 text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <IconComp
                                  className="w-5 h-5 mb-1 shrink-0"
                                  style={{ color: isSelected && selectedColor ? selectedColor : undefined }}
                                />
                                <span className="text-[10px] truncate max-w-full leading-tight">{displayName}</span>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              {displayName}
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              )
            )}
          </div>

        {/* Standard Modal Footer */}
        <DialogFooter className="gap-2 sm:justify-between pt-1">
          {initialIcon ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="rounded-xl border-border/70 hover:bg-muted text-muted-foreground hover:text-foreground h-9 px-3.5 text-xs gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t("iconPicker.removeIcon")}</span>
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="rounded-xl h-9 px-4 text-xs cursor-pointer"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleApply}
              className="rounded-xl h-9 px-4 text-xs font-semibold cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {t("common.save")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
