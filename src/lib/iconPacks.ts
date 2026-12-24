import React from "react";
import {
  LucideIcons,
  TablerIcons,
  PhosphorIcons,
  PhosphorDuotoneIcons,
  RemixIcons,
  IconoirIcons,
} from "./iconRegistries";
import { FootnoteIcon } from "@/components/icons/FootnoteIcon";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";

import {
  VALID_ICON_PACK_IDS,
  isIconPackId,
  type IconPackId,
  type IconPack,
} from "./iconPackTypes";

export { VALID_ICON_PACK_IDS, isIconPackId, type IconPackId, type IconPack };

export interface IconPackOption {
  id: IconPackId;
  nameKey: string;
  descKey: string;
  author: string;
  count: string;
  previewIcons: string[];
}

export const ICON_PACK_OPTIONS: IconPackOption[] = [
  {
    id: "lucide",
    nameKey: "settings.iconPackLucide",
    descKey: "settings.iconPackLucideDesc",
    author: "Lucide Community",
    count: "1,500+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
  {
    id: "tabler",
    nameKey: "settings.iconPackTabler",
    descKey: "settings.iconPackTablerDesc",
    author: "Paweł Kuna",
    count: "5,000+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
  {
    id: "phosphor",
    nameKey: "settings.iconPackPhosphor",
    descKey: "settings.iconPackPhosphorDesc",
    author: "Phosphor Icons",
    count: "1,200+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
  {
    id: "phosphor-duotone",
    nameKey: "settings.iconPackPhosphorDuotone",
    descKey: "settings.iconPackPhosphorDuotoneDesc",
    author: "Phosphor Icons",
    count: "1,200+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
  {
    id: "remix",
    nameKey: "settings.iconPackRemix",
    descKey: "settings.iconPackRemixDesc",
    author: "Remix Design",
    count: "3,100+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
  {
    id: "iconoir",
    nameKey: "settings.iconPackIconoir",
    descKey: "settings.iconPackIconoirDesc",
    author: "Luca Burgio",
    count: "1,600+ icons",
    previewIcons: ["folder", "fileText", "bold", "sparkles", "settings"],
  },
];

// Mapping for standard App and Toolbar actions to specific icons per pack
export const TOOLBAR_ICON_MAP: Record<string, Record<IconPackId, any>> = {
  undo: {
    lucide: LucideIcons.Undo2,
    tabler: TablerIcons.IconArrowBackUp,
    phosphor: PhosphorIcons.ArrowUUpLeft,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowUUpLeft,
    remix: RemixIcons.RiArrowGoBackLine,
    iconoir: IconoirIcons.Undo,
  },
  redo: {
    lucide: LucideIcons.Redo2,
    tabler: TablerIcons.IconArrowForwardUp,
    phosphor: PhosphorIcons.ArrowUUpRight,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowUUpRight,
    remix: RemixIcons.RiArrowGoForwardLine,
    iconoir: IconoirIcons.Redo,
  },
  heading: {
    lucide: LucideIcons.Heading,
    tabler: TablerIcons.IconHeading,
    phosphor: PhosphorIcons.TextH,
    "phosphor-duotone": PhosphorDuotoneIcons.TextH,
    remix: RemixIcons.RiHeading,
    iconoir: IconoirIcons.TextSquare,
  },
  h1: {
    lucide: LucideIcons.Heading1,
    tabler: TablerIcons.IconH1,
    phosphor: PhosphorIcons.TextHOne,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHOne,
    remix: RemixIcons.RiH1,
    iconoir: IconoirIcons.TextSquare,
  },
  h2: {
    lucide: LucideIcons.Heading2,
    tabler: TablerIcons.IconH2,
    phosphor: PhosphorIcons.TextHTwo,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHTwo,
    remix: RemixIcons.RiH2,
    iconoir: IconoirIcons.TextSquare,
  },
  h3: {
    lucide: LucideIcons.Heading3,
    tabler: TablerIcons.IconH3,
    phosphor: PhosphorIcons.TextHThree,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHThree,
    remix: RemixIcons.RiH3,
    iconoir: IconoirIcons.TextSquare,
  },
  h4: {
    lucide: LucideIcons.Heading4,
    tabler: TablerIcons.IconH4,
    phosphor: PhosphorIcons.TextHFour,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHFour,
    remix: RemixIcons.RiH4,
    iconoir: IconoirIcons.TextSquare,
  },
  h5: {
    lucide: LucideIcons.Heading5,
    tabler: TablerIcons.IconH5,
    phosphor: PhosphorIcons.TextHFive,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHFive,
    remix: RemixIcons.RiH5,
    iconoir: IconoirIcons.TextSquare,
  },
  h6: {
    lucide: LucideIcons.Heading6,
    tabler: TablerIcons.IconH6,
    phosphor: PhosphorIcons.TextHSix,
    "phosphor-duotone": PhosphorDuotoneIcons.TextHSix,
    remix: RemixIcons.RiH6,
    iconoir: IconoirIcons.TextSquare,
  },
  bold: {
    lucide: LucideIcons.Bold,
    tabler: TablerIcons.IconBold,
    phosphor: PhosphorIcons.TextB,
    "phosphor-duotone": PhosphorDuotoneIcons.TextB,
    remix: RemixIcons.RiBold,
    iconoir: IconoirIcons.Bold,
  },
  italic: {
    lucide: LucideIcons.Italic,
    tabler: TablerIcons.IconItalic,
    phosphor: PhosphorIcons.TextItalic,
    "phosphor-duotone": PhosphorDuotoneIcons.TextItalic,
    remix: RemixIcons.RiItalic,
    iconoir: IconoirIcons.Italic,
  },
  underline: {
    lucide: LucideIcons.Underline,
    tabler: TablerIcons.IconUnderline,
    phosphor: PhosphorIcons.TextUnderline,
    "phosphor-duotone": PhosphorDuotoneIcons.TextUnderline,
    remix: RemixIcons.RiUnderline,
    iconoir: IconoirIcons.Underline,
  },
  strike: {
    lucide: LucideIcons.Strikethrough,
    tabler: TablerIcons.IconStrikethrough,
    phosphor: PhosphorIcons.TextStrikethrough,
    "phosphor-duotone": PhosphorDuotoneIcons.TextStrikethrough,
    remix: RemixIcons.RiStrikethrough,
    iconoir: IconoirIcons.Strikethrough,
  },
  highlight: {
    lucide: LucideIcons.Highlighter,
    tabler: TablerIcons.IconHighlight,
    phosphor: PhosphorIcons.Highlighter,
    "phosphor-duotone": PhosphorDuotoneIcons.Highlighter,
    remix: RemixIcons.RiMarkPenLine,
    iconoir: IconoirIcons.FillColor,
  },
  superscript: {
    lucide: LucideIcons.Superscript,
    tabler: TablerIcons.IconSuperscript,
    phosphor: PhosphorIcons.TextSuperscript,
    "phosphor-duotone": PhosphorDuotoneIcons.TextSuperscript,
    remix: RemixIcons.RiSuperscript,
    iconoir: IconoirIcons.TextSize,
  },
  subscript: {
    lucide: LucideIcons.Subscript,
    tabler: TablerIcons.IconSubscript,
    phosphor: PhosphorIcons.TextSubscript,
    "phosphor-duotone": PhosphorDuotoneIcons.TextSubscript,
    remix: RemixIcons.RiSubscript,
    iconoir: IconoirIcons.TextSize,
  },
  textColor: {
    lucide: LucideIcons.Baseline || LucideIcons.Palette,
    tabler: TablerIcons.IconColorFilter || TablerIcons.IconPalette || TablerIcons.IconBrush,
    phosphor: PhosphorIcons.PaintBrush || PhosphorIcons.TextAa,
    "phosphor-duotone": PhosphorDuotoneIcons.PaintBrush || PhosphorDuotoneIcons.TextAa,
    remix: RemixIcons.RiFontColor,
    iconoir: IconoirIcons.ColorFilter,
  },
  align: {
    lucide: LucideIcons.AlignLeft,
    tabler: TablerIcons.IconAlignLeft,
    phosphor: PhosphorIcons.TextAlignLeft,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAlignLeft,
    remix: RemixIcons.RiAlignLeft,
    iconoir: IconoirIcons.AlignLeft,
  },
  alignLeft: {
    lucide: LucideIcons.AlignLeft,
    tabler: TablerIcons.IconAlignLeft,
    phosphor: PhosphorIcons.TextAlignLeft,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAlignLeft,
    remix: RemixIcons.RiAlignLeft,
    iconoir: IconoirIcons.AlignLeft,
  },
  alignCenter: {
    lucide: LucideIcons.AlignCenter,
    tabler: TablerIcons.IconAlignCenter,
    phosphor: PhosphorIcons.TextAlignCenter,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAlignCenter,
    remix: RemixIcons.RiAlignCenter,
    iconoir: IconoirIcons.AlignCenter,
  },
  alignRight: {
    lucide: LucideIcons.AlignRight,
    tabler: TablerIcons.IconAlignRight,
    phosphor: PhosphorIcons.TextAlignRight,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAlignRight,
    remix: RemixIcons.RiAlignRight,
    iconoir: IconoirIcons.AlignRight,
  },
  alignJustify: {
    lucide: LucideIcons.AlignJustify,
    tabler: TablerIcons.IconAlignJustified,
    phosphor: PhosphorIcons.TextAlignJustify,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAlignJustify,
    remix: RemixIcons.RiAlignJustify,
    iconoir: IconoirIcons.AlignJustify,
  },
  fontFamily: {
    lucide: LucideIcons.Type,
    tabler: TablerIcons.IconLetterCase || TablerIcons.IconLetterT,
    phosphor: PhosphorIcons.TextT || PhosphorIcons.TextAa,
    "phosphor-duotone": PhosphorDuotoneIcons.TextT || PhosphorDuotoneIcons.TextAa,
    remix: RemixIcons.RiFontFamily,
    iconoir: IconoirIcons.Text,
  },
  fontSize: {
    lucide: LucideIcons.ALargeSmall || LucideIcons.CaseSensitive || LucideIcons.Type,
    tabler: TablerIcons.IconLetterCase || TablerIcons.IconLetterT,
    phosphor: PhosphorIcons.TextAa || PhosphorIcons.TextT,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAa || PhosphorDuotoneIcons.TextT,
    remix: RemixIcons.RiFontSize,
    iconoir: IconoirIcons.TextSize,
  },
  list: {
    lucide: LucideIcons.List,
    tabler: TablerIcons.IconList,
    phosphor: PhosphorIcons.ListBullets,
    "phosphor-duotone": PhosphorDuotoneIcons.ListBullets,
    remix: RemixIcons.RiListUnordered,
    iconoir: IconoirIcons.List,
  },
  bulletList: {
    lucide: LucideIcons.List,
    tabler: TablerIcons.IconList,
    phosphor: PhosphorIcons.ListBullets,
    "phosphor-duotone": PhosphorDuotoneIcons.ListBullets,
    remix: RemixIcons.RiListUnordered,
    iconoir: IconoirIcons.List,
  },
  orderedList: {
    lucide: LucideIcons.ListOrdered,
    tabler: TablerIcons.IconListNumbers,
    phosphor: PhosphorIcons.ListNumbers,
    "phosphor-duotone": PhosphorDuotoneIcons.ListNumbers,
    remix: RemixIcons.RiListOrdered,
    iconoir: IconoirIcons.NumberedListLeft,
  },
  taskList: {
    lucide: LucideIcons.ListChecks || LucideIcons.CheckSquare,
    tabler: TablerIcons.IconListCheck,
    phosphor: PhosphorIcons.ListChecks,
    "phosphor-duotone": PhosphorDuotoneIcons.ListChecks,
    remix: RemixIcons.RiListCheck3,
    iconoir: IconoirIcons.TaskList,
  },
  toggle: {
    lucide: LucideIcons.ChevronsDownUp,
    tabler: TablerIcons.IconLayoutNavbarCollapse,
    phosphor: PhosphorIcons.CaretDoubleDown,
    "phosphor-duotone": PhosphorDuotoneIcons.CaretDoubleDown,
    remix: RemixIcons.RiContractUpDownLine,
    iconoir: IconoirIcons.Collapse,
  },
  code: {
    lucide: LucideIcons.CodeXml || LucideIcons.Code,
    tabler: TablerIcons.IconCode,
    phosphor: PhosphorIcons.Code,
    "phosphor-duotone": PhosphorDuotoneIcons.Code,
    remix: RemixIcons.RiCodeSSlashLine,
    iconoir: IconoirIcons.Code,
  },
  codeBlock: {
    lucide: LucideIcons.SquareCode,
    tabler: TablerIcons.IconTerminal2,
    phosphor: PhosphorIcons.CodeBlock,
    "phosphor-duotone": PhosphorDuotoneIcons.CodeBlock,
    remix: RemixIcons.RiCodeBoxLine,
    iconoir: IconoirIcons.CodeBracketsSquare,
  },
  blockquote: {
    lucide: LucideIcons.Quote,
    tabler: TablerIcons.IconQuote,
    phosphor: PhosphorIcons.Quotes,
    "phosphor-duotone": PhosphorDuotoneIcons.Quotes,
    remix: RemixIcons.RiDoubleQuotesL,
    iconoir: IconoirIcons.Quote,
  },
  horizontalRule: {
    lucide: LucideIcons.Minus,
    tabler: TablerIcons.IconMinus,
    phosphor: PhosphorIcons.Minus,
    "phosphor-duotone": PhosphorDuotoneIcons.Minus,
    remix: RemixIcons.RiSubtractLine,
    iconoir: IconoirIcons.Minus,
  },
  footnote: {
    lucide: FootnoteIcon,
    tabler: FootnoteIcon,
    phosphor: FootnoteIcon,
    "phosphor-duotone": FootnoteIcon,
    remix: FootnoteIcon,
    iconoir: FootnoteIcon,
  },
  table: {
    lucide: LucideIcons.Table,
    tabler: TablerIcons.IconTable,
    phosphor: PhosphorIcons.Table,
    "phosphor-duotone": PhosphorDuotoneIcons.Table,
    remix: RemixIcons.RiTableLine,
    iconoir: IconoirIcons.Table,
  },
  link: {
    lucide: LucideIcons.Link2 || LucideIcons.Link,
    tabler: TablerIcons.IconLink,
    phosphor: PhosphorIcons.Link,
    "phosphor-duotone": PhosphorDuotoneIcons.Link,
    remix: RemixIcons.RiLink,
    iconoir: IconoirIcons.Link,
  },
  image: {
    lucide: LucideIcons.ImagePlus || LucideIcons.Image,
    tabler: TablerIcons.IconPhotoPlus || TablerIcons.IconPhoto,
    phosphor: PhosphorIcons.ImageSquare,
    "phosphor-duotone": PhosphorDuotoneIcons.ImageSquare,
    remix: RemixIcons.RiImageAddLine,
    iconoir: IconoirIcons.MediaImagePlus,
  },
  video: {
    lucide: LucideIcons.Video || LucideIcons.Film,
    tabler: TablerIcons.IconVideo || TablerIcons.IconMovie,
    phosphor: PhosphorIcons.VideoCamera || PhosphorIcons.Video,
    "phosphor-duotone": PhosphorDuotoneIcons.VideoCamera || PhosphorDuotoneIcons.Video,
    remix: RemixIcons.RiVideoLine,
    iconoir: IconoirIcons.VideoCamera,
  },
  qrCode: {
    lucide: LucideIcons.QrCode,
    tabler: TablerIcons.IconQrcode,
    phosphor: PhosphorIcons.QrCode,
    "phosphor-duotone": PhosphorDuotoneIcons.QrCode,
    remix: RemixIcons.RiQrCodeLine,
    iconoir: IconoirIcons.QrCode,
  },
  emoji: {
    lucide: LucideIcons.Smile,
    tabler: TablerIcons.IconMoodSmile,
    phosphor: PhosphorIcons.Smiley,
    "phosphor-duotone": PhosphorDuotoneIcons.Smiley,
    remix: RemixIcons.RiEmotionLine,
    iconoir: IconoirIcons.Emoji,
  },
  sticker: {
    lucide: LucideIcons.Sticker,
    tabler: TablerIcons.IconSticker2,
    phosphor: PhosphorIcons.Sticker,
    "phosphor-duotone": PhosphorDuotoneIcons.Sticker,
    remix: RemixIcons.RiSparklingLine,
    iconoir: IconoirIcons.BubbleStar,
  },
  audio: {
    lucide: LucideIcons.Mic,
    tabler: TablerIcons.IconMicrophone,
    phosphor: PhosphorIcons.Microphone,
    "phosphor-duotone": PhosphorDuotoneIcons.Microphone,
    remix: RemixIcons.RiMicLine,
    iconoir: IconoirIcons.Microphone,
  },
  calculator: {
    lucide: LucideIcons.Calculator,
    tabler: TablerIcons.IconCalculator,
    phosphor: PhosphorIcons.Calculator,
    "phosphor-duotone": PhosphorDuotoneIcons.Calculator,
    remix: RemixIcons.RiCalculatorLine,
    iconoir: IconoirIcons.Calculator,
  },
  translator: {
    lucide: LucideIcons.Languages,
    tabler: TablerIcons.IconLanguage,
    phosphor: PhosphorIcons.Translate,
    "phosphor-duotone": PhosphorDuotoneIcons.Translate,
    remix: RemixIcons.RiTranslate2,
    iconoir: IconoirIcons.Translate,
  },
  clock: {
    lucide: LucideIcons.Clock,
    tabler: TablerIcons.IconClock,
    phosphor: PhosphorIcons.Clock,
    "phosphor-duotone": PhosphorDuotoneIcons.Clock,
    remix: RemixIcons.RiTimeLine,
    iconoir: IconoirIcons.Clock,
  },
  fixLanguage: {
    lucide: LucideIcons.Wrench,
    tabler: TablerIcons.IconWand,
    phosphor: PhosphorIcons.MagicWand,
    "phosphor-duotone": PhosphorDuotoneIcons.MagicWand,
    remix: RemixIcons.RiMagicLine,
    iconoir: IconoirIcons.MagicWand,
  },
  aiAssistant: {
    lucide: LunoAIIcon,
    tabler: LunoAIIcon,
    phosphor: LunoAIIcon,
    "phosphor-duotone": LunoAIIcon,
    remix: LunoAIIcon,
    iconoir: LunoAIIcon,
  },
  home: {
    lucide: LucideIcons.Home,
    tabler: TablerIcons.IconHome,
    phosphor: PhosphorIcons.House,
    "phosphor-duotone": PhosphorDuotoneIcons.House,
    remix: RemixIcons.RiHomeLine,
    iconoir: IconoirIcons.Home,
  },
  explore: {
    lucide: LucideIcons.Compass,
    tabler: TablerIcons.IconCompass,
    phosphor: PhosphorIcons.Compass,
    "phosphor-duotone": PhosphorDuotoneIcons.Compass,
    remix: RemixIcons.RiCompass3Line,
    iconoir: IconoirIcons.Compass,
  },
  general: {
    lucide: LucideIcons.SlidersHorizontal,
    tabler: TablerIcons.IconAdjustmentsHorizontal,
    phosphor: PhosphorIcons.SlidersHorizontal,
    "phosphor-duotone": PhosphorDuotoneIcons.SlidersHorizontal,
    remix: RemixIcons.RiEqualizerLine,
    iconoir: IconoirIcons.ControlSlider,
  },
  appearance: {
    lucide: LucideIcons.Palette,
    tabler: TablerIcons.IconPalette,
    phosphor: PhosphorIcons.Palette,
    "phosphor-duotone": PhosphorDuotoneIcons.Palette,
    remix: RemixIcons.RiPaletteLine,
    iconoir: IconoirIcons.Palette,
  },
  editorCat: {
    lucide: LucideIcons.Pencil,
    tabler: TablerIcons.IconPencil,
    phosphor: PhosphorIcons.Pencil,
    "phosphor-duotone": PhosphorDuotoneIcons.Pencil,
    remix: RemixIcons.RiPencilLine,
    iconoir: IconoirIcons.EditPencil,
  },
  templates: {
    lucide: LucideIcons.LayoutTemplate,
    tabler: TablerIcons.IconLayout,
    phosphor: PhosphorIcons.Layout,
    "phosphor-duotone": PhosphorDuotoneIcons.Layout,
    remix: RemixIcons.RiLayoutLine,
    iconoir: IconoirIcons.LayoutLeft,
  },
  relations: {
    lucide: LucideIcons.GitFork,
    tabler: TablerIcons.IconGitFork,
    phosphor: PhosphorIcons.GitFork,
    "phosphor-duotone": PhosphorDuotoneIcons.GitFork,
    remix: RemixIcons.RiGitForkLine,
    iconoir: IconoirIcons.GitFork,
  },
  canvas: {
    lucide: LucideIcons.LayoutDashboard,
    tabler: TablerIcons.IconLayoutGrid,
    phosphor: PhosphorIcons.SquaresFour,
    "phosphor-duotone": PhosphorDuotoneIcons.SquaresFour,
    remix: RemixIcons.RiDashboardLine,
    iconoir: IconoirIcons.ViewGrid,
  },
  graph: {
    lucide: LucideIcons.GitFork,
    tabler: TablerIcons.IconGitFork,
    phosphor: PhosphorIcons.GitFork,
    "phosphor-duotone": PhosphorDuotoneIcons.GitFork,
    remix: RemixIcons.RiGitForkLine,
    iconoir: IconoirIcons.GitFork,
  },
  shortcuts: {
    lucide: LucideIcons.Keyboard,
    tabler: TablerIcons.IconKeyboard,
    phosphor: PhosphorIcons.Keyboard,
    "phosphor-duotone": PhosphorDuotoneIcons.Keyboard,
    remix: RemixIcons.RiKeyboardLine,
    iconoir: IconoirIcons.KeyCommand,
  },
  storage: {
    lucide: LucideIcons.Database,
    tabler: TablerIcons.IconDatabase,
    phosphor: PhosphorIcons.Database,
    "phosphor-duotone": PhosphorDuotoneIcons.Database,
    remix: RemixIcons.RiDatabase2Line,
    iconoir: IconoirIcons.Database,
  },
  backup: {
    lucide: LucideIcons.Cloud,
    tabler: TablerIcons.IconCloud,
    phosphor: PhosphorIcons.Cloud,
    "phosphor-duotone": PhosphorDuotoneIcons.Cloud,
    remix: RemixIcons.RiCloudLine,
    iconoir: IconoirIcons.Cloud,
  },
  privacy: {
    lucide: LucideIcons.Lock,
    tabler: TablerIcons.IconLock,
    phosphor: PhosphorIcons.Lock,
    "phosphor-duotone": PhosphorDuotoneIcons.Lock,
    remix: RemixIcons.RiLockLine,
    iconoir: IconoirIcons.Lock,
  },
  about: {
    lucide: LucideIcons.Info,
    tabler: TablerIcons.IconInfoCircle,
    phosphor: PhosphorIcons.Info,
    "phosphor-duotone": PhosphorDuotoneIcons.Info,
    remix: RemixIcons.RiInformationLine,
    iconoir: IconoirIcons.InfoCircle,
  },
  rotateCcw: {
    lucide: LucideIcons.RotateCcw,
    tabler: TablerIcons.IconRotate2,
    phosphor: PhosphorIcons.ArrowCounterClockwise,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowCounterClockwise,
    remix: RemixIcons.RiRestartLine,
    iconoir: IconoirIcons.Restart,
  },
  download: {
    lucide: LucideIcons.Download,
    tabler: TablerIcons.IconDownload,
    phosphor: PhosphorIcons.DownloadSimple,
    "phosphor-duotone": PhosphorDuotoneIcons.DownloadSimple,
    remix: RemixIcons.RiDownloadLine,
    iconoir: IconoirIcons.Download,
  },
  refresh: {
    lucide: LucideIcons.RefreshCw,
    tabler: TablerIcons.IconRefresh,
    phosphor: PhosphorIcons.ArrowsClockwise,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowsClockwise,
    remix: RemixIcons.RiRefreshLine,
    iconoir: IconoirIcons.Refresh,
  },
  externalLink: {
    lucide: LucideIcons.ExternalLink,
    tabler: TablerIcons.IconExternalLink,
    phosphor: PhosphorIcons.ArrowSquareOut,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowSquareOut,
    remix: RemixIcons.RiExternalLinkLine,
    iconoir: IconoirIcons.OpenNewWindow,
  },
  ai: {
    lucide: LunoAIIcon,
    tabler: LunoAIIcon,
    phosphor: LunoAIIcon,
    "phosphor-duotone": LunoAIIcon,
    remix: LunoAIIcon,
    iconoir: LunoAIIcon,
  },
  sparkles: {
    lucide: LucideIcons.Sparkles,
    tabler: TablerIcons.IconSparkles,
    phosphor: PhosphorIcons.Sparkle,
    "phosphor-duotone": PhosphorDuotoneIcons.Sparkle,
    remix: RemixIcons.RiSparklingLine,
    iconoir: IconoirIcons.Sparks,
  },
  tools: {
    lucide: LucideIcons.Wrench,
    tabler: TablerIcons.IconTool || TablerIcons.IconTools,
    phosphor: PhosphorIcons.Wrench,
    "phosphor-duotone": PhosphorDuotoneIcons.Wrench,
    remix: RemixIcons.RiToolsLine,
    iconoir: IconoirIcons.Wrench,
  },
  features: {
    lucide: LucideIcons.Wrench,
    tabler: TablerIcons.IconTool || TablerIcons.IconTools,
    phosphor: PhosphorIcons.Wrench,
    "phosphor-duotone": PhosphorDuotoneIcons.Wrench,
    remix: RemixIcons.RiToolsLine,
    iconoir: IconoirIcons.Wrench,
  },
  plus: {
    lucide: LucideIcons.Plus,
    tabler: TablerIcons.IconPlus,
    phosphor: PhosphorIcons.Plus,
    "phosphor-duotone": PhosphorDuotoneIcons.Plus,
    remix: RemixIcons.RiAddLine,
    iconoir: IconoirIcons.Plus,
  },
  plusCircle: {
    lucide: LucideIcons.PlusCircle,
    tabler: TablerIcons.IconCirclePlus,
    phosphor: PhosphorIcons.PlusCircle,
    "phosphor-duotone": PhosphorDuotoneIcons.PlusCircle,
    remix: RemixIcons.RiAddCircleLine,
    iconoir: IconoirIcons.PlusCircle,
  },
  folder: {
    lucide: LucideIcons.Folder,
    tabler: TablerIcons.IconFolder,
    phosphor: PhosphorIcons.Folder,
    "phosphor-duotone": PhosphorDuotoneIcons.Folder,
    remix: RemixIcons.RiFolderLine,
    iconoir: IconoirIcons.Folder,
  },
  folderOpen: {
    lucide: LucideIcons.FolderOpen,
    tabler: TablerIcons.IconFolderOpen,
    phosphor: PhosphorIcons.FolderOpen,
    "phosphor-duotone": PhosphorDuotoneIcons.FolderOpen,
    remix: RemixIcons.RiFolderOpenLine,
    iconoir: IconoirIcons.Folder,
  },
  folderPlus: {
    lucide: LucideIcons.FolderPlus,
    tabler: TablerIcons.IconFolderPlus,
    phosphor: PhosphorIcons.FolderPlus,
    "phosphor-duotone": PhosphorDuotoneIcons.FolderPlus,
    remix: RemixIcons.RiFolderAddLine,
    iconoir: IconoirIcons.FolderPlus,
  },
  files: {
    lucide: LucideIcons.Files,
    tabler: TablerIcons.IconFiles,
    phosphor: PhosphorIcons.Files,
    "phosphor-duotone": PhosphorDuotoneIcons.Files,
    remix: RemixIcons.RiFileCopyLine,
    iconoir: IconoirIcons.MultiplePages,
  },
  fileText: {
    lucide: LucideIcons.FileText,
    tabler: TablerIcons.IconFileText,
    phosphor: PhosphorIcons.FileText,
    "phosphor-duotone": PhosphorDuotoneIcons.FileText,
    remix: RemixIcons.RiFileTextLine,
    iconoir: IconoirIcons.Page,
  },
  fileCode: {
    lucide: LucideIcons.FileCode,
    tabler: TablerIcons.IconFileCode,
    phosphor: PhosphorIcons.FileCode,
    "phosphor-duotone": PhosphorDuotoneIcons.FileCode,
    remix: RemixIcons.RiFileCodeLine,
    iconoir: IconoirIcons.CodeBracketsSquare,
  },
  fileImage: {
    lucide: LucideIcons.FileImage,
    tabler: TablerIcons.IconPhoto,
    phosphor: PhosphorIcons.Image,
    "phosphor-duotone": PhosphorDuotoneIcons.Image,
    remix: RemixIcons.RiImageLine,
    iconoir: IconoirIcons.MediaImage,
  },
  fileVideo: {
    lucide: LucideIcons.FileVideo,
    tabler: TablerIcons.IconVideo,
    phosphor: PhosphorIcons.Video,
    "phosphor-duotone": PhosphorDuotoneIcons.Video,
    remix: RemixIcons.RiFilmLine,
    iconoir: IconoirIcons.MediaVideo,
  },
  fileAudio: {
    lucide: LucideIcons.FileAudio,
    tabler: TablerIcons.IconMusic,
    phosphor: PhosphorIcons.MusicNote,
    "phosphor-duotone": PhosphorDuotoneIcons.MusicNote,
    remix: RemixIcons.RiMusic2Line,
    iconoir: IconoirIcons.MusicNote,
  },
  fileZip: {
    lucide: LucideIcons.FolderArchive,
    tabler: TablerIcons.IconFileZip,
    phosphor: PhosphorIcons.Archive,
    "phosphor-duotone": PhosphorDuotoneIcons.Archive,
    remix: RemixIcons.RiFileZipLine,
    iconoir: IconoirIcons.Archive,
  },
  fileSpreadsheet: {
    lucide: LucideIcons.FileSpreadsheet,
    tabler: TablerIcons.IconFileSpreadsheet,
    phosphor: PhosphorIcons.Table || PhosphorIcons.FileXls,
    "phosphor-duotone": PhosphorDuotoneIcons.Table || PhosphorDuotoneIcons.FileXls,
    remix: RemixIcons.RiFileExcel2Line,
    iconoir: IconoirIcons.Table,
  },
  filePdf: {
    lucide: LucideIcons.File,
    tabler: TablerIcons.IconFile,
    phosphor: PhosphorIcons.File,
    "phosphor-duotone": PhosphorDuotoneIcons.File,
    remix: RemixIcons.RiFileLine,
    iconoir: IconoirIcons.EmptyPage,
  },
  file: {
    lucide: LucideIcons.File,
    tabler: TablerIcons.IconFile,
    phosphor: PhosphorIcons.File,
    "phosphor-duotone": PhosphorDuotoneIcons.File,
    remix: RemixIcons.RiFileLine,
    iconoir: IconoirIcons.EmptyPage,
  },
  select: {
    lucide: LucideIcons.MousePointer2,
    tabler: TablerIcons.IconPointer || TablerIcons.IconPointer2,
    phosphor: PhosphorIcons.Cursor,
    "phosphor-duotone": PhosphorDuotoneIcons.Cursor,
    remix: RemixIcons.RiCursorLine,
    iconoir: IconoirIcons.CursorPointer,
  },
  settings: {
    lucide: LucideIcons.Settings,
    tabler: TablerIcons.IconSettings,
    phosphor: PhosphorIcons.Gear,
    "phosphor-duotone": PhosphorDuotoneIcons.Gear,
    remix: RemixIcons.RiSettings3Line,
    iconoir: IconoirIcons.Settings,
  },
  search: {
    lucide: LucideIcons.Search,
    tabler: TablerIcons.IconSearch,
    phosphor: PhosphorIcons.MagnifyingGlass,
    "phosphor-duotone": PhosphorDuotoneIcons.MagnifyingGlass,
    remix: RemixIcons.RiSearchLine,
    iconoir: IconoirIcons.Search,
  },
  star: {
    lucide: LucideIcons.Star,
    tabler: TablerIcons.IconStar,
    phosphor: PhosphorIcons.Star,
    "phosphor-duotone": PhosphorDuotoneIcons.Star,
    remix: RemixIcons.RiStarLine,
    iconoir: IconoirIcons.Star,
  },
  tag: {
    lucide: LucideIcons.Tag,
    tabler: TablerIcons.IconTag,
    phosphor: PhosphorIcons.Tag,
    "phosphor-duotone": PhosphorDuotoneIcons.Tag,
    remix: RemixIcons.RiPriceTag3Line,
    iconoir: IconoirIcons.Label,
  },
  lock: {
    lucide: LucideIcons.Lock,
    tabler: TablerIcons.IconLock,
    phosphor: PhosphorIcons.Lock,
    "phosphor-duotone": PhosphorDuotoneIcons.Lock,
    remix: RemixIcons.RiLockLine,
    iconoir: IconoirIcons.Lock,
  },
  unlock: {
    lucide: LucideIcons.Unlock,
    tabler: TablerIcons.IconLockOpen,
    phosphor: PhosphorIcons.LockOpen,
    "phosphor-duotone": PhosphorDuotoneIcons.LockOpen,
    remix: RemixIcons.RiLockUnlockLine,
    iconoir: IconoirIcons.LockSlash,
  },
  key: {
    lucide: LucideIcons.Key,
    tabler: TablerIcons.IconKey,
    phosphor: PhosphorIcons.Key,
    "phosphor-duotone": PhosphorDuotoneIcons.Key,
    remix: RemixIcons.RiKey2Line,
    iconoir: IconoirIcons.Key,
  },
  pencil: {
    lucide: LucideIcons.Pencil,
    tabler: TablerIcons.IconPencil,
    phosphor: PhosphorIcons.Pencil,
    "phosphor-duotone": PhosphorDuotoneIcons.Pencil,
    remix: RemixIcons.RiPencilLine,
    iconoir: IconoirIcons.EditPencil,
  },
  copy: {
    lucide: LucideIcons.Copy,
    tabler: TablerIcons.IconCopy,
    phosphor: PhosphorIcons.Copy,
    "phosphor-duotone": PhosphorDuotoneIcons.Copy,
    remix: RemixIcons.RiFileCopyLine,
    iconoir: IconoirIcons.Copy,
  },
  clipboard: {
    lucide: LucideIcons.ClipboardList,
    tabler: TablerIcons.IconClipboardList,
    phosphor: PhosphorIcons.ClipboardText,
    "phosphor-duotone": PhosphorDuotoneIcons.ClipboardText,
    remix: RemixIcons.RiClipboardLine,
    iconoir: IconoirIcons.PasteClipboard,
  },
  chevronDown: {
    lucide: LucideIcons.ChevronDown,
    tabler: TablerIcons.IconChevronDown,
    phosphor: PhosphorIcons.CaretDown,
    "phosphor-duotone": PhosphorDuotoneIcons.CaretDown,
    remix: RemixIcons.RiArrowDownSLine,
    iconoir: IconoirIcons.NavArrowDown,
  },
  chevronRight: {
    lucide: LucideIcons.ChevronRight,
    tabler: TablerIcons.IconChevronRight,
    phosphor: PhosphorIcons.CaretRight,
    "phosphor-duotone": PhosphorDuotoneIcons.CaretRight,
    remix: RemixIcons.RiArrowRightSLine,
    iconoir: IconoirIcons.NavArrowRight,
  },
  chevronLeft: {
    lucide: LucideIcons.ChevronLeft,
    tabler: TablerIcons.IconChevronLeft,
    phosphor: PhosphorIcons.CaretLeft,
    "phosphor-duotone": PhosphorDuotoneIcons.CaretLeft,
    remix: RemixIcons.RiArrowLeftSLine,
    iconoir: IconoirIcons.NavArrowLeft,
  },
  arrowLeft: {
    lucide: LucideIcons.ArrowLeft,
    tabler: TablerIcons.IconArrowLeft,
    phosphor: PhosphorIcons.ArrowLeft,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowLeft,
    remix: RemixIcons.RiArrowLeftLine,
    iconoir: IconoirIcons.ArrowLeft,
  },
  eye: {
    lucide: LucideIcons.Eye,
    tabler: TablerIcons.IconEye,
    phosphor: PhosphorIcons.Eye,
    "phosphor-duotone": PhosphorDuotoneIcons.Eye,
    remix: RemixIcons.RiEyeLine,
    iconoir: IconoirIcons.Eye,
  },
  tablet: {
    lucide: LucideIcons.Tablet,
    tabler: TablerIcons.IconDeviceTablet,
    phosphor: PhosphorIcons.DeviceTablet,
    "phosphor-duotone": PhosphorDuotoneIcons.DeviceTablet,
    remix: RemixIcons.RiTabletLine,
    iconoir: IconoirIcons.PenTablet,
  },
  smartphone: {
    lucide: LucideIcons.Smartphone,
    tabler: TablerIcons.IconDeviceMobile,
    phosphor: PhosphorIcons.DeviceMobile,
    "phosphor-duotone": PhosphorDuotoneIcons.DeviceMobile,
    remix: RemixIcons.RiSmartphoneLine,
    iconoir: IconoirIcons.SmartphoneDevice,
  },
  panelLeft: {
    lucide: LucideIcons.PanelLeft,
    tabler: TablerIcons.IconLayoutSidebar,
    phosphor: PhosphorIcons.Sidebar,
    "phosphor-duotone": PhosphorDuotoneIcons.Sidebar,
    remix: RemixIcons.RiSideBarLine,
    iconoir: IconoirIcons.SidebarExpand,
  },
  panelLeftClose: {
    lucide: LucideIcons.PanelLeftClose,
    tabler: TablerIcons.IconLayoutSidebarLeftCollapse,
    phosphor: PhosphorIcons.SidebarSimple,
    "phosphor-duotone": PhosphorDuotoneIcons.SidebarSimple,
    remix: RemixIcons.RiMenuFoldLine,
    iconoir: IconoirIcons.SidebarCollapse,
  },
  sun: {
    lucide: LucideIcons.Sun,
    tabler: TablerIcons.IconSun,
    phosphor: PhosphorIcons.Sun,
    "phosphor-duotone": PhosphorDuotoneIcons.Sun,
    remix: RemixIcons.RiSunLine,
    iconoir: IconoirIcons.SunLight,
  },
  moon: {
    lucide: LucideIcons.Moon,
    tabler: TablerIcons.IconMoon,
    phosphor: PhosphorIcons.Moon,
    "phosphor-duotone": PhosphorDuotoneIcons.Moon,
    remix: RemixIcons.RiMoonLine,
    iconoir: IconoirIcons.HalfMoon,
  },
  monitor: {
    lucide: LucideIcons.Monitor,
    tabler: TablerIcons.IconDeviceDesktop,
    phosphor: PhosphorIcons.Desktop,
    "phosphor-duotone": PhosphorDuotoneIcons.Desktop,
    remix: RemixIcons.RiComputerLine,
    iconoir: IconoirIcons.Computer,
  },
  check: {
    lucide: LucideIcons.Check,
    tabler: TablerIcons.IconCheck,
    phosphor: PhosphorIcons.Check,
    "phosphor-duotone": PhosphorDuotoneIcons.Check,
    remix: RemixIcons.RiCheckLine,
    iconoir: IconoirIcons.Check,
  },
  x: {
    lucide: LucideIcons.X,
    tabler: TablerIcons.IconX,
    phosphor: PhosphorIcons.X,
    "phosphor-duotone": PhosphorDuotoneIcons.X,
    remix: RemixIcons.RiCloseLine,
    iconoir: IconoirIcons.Xmark,
  },
  calendar: {
    lucide: LucideIcons.Calendar,
    tabler: TablerIcons.IconCalendar,
    phosphor: PhosphorIcons.Calendar,
    "phosphor-duotone": PhosphorDuotoneIcons.Calendar,
    remix: RemixIcons.RiCalendarLine,
    iconoir: IconoirIcons.Calendar,
  },
  users: {
    lucide: LucideIcons.Users,
    tabler: TablerIcons.IconUsers,
    phosphor: PhosphorIcons.Users,
    "phosphor-duotone": PhosphorDuotoneIcons.Users,
    remix: RemixIcons.RiGroupLine,
    iconoir: IconoirIcons.Group,
  },
  briefcase: {
    lucide: LucideIcons.Briefcase,
    tabler: TablerIcons.IconBriefcase,
    phosphor: PhosphorIcons.Briefcase,
    "phosphor-duotone": PhosphorDuotoneIcons.Briefcase,
    remix: RemixIcons.RiBriefcaseLine,
    iconoir: IconoirIcons.Suitcase,
  },
  lightbulb: {
    lucide: LucideIcons.Lightbulb,
    tabler: TablerIcons.IconBulb,
    phosphor: PhosphorIcons.Lightbulb,
    "phosphor-duotone": PhosphorDuotoneIcons.Lightbulb,
    remix: RemixIcons.RiLightbulbLine,
    iconoir: IconoirIcons.LightBulb,
  },
  arrowRight: {
    lucide: LucideIcons.ArrowRight,
    tabler: TablerIcons.IconArrowRight,
    phosphor: PhosphorIcons.ArrowRight,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowRight,
    remix: RemixIcons.RiArrowRightLine,
    iconoir: IconoirIcons.ArrowRight,
  },
  helpCircle: {
    lucide: LucideIcons.HelpCircle,
    tabler: TablerIcons.IconHelp || TablerIcons.IconQuestionMark,
    phosphor: PhosphorIcons.Question,
    "phosphor-duotone": PhosphorDuotoneIcons.Question,
    remix: RemixIcons.RiQuestionLine,
    iconoir: IconoirIcons.HelpCircle,
  },
  keyboard: {
    lucide: LucideIcons.Keyboard,
    tabler: TablerIcons.IconKeyboard,
    phosphor: PhosphorIcons.Keyboard,
    "phosphor-duotone": PhosphorDuotoneIcons.Keyboard,
    remix: RemixIcons.RiKeyboardLine,
    iconoir: IconoirIcons.KeyCommand,
  },
  bookOpen: {
    lucide: LucideIcons.BookOpen,
    tabler: TablerIcons.IconBook || TablerIcons.IconBook2,
    phosphor: PhosphorIcons.BookOpen,
    "phosphor-duotone": PhosphorDuotoneIcons.BookOpen,
    remix: RemixIcons.RiBookOpenLine,
    iconoir: IconoirIcons.OpenBook,
  },
  edit: {
    lucide: LucideIcons.PenLine || LucideIcons.Pencil,
    tabler: TablerIcons.IconPencil,
    phosphor: PhosphorIcons.PencilSimple,
    "phosphor-duotone": PhosphorDuotoneIcons.PencilSimple,
    remix: RemixIcons.RiEditLine,
    iconoir: IconoirIcons.EditPencil,
  },
  trash: {
    lucide: LucideIcons.Trash2 || LucideIcons.Trash,
    tabler: TablerIcons.IconTrash,
    phosphor: PhosphorIcons.Trash,
    "phosphor-duotone": PhosphorDuotoneIcons.Trash,
    remix: RemixIcons.RiDeleteBinLine,
    iconoir: IconoirIcons.Trash,
  },
  moreHorizontal: {
    lucide: LucideIcons.MoreHorizontal,
    tabler: TablerIcons.IconDots,
    phosphor: PhosphorIcons.DotsThree,
    "phosphor-duotone": PhosphorDuotoneIcons.DotsThree,
    remix: RemixIcons.RiMoreLine,
    iconoir: IconoirIcons.MoreHoriz,
  },
  moreVertical: {
    lucide: LucideIcons.MoreVertical,
    tabler: TablerIcons.IconDotsVertical,
    phosphor: PhosphorIcons.DotsThreeVertical,
    "phosphor-duotone": PhosphorDuotoneIcons.DotsThreeVertical,
    remix: RemixIcons.RiMore2Line,
    iconoir: IconoirIcons.MoreVert,
  },
  more: {
    lucide: LucideIcons.MoreHorizontal,
    tabler: TablerIcons.IconDots,
    phosphor: PhosphorIcons.DotsThree,
    "phosphor-duotone": PhosphorDuotoneIcons.DotsThree,
    remix: RemixIcons.RiMoreLine,
    iconoir: IconoirIcons.MoreHoriz,
  },
  panelRight: {
    lucide: LucideIcons.PanelRight,
    tabler: TablerIcons.IconLayoutSidebarRight,
    phosphor: PhosphorIcons.SidebarSimple,
    "phosphor-duotone": PhosphorDuotoneIcons.SidebarSimple,
    remix: RemixIcons.RiLayoutRightLine,
    iconoir: IconoirIcons.LayoutRight,
  },
  save: {
    lucide: LucideIcons.Save,
    tabler: TablerIcons.IconDeviceFloppy,
    phosphor: PhosphorIcons.FloppyDisk,
    "phosphor-duotone": PhosphorDuotoneIcons.FloppyDisk,
    remix: RemixIcons.RiSaveLine,
    iconoir: IconoirIcons.FloppyDisk,
  },
  share: {
    lucide: LucideIcons.Share2,
    tabler: TablerIcons.IconShare,
    phosphor: PhosphorIcons.ShareNetwork,
    "phosphor-duotone": PhosphorDuotoneIcons.ShareNetwork,
    remix: RemixIcons.RiShareLine,
    iconoir: IconoirIcons.ShareAndroid,
  },
  history: {
    lucide: LucideIcons.History,
    tabler: TablerIcons.IconHistory,
    phosphor: PhosphorIcons.ClockCounterClockwise,
    "phosphor-duotone": PhosphorDuotoneIcons.ClockCounterClockwise,
    remix: RemixIcons.RiHistoryLine,
    iconoir: IconoirIcons.ClockRotateRight,
  },
  play: {
    lucide: LucideIcons.Play,
    tabler: TablerIcons.IconPlayerPlay || TablerIcons.IconPlayCard,
    phosphor: PhosphorIcons.Play,
    "phosphor-duotone": PhosphorDuotoneIcons.Play,
    remix: RemixIcons.RiPlayLine,
    iconoir: IconoirIcons.Play,
  },
  pause: {
    lucide: LucideIcons.Pause,
    tabler: TablerIcons.IconPlayerPause,
    phosphor: PhosphorIcons.Pause,
    "phosphor-duotone": PhosphorDuotoneIcons.Pause,
    remix: RemixIcons.RiPauseLine,
    iconoir: IconoirIcons.Pause,
  },
  volume: {
    lucide: LucideIcons.Volume2 || LucideIcons.Volume1,
    tabler: TablerIcons.IconVolume,
    phosphor: PhosphorIcons.SpeakerHigh,
    "phosphor-duotone": PhosphorDuotoneIcons.SpeakerHigh,
    remix: RemixIcons.RiVolumeUpLine,
    iconoir: IconoirIcons.SoundHigh,
  },
  volumeX: {
    lucide: LucideIcons.VolumeX,
    tabler: TablerIcons.IconVolumeOff,
    phosphor: PhosphorIcons.SpeakerSlash,
    "phosphor-duotone": PhosphorDuotoneIcons.SpeakerSlash,
    remix: RemixIcons.RiVolumeMuteLine,
    iconoir: IconoirIcons.SoundOff,
  },
  pip: {
    lucide: LucideIcons.PictureInPicture2 || LucideIcons.PictureInPicture,
    tabler: TablerIcons.IconPictureInPicture || TablerIcons.IconPictureInPictureOn,
    phosphor: PhosphorIcons.Browsers || PhosphorIcons.PictureInPicture,
    "phosphor-duotone": PhosphorDuotoneIcons.Browsers || PhosphorDuotoneIcons.PictureInPicture,
    remix: RemixIcons.RiPictureInPicture2Line,
    iconoir: IconoirIcons.OpenInWindow,
  },
  zoomIn: {
    lucide: LucideIcons.ZoomIn,
    tabler: TablerIcons.IconZoomIn,
    phosphor: PhosphorIcons.MagnifyingGlassPlus,
    "phosphor-duotone": PhosphorDuotoneIcons.MagnifyingGlassPlus,
    remix: RemixIcons.RiZoomInLine,
    iconoir: IconoirIcons.ZoomIn,
  },
  zoomOut: {
    lucide: LucideIcons.ZoomOut,
    tabler: TablerIcons.IconZoomOut,
    phosphor: PhosphorIcons.MagnifyingGlassMinus,
    "phosphor-duotone": PhosphorDuotoneIcons.MagnifyingGlassMinus,
    remix: RemixIcons.RiZoomOutLine,
    iconoir: IconoirIcons.ZoomOut,
  },
  globe: {
    lucide: LucideIcons.Globe,
    tabler: TablerIcons.IconWorld || TablerIcons.IconBrowser,
    phosphor: PhosphorIcons.Globe,
    "phosphor-duotone": PhosphorDuotoneIcons.Globe,
    remix: RemixIcons.RiGlobalLine,
    iconoir: IconoirIcons.Globe,
  },
  browser: {
    lucide: LucideIcons.Globe,
    tabler: TablerIcons.IconWorld || TablerIcons.IconBrowser,
    phosphor: PhosphorIcons.Globe || PhosphorIcons.Browser,
    "phosphor-duotone": PhosphorDuotoneIcons.Globe || PhosphorDuotoneIcons.Browser,
    remix: RemixIcons.RiGlobalLine,
    iconoir: IconoirIcons.Globe,
  },
  unlink: {
    lucide: LucideIcons.Unlink,
    tabler: TablerIcons.IconUnlink,
    phosphor: PhosphorIcons.LinkBreak,
    "phosphor-duotone": PhosphorDuotoneIcons.LinkBreak,
    remix: RemixIcons.RiLinkUnlink,
    iconoir: IconoirIcons.LinkSlash,
  },
  cloudOff: {
    lucide: LucideIcons.CloudOff,
    tabler: TablerIcons.IconCloudOff,
    phosphor: PhosphorIcons.CloudSlash,
    "phosphor-duotone": PhosphorDuotoneIcons.CloudSlash,
    remix: RemixIcons.RiCloudOffLine,
    iconoir: IconoirIcons.CloudXmark,
  },
  layoutGrid: {
    lucide: LucideIcons.LayoutGrid,
    tabler: TablerIcons.IconLayoutGrid,
    phosphor: PhosphorIcons.SquaresFour,
    "phosphor-duotone": PhosphorDuotoneIcons.SquaresFour,
    remix: RemixIcons.RiLayoutGridLine,
    iconoir: IconoirIcons.ViewGrid,
  },
  repeat: {
    lucide: LucideIcons.Repeat,
    tabler: TablerIcons.IconRepeat,
    phosphor: PhosphorIcons.Repeat,
    "phosphor-duotone": PhosphorDuotoneIcons.Repeat,
    remix: RemixIcons.RiRepeatLine,
    iconoir: IconoirIcons.Repeat,
  },
  scissors: {
    lucide: LucideIcons.Scissors,
    tabler: TablerIcons.IconScissors,
    phosphor: PhosphorIcons.Scissors,
    "phosphor-duotone": PhosphorDuotoneIcons.Scissors,
    remix: RemixIcons.RiScissorsLine,
    iconoir: IconoirIcons.Scissor,
  },
  columns: {
    lucide: LucideIcons.Columns2 || LucideIcons.Columns,
    tabler: TablerIcons.IconColumns || TablerIcons.IconColumns2,
    phosphor: PhosphorIcons.Columns,
    "phosphor-duotone": PhosphorDuotoneIcons.Columns,
    remix: RemixIcons.RiLayoutColumnLine,
    iconoir: IconoirIcons.ViewColumns2,
  },
  shieldCheck: {
    lucide: LucideIcons.ShieldCheck,
    tabler: TablerIcons.IconShieldCheck,
    phosphor: PhosphorIcons.ShieldCheck,
    "phosphor-duotone": PhosphorDuotoneIcons.ShieldCheck,
    remix: RemixIcons.RiShieldCheckLine,
    iconoir: IconoirIcons.ShieldCheck,
  },
  shieldAlert: {
    lucide: LucideIcons.ShieldAlert,
    tabler: TablerIcons.IconShieldExclamation,
    phosphor: PhosphorIcons.ShieldWarning,
    "phosphor-duotone": PhosphorDuotoneIcons.ShieldWarning,
    remix: RemixIcons.RiShieldFlashLine,
    iconoir: IconoirIcons.ShieldAlert,
  },
  shuffle: {
    lucide: LucideIcons.Shuffle,
    tabler: TablerIcons.IconArrowsShuffle,
    phosphor: PhosphorIcons.Shuffle,
    "phosphor-duotone": PhosphorDuotoneIcons.Shuffle,
    remix: RemixIcons.RiShuffleLine,
    iconoir: IconoirIcons.Shuffle,
  },
  tagX: {
    lucide: LucideIcons.TagX || LucideIcons.Tag,
    tabler: TablerIcons.IconTagOff || TablerIcons.IconTag,
    phosphor: PhosphorIcons.TagSimple || PhosphorIcons.Tag,
    "phosphor-duotone": PhosphorDuotoneIcons.TagSimple || PhosphorDuotoneIcons.Tag,
    remix: RemixIcons.RiPriceTagLine,
    iconoir: IconoirIcons.Label,
  },
  imageOff: {
    lucide: LucideIcons.ImageOff,
    tabler: TablerIcons.IconPhotoOff,
    phosphor: PhosphorIcons.ImageSquare,
    "phosphor-duotone": PhosphorDuotoneIcons.ImageSquare,
    remix: RemixIcons.RiImage2Line,
    iconoir: IconoirIcons.MediaImageXmark,
  },
  textSelect: {
    lucide: LucideIcons.TextCursor || LucideIcons.Type,
    tabler: TablerIcons.IconCursorText || TablerIcons.IconLetterT,
    phosphor: PhosphorIcons.CursorText || PhosphorIcons.TextT,
    "phosphor-duotone": PhosphorDuotoneIcons.CursorText || PhosphorDuotoneIcons.TextT,
    remix: RemixIcons.RiInputCursorMove,
    iconoir: IconoirIcons.InputField,
  },
  pen: {
    lucide: LucideIcons.Pen,
    tabler: TablerIcons.IconBallpen || TablerIcons.IconPencil,
    phosphor: PhosphorIcons.Pen || PhosphorIcons.PencilSimple,
    "phosphor-duotone": PhosphorDuotoneIcons.Pen || PhosphorDuotoneIcons.PencilSimple,
    remix: RemixIcons.RiBallPenLine,
    iconoir: IconoirIcons.DesignPencil,
  },
  eraser: {
    lucide: LucideIcons.Eraser,
    tabler: TablerIcons.IconEraser,
    phosphor: PhosphorIcons.Eraser,
    "phosphor-duotone": PhosphorDuotoneIcons.Eraser,
    remix: RemixIcons.RiEraserLine,
    iconoir: IconoirIcons.Erase,
  },
  textBox: {
    lucide: LucideIcons.Type,
    tabler: TablerIcons.IconTypography || TablerIcons.IconLetterT,
    phosphor: PhosphorIcons.TextT,
    "phosphor-duotone": PhosphorDuotoneIcons.TextT,
    remix: RemixIcons.RiText,
    iconoir: IconoirIcons.TextBox,
  },
  shapeSquare: {
    lucide: LucideIcons.Square,
    tabler: TablerIcons.IconSquare,
    phosphor: PhosphorIcons.Square,
    "phosphor-duotone": PhosphorDuotoneIcons.Square,
    remix: RemixIcons.RiSquareLine,
    iconoir: IconoirIcons.Square,
  },
  shapeCircle: {
    lucide: LucideIcons.Circle,
    tabler: TablerIcons.IconCircle,
    phosphor: PhosphorIcons.Circle,
    "phosphor-duotone": PhosphorDuotoneIcons.Circle,
    remix: RemixIcons.RiCircleLine,
    iconoir: IconoirIcons.Circle,
  },
  shapeLine: {
    lucide: LucideIcons.Slash || LucideIcons.Minus,
    tabler: TablerIcons.IconSlash || TablerIcons.IconMinus,
    phosphor: PhosphorIcons.LineSegment || PhosphorIcons.Minus,
    "phosphor-duotone": PhosphorDuotoneIcons.LineSegment || PhosphorDuotoneIcons.Minus,
    remix: RemixIcons.RiSlashCommands,
    iconoir: IconoirIcons.Slash,
  },
  shapeArrow: {
    lucide: LucideIcons.MoveUpRight || LucideIcons.ArrowUpRight,
    tabler: TablerIcons.IconArrowUpRight,
    phosphor: PhosphorIcons.ArrowUpRight,
    "phosphor-duotone": PhosphorDuotoneIcons.ArrowUpRight,
    remix: RemixIcons.RiArrowRightUpLine,
    iconoir: IconoirIcons.ArrowUpRight,
  },
  bookmark: {
    lucide: LucideIcons.Bookmark,
    tabler: TablerIcons.IconBookmark,
    phosphor: PhosphorIcons.BookmarkSimple || PhosphorIcons.Bookmark,
    "phosphor-duotone": PhosphorDuotoneIcons.BookmarkSimple || PhosphorDuotoneIcons.Bookmark,
    remix: RemixIcons.RiBookmarkLine,
    iconoir: IconoirIcons.Bookmark,
  },
  printer: {
    lucide: LucideIcons.Printer,
    tabler: TablerIcons.IconPrinter,
    phosphor: PhosphorIcons.Printer,
    "phosphor-duotone": PhosphorDuotoneIcons.Printer,
    remix: RemixIcons.RiPrinterLine,
    iconoir: IconoirIcons.Printer,
  },
  textTransform: {
    lucide: LucideIcons.CaseSensitive,
    tabler: TablerIcons.IconLetterCase,
    phosphor: PhosphorIcons.TextAa,
    "phosphor-duotone": PhosphorDuotoneIcons.TextAa,
    remix: RemixIcons.RiFontSize,
    iconoir: IconoirIcons.TextSize,
  },
  plainInsert: {
    lucide: LucideIcons.Plus,
    tabler: TablerIcons.IconPlus,
    phosphor: PhosphorIcons.Plus,
    "phosphor-duotone": PhosphorDuotoneIcons.Plus,
    remix: RemixIcons.RiAddLine,
    iconoir: IconoirIcons.Plus,
  },
  lineNumbers: {
    lucide: LucideIcons.ListOrdered,
    tabler: TablerIcons.IconListNumbers,
    phosphor: PhosphorIcons.ListNumbers,
    "phosphor-duotone": PhosphorDuotoneIcons.ListNumbers,
    remix: RemixIcons.RiListOrdered,
    iconoir: IconoirIcons.NumberedListLeft,
  },
  monospace: {
    lucide: LucideIcons.Terminal,
    tabler: TablerIcons.IconTerminal2,
    phosphor: PhosphorIcons.Terminal,
    "phosphor-duotone": PhosphorDuotoneIcons.Terminal,
    remix: RemixIcons.RiTerminalLine,
    iconoir: IconoirIcons.Terminal,
  },
  convertMarkdown: {
    lucide: LucideIcons.FileCode,
    tabler: TablerIcons.IconMarkdown,
    phosphor: PhosphorIcons.FileCode,
    "phosphor-duotone": PhosphorDuotoneIcons.FileCode,
    remix: RemixIcons.RiMarkdownLine,
    iconoir: IconoirIcons.CodeBrackets,
  },
};

export function getToolbarIcon(toolId: string, pack: IconPackId = "lucide", fallback?: any) {
  const entry = TOOLBAR_ICON_MAP[toolId];
  const defaultIcon = fallback || LucideIcons.HelpCircle;
  if (!entry) return defaultIcon;
  return entry[pack] || entry.lucide || defaultIcon;
}

// Preset Emojis categorized
export const EMOJI_CATEGORIES = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    emojis: ["📁", "📂", "🗂️", "📦", "🗃️", "💼", "📌", "📍", "🏷️", "🔖", "📎", "🔗", "🗄️", "📋", "📊", "📥", "📤", "📇", "🖇️", "🔒", "🔑", "🗑️"],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    emojis: ["📝", "📄", "📃", "📑", "✍️", "🖋️", "✒️", "📖", "📚", "📕", "📗", "📘", "📙", "📓", "📔", "📒", "📜", "📰", "🖍️", "✏️", "✉️", "📩", "📨", "📯", "📬", "📮", "🗞️"],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    emojis: ["💡", "🧠", "🎯", "🚀", "⭐", "✨", "🌟", "🏆", "🎖️", "🥇", "🥈", "🥉", "👑", "🔥", "💎", "🎲", "🧩", "🎪", "⏳", "⌛", "⏰", "⏱️", "⏲️", "🧭", "🏁", "🚩", "🔔", "🔕"],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    emojis: ["💰", "💵", "💳", "🏦", "📈", "📉", "📊", "🛒", "🛍️", "🏷️", "🪙", "🧾", "💸", "💼", "🤝", "👔", "🏢", "🏬", "🏭", "🏛️", "💱", "💲", "💹", "⚖️", "📦", "🚚"],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    emojis: ["💻", "🖥️", "📱", "⌨️", "💾", "⚙️", "🔧", "🔨", "🛠️", "🔌", "⚡", "🛡️", "🔒", "🔑", "📡", "🌐", "🤖", "🎮", "🕹️", "🖨️", "🔋", "🔬", "🧮", "🎛️", "🎚️", "🛰️", "🧲", "🧪", "🧬", "🔭"],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    emojis: ["🖥️", "💻", "📱", "⌨️", "🖱️", "🖨️", "🕹️", "🎮", "🔌", "🔋", "💾", "📼", "💿", "📀", "📷", "📸", "📹", "📺", "📻", "🎙️", "🎧", "📡", "⏰", "💡", "🔦"],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    emojis: ["🎨", "🖌️", "🖍️", "🎭", "🎬", "📷", "📸", "📹", "🎥", "📽️", "🎞️", "🎙️", "🎤", "🎧", "🎵", "🎶", "🎼", "🎸", "🎹", "🥁", "🔮", "🔍", "🔎", "👁️", "✨", "🪄"],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    emojis: ["☕", "🍵", "🧋", "🍺", "🍷", "🍕", "🍔", "🍟", "🌭", "🍿", "🍜", "🍣", "🍱", "🍰", "🍦", "🏋️", "🏃", "🧘", "🚴", "🏊", "⚽", "🏀", "🎾", "✈️", "🚗", "🚆", "🚲", "🛵", "🛳️", "🏠", "🏡", "⛺", "🏝️", "🏖️", "🏕️", "🎁", "🎉", "🎈"],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    emojis: ["🌿", "🌸", "🍀", "🌻", "🌲", "🌴", "🍁", "🍂", "🌵", "🌾", "🌹", "🌷", "🐱", "🐶", "🦊", "🦁", "🐯", "🐼", "🐨", "🐦", "🦉", "🐝", "🦋", "☀️", "🌙", "☁️", "⛅", "🌧️", "⛈️", "❄️", "💧", "🌈", "🌊", "🪐"],
  },
  {
    nameKey: "iconPicker.catSmiley",
    nameEn: "Faces & Mood",
    emojis: ["😊", "😎", "🧐", "🤔", "🥳", "🤩", "🥰", "😇", "🤫", "😴", "🤓", "🤠", "🤖", "👽", "👻", "👍", "👏", "🙌", "🤝", "✌️", "🤞", "🤙", "🤟", "👊", "💪", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💖", "💯"],
  },
];

// Color palette options for custom note & folder icons
export const ICON_COLOR_PALETTE = [
  { id: "default", label: "Default", color: "" },
  { id: "emerald", label: "Emerald", color: "#26A295" },
  { id: "teal", label: "Teal", color: "#0d9488" },
  { id: "cyan", label: "Cyan", color: "#06b6d4" },
  { id: "sky", label: "Sky Blue", color: "#0284c7" },
  { id: "blue", label: "Blue", color: "#3b82f6" },
  { id: "indigo", label: "Indigo", color: "#6366f1" },
  { id: "violet", label: "Violet", color: "#8b5cf6" },
  { id: "lavender", label: "Lavender", color: "#a78bfa" },
  { id: "fuchsia", label: "Fuchsia", color: "#d946ef" },
  { id: "rose", label: "Rose", color: "#f43f5e" },
  { id: "ruby", label: "Ruby", color: "#e11d48" },
  { id: "crimson", label: "Crimson", color: "#dc2626" },
  { id: "coral", label: "Coral", color: "#ea580c" },
  { id: "orange", label: "Orange", color: "#f97316" },
  { id: "amber", label: "Amber", color: "#f59e0b" },
  { id: "gold", label: "Gold", color: "#eab308" },
  { id: "lime", label: "Lime", color: "#84cc16" },
  { id: "mint", label: "Mint", color: "#10b981" },
];

export interface IconCategoryItem {
  name: string;
  icon: any;
  tags: string[];
}

export interface IconCategoryGroup {
  nameKey: string;
  nameEn: string;
  items: IconCategoryItem[];
}

// Categorized Lucide Icons
export const LUCIDE_ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    items: [
      { name: "Folder", icon: LucideIcons.Folder, tags: ["folder", "directory", "files"] },
      { name: "FolderOpen", icon: LucideIcons.FolderOpen, tags: ["folder", "open", "dir"] },
      { name: "FolderArchive", icon: LucideIcons.FolderArchive, tags: ["archive", "backup"] },
      { name: "FolderKanban", icon: LucideIcons.FolderKanban, tags: ["kanban", "project", "tasks"] },
      { name: "FolderHeart", icon: LucideIcons.FolderHeart, tags: ["favorite", "love", "heart"] },
      { name: "FolderCode", icon: LucideIcons.FolderCode, tags: ["code", "dev", "tech"] },
      { name: "FolderGit2", icon: LucideIcons.FolderGit2, tags: ["git", "repo", "branch"] },
      { name: "FolderTree", icon: LucideIcons.FolderTree, tags: ["tree", "structure", "hierarchy"] },
      { name: "FolderRoot", icon: LucideIcons.FolderRoot, tags: ["root", "base", "main"] },
      { name: "FolderSync", icon: LucideIcons.FolderSync, tags: ["sync", "cloud", "refresh"] },
      { name: "FolderLock", icon: LucideIcons.FolderLock, tags: ["lock", "private", "secure"] },
      { name: "Archive", icon: LucideIcons.Archive, tags: ["box", "store", "old"] },
      { name: "Inbox", icon: LucideIcons.Inbox, tags: ["mail", "messages", "incoming"] },
      { name: "Package", icon: LucideIcons.Package, tags: ["box", "bundle", "module"] },
      { name: "Layers", icon: LucideIcons.Layers, tags: ["layers", "stack", "organization"] },
      { name: "Library", icon: LucideIcons.Library, tags: ["books", "collection", "library"] },
    ],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    items: [
      { name: "FileText", icon: LucideIcons.FileText, tags: ["file", "note", "doc", "text"] },
      { name: "FileCode", icon: LucideIcons.FileCode, tags: ["code", "script", "programming"] },
      { name: "FileSpreadsheet", icon: LucideIcons.FileSpreadsheet, tags: ["sheet", "table", "excel", "data"] },
      { name: "FileStack", icon: LucideIcons.FileStack, tags: ["files", "documents", "stack"] },
      { name: "FileSignature", icon: LucideIcons.FileSignature, tags: ["sign", "contract", "legal"] },
      { name: "FileCheck", icon: LucideIcons.FileCheck, tags: ["verified", "done", "approved"] },
      { name: "FileSearch", icon: LucideIcons.FileSearch, tags: ["search", "find", "inspect"] },
      { name: "FileTerminal", icon: LucideIcons.FileTerminal, tags: ["script", "cli", "command"] },
      { name: "BookOpen", icon: LucideIcons.BookOpen, tags: ["book", "read", "study", "documentation"] },
      { name: "BookMarked", icon: LucideIcons.BookMarked, tags: ["bookmark", "read", "favorite"] },
      { name: "Bookmark", icon: LucideIcons.Bookmark, tags: ["tag", "save", "mark"] },
      { name: "BookmarkCheck", icon: LucideIcons.BookmarkCheck, tags: ["saved", "bookmark", "done"] },
      { name: "Notebook", icon: LucideIcons.Notebook, tags: ["journal", "notes", "diary"] },
      { name: "NotebookPen", icon: LucideIcons.NotebookPen, tags: ["write", "diary", "pen"] },
      { name: "ScrollText", icon: LucideIcons.ScrollText, tags: ["history", "doc", "script"] },
      { name: "Newspaper", icon: LucideIcons.Newspaper, tags: ["news", "articles", "press"] },
    ],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    items: [
      { name: "CheckSquare", icon: LucideIcons.CheckSquare, tags: ["task", "todo", "done", "checkbox"] },
      { name: "CheckCircle2", icon: LucideIcons.CheckCircle2, tags: ["done", "completed", "success"] },
      { name: "ListTodo", icon: LucideIcons.ListTodo, tags: ["todo", "list", "checklist"] },
      { name: "ListChecks", icon: LucideIcons.ListChecks, tags: ["tasks", "plan", "review"] },
      { name: "Calendar", icon: LucideIcons.Calendar, tags: ["date", "event", "schedule", "planner"] },
      { name: "CalendarCheck", icon: LucideIcons.CalendarCheck, tags: ["deadline", "scheduled", "done"] },
      { name: "Clock", icon: LucideIcons.Clock, tags: ["time", "alarm", "history"] },
      { name: "Timer", icon: LucideIcons.Timer, tags: ["stopwatch", "pomodoro", "time"] },
      { name: "Hourglass", icon: LucideIcons.Hourglass, tags: ["wait", "time", "loading"] },
      { name: "Star", icon: LucideIcons.Star, tags: ["favorite", "important", "rate"] },
      { name: "Sparkles", icon: LucideIcons.Sparkles, tags: ["ai", "magic", "smart", "clean"] },
      { name: "Lightbulb", icon: LucideIcons.Lightbulb, tags: ["idea", "insight", "brainstorm"] },
      { name: "Target", icon: LucideIcons.Target, tags: ["goal", "focus", "objective"] },
      { name: "Rocket", icon: LucideIcons.Rocket, tags: ["launch", "project", "speed", "start"] },
      { name: "Trophy", icon: LucideIcons.Trophy, tags: ["winner", "award", "achievement"] },
      { name: "Medal", icon: LucideIcons.Medal, tags: ["award", "honor", "rank"] },
      { name: "Award", icon: LucideIcons.Award, tags: ["certificate", "badge", "quality"] },
      { name: "Crown", icon: LucideIcons.Crown, tags: ["king", "leader", "vip", "top"] },
      { name: "Flame", icon: LucideIcons.Flame, tags: ["hot", "urgent", "fire", "streak"] },
      { name: "Milestone", icon: LucideIcons.Milestone, tags: ["roadmap", "direction", "goal"] },
      { name: "Flag", icon: LucideIcons.Flag, tags: ["priority", "mark", "checkpoint"] },
      { name: "Bell", icon: LucideIcons.Bell, tags: ["reminder", "notify", "alert"] },
      { name: "Activity", icon: LucideIcons.Activity, tags: ["pulse", "health", "monitor", "stats"] },
    ],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    items: [
      { name: "Briefcase", icon: LucideIcons.Briefcase, tags: ["work", "job", "business", "company"] },
      { name: "BriefcaseBusiness", icon: LucideIcons.BriefcaseBusiness, tags: ["corporate", "enterprise", "work"] },
      { name: "GraduationCap", icon: LucideIcons.GraduationCap, tags: ["school", "study", "university", "education"] },
      { name: "School", icon: LucideIcons.School, tags: ["education", "college", "study"] },
      { name: "Landmark", icon: LucideIcons.Landmark, tags: ["bank", "government", "institution"] },
      { name: "Building2", icon: LucideIcons.Building2, tags: ["office", "company", "headquarters"] },
      { name: "Coins", icon: LucideIcons.Coins, tags: ["money", "finance", "crypto", "cash"] },
      { name: "CreditCard", icon: LucideIcons.CreditCard, tags: ["card", "payment", "bank"] },
      { name: "Wallet", icon: LucideIcons.Wallet, tags: ["wallet", "budget", "finance"] },
      { name: "Receipt", icon: LucideIcons.Receipt, tags: ["bill", "invoice", "payment", "expense"] },
      { name: "TrendingUp", icon: LucideIcons.TrendingUp, tags: ["growth", "chart", "increase", "success"] },
      { name: "TrendingDown", icon: LucideIcons.TrendingDown, tags: ["decrease", "loss", "chart"] },
      { name: "PieChart", icon: LucideIcons.PieChart, tags: ["stats", "analytics", "data"] },
      { name: "BarChart3", icon: LucideIcons.BarChart3, tags: ["bars", "growth", "metrics"] },
      { name: "ShoppingBag", icon: LucideIcons.ShoppingBag, tags: ["shop", "buy", "store"] },
      { name: "ShoppingCart", icon: LucideIcons.ShoppingCart, tags: ["cart", "ecommerce", "order"] },
      { name: "Tag", icon: LucideIcons.Tag, tags: ["price", "label", "category"] },
      { name: "Percent", icon: LucideIcons.Percent, tags: ["discount", "rate", "math"] },
      { name: "Gift", icon: LucideIcons.Gift, tags: ["present", "holiday", "birthday"] },
    ],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    items: [
      { name: "Code2", icon: LucideIcons.Code2, tags: ["code", "developer", "terminal"] },
      { name: "Terminal", icon: LucideIcons.Terminal, tags: ["console", "command", "bash", "cli"] },
      { name: "Workflow", icon: LucideIcons.Workflow, tags: ["workflow", "flow", "automation"] },
      { name: "GitBranch", icon: LucideIcons.GitBranch, tags: ["git", "branch", "version"] },
      { name: "GitPullRequest", icon: LucideIcons.GitPullRequest, tags: ["pr", "merge", "git"] },
      { name: "GitMerge", icon: LucideIcons.GitMerge, tags: ["merge", "git", "combine"] },
      { name: "GitCommit", icon: LucideIcons.GitCommit, tags: ["commit", "log", "history"] },
      { name: "GitFork", icon: LucideIcons.GitFork, tags: ["fork", "clone", "repo"] },
      { name: "Database", icon: LucideIcons.Database, tags: ["db", "storage", "sql", "data"] },
      { name: "Network", icon: LucideIcons.Network, tags: ["graph", "cluster", "nodes"] },
      { name: "Key", icon: LucideIcons.Key, tags: ["password", "secret", "security", "lock"] },
      { name: "KeyRound", icon: LucideIcons.KeyRound, tags: ["auth", "access", "token"] },
      { name: "Lock", icon: LucideIcons.Lock, tags: ["security", "pin", "private"] },
      { name: "Unlock", icon: LucideIcons.Unlock, tags: ["public", "open", "access"] },
      { name: "ShieldCheck", icon: LucideIcons.ShieldCheck, tags: ["security", "verified", "protection"] },
      { name: "ShieldAlert", icon: LucideIcons.ShieldAlert, tags: ["warning", "danger", "security"] },
      { name: "Zap", icon: LucideIcons.Zap, tags: ["fast", "energy", "power", "quick"] },
      { name: "Bug", icon: LucideIcons.Bug, tags: ["issue", "debug", "error", "defect"] },
      { name: "Binary", icon: LucideIcons.Binary, tags: ["data", "byte", "bits", "code"] },
      { name: "Braces", icon: LucideIcons.Braces, tags: ["json", "code", "syntax"] },
      { name: "Webhook", icon: LucideIcons.Webhook, tags: ["api", "integration", "hook"] },
    ],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    items: [
      { name: "Smartphone", icon: LucideIcons.Smartphone, tags: ["mobile", "phone", "app"] },
      { name: "Laptop", icon: LucideIcons.Laptop, tags: ["computer", "pc", "device"] },
      { name: "Monitor", icon: LucideIcons.Monitor, tags: ["screen", "desktop", "display"] },
      { name: "Tablet", icon: LucideIcons.Tablet, tags: ["ipad", "touch", "device"] },
      { name: "Server", icon: LucideIcons.Server, tags: ["backend", "hosting", "cloud"] },
      { name: "HardDrive", icon: LucideIcons.HardDrive, tags: ["disk", "storage", "memory"] },
      { name: "Cpu", icon: LucideIcons.Cpu, tags: ["hardware", "chip", "tech", "processor"] },
      { name: "Printer", icon: LucideIcons.Printer, tags: ["print", "paper", "office"] },
      { name: "Mouse", icon: LucideIcons.Mouse, tags: ["pointer", "click", "input"] },
      { name: "Keyboard", icon: LucideIcons.Keyboard, tags: ["type", "input", "keys"] },
      { name: "Headphones", icon: LucideIcons.Headphones, tags: ["audio", "listen", "music"] },
      { name: "Speaker", icon: LucideIcons.Speaker, tags: ["sound", "audio", "voice"] },
      { name: "BatteryCharging", icon: LucideIcons.BatteryCharging, tags: ["power", "charge", "energy"] },
      { name: "Wrench", icon: LucideIcons.Wrench, tags: ["tool", "fix", "repair"] },
      { name: "Hammer", icon: LucideIcons.Hammer, tags: ["build", "tool", "construction"] },
      { name: "Settings", icon: LucideIcons.Settings, tags: ["config", "gear", "preferences"] },
      { name: "Sliders", icon: LucideIcons.Sliders, tags: ["adjust", "controls", "options"] },
    ],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    items: [
      { name: "Camera", icon: LucideIcons.Camera, tags: ["photo", "media", "picture"] },
      { name: "Video", icon: LucideIcons.Video, tags: ["video", "film", "record"] },
      { name: "Film", icon: LucideIcons.Film, tags: ["movie", "cinema", "clip"] },
      { name: "Clapperboard", icon: LucideIcons.Clapperboard, tags: ["movie", "action", "director"] },
      { name: "Music", icon: LucideIcons.Music, tags: ["audio", "song", "playlist"] },
      { name: "Mic", icon: LucideIcons.Mic, tags: ["audio", "voice", "podcast"] },
      { name: "Radio", icon: LucideIcons.Radio, tags: ["broadcast", "fm", "station"] },
      { name: "Palette", icon: LucideIcons.Palette, tags: ["art", "design", "color", "theme"] },
      { name: "Brush", icon: LucideIcons.Brush, tags: ["paint", "art", "draw"] },
      { name: "PenTool", icon: LucideIcons.PenTool, tags: ["design", "draw", "creative", "vector"] },
      { name: "Pipette", icon: LucideIcons.Pipette, tags: ["eyedropper", "color", "picker"] },
      { name: "Eye", icon: LucideIcons.Eye, tags: ["view", "preview", "vision"] },
      { name: "Image", icon: LucideIcons.Image, tags: ["photo", "graphic", "picture"] },
      { name: "Globe", icon: LucideIcons.Globe, tags: ["web", "internet", "world", "online"] },
      { name: "Cloud", icon: LucideIcons.Cloud, tags: ["storage", "sync", "backup", "server"] },
      { name: "Compass", icon: LucideIcons.Compass, tags: ["explore", "navigation", "direction"] },
      { name: "MapPin", icon: LucideIcons.MapPin, tags: ["location", "place", "geo"] },
      { name: "Wand2", icon: LucideIcons.Wand2, tags: ["magic", "auto", "wizard"] },
    ],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    items: [
      { name: "Coffee", icon: LucideIcons.Coffee, tags: ["daily", "break", "routine", "cafe"] },
      { name: "Utensils", icon: LucideIcons.Utensils, tags: ["food", "restaurant", "meal", "dinner"] },
      { name: "Dumbbell", icon: LucideIcons.Dumbbell, tags: ["fitness", "gym", "workout", "health"] },
      { name: "Bike", icon: LucideIcons.Bike, tags: ["cycling", "sport", "transport"] },
      { name: "Car", icon: LucideIcons.Car, tags: ["drive", "transport", "vehicle"] },
      { name: "Plane", icon: LucideIcons.Plane, tags: ["travel", "trip", "flight", "vacation"] },
      { name: "Home", icon: LucideIcons.Home, tags: ["house", "main", "base"] },
      { name: "Hotel", icon: LucideIcons.Hotel, tags: ["stay", "vacation", "resort"] },
      { name: "Heart", icon: LucideIcons.Heart, tags: ["love", "favorite", "health"] },
      { name: "HeartHandshake", icon: LucideIcons.HeartHandshake, tags: ["partner", "trust", "help"] },
      { name: "User", icon: LucideIcons.User, tags: ["profile", "person", "account"] },
      { name: "Users", icon: LucideIcons.Users, tags: ["team", "group", "community"] },
      { name: "Smile", icon: LucideIcons.Smile, tags: ["happy", "face", "mood"] },
      { name: "MessageSquare", icon: LucideIcons.MessageSquare, tags: ["chat", "comment", "discussion"] },
      { name: "Mail", icon: LucideIcons.Mail, tags: ["email", "letter", "contact"] },
      { name: "Send", icon: LucideIcons.Send, tags: ["message", "post", "share"] },
      { name: "Share2", icon: LucideIcons.Share2, tags: ["network", "share", "export"] },
    ],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    items: [
      { name: "Sun", icon: LucideIcons.Sun, tags: ["day", "light", "bright"] },
      { name: "Moon", icon: LucideIcons.Moon, tags: ["night", "dark", "sleep"] },
      { name: "Stars", icon: LucideIcons.Stars, tags: ["night", "sky", "space", "galaxy"] },
      { name: "CloudRain", icon: LucideIcons.CloudRain, tags: ["weather", "rain", "storm"] },
      { name: "CloudLightning", icon: LucideIcons.CloudLightning, tags: ["thunder", "storm", "flash"] },
      { name: "CloudSnow", icon: LucideIcons.CloudSnow, tags: ["winter", "cold", "snow"] },
      { name: "Wind", icon: LucideIcons.Wind, tags: ["breeze", "air", "weather"] },
      { name: "Droplets", icon: LucideIcons.Droplets, tags: ["water", "liquid", "rain"] },
      { name: "TreePine", icon: LucideIcons.TreePine, tags: ["nature", "forest", "tree"] },
      { name: "Leaf", icon: LucideIcons.Leaf, tags: ["plant", "eco", "green"] },
      { name: "Flower2", icon: LucideIcons.Flower2, tags: ["blossom", "spring", "garden"] },
      { name: "Sprout", icon: LucideIcons.Sprout, tags: ["grow", "plant", "start"] },
      { name: "Mountain", icon: LucideIcons.Mountain, tags: ["hiking", "outdoor", "peak"] },
    ],
  },
];

// Categorized Tabler Icons
export const TABLER_ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    items: [
      { name: "IconFolder", icon: TablerIcons.IconFolder, tags: ["folder", "directory"] },
      { name: "IconFolderOpen", icon: TablerIcons.IconFolderOpen, tags: ["open", "dir"] },
      { name: "IconFolderStar", icon: TablerIcons.IconFolderStar, tags: ["favorite", "starred"] },
      { name: "IconFolderCode", icon: TablerIcons.IconFolderCode, tags: ["code", "dev"] },
      { name: "IconFolderPlus", icon: TablerIcons.IconFolderPlus, tags: ["add", "new"] },
      { name: "IconFolderCheck", icon: TablerIcons.IconFolderCheck, tags: ["verified", "done"] },
      { name: "IconFolderSymlink", icon: TablerIcons.IconFolderSymlink, tags: ["link", "symlink"] },
      { name: "IconArchive", icon: TablerIcons.IconArchive, tags: ["box", "store"] },
      { name: "IconInbox", icon: TablerIcons.IconInbox, tags: ["messages", "inbox"] },
      { name: "IconPackage", icon: TablerIcons.IconPackage, tags: ["bundle", "package"] },
      { name: "IconLayersLinked", icon: TablerIcons.IconLayersLinked, tags: ["layers", "structure"] },
    ],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    items: [
      { name: "IconFileText", icon: TablerIcons.IconFileText, tags: ["file", "doc"] },
      { name: "IconFileCode", icon: TablerIcons.IconFileCode, tags: ["code", "source"] },
      { name: "IconFileSpreadsheet", icon: TablerIcons.IconFileSpreadsheet, tags: ["sheet", "table"] },
      { name: "IconFilePlus", icon: TablerIcons.IconFilePlus, tags: ["new", "create"] },
      { name: "IconFileCheck", icon: TablerIcons.IconFileCheck, tags: ["done", "approved"] },
      { name: "IconFileSearch", icon: TablerIcons.IconFileSearch, tags: ["search", "find"] },
      { name: "IconBook", icon: TablerIcons.IconBook, tags: ["book", "study"] },
      { name: "IconBook2", icon: TablerIcons.IconBook2, tags: ["read", "manual"] },
      { name: "IconBookmark", icon: TablerIcons.IconBookmark, tags: ["mark", "tag"] },
      { name: "IconNotebook", icon: TablerIcons.IconNotebook, tags: ["notes", "diary"] },
      { name: "IconNews", icon: TablerIcons.IconNews, tags: ["newspaper", "articles"] },
      { name: "IconEdit", icon: TablerIcons.IconEdit, tags: ["pencil", "write"] },
    ],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    items: [
      { name: "IconCheckbox", icon: TablerIcons.IconCheckbox, tags: ["task", "todo"] },
      { name: "IconListCheck", icon: TablerIcons.IconListCheck, tags: ["checklist", "list"] },
      { name: "IconCalendar", icon: TablerIcons.IconCalendar, tags: ["calendar", "date"] },
      { name: "IconCalendarEvent", icon: TablerIcons.IconCalendarEvent, tags: ["event", "schedule"] },
      { name: "IconClock", icon: TablerIcons.IconClock, tags: ["time", "alarm"] },
      { name: "IconHourglass", icon: TablerIcons.IconHourglass, tags: ["wait", "timer"] },
      { name: "IconStar", icon: TablerIcons.IconStar, tags: ["star", "favorite"] },
      { name: "IconBulb", icon: TablerIcons.IconBulb, tags: ["idea", "light"] },
      { name: "IconSparkles", icon: TablerIcons.IconSparkles, tags: ["ai", "magic"] },
      { name: "IconRocket", icon: TablerIcons.IconRocket, tags: ["launch", "project"] },
      { name: "IconTarget", icon: TablerIcons.IconTarget, tags: ["goal", "aim"] },
      { name: "IconFlame", icon: TablerIcons.IconFlame, tags: ["fire", "trending"] },
      { name: "IconTrophy", icon: TablerIcons.IconTrophy, tags: ["award", "winner"] },
      { name: "IconMedal", icon: TablerIcons.IconMedal, tags: ["badge", "honor"] },
      { name: "IconCrown", icon: TablerIcons.IconCrown, tags: ["vip", "king"] },
      { name: "IconFlag", icon: TablerIcons.IconFlag, tags: ["priority", "mark"] },
      { name: "IconBell", icon: TablerIcons.IconBell, tags: ["notify", "alert"] },
    ],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    items: [
      { name: "IconBriefcase", icon: TablerIcons.IconBriefcase, tags: ["work", "job"] },
      { name: "IconBuilding", icon: TablerIcons.IconBuilding, tags: ["office", "building"] },
      { name: "IconBuildingBank", icon: TablerIcons.IconBuildingBank, tags: ["bank", "finance"] },
      { name: "IconCoin", icon: TablerIcons.IconCoin, tags: ["money", "finance"] },
      { name: "IconCreditCard", icon: TablerIcons.IconCreditCard, tags: ["card", "payment"] },
      { name: "IconWallet", icon: TablerIcons.IconWallet, tags: ["wallet", "money"] },
      { name: "IconReceipt", icon: TablerIcons.IconReceipt, tags: ["invoice", "bill"] },
      { name: "IconTrendingUp", icon: TablerIcons.IconTrendingUp, tags: ["growth", "stats"] },
      { name: "IconTrendingDown", icon: TablerIcons.IconTrendingDown, tags: ["decrease", "loss"] },
      { name: "IconChartBar", icon: TablerIcons.IconChartBar, tags: ["bars", "metrics"] },
      { name: "IconChartPie", icon: TablerIcons.IconChartPie, tags: ["pie", "stats"] },
      { name: "IconShoppingBag", icon: TablerIcons.IconShoppingBag, tags: ["shop", "buy"] },
      { name: "IconShoppingCart", icon: TablerIcons.IconShoppingCart, tags: ["cart", "order"] },
      { name: "IconTag", icon: TablerIcons.IconTag, tags: ["price", "tag"] },
      { name: "IconGift", icon: TablerIcons.IconGift, tags: ["gift", "reward"] },
    ],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    items: [
      { name: "IconCode", icon: TablerIcons.IconCode, tags: ["programming", "dev"] },
      { name: "IconTerminal", icon: TablerIcons.IconTerminal, tags: ["cli", "console"] },
      { name: "IconGitBranch", icon: TablerIcons.IconGitBranch, tags: ["git", "branch"] },
      { name: "IconGitPullRequest", icon: TablerIcons.IconGitPullRequest, tags: ["pr", "merge"] },
      { name: "IconGitMerge", icon: TablerIcons.IconGitMerge, tags: ["merge", "git"] },
      { name: "IconGitCommit", icon: TablerIcons.IconGitCommit, tags: ["commit", "log"] },
      { name: "IconDatabase", icon: TablerIcons.IconDatabase, tags: ["db", "data"] },
      { name: "IconServer", icon: TablerIcons.IconServer, tags: ["backend", "cloud"] },
      { name: "IconLock", icon: TablerIcons.IconLock, tags: ["security", "private"] },
      { name: "IconLockOpen", icon: TablerIcons.IconLockOpen, tags: ["public", "unlock"] },
      { name: "IconKey", icon: TablerIcons.IconKey, tags: ["password", "key"] },
      { name: "IconShield", icon: TablerIcons.IconShield, tags: ["guard", "protect"] },
      { name: "IconShieldCheck", icon: TablerIcons.IconShieldCheck, tags: ["verified", "secure"] },
      { name: "IconBug", icon: TablerIcons.IconBug, tags: ["error", "fix"] },
      { name: "IconCpu", icon: TablerIcons.IconCpu, tags: ["chip", "hardware"] },
      { name: "IconBinary", icon: TablerIcons.IconBinary, tags: ["binary", "bytes"] },
    ],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    items: [
      { name: "IconDeviceMobile", icon: TablerIcons.IconDeviceMobile, tags: ["phone", "mobile"] },
      { name: "IconDeviceLaptop", icon: TablerIcons.IconDeviceLaptop, tags: ["laptop", "pc"] },
      { name: "IconDeviceDesktop", icon: TablerIcons.IconDeviceDesktop, tags: ["desktop", "screen"] },
      { name: "IconDeviceTablet", icon: TablerIcons.IconDeviceTablet, tags: ["tablet", "ipad"] },
      { name: "IconDeviceSdCard", icon: TablerIcons.IconDeviceSdCard, tags: ["disk", "storage", "card"] },
      { name: "IconPrinter", icon: TablerIcons.IconPrinter, tags: ["print", "paper"] },
      { name: "IconMouse", icon: TablerIcons.IconMouse, tags: ["mouse", "click"] },
      { name: "IconKeyboard", icon: TablerIcons.IconKeyboard, tags: ["type", "input"] },
      { name: "IconHeadphones", icon: TablerIcons.IconHeadphones, tags: ["audio", "listen"] },
      { name: "IconBatteryCharging", icon: TablerIcons.IconBatteryCharging, tags: ["power", "charge"] },
      { name: "IconTools", icon: TablerIcons.IconTools, tags: ["tools", "repair"] },
      { name: "IconHammer", icon: TablerIcons.IconHammer, tags: ["build", "tool"] },
      { name: "IconTool", icon: TablerIcons.IconTool, tags: ["fix", "wrench", "tool"] },
      { name: "IconSettings", icon: TablerIcons.IconSettings, tags: ["config", "gear"] },
    ],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    items: [
      { name: "IconPhoto", icon: TablerIcons.IconPhoto, tags: ["image", "camera"] },
      { name: "IconVideo", icon: TablerIcons.IconVideo, tags: ["video", "film"] },
      { name: "IconMovie", icon: TablerIcons.IconMovie, tags: ["cinema", "movie"] },
      { name: "IconMusic", icon: TablerIcons.IconMusic, tags: ["song", "audio"] },
      { name: "IconMicrophone", icon: TablerIcons.IconMicrophone, tags: ["audio", "mic"] },
      { name: "IconPalette", icon: TablerIcons.IconPalette, tags: ["art", "design"] },
      { name: "IconBrush", icon: TablerIcons.IconBrush, tags: ["draw", "paint"] },
      { name: "IconColorPicker", icon: TablerIcons.IconColorPicker, tags: ["eyedropper", "color"] },
      { name: "IconEye", icon: TablerIcons.IconEye, tags: ["view", "look"] },
      { name: "IconWorld", icon: TablerIcons.IconWorld, tags: ["globe", "web"] },
      { name: "IconCloud", icon: TablerIcons.IconCloud, tags: ["cloud", "storage"] },
      { name: "IconMapPin", icon: TablerIcons.IconMapPin, tags: ["geo", "location"] },
      { name: "IconCompass", icon: TablerIcons.IconCompass, tags: ["nav", "direction"] },
      { name: "IconWand", icon: TablerIcons.IconWand, tags: ["magic", "wizard"] },
    ],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    items: [
      { name: "IconCoffee", icon: TablerIcons.IconCoffee, tags: ["break", "daily"] },
      { name: "IconCup", icon: TablerIcons.IconCup, tags: ["drink", "tea"] },
      { name: "IconBarbell", icon: TablerIcons.IconBarbell, tags: ["gym", "workout"] },
      { name: "IconBike", icon: TablerIcons.IconBike, tags: ["bicycle", "cycle"] },
      { name: "IconCar", icon: TablerIcons.IconCar, tags: ["car", "vehicle"] },
      { name: "IconPlane", icon: TablerIcons.IconPlane, tags: ["travel", "flight"] },
      { name: "IconHome", icon: TablerIcons.IconHome, tags: ["house", "home"] },
      { name: "IconHeart", icon: TablerIcons.IconHeart, tags: ["love", "favorite"] },
      { name: "IconHeartHandshake", icon: TablerIcons.IconHeartHandshake, tags: ["partner", "trust"] },
      { name: "IconUser", icon: TablerIcons.IconUser, tags: ["profile", "person"] },
      { name: "IconUsers", icon: TablerIcons.IconUsers, tags: ["team", "group"] },
      { name: "IconMoodSmile", icon: TablerIcons.IconMoodSmile, tags: ["happy", "face"] },
    ],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    items: [
      { name: "IconSun", icon: TablerIcons.IconSun, tags: ["sun", "day"] },
      { name: "IconMoon", icon: TablerIcons.IconMoon, tags: ["moon", "night"] },
      { name: "IconCloudRain", icon: TablerIcons.IconCloudRain, tags: ["rain", "storm"] },
      { name: "IconTrees", icon: TablerIcons.IconTrees, tags: ["tree", "nature"] },
      { name: "IconPlant", icon: TablerIcons.IconPlant, tags: ["plant", "eco"] },
      { name: "IconLeaf", icon: TablerIcons.IconLeaf, tags: ["green", "leaf"] },
      { name: "IconMountain", icon: TablerIcons.IconMountain, tags: ["peak", "outdoor"] },
    ],
  },
];

