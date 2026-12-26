import React from "react";
import { useIconPack } from "@/hooks/useAppSettings";
import { getToolbarIcon, TOOLBAR_ICON_MAP, type IconPackId } from "@/lib/iconPacks";

export type AppIconKey = keyof typeof TOOLBAR_ICON_MAP;

export interface AppIconProps extends Omit<React.SVGProps<SVGSVGElement>, "name" | "stroke" | "ref"> {
  /** Optional explicit icon pack override (defaults to active user setting via useIconPack). */
  iconPack?: IconPackId;
  /** Optional explicit icon size in px or CSS units. */
  size?: number | string;
  /** Stroke width for stroke-based packs (Lucide, Tabler, Iconoir). Ignored on fill-based packs (Phosphor, Remix). */
  strokeWidth?: number | string;
  /** Optional explicit stroke prop (SVG stroke color or Tabler stroke width). */
  stroke?: string | number;
}

export interface NamedAppIconProps extends AppIconProps {
  /** Canonical TOOLBAR_ICON_MAP key. */
  name: AppIconKey | (string & {});
}

function renderIconComponent(
  IconComp: React.ComponentType<Record<string, unknown>>,
  pack: IconPackId,
  props: AppIconProps,
  ref: React.ForwardedRef<SVGSVGElement>
): React.ReactElement {
  // Fast path: most UI icons pass only standard SVG attributes (e.g. className) without ref/size/stroke/iconPack
  if (
    ref == null &&
    props.iconPack === undefined &&
    props.size === undefined &&
    props.strokeWidth === undefined &&
    props.stroke === undefined
  ) {
    return React.createElement(IconComp, props as Record<string, unknown>);
  }

  const { iconPack: _ignoredPack, strokeWidth, stroke, size, ...rest } = props;
  const iconProps: Record<string, unknown> = { ...rest };

  if (size !== undefined) {
    if (pack === "iconoir") {
      iconProps.width = size;
      iconProps.height = size;
    } else {
      iconProps.size = size;
    }
  }

  if (pack === "tabler") {
    if (stroke !== undefined) {
      iconProps.stroke = stroke;
    } else if (strokeWidth !== undefined) {
      const numericStroke = Number(strokeWidth);
      iconProps.stroke = Number.isFinite(numericStroke) ? numericStroke : strokeWidth;
    }
  } else if (pack === "lucide" || pack === "iconoir") {
    if (strokeWidth !== undefined) iconProps.strokeWidth = strokeWidth;
    if (stroke !== undefined) iconProps.stroke = stroke;
  }

  // Only forward ref to forwardRef components (Remix icons are plain function components).
  if (ref != null && typeof IconComp !== "function") {
    iconProps.ref = ref;
  }

  return React.createElement(IconComp, iconProps);
}

/**
 * Canonical pack-aware icon component (LN-ICON-01).
 * Automatically adapts to the user's selected Icon Pack setting (Lucide, Tabler, Phosphor, Phosphor Duotone, Remix, Iconoir).
 */
export const AppIcon = React.memo(
  React.forwardRef<SVGSVGElement, NamedAppIconProps>(function AppIcon(
    { name, iconPack, ...rest },
    ref
  ) {
    const activePack = useIconPack();
    const pack = iconPack ?? activePack;
    return renderIconComponent(getToolbarIcon(name, pack), pack, rest, ref);
  })
);

export type AppIconComponent = React.MemoExoticComponent<
  React.ForwardRefExoticComponent<AppIconProps & React.RefAttributes<SVGSVGElement>>
>;

/**
 * Factory for creating reusable pack-aware icon components backed by TOOLBAR_ICON_MAP.
 * Memoized so parent re-renders (e.g. typing in Editor) skip unchanged icons while context updates
 * still re-render immediately when `settings.iconPack` changes.
 */
