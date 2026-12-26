import React, { useState, useMemo, useRef, useId } from "react";
import {
  Clock,
  Smile,
  Hand,
  PawPrint,
  Utensils,
  Plane,
  Trophy,
  Lightbulb,
  Sparkles,
  Flag,
  Search,
  SearchX,
  X,
} from "@/components/shared/AppIcon";
import { AppTabs } from "@/components/shared/AppTabs";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  EDITOR_EMOJI_CATEGORIES,
  getRecentEmojis,
  recordRecentEmoji,
  type EmojiCategoryId,
} from "@/lib/emojiCatalog";
import { useTranslation } from "@/hooks/useTranslation";

export interface EditorEmojiPickerProps {
  onSelect: (emoji: string) => void;
  className?: string;
}

const CATEGORY_ICON_MAP: Record<EmojiCategoryId, React.ComponentType<{ className?: string }>> = {
  recent: Clock,
  smileys: Smile,
  people: Hand,
  animals: PawPrint,
  food: Utensils,
  travel: Plane,
  activities: Trophy,
  objects: Lightbulb,
  symbols: Sparkles,
  flags: Flag,
};

const EMOJI_GLYPH_FONT_STYLE: React.CSSProperties = {
  fontFamily: '"Twemoji Country Flags", "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif',
};

export const EditorEmojiPicker: React.FC<EditorEmojiPickerProps> = ({
  onSelect,
  className = "",
}) => {
  const { t } = useTranslation();
  const pickerId = useId();
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => getRecentEmojis());
  const [activeCategory, setActiveCategory] = useState<EmojiCategoryId>("smileys");
  const [searchQuery, setSearchQuery] = useState("");
  const gridContainerRef = useRef<HTMLDivElement>(null);

  const tabs = useMemo(
    () => [
      { id: "recent" as EmojiCategoryId, label: t("editor.emojiCatRecent") },
      ...EDITOR_EMOJI_CATEGORIES.map((cat) => ({
        id: cat.id as EmojiCategoryId,
        label: t(cat.labelKey),
      })),
    ],
    [t]
  );

  const activeCategoryMeta = useMemo(() => {
    if (activeCategory === "recent") {
      return {
        id: "recent" as EmojiCategoryId,
        label: t("editor.emojiCatRecent"),
        emojis: recentEmojis,
      };
    }
    const found =
      EDITOR_EMOJI_CATEGORIES.find((c) => c.id === activeCategory) ?? EDITOR_EMOJI_CATEGORIES[0];
    return {
      id: found.id as EmojiCategoryId,
      label: t(found.labelKey),
      emojis: found.emojis,
    };
  }, [activeCategory, recentEmojis, t]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    return EDITOR_EMOJI_CATEGORIES.map((cat) => {
      const label = t(cat.labelKey);
      const categoryMatches =
        label.toLowerCase().includes(normalizedQuery) ||
        cat.id.toLowerCase().includes(normalizedQuery) ||
        cat.searchKeywords.some((kw) => kw.toLowerCase().includes(normalizedQuery));

      if (categoryMatches) {
        return { id: cat.id, label, emojis: cat.emojis };
      }

      const matchingEmojis = cat.emojis.filter((emoji) => emoji.includes(normalizedQuery));
      if (matchingEmojis.length > 0) {
        return { id: cat.id, label, emojis: matchingEmojis };
      }
      return null;
    }).filter((group): group is NonNullable<typeof group> => group !== null);
  }, [normalizedQuery, t]);

  const handleSelectEmoji = (emoji: string) => {
    const nextRecent = recordRecentEmoji(emoji);
    setRecentEmojis(nextRecent);
    onSelect(emoji);
  };

  const handleTabChange = (categoryId: EmojiCategoryId) => {
    setActiveCategory(categoryId);
    if (searchQuery) {
      setSearchQuery("");
    }
    if (gridContainerRef.current) {
      gridContainerRef.current.scrollTop = 0;
    }
  };

  return (
    <div className={`w-80 flex flex-col gap-2 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-semibold text-muted-foreground">
          {t("editor.insertEmoji")}
        </span>
      </div>

      {/* System Search Box */}
      <div
        data-search-box="true"
        className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3 border border-sidebar-border/40 hover:border-primary/60 focus-within:border-primary w-full transition-all shadow-none group"
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t("editor.emojiSearchPlaceholder")}
          aria-label={t("editor.emojiSearchPlaceholder")}
          className="w-full bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label={t("common.clear")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSearchQuery("")}
            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Category Tabs (System Underline Style, Icon-Only) */}
      <AppTabs
        variant="underline"
        size="sm"
        fit="equal"
        ariaLabel={t("editor.insertEmoji")}
        value={normalizedQuery ? null : activeCategory}
        onValueChange={handleTabChange}
        preventMouseDownFocus
        layoutId={`editorEmojiTabUnderline-${pickerId}`}
        items={tabs.map((tab) => {
          const IconComponent = CATEGORY_ICON_MAP[tab.id];
          return {
            id: tab.id,
            icon: <IconComponent className="h-4 w-4 shrink-0" />,
            ariaLabel: tab.label,
            tooltip: tab.label,
          };
        })}
      />

      {/* Active Category Label (hidden during search) */}
      {!normalizedQuery && (
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold text-muted-foreground tracking-wide">
            {activeCategoryMeta.label}
          </span>
          <span className="text-[10px] text-muted-foreground/75 tabular-nums">
            {activeCategoryMeta.emojis.length}
          </span>
        </div>
      )}

      {/* Scrollable Emoji Grid */}
      <div
        ref={gridContainerRef}
        role="tabpanel"
        aria-label={normalizedQuery ? t("editor.insertEmoji") : activeCategoryMeta.label}
        className={`h-56 overflow-y-auto pr-1 select-none ${
          (normalizedQuery && searchResults.length === 0) ||
          (!normalizedQuery && activeCategoryMeta.emojis.length === 0)
            ? "flex flex-col"
            : ""
        }`}
      >
        {normalizedQuery ? (
          searchResults.length > 0 ? (
            <div className="space-y-2.5">
              {searchResults.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="text-[11px] font-semibold text-muted-foreground px-1">
                    {group.label}
                  </div>
                  <div className="grid grid-cols-8 gap-0.5" style={EMOJI_GLYPH_FONT_STYLE}>
                    {group.emojis.map((emoji) => (
                      <button
                        key={`${group.id}-${emoji}`}
                        type="button"
                        aria-label={emoji}
                        className="h-8 w-8 text-[19px] leading-none rounded-lg hover:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary active:scale-95 flex items-center justify-center transition-colors cursor-pointer"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectEmoji(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              variant="compact"
              icon={<SearchX />}
              title={t("editor.emojiNoResults")}
              className="h-full"
            />
          )
        ) : activeCategoryMeta.emojis.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Clock />}
            title={t("editor.emojiNoRecent")}
            className="h-full"
          />
        ) : (
          <div className="grid grid-cols-8 gap-0.5" style={EMOJI_GLYPH_FONT_STYLE}>
            {activeCategoryMeta.emojis.map((emoji) => (
              <button
                key={`${activeCategoryMeta.id}-${emoji}`}
                type="button"
                aria-label={emoji}
                className="h-8 w-8 text-[19px] leading-none rounded-lg hover:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary active:scale-95 flex items-center justify-center transition-colors cursor-pointer"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectEmoji(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EditorEmojiPicker;