// Categorized Phosphor Icons
export const PHOSPHOR_ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    items: [
      { name: "Folder", icon: PhosphorIcons.Folder, tags: ["folder", "dir"] },
      { name: "FolderOpen", icon: PhosphorIcons.FolderOpen, tags: ["open", "dir"] },
      { name: "FolderStar", icon: PhosphorIcons.FolderStar, tags: ["favorite", "star"] },
      { name: "FolderSimple", icon: PhosphorIcons.FolderSimple, tags: ["minimal", "folder"] },
      { name: "FolderSimplePlus", icon: PhosphorIcons.FolderSimplePlus, tags: ["add", "new"] },
      { name: "FolderUser", icon: PhosphorIcons.FolderUser, tags: ["user", "shared"] },
      { name: "Archive", icon: PhosphorIcons.Archive, tags: ["archive", "box"] },
      { name: "Tray", icon: PhosphorIcons.Tray, tags: ["inbox", "tray"] },
      { name: "Package", icon: PhosphorIcons.Package, tags: ["box", "bundle"] },
      { name: "Stack", icon: PhosphorIcons.Stack, tags: ["stack", "layers"] },
    ],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    items: [
      { name: "FileText", icon: PhosphorIcons.FileText, tags: ["file", "doc"] },
      { name: "FileCode", icon: PhosphorIcons.FileCode, tags: ["code", "tech"] },
      { name: "FileDoc", icon: PhosphorIcons.FileDoc, tags: ["document", "word"] },
      { name: "FilePlus", icon: PhosphorIcons.FilePlus, tags: ["new", "create"] },
      { name: "FileMagnifyingGlass", icon: PhosphorIcons.FileMagnifyingGlass, tags: ["search", "find"] },
      { name: "BookOpen", icon: PhosphorIcons.BookOpen, tags: ["book", "reading"] },
      { name: "BookBookmark", icon: PhosphorIcons.BookBookmark, tags: ["favorite", "study"] },
      { name: "BookmarkSimple", icon: PhosphorIcons.BookmarkSimple, tags: ["save", "tag"] },
      { name: "Books", icon: PhosphorIcons.Books, tags: ["library", "collection"] },
      { name: "Note", icon: PhosphorIcons.Note, tags: ["quick", "memo"] },
      { name: "Notebook", icon: PhosphorIcons.Notebook, tags: ["journal", "notes"] },
      { name: "Newspaper", icon: PhosphorIcons.Newspaper, tags: ["press", "articles"] },
      { name: "Pen", icon: PhosphorIcons.Pen, tags: ["write", "draw"] },
    ],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    items: [
      { name: "CheckSquare", icon: PhosphorIcons.CheckSquare, tags: ["todo", "task"] },
      { name: "CheckCircle", icon: PhosphorIcons.CheckCircle, tags: ["done", "completed"] },
      { name: "ListChecks", icon: PhosphorIcons.ListChecks, tags: ["checklist", "list"] },
      { name: "ListNumbers", icon: PhosphorIcons.ListNumbers, tags: ["ordered", "steps"] },
      { name: "Calendar", icon: PhosphorIcons.Calendar, tags: ["event", "schedule"] },
      { name: "CalendarCheck", icon: PhosphorIcons.CalendarCheck, tags: ["deadline", "done"] },
      { name: "Clock", icon: PhosphorIcons.Clock, tags: ["time", "timer"] },
      { name: "Hourglass", icon: PhosphorIcons.Hourglass, tags: ["wait", "sand"] },
      { name: "Star", icon: PhosphorIcons.Star, tags: ["star", "favorite"] },
      { name: "Lightbulb", icon: PhosphorIcons.Lightbulb, tags: ["idea", "light"] },
      { name: "Sparkle", icon: PhosphorIcons.Sparkle, tags: ["ai", "magic"] },
      { name: "Rocket", icon: PhosphorIcons.Rocket, tags: ["launch", "speed"] },
      { name: "Target", icon: PhosphorIcons.Target, tags: ["focus", "target"] },
      { name: "Fire", icon: PhosphorIcons.Fire, tags: ["urgent", "hot"] },
      { name: "Trophy", icon: PhosphorIcons.Trophy, tags: ["award", "winner"] },
      { name: "Medal", icon: PhosphorIcons.Medal, tags: ["medal", "honor"] },
      { name: "Crown", icon: PhosphorIcons.Crown, tags: ["vip", "king"] },
      { name: "Flag", icon: PhosphorIcons.Flag, tags: ["mark", "checkpoint"] },
      { name: "Bell", icon: PhosphorIcons.Bell, tags: ["notify", "reminder"] },
    ],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    items: [
      { name: "Briefcase", icon: PhosphorIcons.Briefcase, tags: ["work", "business"] },
      { name: "Buildings", icon: PhosphorIcons.Buildings, tags: ["office", "company"] },
      { name: "Bank", icon: PhosphorIcons.Bank, tags: ["bank", "finance"] },
      { name: "Coins", icon: PhosphorIcons.Coins, tags: ["money", "finance"] },
      { name: "CreditCard", icon: PhosphorIcons.CreditCard, tags: ["payment", "card"] },
      { name: "Wallet", icon: PhosphorIcons.Wallet, tags: ["wallet", "finance"] },
      { name: "Receipt", icon: PhosphorIcons.Receipt, tags: ["invoice", "receipt"] },
      { name: "TrendUp", icon: PhosphorIcons.TrendUp, tags: ["growth", "stats"] },
      { name: "TrendDown", icon: PhosphorIcons.TrendDown, tags: ["decrease", "loss"] },
      { name: "ChartBar", icon: PhosphorIcons.ChartBar, tags: ["bars", "metrics"] },
      { name: "ChartPie", icon: PhosphorIcons.ChartPie, tags: ["pie", "data"] },
      { name: "ChartLine", icon: PhosphorIcons.ChartLine, tags: ["graph", "trend"] },
      { name: "ShoppingBag", icon: PhosphorIcons.ShoppingBag, tags: ["shop", "store"] },
      { name: "ShoppingCart", icon: PhosphorIcons.ShoppingCart, tags: ["cart", "ecommerce"] },
      { name: "Tag", icon: PhosphorIcons.Tag, tags: ["price", "tag"] },
      { name: "Gift", icon: PhosphorIcons.Gift, tags: ["gift", "reward"] },
    ],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    items: [
      { name: "Code", icon: PhosphorIcons.Code, tags: ["code", "dev"] },
      { name: "Terminal", icon: PhosphorIcons.Terminal, tags: ["cli", "shell"] },
      { name: "TerminalWindow", icon: PhosphorIcons.TerminalWindow, tags: ["console", "prompt"] },
      { name: "GitBranch", icon: PhosphorIcons.GitBranch, tags: ["git", "branch"] },
      { name: "GitPullRequest", icon: PhosphorIcons.GitPullRequest, tags: ["pr", "merge"] },
      { name: "GitMerge", icon: PhosphorIcons.GitMerge, tags: ["merge", "git"] },
      { name: "GitCommit", icon: PhosphorIcons.GitCommit, tags: ["commit", "log"] },
      { name: "Database", icon: PhosphorIcons.Database, tags: ["db", "storage"] },
      { name: "HardDrives", icon: PhosphorIcons.HardDrives, tags: ["server", "storage"] },
      { name: "Lock", icon: PhosphorIcons.Lock, tags: ["secure", "secret"] },
      { name: "LockOpen", icon: PhosphorIcons.LockOpen, tags: ["public", "open"] },
      { name: "Key", icon: PhosphorIcons.Key, tags: ["password", "key"] },
      { name: "Shield", icon: PhosphorIcons.Shield, tags: ["guard", "protect"] },
      { name: "ShieldCheck", icon: PhosphorIcons.ShieldCheck, tags: ["verified", "secure"] },
      { name: "Bug", icon: PhosphorIcons.Bug, tags: ["bug", "defect"] },
      { name: "Cpu", icon: PhosphorIcons.Cpu, tags: ["processor", "chip"] },
      { name: "TreeStructure", icon: PhosphorIcons.TreeStructure, tags: ["hierarchy", "nodes"] },
      { name: "BracketsCurly", icon: PhosphorIcons.BracketsCurly, tags: ["json", "code"] },
    ],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    items: [
      { name: "DeviceMobile", icon: PhosphorIcons.DeviceMobile, tags: ["phone", "mobile"] },
      { name: "Laptop", icon: PhosphorIcons.Laptop, tags: ["laptop", "computer"] },
      { name: "Desktop", icon: PhosphorIcons.Desktop, tags: ["pc", "monitor"] },
      { name: "DeviceTablet", icon: PhosphorIcons.DeviceTablet, tags: ["tablet", "ipad"] },
      { name: "Printer", icon: PhosphorIcons.Printer, tags: ["printer", "print"] },
      { name: "Mouse", icon: PhosphorIcons.Mouse, tags: ["mouse", "pointer"] },
      { name: "Keyboard", icon: PhosphorIcons.Keyboard, tags: ["keys", "type"] },
      { name: "Headphones", icon: PhosphorIcons.Headphones, tags: ["listen", "audio"] },
      { name: "SpeakerHigh", icon: PhosphorIcons.SpeakerHigh, tags: ["sound", "speaker"] },
      { name: "BatteryCharging", icon: PhosphorIcons.BatteryCharging, tags: ["power", "battery"] },
      { name: "Wrench", icon: PhosphorIcons.Wrench, tags: ["tools", "fix"] },
      { name: "Hammer", icon: PhosphorIcons.Hammer, tags: ["build", "tool"] },
      { name: "Gear", icon: PhosphorIcons.Gear, tags: ["settings", "config"] },
      { name: "Faders", icon: PhosphorIcons.Faders, tags: ["controls", "sliders"] },
    ],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    items: [
      { name: "Image", icon: PhosphorIcons.Image, tags: ["photo", "picture"] },
      { name: "ImageSquare", icon: PhosphorIcons.ImageSquare, tags: ["gallery", "graphic"] },
      { name: "VideoCamera", icon: PhosphorIcons.VideoCamera, tags: ["video", "film"] },
      { name: "FilmStrip", icon: PhosphorIcons.FilmStrip, tags: ["cinema", "movie"] },
      { name: "MusicNotes", icon: PhosphorIcons.MusicNotes, tags: ["song", "melody"] },
      { name: "Microphone", icon: PhosphorIcons.Microphone, tags: ["mic", "audio"] },
      { name: "Palette", icon: PhosphorIcons.Palette, tags: ["art", "design"] },
      { name: "PaintBrush", icon: PhosphorIcons.PaintBrush, tags: ["draw", "paint"] },
      { name: "Eyedropper", icon: PhosphorIcons.Eyedropper, tags: ["color", "picker"] },
      { name: "Eye", icon: PhosphorIcons.Eye, tags: ["preview", "look"] },
      { name: "Globe", icon: PhosphorIcons.Globe, tags: ["web", "internet"] },
      { name: "Cloud", icon: PhosphorIcons.Cloud, tags: ["cloud", "storage"] },
      { name: "MapPin", icon: PhosphorIcons.MapPin, tags: ["location", "pin"] },
      { name: "Compass", icon: PhosphorIcons.Compass, tags: ["direction", "navigate"] },
      { name: "MagicWand", icon: PhosphorIcons.MagicWand, tags: ["magic", "wizard"] },
    ],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    items: [
      { name: "Coffee", icon: PhosphorIcons.Coffee, tags: ["coffee", "daily"] },
      { name: "ForkKnife", icon: PhosphorIcons.ForkKnife, tags: ["food", "restaurant"] },
      { name: "Barbell", icon: PhosphorIcons.Barbell, tags: ["gym", "workout"] },
      { name: "Bicycle", icon: PhosphorIcons.Bicycle, tags: ["bike", "cycling"] },
      { name: "Car", icon: PhosphorIcons.Car, tags: ["car", "drive"] },
      { name: "Airplane", icon: PhosphorIcons.Airplane, tags: ["travel", "flight"] },
      { name: "House", icon: PhosphorIcons.House, tags: ["home", "house"] },
      { name: "Heart", icon: PhosphorIcons.Heart, tags: ["love", "favorite"] },
      { name: "Handshake", icon: PhosphorIcons.Handshake, tags: ["partner", "trust"] },
      { name: "User", icon: PhosphorIcons.User, tags: ["profile", "person"] },
      { name: "Users", icon: PhosphorIcons.Users, tags: ["team", "community"] },
      { name: "Smiley", icon: PhosphorIcons.Smiley, tags: ["happy", "face"] },
    ],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    items: [
      { name: "Sun", icon: PhosphorIcons.Sun, tags: ["sun", "day"] },
      { name: "Moon", icon: PhosphorIcons.Moon, tags: ["moon", "night"] },
      { name: "CloudRain", icon: PhosphorIcons.CloudRain, tags: ["rain", "weather"] },
      { name: "Tree", icon: PhosphorIcons.Tree, tags: ["nature", "tree"] },
      { name: "Leaf", icon: PhosphorIcons.Leaf, tags: ["leaf", "eco"] },
      { name: "Flower", icon: PhosphorIcons.Flower, tags: ["flower", "garden"] },
      { name: "Mountains", icon: PhosphorIcons.Mountains, tags: ["outdoor", "peak"] },
    ],
  },
];