export function createPackIcon(iconKey: string, displayName?: string): AppIconComponent {
  const entry = TOOLBAR_ICON_MAP[iconKey];
  const Inner = React.forwardRef<SVGSVGElement, AppIconProps>((props, ref) => {
    const activePack = useIconPack();
    const pack = props.iconPack ?? activePack;
    const IconComp = entry ? entry[pack] || entry.lucide : getToolbarIcon(iconKey, pack);
    return renderIconComponent(IconComp, pack, props, ref);
  });
  Inner.displayName = displayName ? `PackIcon(${displayName})` : `PackIcon(${iconKey})`;
  return React.memo(Inner);
}

/**
 * Canonical mapping from standard UI icon names to TOOLBAR_ICON_MAP keys.
 */
export const APP_ICON_KEY_BY_NAME = {
  ALargeSmall: "fontSize",
  AlertCircle: "alertCircle",
  AlertTriangle: "alertTriangle",
  AlignCenter: "alignCenter",
  AlignCenterHorizontal: "alignCenterHorizontal",
  AlignCenterVertical: "alignCenterVertical",
  AlignEndHorizontal: "alignEndHorizontal",
  AlignEndVertical: "alignEndVertical",
  AlignHorizontalSpaceAround: "alignHorizontalSpaceAround",
  AlignJustify: "alignJustify",
  AlignLeft: "alignLeft",
  AlignRight: "alignRight",
  AlignStartHorizontal: "alignStartHorizontal",
  AlignStartVertical: "alignStartVertical",
  AlignVerticalJustifyCenter: "alignVerticalJustifyCenter",
  AlignVerticalJustifyEnd: "alignVerticalJustifyEnd",
  AlignVerticalJustifyStart: "alignVerticalJustifyStart",
  AlignVerticalSpaceAround: "alignVerticalSpaceAround",
  Archive: "archive",
  ArrowDown: "arrowDown",
  ArrowDownAZ: "arrowDownAZ",
  ArrowLeft: "arrowLeft",
  ArrowLeftRight: "arrowLeftRight",
  ArrowRight: "arrowRight",
  ArrowRightToLine: "arrowRightToLine",
  ArrowUp: "arrowUp",
  ArrowUpAZ: "arrowUpAZ",
  ArrowUpDown: "arrowUpDown",
  ArrowUpZA: "arrowUpZA",
  Baseline: "textColor",
  Bell: "bell",
  Bold: "bold",
  BookOpen: "bookOpen",
  Bookmark: "bookmark",
  Bot: "bot",
  Brain: "brain",
  Briefcase: "briefcase",
  BriefcaseBusiness: "briefcaseBusiness",
  Calculator: "calculator",
  Calendar: "calendar",
  CaseSensitive: "textTransform",
  Check: "check",
  CheckCheck: "checkCheck",
  CheckCircle2: "checkCircle2",
  CheckSquare: "checkSquare",
  ChevronDown: "chevronDown",
  ChevronLeft: "chevronLeft",
  ChevronRight: "chevronRight",
  ChevronUp: "chevronUp",
  ChevronsDownUp: "toggle",
  Circle: "shapeCircle",
  CircleDotDashed: "circleDotDashed",
  CircleEllipsis: "circleEllipsis",
  Clapperboard: "clapperboard",
  ClipboardList: "clipboard",
  ClipboardPaste: "clipboardPaste",
  ClipboardType: "clipboardType",
  Clock: "clock",
  Cloud: "backup",
  CloudOff: "cloudOff",
  CloudSun: "cloudSun",
  Code: "codeSimple",
  CodeXml: "code",
  Columns: "columns",
  Columns2: "columns",
  Columns3: "columns3",
  Command: "command",
  Compass: "explore",
  Cookie: "cookie",
  Copy: "copy",
  CopyPlus: "copyPlus",
  CornerDownLeft: "cornerDownLeft",
  CornerDownRight: "cornerDownRight",
  Cpu: "cpu",
  Database: "storage",
  Download: "download",
  Edit2: "edit2",
  Eraser: "eraser",
  ExternalLink: "externalLink",
  Eye: "eye",
  EyeOff: "eyeOff",
  Feather: "feather",
  File: "file",
  FileCode: "fileCode",
  FileDown: "fileDown",
  FileEdit: "fileEdit",
  FileImage: "fileImage",
  FilePlus: "filePlus",
  FilePlus2: "filePlus2",
  FileText: "fileText",
  Files: "files",
  Film: "film",
  Filter: "filter",
  Flag: "flag",
  Folder: "folder",
  FolderArchive: "fileZip",
  FolderHeart: "folderHeart",
  FolderInput: "folderInput",
  FolderOpen: "folderOpen",
  FolderPlus: "folderPlus",
  FolderSearch: "folderSearch",
  FolderSync: "folderSync",
  Frown: "frown",
  Gauge: "gauge",
  GitFork: "relations",
  Globe: "globe",
  GlobeOff: "globeOff",
  Grid3x3: "grid3x3",
  GripHorizontal: "gripHorizontal",
  GripVertical: "gripVertical",
  Hand: "hand",
  HardDrive: "hardDrive",
  Heading: "heading",
  Heading1: "h1",
  Heading2: "h2",
  Heading3: "h3",
  Heading4: "h4",
  Heading5: "h5",
  Heading6: "h6",
  HelpCircle: "helpCircle",
  Highlighter: "highlight",
  History: "history",
  Home: "home",
  Hourglass: "hourglass",
  Image: "imageSimple",
  ImageIcon: "imageSimple",
  ImageOff: "imageOff",
  ImagePlus: "image",
  Images: "images",
  Info: "about",
  Italic: "italic",
  Key: "key",
  KeyRound: "keyRound",
  Keyboard: "shortcuts",
  Languages: "translator",
  Layers: "layers",
  LayoutGrid: "layoutGrid",
  LayoutTemplate: "templates",
  Lightbulb: "lightbulb",
  Link: "linkSimple",
  Link2: "link",
  Link2Off: "link2Off",
  List: "list",
  ListOrdered: "orderedList",
  ListTodo: "listTodo",
  Loader2: "loader",
  Lock: "lock",
  LogOut: "logOut",
  Magnet: "magnet",
  Map: "map",
  Maximize: "maximize",
  Maximize2: "maximize2",
  MessageCircle: "messageCircle",
  MessageSquare: "messageSquare",
  Mic: "audio",
  MicOff: "micOff",
  Minimize: "minimize",
  Minimize2: "minimize2",
  Minus: "horizontalRule",
  Monitor: "monitor",
  Moon: "moon",
  MoreHorizontal: "moreHorizontal",
  MoreVertical: "moreVertical",
  MousePointer2: "select",
  Music: "music",
  OctagonX: "octagonX",
  Palette: "appearance",
  PanelLeft: "panelLeft",
  PanelLeftClose: "panelLeftClose",
  PanelRight: "panelRight",
  PanelRightClose: "panelRightClose",
  PanelRightOpen: "panelRightOpen",
  Paperclip: "paperclip",
  Pause: "pause",
  PawPrint: "pawPrint",
  Pen: "pen",
  PenLine: "edit",
  PenTool: "penTool",
  Pencil: "pencil",
  PencilLine: "edit",
  PictureInPicture2: "pip",
  PieChart: "pieChart",
  Pin: "pin",
  PinOff: "pinOff",
  Pipette: "pipette",
  Plane: "plane",
  Play: "play",
  Plug: "plug",
  Plus: "plus",
  PlusCircle: "plusCircle",
  Printer: "printer",
  QrCode: "qrCode",
  Quote: "blockquote",
  Redo2: "redo",
  RefreshCw: "refresh",
  Repeat: "repeat",
  Replace: "replace",
  ReplaceAll: "replaceAll",
  RotateCcw: "rotateCcw",
  RotateCw: "rotateCw",
  Rows3: "rows3",
  Save: "save",
  Scan: "scan",
  Scissors: "scissors",
  Search: "search",
  SearchX: "searchX",
  Settings: "settings",
  Shapes: "shapes",
  Share2: "share",
  Shield: "shield",
  ShieldAlert: "shieldAlert",
  ShieldCheck: "shieldCheck",
  ShieldOff: "shieldOff",
  Shuffle: "shuffle",
  SlidersHorizontal: "general",
  Smartphone: "smartphone",
  Smile: "emoji",
  Sparkles: "sparkles",
  SpellCheck: "spellCheck",
  Square: "shapeSquare",
  SquareCode: "codeBlock",
  SquareDashed: "squareDashed",
  Star: "star",
  Sticker: "sticker",
  StickyNote: "stickyNote",
  StretchHorizontal: "stretchHorizontal",
  StretchVertical: "stretchVertical",
  Strikethrough: "strike",
  Subscript: "subscript",
  Sun: "sun",
  Superscript: "superscript",
  Table: "table",
  Tablet: "tablet",
  Tag: "tag",
  TagX: "tagX",
  Target: "target",
  Terminal: "monospace",
  TextCursor: "textSelect",
  Timer: "timer",
  Trash: "trash",
  Trash2: "trash",
  Trophy: "trophy",
  Type: "fontFamily",
  Underline: "underline",
  Undo2: "undo",
  Unlink: "unlink",
  Unlink2: "unlink",
  Unlock: "unlock",
  Unplug: "unplug",
  Upload: "upload",
  Users: "users",
  Utensils: "utensils",
  Video: "video",
  VideoOff: "videoOff",
  Volume1: "volume1",
  Volume2: "volume",
  VolumeX: "volumeX",
  Wand: "wand",
  WandSparkles: "wandSparkles",
  WifiOff: "wifiOff",
  Wrench: "tools",
  X: "x",
  XCircle: "xCircle",
  Zap: "zap",
  ZoomIn: "zoomIn",
  ZoomOut: "zoomOut",
} as const satisfies Record<string, string>;

