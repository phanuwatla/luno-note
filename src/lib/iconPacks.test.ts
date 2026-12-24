import { describe, it, expect } from "vitest";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";
import {
  VALID_ICON_PACK_IDS,
  ICON_PACK_OPTIONS,
  TOOLBAR_ICON_MAP,
  LUCIDE_ICON_CATEGORIES,
  TABLER_ICON_CATEGORIES,
  PHOSPHOR_ICON_CATEGORIES,
  PHOSPHOR_DUOTONE_ICON_CATEGORIES,
  REMIX_ICON_CATEGORIES,
  ICONOIR_ICON_CATEGORIES,
  formatCustomIconName,
  getAutoFolderIconAndColor,
  getToolbarIcon,
  isIconPackId,
  renderCustomIcon,
} from "./iconPacks";

describe("iconPacks integrity & multi-pack support", () => {
  it("keeps ICON_PACK_OPTIONS aligned with VALID_ICON_PACK_IDS", () => {
    expect(ICON_PACK_OPTIONS.map((p) => p.id)).toEqual([...VALID_ICON_PACK_IDS]);
    for (const pack of VALID_ICON_PACK_IDS) {
      expect(isIconPackId(pack)).toBe(true);
    }
    expect(isIconPackId("unknown-pack")).toBe(false);
    expect(isIconPackId(null)).toBe(false);
  });

  it("defines valid icon components for every TOOLBAR_ICON_MAP key across all packs", () => {
    for (const [toolId, packMap] of Object.entries(TOOLBAR_ICON_MAP)) {
      for (const pack of VALID_ICON_PACK_IDS) {
        const direct = packMap[pack];
        expect(direct, `Missing TOOLBAR_ICON_MAP.${toolId}["${pack}"]`).toBeDefined();
        expect(getToolbarIcon(toolId, pack)).toBe(direct);
      }
    }
  });

  it("uses LunoAIIcon for ai and aiAssistant across all icon packs while keeping sparkles pack-specific", () => {
    for (const pack of VALID_ICON_PACK_IDS) {
      expect(getToolbarIcon("ai", pack)).toBe(LunoAIIcon);
      expect(getToolbarIcon("aiAssistant", pack)).toBe(LunoAIIcon);
      expect(getToolbarIcon("sparkles", pack)).not.toBe(LunoAIIcon);
    }
  });

  it("defines valid icon components for every curated picker category across all packs", () => {
    const allPackCategories = [
      ["lucide", LUCIDE_ICON_CATEGORIES],
      ["tabler", TABLER_ICON_CATEGORIES],
      ["phosphor", PHOSPHOR_ICON_CATEGORIES],
      ["phosphor-duotone", PHOSPHOR_DUOTONE_ICON_CATEGORIES],
      ["remix", REMIX_ICON_CATEGORIES],
      ["iconoir", ICONOIR_ICON_CATEGORIES],
    ] as const;

    for (const [packName, categories] of allPackCategories) {
      expect(categories.length).toBeGreaterThan(0);
      for (const category of categories) {
        for (const item of category.items) {
          expect(item.icon, `Missing icon ${packName}:${item.name}`).toBeDefined();
        }
      }
    }
  });

  it("renders custom icons for all legacy and new pack prefixes", () => {
    const samples = [
      "emoji:🚀",
      "lucide:BookOpen",
      "tabler:IconFolder",
      "ph:Sparkle",
      "phosphor:Sparkle",
      "ph-duotone:Sparkle",
      "phosphor-duotone:Sparkle",
      "remix:RiBookOpenLine",
      "iconoir:OpenBook",
    ];
    for (const sample of samples) {
      expect(renderCustomIcon(sample, "w-4 h-4"), `Failed to render ${sample}`).not.toBeNull();
    }
  });

  it("formats display names cleanly across all icon prefixes", () => {
    expect(formatCustomIconName("lucide:BookOpen")).toBe("BookOpen");
    expect(formatCustomIconName("tabler:IconFolderOpen")).toBe("FolderOpen");
    expect(formatCustomIconName("ph:Sparkle")).toBe("Sparkle");
    expect(formatCustomIconName("ph-duotone:Sparkle")).toBe("Sparkle");
    expect(formatCustomIconName("phosphor-duotone:Calendar")).toBe("Calendar");
    expect(formatCustomIconName("remix:RiBookOpenLine")).toBe("BookOpen");
    expect(formatCustomIconName("iconoir:OpenBook")).toBe("OpenBook");
  });
});

describe("getAutoFolderIconAndColor", () => {
  it("matches image/images/picture folder names across all icon packs", () => {
    const lucideResult = getAutoFolderIconAndColor("images", "lucide");
    expect(lucideResult).toEqual({
      icon: "lucide:Image",
      color: "#3b82f6",
    });

    const tablerResult = getAutoFolderIconAndColor("picture", "tabler");
    expect(tablerResult).toEqual({
      icon: "tabler:IconPhoto",
      color: "#3b82f6",
    });

    const phosphorResult = getAutoFolderIconAndColor("รูปภาพ", "phosphor");
    expect(phosphorResult).toEqual({
      icon: "phosphor:Image",
      color: "#3b82f6",
    });

    const duotoneResult = getAutoFolderIconAndColor("images", "phosphor-duotone");
    expect(duotoneResult).toEqual({
      icon: "phosphor-duotone:Image",
      color: "#3b82f6",
    });

    const remixResult = getAutoFolderIconAndColor("images", "remix");
    expect(remixResult).toEqual({
      icon: "remix:RiImageLine",
      color: "#3b82f6",
    });

    const iconoirResult = getAutoFolderIconAndColor("images", "iconoir");
    expect(iconoirResult).toEqual({
      icon: "iconoir:MediaImage",
      color: "#3b82f6",
    });
  });

  it("matches documents and notes folders", () => {
    const docResult = getAutoFolderIconAndColor("Documents", "lucide");
    expect(docResult).toEqual({
      icon: "lucide:FileText",
      color: "#f59e0b",
    });

    const thaiDoc = getAutoFolderIconAndColor("เอกสาร", "tabler");
    expect(thaiDoc).toEqual({
      icon: "tabler:IconFileText",
      color: "#f59e0b",
    });
  });

  it("matches code and development folders", () => {
    const codeResult = getAutoFolderIconAndColor("projects", "lucide");
    expect(codeResult).toEqual({
      icon: "lucide:Code",
      color: "#6366f1",
    });

    const devResult = getAutoFolderIconAndColor("01_src", "tabler");
    expect(devResult).toEqual({
      icon: "tabler:IconCode",
      color: "#6366f1",
    });
  });

  it("matches music and audio folders", () => {
    const musicResult = getAutoFolderIconAndColor("Music", "phosphor");
    expect(musicResult).toEqual({
      icon: "phosphor:MusicNotes",
      color: "#f43f5e",
    });
  });

  it("matches video and movies folders", () => {
    const videoResult = getAutoFolderIconAndColor("videos", "lucide");
    expect(videoResult).toEqual({
      icon: "lucide:Video",
      color: "#ef4444",
    });
  });

  it("matches study, school, and learning folders", () => {
    const studyResult = getAutoFolderIconAndColor("Study", "lucide");
    expect(studyResult).toEqual({
      icon: "lucide:GraduationCap",
      color: "#a855f7",
    });
  });

  it("returns null for non-matching generic folder names", () => {
    expect(getAutoFolderIconAndColor("RandomFolder123", "lucide")).toBeNull();
    expect(getAutoFolderIconAndColor("", "lucide")).toBeNull();
  });
});