// Categorized Phosphor Duotone Icons (reuses Phosphor catalog with duotone weight)
export const PHOSPHOR_DUOTONE_ICON_CATEGORIES: IconCategoryGroup[] = PHOSPHOR_ICON_CATEGORIES.map(
  (category) => ({
    ...category,
    items: category.items.map((item) => ({
      ...item,
      icon: (PhosphorDuotoneIcons as Record<string, any>)[item.name] || item.icon,
    })),
  })
);

// Categorized Remix Icons
export const REMIX_ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    items: [
      { name: "RiFolderLine", icon: RemixIcons.RiFolderLine, tags: ["folder", "directory"] },
      { name: "RiFolderOpenLine", icon: RemixIcons.RiFolderOpenLine, tags: ["open", "dir"] },
      { name: "RiFolderZipLine", icon: RemixIcons.RiFolderZipLine, tags: ["archive", "zip"] },
      { name: "RiFolderAddLine", icon: RemixIcons.RiFolderAddLine, tags: ["add", "new"] },
      { name: "RiFolderLockLine", icon: RemixIcons.RiFolderLockLine, tags: ["lock", "private"] },
      { name: "RiFolderSharedLine", icon: RemixIcons.RiFolderSharedLine, tags: ["shared", "team"] },
      { name: "RiFolderUserLine", icon: RemixIcons.RiFolderUserLine, tags: ["user", "personal"] },
      { name: "RiFolderSettingsLine", icon: RemixIcons.RiFolderSettingsLine, tags: ["settings", "config"] },
      { name: "RiFolderMusicLine", icon: RemixIcons.RiFolderMusicLine, tags: ["music", "audio"] },
      { name: "RiFolderChartLine", icon: RemixIcons.RiFolderChartLine, tags: ["chart", "analytics"] },
      { name: "RiArchiveLine", icon: RemixIcons.RiArchiveLine, tags: ["archive", "box"] },
      { name: "RiInboxLine", icon: RemixIcons.RiInboxLine, tags: ["inbox", "messages"] },
      { name: "RiBox3Line", icon: RemixIcons.RiBox3Line, tags: ["package", "box"] },
      { name: "RiStackLine", icon: RemixIcons.RiStackLine, tags: ["layers", "stack"] },
      { name: "RiFoldersLine", icon: RemixIcons.RiFoldersLine, tags: ["folders", "collection"] },
    ],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    items: [
      { name: "RiFileTextLine", icon: RemixIcons.RiFileTextLine, tags: ["file", "note", "doc"] },
      { name: "RiFileCodeLine", icon: RemixIcons.RiFileCodeLine, tags: ["code", "script"] },
      { name: "RiFileExcel2Line", icon: RemixIcons.RiFileExcel2Line, tags: ["sheet", "table"] },
      { name: "RiFileAddLine", icon: RemixIcons.RiFileAddLine, tags: ["new", "create"] },
      { name: "RiFileCheckLine", icon: RemixIcons.RiFileCheckLine, tags: ["done", "verified"] },
      { name: "RiFileSearchLine", icon: RemixIcons.RiFileSearchLine, tags: ["search", "find"] },
      { name: "RiFileList3Line", icon: RemixIcons.RiFileList3Line, tags: ["list", "notes"] },
      { name: "RiBookOpenLine", icon: RemixIcons.RiBookOpenLine, tags: ["book", "read"] },
      { name: "RiBook2Line", icon: RemixIcons.RiBook2Line, tags: ["study", "manual"] },
      { name: "RiBookmarkLine", icon: RemixIcons.RiBookmarkLine, tags: ["bookmark", "save"] },
      { name: "RiBookmark3Line", icon: RemixIcons.RiBookmark3Line, tags: ["favorite", "mark"] },
      { name: "RiBookletLine", icon: RemixIcons.RiBookletLine, tags: ["notebook", "diary"] },
      { name: "RiNewspaperLine", icon: RemixIcons.RiNewspaperLine, tags: ["news", "articles"] },
      { name: "RiDraftLine", icon: RemixIcons.RiDraftLine, tags: ["draft", "write"] },
      { name: "RiQuillPenLine", icon: RemixIcons.RiQuillPenLine, tags: ["pen", "author"] },
    ],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    items: [
      { name: "RiCheckboxLine", icon: RemixIcons.RiCheckboxLine, tags: ["todo", "task"] },
      { name: "RiCheckboxCircleLine", icon: RemixIcons.RiCheckboxCircleLine, tags: ["done", "completed"] },
      { name: "RiListCheck3", icon: RemixIcons.RiListCheck3, tags: ["checklist", "tasks"] },
      { name: "RiListOrdered", icon: RemixIcons.RiListOrdered, tags: ["steps", "ordered"] },
      { name: "RiCalendarLine", icon: RemixIcons.RiCalendarLine, tags: ["calendar", "date"] },
      { name: "RiCalendarCheckLine", icon: RemixIcons.RiCalendarCheckLine, tags: ["deadline", "done"] },
      { name: "RiCalendarEventLine", icon: RemixIcons.RiCalendarEventLine, tags: ["event", "schedule"] },
      { name: "RiTimeLine", icon: RemixIcons.RiTimeLine, tags: ["clock", "time"] },
      { name: "RiTimerLine", icon: RemixIcons.RiTimerLine, tags: ["timer", "pomodoro"] },
      { name: "RiHourglassLine", icon: RemixIcons.RiHourglassLine, tags: ["wait", "hourglass"] },
      { name: "RiStarLine", icon: RemixIcons.RiStarLine, tags: ["star", "favorite"] },
      { name: "RiSparklingLine", icon: RemixIcons.RiSparklingLine, tags: ["ai", "magic"] },
      { name: "RiLightbulbLine", icon: RemixIcons.RiLightbulbLine, tags: ["idea", "insight"] },
      { name: "RiFocus3Line", icon: RemixIcons.RiFocus3Line, tags: ["target", "goal"] },
      { name: "RiRocketLine", icon: RemixIcons.RiRocketLine, tags: ["launch", "project"] },
      { name: "RiTrophyLine", icon: RemixIcons.RiTrophyLine, tags: ["winner", "award"] },
      { name: "RiMedalLine", icon: RemixIcons.RiMedalLine, tags: ["medal", "honor"] },
      { name: "RiAwardLine", icon: RemixIcons.RiAwardLine, tags: ["badge", "quality"] },
      { name: "RiVipCrownLine", icon: RemixIcons.RiVipCrownLine, tags: ["crown", "vip"] },
      { name: "RiFireLine", icon: RemixIcons.RiFireLine, tags: ["hot", "urgent"] },
      { name: "RiFlagLine", icon: RemixIcons.RiFlagLine, tags: ["flag", "priority"] },
      { name: "RiNotification3Line", icon: RemixIcons.RiNotification3Line, tags: ["bell", "reminder"] },
      { name: "RiPulseLine", icon: RemixIcons.RiPulseLine, tags: ["activity", "health"] },
    ],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    items: [
      { name: "RiBriefcaseLine", icon: RemixIcons.RiBriefcaseLine, tags: ["work", "business"] },
      { name: "RiGraduationCapLine", icon: RemixIcons.RiGraduationCapLine, tags: ["study", "education"] },
      { name: "RiSchoolLine", icon: RemixIcons.RiSchoolLine, tags: ["school", "college"] },
      { name: "RiBankLine", icon: RemixIcons.RiBankLine, tags: ["bank", "finance"] },
      { name: "RiBuilding2Line", icon: RemixIcons.RiBuilding2Line, tags: ["office", "company"] },
      { name: "RiCoinsLine", icon: RemixIcons.RiCoinsLine, tags: ["money", "coins"] },
      { name: "RiMoneyDollarCircleLine", icon: RemixIcons.RiMoneyDollarCircleLine, tags: ["dollar", "cash"] },
      { name: "RiBankCardLine", icon: RemixIcons.RiBankCardLine, tags: ["card", "payment"] },
      { name: "RiWallet3Line", icon: RemixIcons.RiWallet3Line, tags: ["wallet", "budget"] },
      { name: "RiBillLine", icon: RemixIcons.RiBillLine, tags: ["receipt", "invoice"] },
      { name: "RiLineChartLine", icon: RemixIcons.RiLineChartLine, tags: ["growth", "chart"] },
      { name: "RiBarChart2Line", icon: RemixIcons.RiBarChart2Line, tags: ["bars", "metrics"] },
      { name: "RiPieChartLine", icon: RemixIcons.RiPieChartLine, tags: ["pie", "stats"] },
      { name: "RiShoppingBagLine", icon: RemixIcons.RiShoppingBagLine, tags: ["shop", "store"] },
      { name: "RiShoppingCartLine", icon: RemixIcons.RiShoppingCartLine, tags: ["cart", "order"] },
      { name: "RiPriceTag3Line", icon: RemixIcons.RiPriceTag3Line, tags: ["tag", "price"] },
      { name: "RiDiscountPercentLine", icon: RemixIcons.RiDiscountPercentLine, tags: ["discount", "sale"] },
      { name: "RiGiftLine", icon: RemixIcons.RiGiftLine, tags: ["gift", "reward"] },
      { name: "RiTicket2Line", icon: RemixIcons.RiTicket2Line, tags: ["ticket", "event"] },
    ],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    items: [
      { name: "RiCodeSSlashLine", icon: RemixIcons.RiCodeSSlashLine, tags: ["code", "dev"] },
      { name: "RiTerminalLine", icon: RemixIcons.RiTerminalLine, tags: ["cli", "console"] },
      { name: "RiTerminalBoxLine", icon: RemixIcons.RiTerminalBoxLine, tags: ["shell", "prompt"] },
      { name: "RiGitBranchLine", icon: RemixIcons.RiGitBranchLine, tags: ["git", "branch"] },
      { name: "RiGitPullRequestLine", icon: RemixIcons.RiGitPullRequestLine, tags: ["pr", "merge"] },
      { name: "RiGitMergeLine", icon: RemixIcons.RiGitMergeLine, tags: ["merge", "git"] },
      { name: "RiGitCommitLine", icon: RemixIcons.RiGitCommitLine, tags: ["commit", "log"] },
      { name: "RiGitForkLine", icon: RemixIcons.RiGitForkLine, tags: ["fork", "graph"] },
      { name: "RiDatabase2Line", icon: RemixIcons.RiDatabase2Line, tags: ["database", "sql"] },
      { name: "RiServerLine", icon: RemixIcons.RiServerLine, tags: ["server", "backend"] },
      { name: "RiHardDrive2Line", icon: RemixIcons.RiHardDrive2Line, tags: ["disk", "storage"] },
      { name: "RiLockLine", icon: RemixIcons.RiLockLine, tags: ["lock", "security"] },
      { name: "RiLockUnlockLine", icon: RemixIcons.RiLockUnlockLine, tags: ["unlock", "open"] },
      { name: "RiKey2Line", icon: RemixIcons.RiKey2Line, tags: ["key", "password"] },
      { name: "RiShieldCheckLine", icon: RemixIcons.RiShieldCheckLine, tags: ["verified", "secure"] },
      { name: "RiShieldFlashLine", icon: RemixIcons.RiShieldFlashLine, tags: ["alert", "shield"] },
      { name: "RiFlashlightLine", icon: RemixIcons.RiFlashlightLine, tags: ["fast", "energy"] },
      { name: "RiBugLine", icon: RemixIcons.RiBugLine, tags: ["bug", "debug"] },
      { name: "RiCpuLine", icon: RemixIcons.RiCpuLine, tags: ["chip", "cpu"] },
      { name: "RiBracesLine", icon: RemixIcons.RiBracesLine, tags: ["json", "code"] },
      { name: "RiNodeTree", icon: RemixIcons.RiNodeTree, tags: ["tree", "workflow"] },
    ],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    items: [
      { name: "RiSmartphoneLine", icon: RemixIcons.RiSmartphoneLine, tags: ["phone", "mobile"] },
      { name: "RiMacbookLine", icon: RemixIcons.RiMacbookLine, tags: ["laptop", "computer"] },
      { name: "RiComputerLine", icon: RemixIcons.RiComputerLine, tags: ["desktop", "monitor"] },
      { name: "RiTabletLine", icon: RemixIcons.RiTabletLine, tags: ["tablet", "ipad"] },
      { name: "RiPrinterLine", icon: RemixIcons.RiPrinterLine, tags: ["printer", "print"] },
      { name: "RiMouseLine", icon: RemixIcons.RiMouseLine, tags: ["mouse", "click"] },
      { name: "RiKeyboardLine", icon: RemixIcons.RiKeyboardLine, tags: ["keyboard", "type"] },
      { name: "RiHeadphoneLine", icon: RemixIcons.RiHeadphoneLine, tags: ["audio", "listen"] },
      { name: "RiVolumeUpLine", icon: RemixIcons.RiVolumeUpLine, tags: ["sound", "speaker"] },
      { name: "RiBattery2ChargeLine", icon: RemixIcons.RiBattery2ChargeLine, tags: ["battery", "power"] },
      { name: "RiToolsLine", icon: RemixIcons.RiToolsLine, tags: ["tools", "repair"] },
      { name: "RiHammerLine", icon: RemixIcons.RiHammerLine, tags: ["build", "tool"] },
      { name: "RiSettings3Line", icon: RemixIcons.RiSettings3Line, tags: ["settings", "gear"] },
      { name: "RiEqualizerLine", icon: RemixIcons.RiEqualizerLine, tags: ["sliders", "controls"] },
      { name: "RiGamepadLine", icon: RemixIcons.RiGamepadLine, tags: ["game", "controller"] },
    ],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    items: [
      { name: "RiCameraLine", icon: RemixIcons.RiCameraLine, tags: ["camera", "photo"] },
      { name: "RiVideoLine", icon: RemixIcons.RiVideoLine, tags: ["video", "record"] },
      { name: "RiFilmLine", icon: RemixIcons.RiFilmLine, tags: ["film", "movie"] },
      { name: "RiClapperboardLine", icon: RemixIcons.RiClapperboardLine, tags: ["cinema", "action"] },
      { name: "RiMusic2Line", icon: RemixIcons.RiMusic2Line, tags: ["music", "song"] },
      { name: "RiMicLine", icon: RemixIcons.RiMicLine, tags: ["mic", "voice"] },
      { name: "RiRadioLine", icon: RemixIcons.RiRadioLine, tags: ["radio", "podcast"] },
      { name: "RiPaletteLine", icon: RemixIcons.RiPaletteLine, tags: ["art", "color"] },
      { name: "RiBrushLine", icon: RemixIcons.RiBrushLine, tags: ["paint", "draw"] },
      { name: "RiPenNibLine", icon: RemixIcons.RiPenNibLine, tags: ["vector", "design"] },
      { name: "RiSipLine", icon: RemixIcons.RiSipLine, tags: ["eyedropper", "picker"] },
      { name: "RiEyeLine", icon: RemixIcons.RiEyeLine, tags: ["view", "preview"] },
      { name: "RiImageLine", icon: RemixIcons.RiImageLine, tags: ["image", "picture"] },
      { name: "RiGlobalLine", icon: RemixIcons.RiGlobalLine, tags: ["web", "globe"] },
      { name: "RiCloudLine", icon: RemixIcons.RiCloudLine, tags: ["cloud", "sync"] },
      { name: "RiCompass3Line", icon: RemixIcons.RiCompass3Line, tags: ["explore", "compass"] },
      { name: "RiMapPinLine", icon: RemixIcons.RiMapPinLine, tags: ["location", "pin"] },
      { name: "RiMagicLine", icon: RemixIcons.RiMagicLine, tags: ["magic", "wand"] },
    ],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    items: [
      { name: "RiCupLine", icon: RemixIcons.RiCupLine, tags: ["coffee", "cafe"] },
      { name: "RiRestaurantLine", icon: RemixIcons.RiRestaurantLine, tags: ["food", "meal"] },
      { name: "RiRunLine", icon: RemixIcons.RiRunLine, tags: ["fitness", "sport"] },
      { name: "RiBikeLine", icon: RemixIcons.RiBikeLine, tags: ["bike", "cycling"] },
      { name: "RiCarLine", icon: RemixIcons.RiCarLine, tags: ["car", "drive"] },
      { name: "RiPlaneLine", icon: RemixIcons.RiPlaneLine, tags: ["travel", "flight"] },
      { name: "RiHomeLine", icon: RemixIcons.RiHomeLine, tags: ["home", "house"] },
      { name: "RiHotelLine", icon: RemixIcons.RiHotelLine, tags: ["hotel", "stay"] },
      { name: "RiHeartLine", icon: RemixIcons.RiHeartLine, tags: ["heart", "love"] },
      { name: "RiUserLine", icon: RemixIcons.RiUserLine, tags: ["user", "profile"] },
      { name: "RiGroupLine", icon: RemixIcons.RiGroupLine, tags: ["team", "group"] },
      { name: "RiEmotionLine", icon: RemixIcons.RiEmotionLine, tags: ["smile", "mood"] },
      { name: "RiChat3Line", icon: RemixIcons.RiChat3Line, tags: ["chat", "comment"] },
      { name: "RiMailLine", icon: RemixIcons.RiMailLine, tags: ["mail", "email"] },
      { name: "RiSendPlaneLine", icon: RemixIcons.RiSendPlaneLine, tags: ["send", "post"] },
      { name: "RiShareLine", icon: RemixIcons.RiShareLine, tags: ["share", "network"] },
    ],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    items: [
      { name: "RiSunLine", icon: RemixIcons.RiSunLine, tags: ["sun", "day"] },
      { name: "RiMoonLine", icon: RemixIcons.RiMoonLine, tags: ["moon", "night"] },
      { name: "RiRainyLine", icon: RemixIcons.RiRainyLine, tags: ["rain", "weather"] },
      { name: "RiThunderstormsLine", icon: RemixIcons.RiThunderstormsLine, tags: ["storm", "thunder"] },
      { name: "RiSnowyLine", icon: RemixIcons.RiSnowyLine, tags: ["snow", "winter"] },
      { name: "RiWindyLine", icon: RemixIcons.RiWindyLine, tags: ["wind", "breeze"] },
      { name: "RiDropLine", icon: RemixIcons.RiDropLine, tags: ["water", "drop"] },
      { name: "RiTreeLine", icon: RemixIcons.RiTreeLine, tags: ["tree", "forest"] },
      { name: "RiLeafLine", icon: RemixIcons.RiLeafLine, tags: ["leaf", "eco"] },
      { name: "RiFlowerLine", icon: RemixIcons.RiFlowerLine, tags: ["flower", "garden"] },
      { name: "RiPlantLine", icon: RemixIcons.RiPlantLine, tags: ["plant", "grow"] },
      { name: "RiLandscapeLine", icon: RemixIcons.RiLandscapeLine, tags: ["mountain", "outdoor"] },
    ],
  },
];