// Pack-aware standard UI icons — drop-in replacements for direct icon-pack imports (LN-ICON-01).
export const ALargeSmall = createPackIcon("fontSize", "ALargeSmall");
export const AlertCircle = createPackIcon("alertCircle", "AlertCircle");
export const AlertTriangle = createPackIcon("alertTriangle", "AlertTriangle");
export const AlignCenter = createPackIcon("alignCenter", "AlignCenter");
export const AlignCenterHorizontal = createPackIcon("alignCenterHorizontal", "AlignCenterHorizontal");
export const AlignCenterVertical = createPackIcon("alignCenterVertical", "AlignCenterVertical");
export const AlignEndHorizontal = createPackIcon("alignEndHorizontal", "AlignEndHorizontal");
export const AlignEndVertical = createPackIcon("alignEndVertical", "AlignEndVertical");
export const AlignHorizontalSpaceAround = createPackIcon("alignHorizontalSpaceAround", "AlignHorizontalSpaceAround");
export const AlignJustify = createPackIcon("alignJustify", "AlignJustify");
export const AlignLeft = createPackIcon("alignLeft", "AlignLeft");
export const AlignRight = createPackIcon("alignRight", "AlignRight");
export const AlignStartHorizontal = createPackIcon("alignStartHorizontal", "AlignStartHorizontal");
export const AlignStartVertical = createPackIcon("alignStartVertical", "AlignStartVertical");
export const AlignVerticalJustifyCenter = createPackIcon("alignVerticalJustifyCenter", "AlignVerticalJustifyCenter");
export const AlignVerticalJustifyEnd = createPackIcon("alignVerticalJustifyEnd", "AlignVerticalJustifyEnd");
export const AlignVerticalJustifyStart = createPackIcon("alignVerticalJustifyStart", "AlignVerticalJustifyStart");
export const AlignVerticalSpaceAround = createPackIcon("alignVerticalSpaceAround", "AlignVerticalSpaceAround");
export const Archive = createPackIcon("archive", "Archive");
export const ArrowDown = createPackIcon("arrowDown", "ArrowDown");
export const ArrowDownAZ = createPackIcon("arrowDownAZ", "ArrowDownAZ");
export const ArrowLeft = createPackIcon("arrowLeft", "ArrowLeft");
export const ArrowLeftRight = createPackIcon("arrowLeftRight", "ArrowLeftRight");
export const ArrowRight = createPackIcon("arrowRight", "ArrowRight");
export const ArrowRightToLine = createPackIcon("arrowRightToLine", "ArrowRightToLine");
export const ArrowUp = createPackIcon("arrowUp", "ArrowUp");
export const ArrowUpAZ = createPackIcon("arrowUpAZ", "ArrowUpAZ");
export const ArrowUpDown = createPackIcon("arrowUpDown", "ArrowUpDown");
export const ArrowUpZA = createPackIcon("arrowUpZA", "ArrowUpZA");
export const Baseline = createPackIcon("textColor", "Baseline");
export const Bell = createPackIcon("bell", "Bell");
export const Bold = createPackIcon("bold", "Bold");
export const BookOpen = createPackIcon("bookOpen", "BookOpen");
export const Bookmark = createPackIcon("bookmark", "Bookmark");
export const Bot = createPackIcon("bot", "Bot");
export const Brain = createPackIcon("brain", "Brain");
export const Briefcase = createPackIcon("briefcase", "Briefcase");
export const BriefcaseBusiness = createPackIcon("briefcaseBusiness", "BriefcaseBusiness");
export const Calculator = createPackIcon("calculator", "Calculator");
export const Calendar = createPackIcon("calendar", "Calendar");
export const CaseSensitive = createPackIcon("textTransform", "CaseSensitive");
export const Check = createPackIcon("check", "Check");
export const CheckCheck = createPackIcon("checkCheck", "CheckCheck");
export const CheckCircle2 = createPackIcon("checkCircle2", "CheckCircle2");
export const CheckSquare = createPackIcon("checkSquare", "CheckSquare");
export const ChevronDown = createPackIcon("chevronDown", "ChevronDown");
export const ChevronLeft = createPackIcon("chevronLeft", "ChevronLeft");
export const ChevronRight = createPackIcon("chevronRight", "ChevronRight");
export const ChevronUp = createPackIcon("chevronUp", "ChevronUp");
export const ChevronsDownUp = createPackIcon("toggle", "ChevronsDownUp");
export const Circle = createPackIcon("shapeCircle", "Circle");
export const CircleDotDashed = createPackIcon("circleDotDashed", "CircleDotDashed");
export const CircleEllipsis = createPackIcon("circleEllipsis", "CircleEllipsis");
export const Clapperboard = createPackIcon("clapperboard", "Clapperboard");
export const ClipboardList = createPackIcon("clipboard", "ClipboardList");
export const ClipboardPaste = createPackIcon("clipboardPaste", "ClipboardPaste");
export const ClipboardType = createPackIcon("clipboardType", "ClipboardType");
export const Clock = createPackIcon("clock", "Clock");
export const Cloud = createPackIcon("backup", "Cloud");
export const CloudOff = createPackIcon("cloudOff", "CloudOff");
export const CloudSun = createPackIcon("cloudSun", "CloudSun");
export const Code = createPackIcon("codeSimple", "Code");
export const CodeXml = createPackIcon("code", "CodeXml");
export const Columns = createPackIcon("columns", "Columns");
export const Columns2 = createPackIcon("columns", "Columns2");
export const Columns3 = createPackIcon("columns3", "Columns3");
export const Command = createPackIcon("command", "Command");
export const Compass = createPackIcon("explore", "Compass");
export const Cookie = createPackIcon("cookie", "Cookie");
export const Copy = createPackIcon("copy", "Copy");
export const CopyPlus = createPackIcon("copyPlus", "CopyPlus");
export const CornerDownLeft = createPackIcon("cornerDownLeft", "CornerDownLeft");
export const CornerDownRight = createPackIcon("cornerDownRight", "CornerDownRight");
export const Cpu = createPackIcon("cpu", "Cpu");
export const Database = createPackIcon("storage", "Database");
export const Download = createPackIcon("download", "Download");
export const Edit2 = createPackIcon("edit2", "Edit2");
export const Eraser = createPackIcon("eraser", "Eraser");
export const ExternalLink = createPackIcon("externalLink", "ExternalLink");
export const Eye = createPackIcon("eye", "Eye");
export const EyeOff = createPackIcon("eyeOff", "EyeOff");
export const Feather = createPackIcon("feather", "Feather");
export const File = createPackIcon("file", "File");
export const FileCode = createPackIcon("fileCode", "FileCode");
export const FileDown = createPackIcon("fileDown", "FileDown");
export const FileEdit = createPackIcon("fileEdit", "FileEdit");
export const FileImage = createPackIcon("fileImage", "FileImage");
export const FilePlus = createPackIcon("filePlus", "FilePlus");
export const FilePlus2 = createPackIcon("filePlus2", "FilePlus2");
export const FileText = createPackIcon("fileText", "FileText");
export const Files = createPackIcon("files", "Files");
export const Film = createPackIcon("film", "Film");
export const Filter = createPackIcon("filter", "Filter");
export const Flag = createPackIcon("flag", "Flag");
export const Folder = createPackIcon("folder", "Folder");
export const FolderArchive = createPackIcon("fileZip", "FolderArchive");
export const FolderHeart = createPackIcon("folderHeart", "FolderHeart");
export const FolderInput = createPackIcon("folderInput", "FolderInput");
export const FolderOpen = createPackIcon("folderOpen", "FolderOpen");
export const FolderPlus = createPackIcon("folderPlus", "FolderPlus");
export const FolderSearch = createPackIcon("folderSearch", "FolderSearch");
export const FolderSync = createPackIcon("folderSync", "FolderSync");
export const Frown = createPackIcon("frown", "Frown");
export const Gauge = createPackIcon("gauge", "Gauge");
export const GitFork = createPackIcon("relations", "GitFork");
export const Globe = createPackIcon("globe", "Globe");
export const GlobeOff = createPackIcon("globeOff", "GlobeOff");
export const Grid3x3 = createPackIcon("grid3x3", "Grid3x3");
export const GripHorizontal = createPackIcon("gripHorizontal", "GripHorizontal");
export const GripVertical = createPackIcon("gripVertical", "GripVertical");
export const Hand = createPackIcon("hand", "Hand");
export const HardDrive = createPackIcon("hardDrive", "HardDrive");
export const Heading = createPackIcon("heading", "Heading");
export const Heading1 = createPackIcon("h1", "Heading1");
export const Heading2 = createPackIcon("h2", "Heading2");
export const Heading3 = createPackIcon("h3", "Heading3");
export const Heading4 = createPackIcon("h4", "Heading4");
export const Heading5 = createPackIcon("h5", "Heading5");
export const Heading6 = createPackIcon("h6", "Heading6");
export const HelpCircle = createPackIcon("helpCircle", "HelpCircle");
export const Highlighter = createPackIcon("highlight", "Highlighter");
export const History = createPackIcon("history", "History");
export const Home = createPackIcon("home", "Home");
export const Hourglass = createPackIcon("hourglass", "Hourglass");
export const Image = createPackIcon("imageSimple", "Image");
export const ImageIcon = createPackIcon("imageSimple", "ImageIcon");
export const ImageOff = createPackIcon("imageOff", "ImageOff");
export const ImagePlus = createPackIcon("image", "ImagePlus");
export const Images = createPackIcon("images", "Images");
export const Info = createPackIcon("about", "Info");
export const Italic = createPackIcon("italic", "Italic");
export const Key = createPackIcon("key", "Key");
export const KeyRound = createPackIcon("keyRound", "KeyRound");
export const Keyboard = createPackIcon("shortcuts", "Keyboard");
export const Languages = createPackIcon("translator", "Languages");
export const Layers = createPackIcon("layers", "Layers");
export const LayoutGrid = createPackIcon("layoutGrid", "LayoutGrid");
export const LayoutTemplate = createPackIcon("templates", "LayoutTemplate");
export const Lightbulb = createPackIcon("lightbulb", "Lightbulb");
export const Link = createPackIcon("linkSimple", "Link");
export const Link2 = createPackIcon("link", "Link2");
export const Link2Off = createPackIcon("link2Off", "Link2Off");
export const List = createPackIcon("list", "List");
export const ListOrdered = createPackIcon("orderedList", "ListOrdered");
export const ListTodo = createPackIcon("listTodo", "ListTodo");
export const Loader2 = createPackIcon("loader", "Loader2");
export const Lock = createPackIcon("lock", "Lock");
export const LogOut = createPackIcon("logOut", "LogOut");
export const Magnet = createPackIcon("magnet", "Magnet");
export const Map = createPackIcon("map", "Map");
export const Maximize = createPackIcon("maximize", "Maximize");
export const Maximize2 = createPackIcon("maximize2", "Maximize2");
export const MessageCircle = createPackIcon("messageCircle", "MessageCircle");
export const MessageSquare = createPackIcon("messageSquare", "MessageSquare");
export const Mic = createPackIcon("audio", "Mic");
export const MicOff = createPackIcon("micOff", "MicOff");
export const Minimize = createPackIcon("minimize", "Minimize");
export const Minimize2 = createPackIcon("minimize2", "Minimize2");
export const Minus = createPackIcon("horizontalRule", "Minus");
export const Monitor = createPackIcon("monitor", "Monitor");
export const Moon = createPackIcon("moon", "Moon");
export const MoreHorizontal = createPackIcon("moreHorizontal", "MoreHorizontal");
export const MoreVertical = createPackIcon("moreVertical", "MoreVertical");
export const MousePointer2 = createPackIcon("select", "MousePointer2");
export const Music = createPackIcon("music", "Music");
export const OctagonX = createPackIcon("octagonX", "OctagonX");
export const Palette = createPackIcon("appearance", "Palette");
export const PanelLeft = createPackIcon("panelLeft", "PanelLeft");
export const PanelLeftClose = createPackIcon("panelLeftClose", "PanelLeftClose");
export const PanelRight = createPackIcon("panelRight", "PanelRight");
export const PanelRightClose = createPackIcon("panelRightClose", "PanelRightClose");
export const PanelRightOpen = createPackIcon("panelRightOpen", "PanelRightOpen");
export const Paperclip = createPackIcon("paperclip", "Paperclip");
export const Pause = createPackIcon("pause", "Pause");
export const PawPrint = createPackIcon("pawPrint", "PawPrint");
export const Pen = createPackIcon("pen", "Pen");
export const PenLine = createPackIcon("edit", "PenLine");
export const PenTool = createPackIcon("penTool", "PenTool");
export const Pencil = createPackIcon("pencil", "Pencil");
export const PencilLine = createPackIcon("edit", "PencilLine");
export const PictureInPicture2 = createPackIcon("pip", "PictureInPicture2");
export const PieChart = createPackIcon("pieChart", "PieChart");
export const Pin = createPackIcon("pin", "Pin");
export const PinOff = createPackIcon("pinOff", "PinOff");
export const Pipette = createPackIcon("pipette", "Pipette");
export const Plane = createPackIcon("plane", "Plane");
export const Play = createPackIcon("play", "Play");
export const Plug = createPackIcon("plug", "Plug");
export const Plus = createPackIcon("plus", "Plus");
export const PlusCircle = createPackIcon("plusCircle", "PlusCircle");
export const Printer = createPackIcon("printer", "Printer");
export const QrCode = createPackIcon("qrCode", "QrCode");
export const Quote = createPackIcon("blockquote", "Quote");
export const Redo2 = createPackIcon("redo", "Redo2");
export const RefreshCw = createPackIcon("refresh", "RefreshCw");
export const Repeat = createPackIcon("repeat", "Repeat");
export const Replace = createPackIcon("replace", "Replace");
export const ReplaceAll = createPackIcon("replaceAll", "ReplaceAll");
export const RotateCcw = createPackIcon("rotateCcw", "RotateCcw");
export const RotateCw = createPackIcon("rotateCw", "RotateCw");
export const Rows3 = createPackIcon("rows3", "Rows3");
export const Save = createPackIcon("save", "Save");
export const Scan = createPackIcon("scan", "Scan");
export const Scissors = createPackIcon("scissors", "Scissors");
export const Search = createPackIcon("search", "Search");
export const SearchX = createPackIcon("searchX", "SearchX");
export const Settings = createPackIcon("settings", "Settings");
export const Shapes = createPackIcon("shapes", "Shapes");
export const Share2 = createPackIcon("share", "Share2");
export const Shield = createPackIcon("shield", "Shield");
export const ShieldAlert = createPackIcon("shieldAlert", "ShieldAlert");
export const ShieldCheck = createPackIcon("shieldCheck", "ShieldCheck");
export const ShieldOff = createPackIcon("shieldOff", "ShieldOff");
export const Shuffle = createPackIcon("shuffle", "Shuffle");
export const SlidersHorizontal = createPackIcon("general", "SlidersHorizontal");
export const Smartphone = createPackIcon("smartphone", "Smartphone");
export const Smile = createPackIcon("emoji", "Smile");
export const Sparkles = createPackIcon("sparkles", "Sparkles");
export const SpellCheck = createPackIcon("spellCheck", "SpellCheck");
export const Square = createPackIcon("shapeSquare", "Square");
export const SquareCode = createPackIcon("codeBlock", "SquareCode");
export const SquareDashed = createPackIcon("squareDashed", "SquareDashed");
export const Star = createPackIcon("star", "Star");
export const Sticker = createPackIcon("sticker", "Sticker");
export const StickyNote = createPackIcon("stickyNote", "StickyNote");
export const StretchHorizontal = createPackIcon("stretchHorizontal", "StretchHorizontal");
export const StretchVertical = createPackIcon("stretchVertical", "StretchVertical");
export const Strikethrough = createPackIcon("strike", "Strikethrough");
export const Subscript = createPackIcon("subscript", "Subscript");
export const Sun = createPackIcon("sun", "Sun");
export const Superscript = createPackIcon("superscript", "Superscript");
export const Table = createPackIcon("table", "Table");
export const Tablet = createPackIcon("tablet", "Tablet");
export const Tag = createPackIcon("tag", "Tag");
export const TagX = createPackIcon("tagX", "TagX");
export const Target = createPackIcon("target", "Target");
export const Terminal = createPackIcon("monospace", "Terminal");
export const TextCursor = createPackIcon("textSelect", "TextCursor");
export const Timer = createPackIcon("timer", "Timer");
export const Trash = createPackIcon("trash", "Trash");
export const Trash2 = createPackIcon("trash", "Trash2");
export const Trophy = createPackIcon("trophy", "Trophy");
export const Type = createPackIcon("fontFamily", "Type");
export const Underline = createPackIcon("underline", "Underline");
export const Undo2 = createPackIcon("undo", "Undo2");
export const Unlink = createPackIcon("unlink", "Unlink");
export const Unlink2 = createPackIcon("unlink", "Unlink2");
export const Unlock = createPackIcon("unlock", "Unlock");
export const Unplug = createPackIcon("unplug", "Unplug");
export const Upload = createPackIcon("upload", "Upload");
export const Users = createPackIcon("users", "Users");
export const Utensils = createPackIcon("utensils", "Utensils");
export const Video = createPackIcon("video", "Video");
export const VideoOff = createPackIcon("videoOff", "VideoOff");
export const Volume1 = createPackIcon("volume1", "Volume1");
export const Volume2 = createPackIcon("volume", "Volume2");
export const VolumeX = createPackIcon("volumeX", "VolumeX");
export const Wand = createPackIcon("wand", "Wand");
export const WandSparkles = createPackIcon("wandSparkles", "WandSparkles");
export const WifiOff = createPackIcon("wifiOff", "WifiOff");
export const Wrench = createPackIcon("tools", "Wrench");
export const X = createPackIcon("x", "X");
export const XCircle = createPackIcon("xCircle", "XCircle");
export const Zap = createPackIcon("zap", "Zap");
export const ZoomIn = createPackIcon("zoomIn", "ZoomIn");
export const ZoomOut = createPackIcon("zoomOut", "ZoomOut");

export default AppIcon;