// Categorized Iconoir Icons
export const ICONOIR_ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    nameKey: "iconPicker.catFolders",
    nameEn: "Folders & Org",
    items: [
      { name: "Folder", icon: IconoirIcons.Folder, tags: ["folder", "directory"] },
      { name: "FolderPlus", icon: IconoirIcons.FolderPlus, tags: ["add", "new"] },
      { name: "FolderSettings", icon: IconoirIcons.FolderSettings, tags: ["settings", "config"] },
      { name: "FolderWarning", icon: IconoirIcons.FolderWarning, tags: ["warning", "alert"] },
      { name: "Archive", icon: IconoirIcons.Archive, tags: ["archive", "box"] },
      { name: "Drawer", icon: IconoirIcons.Drawer, tags: ["inbox", "tray"] },
      { name: "Package", icon: IconoirIcons.Package, tags: ["package", "bundle"] },
      { name: "BoxIso", icon: IconoirIcons.BoxIso, tags: ["cube", "module"] },
      { name: "BookStack", icon: IconoirIcons.BookStack, tags: ["library", "books"] },
      { name: "MultiplePages", icon: IconoirIcons.MultiplePages, tags: ["files", "stack"] },
    ],
  },
  {
    nameKey: "iconPicker.catNotes",
    nameEn: "Notes & Writing",
    items: [
      { name: "Page", icon: IconoirIcons.Page, tags: ["file", "note", "doc"] },
      { name: "PageEdit", icon: IconoirIcons.PageEdit, tags: ["edit", "write"] },
      { name: "PagePlus", icon: IconoirIcons.PagePlus, tags: ["new", "create"] },
      { name: "PageSearch", icon: IconoirIcons.PageSearch, tags: ["search", "find"] },
      { name: "PageStar", icon: IconoirIcons.PageStar, tags: ["favorite", "star"] },
      { name: "JournalPage", icon: IconoirIcons.JournalPage, tags: ["journal", "diary"] },
      { name: "Notes", icon: IconoirIcons.Notes, tags: ["notes", "memo"] },
      { name: "Book", icon: IconoirIcons.Book, tags: ["book", "study"] },
      { name: "OpenBook", icon: IconoirIcons.OpenBook, tags: ["read", "documentation"] },
      { name: "Bookmark", icon: IconoirIcons.Bookmark, tags: ["bookmark", "save"] },
      { name: "BookmarkBook", icon: IconoirIcons.BookmarkBook, tags: ["reading", "favorite"] },
      { name: "BookmarkCircle", icon: IconoirIcons.BookmarkCircle, tags: ["mark", "tag"] },
      { name: "DesignPencil", icon: IconoirIcons.DesignPencil, tags: ["pen", "draw"] },
      { name: "EditPencil", icon: IconoirIcons.EditPencil, tags: ["pencil", "write"] },
    ],
  },
  {
    nameKey: "iconPicker.catProjects",
    nameEn: "Projects & Tasks",
    items: [
      { name: "CheckSquare", icon: IconoirIcons.CheckSquare, tags: ["todo", "task"] },
      { name: "CheckCircle", icon: IconoirIcons.CheckCircle, tags: ["done", "completed"] },
      { name: "TaskList", icon: IconoirIcons.TaskList, tags: ["checklist", "tasks"] },
      { name: "NumberedListLeft", icon: IconoirIcons.NumberedListLeft, tags: ["ordered", "steps"] },
      { name: "Calendar", icon: IconoirIcons.Calendar, tags: ["calendar", "date"] },
      { name: "CalendarCheck", icon: IconoirIcons.CalendarCheck, tags: ["deadline", "done"] },
      { name: "Clock", icon: IconoirIcons.Clock, tags: ["time", "clock"] },
      { name: "Timer", icon: IconoirIcons.Timer, tags: ["timer", "pomodoro"] },
      { name: "Hourglass", icon: IconoirIcons.Hourglass, tags: ["wait", "loading"] },
      { name: "Star", icon: IconoirIcons.Star, tags: ["star", "favorite"] },
      { name: "Sparks", icon: IconoirIcons.Sparks, tags: ["ai", "magic"] },
      { name: "LightBulb", icon: IconoirIcons.LightBulb, tags: ["idea", "insight"] },
      { name: "Archery", icon: IconoirIcons.Archery, tags: ["target", "goal"] },
      { name: "Rocket", icon: IconoirIcons.Rocket, tags: ["launch", "project"] },
      { name: "Trophy", icon: IconoirIcons.Trophy, tags: ["winner", "award"] },
      { name: "Medal", icon: IconoirIcons.Medal, tags: ["medal", "honor"] },
      { name: "Crown", icon: IconoirIcons.Crown, tags: ["crown", "vip"] },
      { name: "FireFlame", icon: IconoirIcons.FireFlame, tags: ["hot", "urgent"] },
      { name: "TriangleFlag", icon: IconoirIcons.TriangleFlag, tags: ["flag", "priority"] },
      { name: "Bell", icon: IconoirIcons.Bell, tags: ["bell", "reminder"] },
      { name: "Activity", icon: IconoirIcons.Activity, tags: ["activity", "health"] },
    ],
  },
  {
    nameKey: "iconPicker.catFinance",
    nameEn: "Finance & Work",
    items: [
      { name: "Suitcase", icon: IconoirIcons.Suitcase, tags: ["work", "business"] },
      { name: "GraduationCap", icon: IconoirIcons.GraduationCap, tags: ["study", "education"] },
      { name: "Bank", icon: IconoirIcons.Bank, tags: ["bank", "finance"] },
      { name: "Building", icon: IconoirIcons.Building, tags: ["office", "company"] },
      { name: "Coins", icon: IconoirIcons.Coins, tags: ["money", "coins"] },
      { name: "DollarCircle", icon: IconoirIcons.DollarCircle, tags: ["dollar", "finance"] },
      { name: "CreditCard", icon: IconoirIcons.CreditCard, tags: ["card", "payment"] },
      { name: "Wallet", icon: IconoirIcons.Wallet, tags: ["wallet", "budget"] },
      { name: "Cash", icon: IconoirIcons.Cash, tags: ["cash", "bill"] },
      { name: "GraphUp", icon: IconoirIcons.GraphUp, tags: ["growth", "chart"] },
      { name: "GraphDown", icon: IconoirIcons.GraphDown, tags: ["decrease", "loss"] },
      { name: "StatsReport", icon: IconoirIcons.StatsReport, tags: ["stats", "analytics"] },
      { name: "Reports", icon: IconoirIcons.Reports, tags: ["bars", "metrics"] },
      { name: "ShoppingBag", icon: IconoirIcons.ShoppingBag, tags: ["shop", "store"] },
      { name: "Cart", icon: IconoirIcons.Cart, tags: ["cart", "order"] },
      { name: "Label", icon: IconoirIcons.Label, tags: ["tag", "price"] },
      { name: "Percentage", icon: IconoirIcons.Percentage, tags: ["discount", "rate"] },
      { name: "Gift", icon: IconoirIcons.Gift, tags: ["gift", "reward"] },
      { name: "SecurityPass", icon: IconoirIcons.SecurityPass, tags: ["ticket", "pass"] },
    ],
  },
  {
    nameKey: "iconPicker.catTech",
    nameEn: "Tech & Code",
    items: [
      { name: "Code", icon: IconoirIcons.Code, tags: ["code", "dev"] },
      { name: "CodeBrackets", icon: IconoirIcons.CodeBrackets, tags: ["json", "syntax"] },
      { name: "CodeBracketsSquare", icon: IconoirIcons.CodeBracketsSquare, tags: ["script", "block"] },
      { name: "Terminal", icon: IconoirIcons.Terminal, tags: ["cli", "console"] },
      { name: "TerminalTag", icon: IconoirIcons.TerminalTag, tags: ["shell", "prompt"] },
      { name: "GitBranch", icon: IconoirIcons.GitBranch, tags: ["git", "branch"] },
      { name: "GitPullRequest", icon: IconoirIcons.GitPullRequest, tags: ["pr", "merge"] },
      { name: "GitMerge", icon: IconoirIcons.GitMerge, tags: ["merge", "git"] },
      { name: "GitCommit", icon: IconoirIcons.GitCommit, tags: ["commit", "log"] },
      { name: "GitFork", icon: IconoirIcons.GitFork, tags: ["fork", "graph"] },
      { name: "Database", icon: IconoirIcons.Database, tags: ["database", "sql"] },
      { name: "Server", icon: IconoirIcons.Server, tags: ["server", "backend"] },
      { name: "HardDrive", icon: IconoirIcons.HardDrive, tags: ["disk", "storage"] },
      { name: "Lock", icon: IconoirIcons.Lock, tags: ["lock", "security"] },
      { name: "LockSlash", icon: IconoirIcons.LockSlash, tags: ["unlock", "open"] },
      { name: "Key", icon: IconoirIcons.Key, tags: ["key", "password"] },
      { name: "Shield", icon: IconoirIcons.Shield, tags: ["shield", "protect"] },
      { name: "ShieldCheck", icon: IconoirIcons.ShieldCheck, tags: ["verified", "secure"] },
      { name: "ShieldAlert", icon: IconoirIcons.ShieldAlert, tags: ["warning", "alert"] },
      { name: "Flash", icon: IconoirIcons.Flash, tags: ["fast", "energy"] },
      { name: "Bug", icon: IconoirIcons.Bug, tags: ["bug", "debug"] },
      { name: "Cpu", icon: IconoirIcons.Cpu, tags: ["chip", "cpu"] },
      { name: "Network", icon: IconoirIcons.Network, tags: ["network", "nodes"] },
    ],
  },
  {
    nameKey: "iconPicker.catHardware",
    nameEn: "Devices & Hardware",
    items: [
      { name: "SmartphoneDevice", icon: IconoirIcons.SmartphoneDevice, tags: ["phone", "mobile"] },
      { name: "Laptop", icon: IconoirIcons.Laptop, tags: ["laptop", "computer"] },
      { name: "Computer", icon: IconoirIcons.Computer, tags: ["desktop", "monitor"] },
      { name: "PenTablet", icon: IconoirIcons.PenTablet, tags: ["tablet", "draw"] },
      { name: "Printer", icon: IconoirIcons.Printer, tags: ["printer", "print"] },
      { name: "MouseButtonLeft", icon: IconoirIcons.MouseButtonLeft, tags: ["mouse", "click"] },
      { name: "KeyCommand", icon: IconoirIcons.KeyCommand, tags: ["shortcut", "keyboard"] },
      { name: "Headset", icon: IconoirIcons.Headset, tags: ["audio", "listen"] },
      { name: "SoundHigh", icon: IconoirIcons.SoundHigh, tags: ["sound", "speaker"] },
      { name: "BatteryCharging", icon: IconoirIcons.BatteryCharging, tags: ["battery", "power"] },
      { name: "Wrench", icon: IconoirIcons.Wrench, tags: ["tool", "repair"] },
      { name: "Hammer", icon: IconoirIcons.Hammer, tags: ["build", "tool"] },
      { name: "Settings", icon: IconoirIcons.Settings, tags: ["settings", "gear"] },
      { name: "ControlSlider", icon: IconoirIcons.ControlSlider, tags: ["sliders", "controls"] },
      { name: "Gamepad", icon: IconoirIcons.Gamepad, tags: ["game", "controller"] },
    ],
  },
  {
    nameKey: "iconPicker.catMedia",
    nameEn: "Media & Design",
    items: [
      { name: "Camera", icon: IconoirIcons.Camera, tags: ["camera", "photo"] },
      { name: "VideoCamera", icon: IconoirIcons.VideoCamera, tags: ["video", "record"] },
      { name: "CinemaOld", icon: IconoirIcons.CinemaOld, tags: ["cinema", "film"] },
      { name: "Movie", icon: IconoirIcons.Movie, tags: ["movie", "clapperboard"] },
      { name: "MusicNote", icon: IconoirIcons.MusicNote, tags: ["music", "song"] },
      { name: "MusicDoubleNote", icon: IconoirIcons.MusicDoubleNote, tags: ["melody", "playlist"] },
      { name: "Microphone", icon: IconoirIcons.Microphone, tags: ["mic", "voice"] },
      { name: "Palette", icon: IconoirIcons.Palette, tags: ["art", "color"] },
      { name: "DesignNib", icon: IconoirIcons.DesignNib, tags: ["vector", "design"] },
      { name: "ColorPicker", icon: IconoirIcons.ColorPicker, tags: ["eyedropper", "picker"] },
      { name: "Eye", icon: IconoirIcons.Eye, tags: ["view", "preview"] },
      { name: "MediaImage", icon: IconoirIcons.MediaImage, tags: ["image", "picture"] },
      { name: "Globe", icon: IconoirIcons.Globe, tags: ["web", "globe"] },
      { name: "Cloud", icon: IconoirIcons.Cloud, tags: ["cloud", "sync"] },
      { name: "Compass", icon: IconoirIcons.Compass, tags: ["explore", "compass"] },
      { name: "MapPin", icon: IconoirIcons.MapPin, tags: ["location", "pin"] },
      { name: "MagicWand", icon: IconoirIcons.MagicWand, tags: ["magic", "wand"] },
    ],
  },
  {
    nameKey: "iconPicker.catLife",
    nameEn: "Daily & Lifestyle",
    items: [
      { name: "CoffeeCup", icon: IconoirIcons.CoffeeCup, tags: ["coffee", "cafe"] },
      { name: "Cutlery", icon: IconoirIcons.Cutlery, tags: ["food", "meal"] },
      { name: "Gym", icon: IconoirIcons.Gym, tags: ["fitness", "workout"] },
      { name: "Bicycle", icon: IconoirIcons.Bicycle, tags: ["bike", "cycling"] },
      { name: "Car", icon: IconoirIcons.Car, tags: ["car", "drive"] },
      { name: "Airplane", icon: IconoirIcons.Airplane, tags: ["travel", "flight"] },
      { name: "Home", icon: IconoirIcons.Home, tags: ["home", "house"] },
      { name: "Heart", icon: IconoirIcons.Heart, tags: ["heart", "love"] },
      { name: "User", icon: IconoirIcons.User, tags: ["user", "profile"] },
      { name: "Group", icon: IconoirIcons.Group, tags: ["team", "group"] },
      { name: "Emoji", icon: IconoirIcons.Emoji, tags: ["smile", "mood"] },
      { name: "ChatBubble", icon: IconoirIcons.ChatBubble, tags: ["chat", "comment"] },
      { name: "Mail", icon: IconoirIcons.Mail, tags: ["mail", "email"] },
      { name: "Send", icon: IconoirIcons.Send, tags: ["send", "post"] },
      { name: "ShareAndroid", icon: IconoirIcons.ShareAndroid, tags: ["share", "network"] },
    ],
  },
  {
    nameKey: "iconPicker.catNature",
    nameEn: "Nature & Weather",
    items: [
      { name: "SunLight", icon: IconoirIcons.SunLight, tags: ["sun", "day"] },
      { name: "HalfMoon", icon: IconoirIcons.HalfMoon, tags: ["moon", "night"] },
      { name: "Rain", icon: IconoirIcons.Rain, tags: ["rain", "weather"] },
      { name: "Thunderstorm", icon: IconoirIcons.Thunderstorm, tags: ["storm", "thunder"] },
      { name: "Snow", icon: IconoirIcons.Snow, tags: ["snow", "winter"] },
      { name: "Wind", icon: IconoirIcons.Wind, tags: ["wind", "breeze"] },
      { name: "Droplet", icon: IconoirIcons.Droplet, tags: ["water", "drop"] },
      { name: "PineTree", icon: IconoirIcons.PineTree, tags: ["tree", "forest"] },
      { name: "Leaf", icon: IconoirIcons.Leaf, tags: ["leaf", "eco"] },
      { name: "Flower", icon: IconoirIcons.Flower, tags: ["flower", "garden"] },
      { name: "Tree", icon: IconoirIcons.Tree, tags: ["plant", "nature"] },
      { name: "SeaAndSun", icon: IconoirIcons.SeaAndSun, tags: ["sea", "outdoor"] },
    ],
  },
];

// Flat lists for backwards compatibility if needed
export const POPULAR_LUCIDE_ICONS = LUCIDE_ICON_CATEGORIES.flatMap((c) => c.items);
export const POPULAR_TABLER_ICONS = TABLER_ICON_CATEGORIES.flatMap((c) => c.items);
export const POPULAR_PHOSPHOR_ICONS = PHOSPHOR_ICON_CATEGORIES.flatMap((c) => c.items);
export const POPULAR_PHOSPHOR_DUOTONE_ICONS = PHOSPHOR_DUOTONE_ICON_CATEGORIES.flatMap((c) => c.items);
export const POPULAR_REMIX_ICONS = REMIX_ICON_CATEGORIES.flatMap((c) => c.items);
export const POPULAR_ICONOIR_ICONS = ICONOIR_ICON_CATEGORIES.flatMap((c) => c.items);

export function formatCustomIconName(iconString: string): string {
  return iconString
    .replace(/^(emoji|lucide|tabler|ph-duotone|phosphor-duotone|ph|phosphor|remix|iconoir):/, "")
    .replace(/^Icon(?=[A-Z])/, "")
    .replace(/^Ri(?=[A-Z])/, "")
    .replace(/Line$/, "");
}

/**
 * Renders a custom icon identifier (e.g. "emoji:🚀", "lucide:BookOpen", "tabler:IconBulb", "ph:Sparkle", or raw emoji "📁").
 */
export function renderCustomIcon(
  iconString?: string,
  className = "w-4 h-4",
  style?: React.CSSProperties
): React.ReactNode {
  if (!iconString) return null;

  // Handle explicit emoji prefix or raw unicode emoji
  if (iconString.startsWith("emoji:")) {
    const char = iconString.replace("emoji:", "");
    return React.createElement(
      "span",
      {
        className: "inline-flex items-center justify-center text-sm leading-none select-none",
        style,
      },
      char
    );
  }

  // Handle Lucide icon
  if (iconString.startsWith("lucide:")) {
    const iconName = iconString.replace("lucide:", "");
    const IconComp = (LucideIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // Handle Tabler icon
  if (iconString.startsWith("tabler:")) {
    const iconName = iconString.replace("tabler:", "");
    const IconComp = (TablerIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // Handle Phosphor Duotone icon
  if (iconString.startsWith("ph-duotone:") || iconString.startsWith("phosphor-duotone:")) {
    const iconName = iconString.replace(/^(ph-duotone|phosphor-duotone):/, "");
    const IconComp = (PhosphorDuotoneIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // Handle Phosphor icon
  if (iconString.startsWith("ph:") || iconString.startsWith("phosphor:")) {
    const iconName = iconString.replace(/^(ph|phosphor):/, "");
    const IconComp = (PhosphorIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // Handle Remix icon
  if (iconString.startsWith("remix:")) {
    const iconName = iconString.replace("remix:", "");
    const IconComp = (RemixIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // Handle Iconoir icon
  if (iconString.startsWith("iconoir:")) {
    const iconName = iconString.replace("iconoir:", "");
    const IconComp = (IconoirIcons as Record<string, any>)[iconName];
    if (IconComp) {
      return React.createElement(IconComp, { className, style });
    }
  }

  // If pure emoji / unicode string
  if (/\p{Extended_Pictographic}/u.test(iconString) || iconString.length <= 4) {
    return React.createElement(
      "span",
      {
        className: "inline-flex items-center justify-center text-sm leading-none select-none",
        style,
      },
      iconString
    );
  }

  // Fallback: check Lucide
  const FallbackLucide = (LucideIcons as Record<string, any>)[iconString];
  if (FallbackLucide) {
    return React.createElement(FallbackLucide, { className, style });
  }

  return null;
}

export interface AutoFolderIconResult {
  icon: string;
  color: string;
}

const COMMON_FOLDER_RULES: Array<{
  matchers: string[];
  icons: Record<IconPackId, string>;
  color: string;
}> = [
  // 1. Images / Photos / Wallpapers / Screenshots
  {
    matchers: [
      "image", "images", "img", "imgs", "picture", "pictures", "pic", "pics", "photo", "photos",
      "gallery", "galleries", "wallpaper", "wallpapers", "screenshot", "screenshots", "snaps",
      "art", "artwork", "drawings", "illustrations", "graphic", "graphics",
      "รูป", "รูปภาพ", "ภาพ", "ภาพถ่าย", "แกลเลอรี", "แกลเลอรี่", "วอลเปเปอร์", "สกรีนช็อต", "แคปหน้าจอ", "ศิลปะ", "วาดรูป"
    ],
    icons: {
      lucide: "lucide:Image",
      tabler: "tabler:IconPhoto",
      phosphor: "phosphor:Image",
      "phosphor-duotone": "phosphor-duotone:Image",
      remix: "remix:RiImageLine",
      iconoir: "iconoir:MediaImage",
    },
    color: "#3b82f6", // Blue
  },
  // 2. Documents / Notes / Articles / Texts / Writing / Books
  {
    matchers: [
      "doc", "docs", "document", "documents", "note", "notes", "article", "articles",
      "text", "texts", "draft", "drafts", "writing", "writings", "blog", "blogs", "post", "posts",
      "diary", "journal", "journals", "memo", "memos", "readme",
      "เอกสาร", "โน้ต", "บันทึก", "บทความ", "ข้อความ", "ร่าง", "ไดอารี่", "สมุดบันทึก", "งานเขียน"
    ],
    icons: {
      lucide: "lucide:FileText",
      tabler: "tabler:IconFileText",
      phosphor: "phosphor:FileText",
      "phosphor-duotone": "phosphor-duotone:FileText",
      remix: "remix:RiFileTextLine",
      iconoir: "iconoir:Page",
    },
    color: "#f59e0b", // Amber
  },
  // 3. Code / Dev / Source / Projects / Git / Tech
  {
    matchers: [
      "code", "codes", "src", "source", "dev", "development", "project", "projects",
      "repo", "repos", "repository", "git", "github", "gitlab", "script", "scripts",
      "app", "apps", "api", "web", "lib", "utils", "components", "test", "tests",
      "โปรเจกต์", "โปรเจ็กต์", "โครงการ", "โค้ด", "โปรแกรม", "พัฒนา", "สคริปต์"
    ],
    icons: {
      lucide: "lucide:Code",
      tabler: "tabler:IconCode",
      phosphor: "phosphor:Code",
      "phosphor-duotone": "phosphor-duotone:Code",
      remix: "remix:RiCodeSSlashLine",
      iconoir: "iconoir:Code",
    },
    color: "#6366f1", // Indigo
  },
  // 4. Audio / Music / Songs / Voice / Sounds
  {
    matchers: [
      "audio", "audios", "music", "musics", "song", "songs", "sound", "sounds",
      "track", "tracks", "voice", "podcast", "podcasts", "recordings", "recording", "mp3", "beats",
      "เพลง", "ดนตรี", "เสียง", "บันทึกเสียง", "พอดแคสต์"
    ],
    icons: {
      lucide: "lucide:Music",
      tabler: "tabler:IconMusic",
      phosphor: "phosphor:MusicNotes",
      "phosphor-duotone": "phosphor-duotone:MusicNotes",
      remix: "remix:RiMusic2Line",
      iconoir: "iconoir:MusicDoubleNote",
    },
    color: "#f43f5e", // Rose
  },
  // 5. Videos / Movies / Clips / Film
  {
    matchers: [
      "video", "videos", "movie", "movies", "film", "films", "clip", "clips",
      "media", "youtube", "vlog", "vlogs", "stream", "streams", "streamings", "cinema",
      "วิดีโอ", "วีดีโอ", "คลิป", "หนัง", "ภาพยนตร์", "ยูทูป"
    ],
    icons: {
      lucide: "lucide:Video",
      tabler: "tabler:IconVideo",
      phosphor: "phosphor:VideoCamera",
      "phosphor-duotone": "phosphor-duotone:VideoCamera",
      remix: "remix:RiVideoLine",
      iconoir: "iconoir:VideoCamera",
    },
    color: "#ef4444", // Red
  },
  // 6. Work / Jobs / Business / Office / Meetings / Invoices
  {
    matchers: [
      "work", "works", "job", "jobs", "business", "office", "meeting", "meetings",
      "client", "clients", "customer", "customers", "company", "invoice", "invoices",
      "receipt", "receipts", "marketing", "hr", "sales",
      "งาน", "ทำงาน", "ธุรกิจ", "ออฟฟิศ", "บริษัท", "ประชุม", "ลูกค้า", "ใบเสร็จ", "ใบแจ้งหนี้"
    ],
    icons: {
      lucide: "lucide:Briefcase",
      tabler: "tabler:IconBriefcase",
      phosphor: "phosphor:Briefcase",
      "phosphor-duotone": "phosphor-duotone:Briefcase",
      remix: "remix:RiBriefcaseLine",
      iconoir: "iconoir:Suitcase",
    },
    color: "#10b981", // Emerald
  },
  // 7. Money / Finance / Wallet / Crypto / Budget / Salary
  {
    matchers: [
      "money", "finance", "finances", "financial", "wallet", "budget", "budgets",
      "salary", "salaries", "investment", "investments", "crypto", "bank", "banking", "tax", "taxes",
      "เงิน", "การเงิน", "กระเป๋าเงิน", "งบประมาณ", "เงินเดือน", "ลงทุน", "ภาษี", "บัญชี"
    ],
    icons: {
      lucide: "lucide:DollarSign",
      tabler: "tabler:IconCurrencyDollar",
      phosphor: "phosphor:CurrencyDollar",
      "phosphor-duotone": "phosphor-duotone:CurrencyDollar",
      remix: "remix:RiMoneyDollarCircleLine",
      iconoir: "iconoir:DollarCircle",
    },
    color: "#10b981", // Emerald
  },
  // 8. Study / School / University / Education / Research / Classes
  {
    matchers: [
      "study", "studies", "learn", "learning", "school", "university", "college",
      "class", "classes", "course", "courses", "homework", "exam", "exams", "lesson", "lessons",
      "lecture", "lectures", "research", "academy", "tutorial", "tutorials", "book", "books",
      "เรียน", "การเรียน", "การศึกษา", "โรงเรียน", "มหาวิทยาลัย", "การบ้าน", "สอบ", "วิจัย", "วิชา", "บทเรียน", "หนังสือ"
    ],
    icons: {
      lucide: "lucide:GraduationCap",
      tabler: "tabler:IconSchool",
      phosphor: "phosphor:GraduationCap",
      "phosphor-duotone": "phosphor-duotone:GraduationCap",
      remix: "remix:RiGraduationCapLine",
      iconoir: "iconoir:GraduationCap",
    },
    color: "#a855f7", // Purple
  },
  // 9. Personal / Private / Secret / Vault / Security
  {
    matchers: [
      "personal", "private", "secret", "secrets", "confidential", "security", "secure",
      "vault", "safe", "lock", "locked", "passwords", "password", "keys", "credentials",
      "ส่วนตัว", "ความลับ", "ปลอดภัย", "รหัสผ่าน", "ล็อค"
    ],
    icons: {
      lucide: "lucide:Lock",
      tabler: "tabler:IconLock",
      phosphor: "phosphor:Lock",
      "phosphor-duotone": "phosphor-duotone:Lock",
      remix: "remix:RiLockLine",
      iconoir: "iconoir:Lock",
    },
    color: "#64748b", // Slate
  },
  // 10. Archive / Backup / Storage / Database / History
  {
    matchers: [
      "archive", "archives", "backup", "backups", "storage", "database", "db",
      "history", "historical", "legacy", "old", "dump", "exports", "export",
      "คลัง", "สำรอง", "ประวัติ", "ของเก่า", "ฐานข้อมูล", "จัดเก็บ"
    ],
    icons: {
      lucide: "lucide:Archive",
      tabler: "tabler:IconArchive",
      phosphor: "phosphor:Archive",
      "phosphor-duotone": "phosphor-duotone:Archive",
      remix: "remix:RiArchiveLine",
      iconoir: "iconoir:Archive",
    },
    color: "#06b6d4", // Cyan
  },
  // 11. Trash / Bin / Temp / Junk
  {
    matchers: [
      "trash", "bin", "recycle", "garbage", "rubbish", "deleted", "temp", "tmp", "junk",
      "ขยะ", "ถังขยะ", "ลบทิ้ง", "ชั่วคราว"
    ],
    icons: {
      lucide: "lucide:Trash2",
      tabler: "tabler:IconTrash",
      phosphor: "phosphor:Trash",
      "phosphor-duotone": "phosphor-duotone:Trash",
      remix: "remix:RiDeleteBinLine",
      iconoir: "iconoir:Trash",
    },
    color: "#ef4444", // Red
  },
  // 12. Settings / Config / Preferences / Tools
  {
    matchers: [
      "setting", "settings", "config", "configs", "configuration", "configurations",
      "pref", "prefs", "preferences", "setup", "options", "tool", "tools", "utility", "utilities",
      "ตั้งค่า", "การตั้งค่า", "เครื่องมือ", "ปรับแต่ง"
    ],
    icons: {
      lucide: "lucide:Settings",
      tabler: "tabler:IconSettings",
      phosphor: "phosphor:Gear",
      "phosphor-duotone": "phosphor-duotone:Gear",
      remix: "remix:RiSettings3Line",
      iconoir: "iconoir:Settings",
    },
    color: "#64748b", // Slate
  },
  // 13. Downloads / Inbox / Incoming
  {
    matchers: [
      "download", "downloads", "inbox", "incoming", "receive", "received", "import", "imports",
      "ดาวน์โหลด", "กล่องจดหมาย", "รับเข้า", "นำเข้า"
    ],
    icons: {
      lucide: "lucide:Download",
      tabler: "tabler:IconDownload",
      phosphor: "phosphor:DownloadSimple",
      "phosphor-duotone": "phosphor-duotone:DownloadSimple",
      remix: "remix:RiDownloadLine",
      iconoir: "iconoir:Download",
    },
    color: "#3b82f6", // Blue
  },
  // 14. Tasks / To-Do / Checklist / Goals / Planner
  {
    matchers: [
      "todo", "todos", "task", "tasks", "checklist", "checklists", "plan", "plans", "planner",
      "goal", "goals", "milestone", "milestones", "tracker", "tracking", "habit", "habits",
      "สิ่งที่ต้องทำ", "งานที่ต้องทำ", "เป้าหมาย", "แผนงาน", "เช็คลิสต์"
    ],
    icons: {
      lucide: "lucide:CheckSquare",
      tabler: "tabler:IconCheckbox",
      phosphor: "phosphor:CheckSquare",
      "phosphor-duotone": "phosphor-duotone:CheckSquare",
      remix: "remix:RiCheckboxLine",
      iconoir: "iconoir:CheckSquare",
    },
    color: "#3b82f6", // Blue
  },
  // 15. Ideas / Inspiration / Brainstorm / Creative
  {
    matchers: [
      "idea", "ideas", "inspiration", "inspirations", "brainstorm", "thoughts", "thought",
      "creative", "creativity", "mindmap", "concept", "concepts",
      "ไอเดีย", "ความคิด", "แรงบันดาลใจ", "สร้างสรรค์"
    ],
    icons: {
      lucide: "lucide:Lightbulb",
      tabler: "tabler:IconBulb",
      phosphor: "phosphor:Lightbulb",
      "phosphor-duotone": "phosphor-duotone:Lightbulb",
      remix: "remix:RiLightbulbLine",
      iconoir: "iconoir:LightBulb",
    },
    color: "#f59e0b", // Amber
  },
  // 16. Favorites / Starred / Bookmarks / Highlights
  {
    matchers: [
      "favorite", "favorites", "fav", "favs", "star", "starred", "bookmark", "bookmarks",
      "important", "highlights", "pinned",
      "รายการโปรด", "ที่ชื่นชอบ", "สำคัญ", "บุ๊กมาร์ก", "ปักหมุด"
    ],
    icons: {
      lucide: "lucide:Star",
      tabler: "tabler:IconStar",
      phosphor: "phosphor:Star",
      "phosphor-duotone": "phosphor-duotone:Star",
      remix: "remix:RiStarLine",
      iconoir: "iconoir:Star",
    },
    color: "#f59e0b", // Amber
  },
  // 17. Calendar / Events / Schedule / Daily
  {
    matchers: [
      "calendar", "calendars", "event", "events", "schedule", "schedules", "daily",
      "timeline", "agenda", "appointment", "appointments",
      "ปฏิทิน", "ตารางเวลา", "กำหนดการ", "นัดหมาย", "รายวัน", "กิจกรรม"
    ],
    icons: {
      lucide: "lucide:Calendar",
      tabler: "tabler:IconCalendar",
      phosphor: "phosphor:Calendar",
      "phosphor-duotone": "phosphor-duotone:Calendar",
      remix: "remix:RiCalendarLine",
      iconoir: "iconoir:Calendar",
    },
    color: "#10b981", // Emerald
  },
  // 18. Users / People / Team / Contacts / Family
  {
    matchers: [
      "user", "users", "people", "team", "teams", "member", "members", "contact", "contacts",
      "family", "friend", "friends", "group", "groups", "community",
      "ทีม", "ผู้ใช้", "สมาชิก", "คน", "ครอบครัว", "เพื่อน", "รายชื่อ", "กลุ่ม"
    ],
    icons: {
      lucide: "lucide:Users",
      tabler: "tabler:IconUsers",
      phosphor: "phosphor:Users",
      "phosphor-duotone": "phosphor-duotone:Users",
      remix: "remix:RiGroupLine",
      iconoir: "iconoir:Group",
    },
    color: "#a855f7", // Purple
  },
  // 19. Health / Fitness / Workout / Medical
  {
    matchers: [
      "health", "fitness", "workout", "workouts", "gym", "medical", "medicine", "exercise",
      "diet", "nutrition", "wellness",
      "สุขภาพ", "ออกกำลังกาย", "ฟิตเนส", "ยา", "การแพทย์", "โภชนาการ"
    ],
    icons: {
      lucide: "lucide:Heart",
      tabler: "tabler:IconHeart",
      phosphor: "phosphor:Heart",
      "phosphor-duotone": "phosphor-duotone:Heart",
      remix: "remix:RiHeartLine",
      iconoir: "iconoir:Heart",
    },
    color: "#f43f5e", // Rose
  },
  // 20. Travel / Trip / Vacation / Holiday
  {
    matchers: [
      "travel", "travels", "trip", "trips", "vacation", "vacations", "holiday", "holidays",
      "tour", "flight", "hotel", "journey", "explore",
      "ท่องเที่ยว", "เที่ยว", "ทริป", "พักร้อน", "วันหยุด", "การเดินทาง"
    ],
    icons: {
      lucide: "lucide:Plane",
      tabler: "tabler:IconPlane",
      phosphor: "phosphor:Airplane",
      "phosphor-duotone": "phosphor-duotone:Airplane",
      remix: "remix:RiPlaneLine",
      iconoir: "iconoir:Airplane",
    },
    color: "#06b6d4", // Cyan
  },
  // 21. Food / Cooking / Recipes / Kitchen
  {
    matchers: [
      "food", "foods", "recipe", "recipes", "cooking", "cook", "kitchen", "restaurant",
      "cafe", "meal", "meals", "drink", "drinks", "coffee",
      "อาหาร", "สูตรอาหาร", "ทำอาหาร", "ครัว", "ร้านอาหาร", "กาแฟ", "เครื่องดื่ม"
    ],
    icons: {
      lucide: "lucide:Utensils",
      tabler: "tabler:IconToolsKitchen2",
      phosphor: "phosphor:ForkKnife",
      "phosphor-duotone": "phosphor-duotone:ForkKnife",
      remix: "remix:RiRestaurantLine",
      iconoir: "iconoir:Cutlery",
    },
    color: "#f59e0b", // Amber
  },
  // 22. Games / Gaming / Entertainment
  {
    matchers: [
      "game", "games", "gaming", "play", "gamer", "entertainment",
      "เกม", "เล่นเกม", "บันเทิง"
    ],
    icons: {
      lucide: "lucide:Gamepad2",
      tabler: "tabler:IconDeviceGamepad2",
      phosphor: "phosphor:GameController",
      "phosphor-duotone": "phosphor-duotone:GameController",
      remix: "remix:RiGamepadLine",
      iconoir: "iconoir:Gamepad",
    },
    color: "#8b5cf6", // Purple / Violet
  },
  // 23. Tags / Categories / Labels
  {
    matchers: [
      "tag", "tags", "category", "categories", "label", "labels", "topic", "topics",
      "แท็ก", "หมวดหมู่", "ป้ายกำกับ", "หัวข้อ"
    ],
    icons: {
      lucide: "lucide:Tag",
      tabler: "tabler:IconTag",
      phosphor: "phosphor:Tag",
      "phosphor-duotone": "phosphor-duotone:Tag",
      remix: "remix:RiPriceTag3Line",
      iconoir: "iconoir:Label",
    },
    color: "#6366f1", // Indigo
  },
];

/**
 * Returns an auto-suggested icon and color for popular/common folder names.
 * Uses the specified (or user's active) icon pack as primary.
 */
export function getAutoFolderIconAndColor(
  folderName: string,
  iconPack: string = "lucide"
): AutoFolderIconResult | null {
  if (!folderName || typeof folderName !== "string") return null;

  // Extract base folder name from path if full path is passed
  const baseName = folderName.split(/[\\/]/).filter(Boolean).pop() || folderName;
  const normalized = baseName.trim().toLowerCase();
  // Strip leading numbers like '01. Images' -> 'images' or '[Images]' -> 'images'
  const cleanName = normalized
    .replace(/^[0-9]+[\.\-_ ]+/, "")
    .replace(/^[\[\(\{]+|[\]\)\}]+$/g, "")
    .trim();

  const packKey: IconPackId = isIconPackId(iconPack) ? iconPack : "lucide";

  for (const rule of COMMON_FOLDER_RULES) {
    const isMatch = rule.matchers.some((m) => {
      const lowerM = m.toLowerCase();
      return (
        cleanName === lowerM ||
        cleanName.startsWith(lowerM + " ") ||
        cleanName.startsWith(lowerM + "_") ||
        cleanName.startsWith(lowerM + "-") ||
        cleanName.endsWith(" " + lowerM) ||
        cleanName.endsWith("_" + lowerM) ||
        cleanName.endsWith("-" + lowerM)
      );
    });

    if (isMatch) {
      const icon = rule.icons[packKey] || rule.icons.lucide;
      return {
        icon,
        color: rule.color,
      };
    }
  }

  return null;
}
