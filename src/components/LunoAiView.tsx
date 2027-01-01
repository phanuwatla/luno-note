import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { safeSetLocalStorageItem } from "@/lib/storageUtils";
import { motion, AnimatePresence } from "framer-motion";
import { AppTabs } from "@/components/shared/AppTabs";
import {
  Paperclip,
  ArrowUp,
  FileText,
  Lightbulb,
  ListOrdered,
  Languages,
  Lock,
  Copy,
  Check,
  Plus,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  X,
  Folder,
  FolderOpen,
  Search,
  Upload,
  History,
  Clock,
  Trash2,
  Pin,
  PinOff,
  MoreHorizontal,
  MessageSquare,
  FilePlus,
  Loader2,
  ArrowRight,
  RotateCcw,
  Mic,
  MicOff,
  Zap,
  Palette,
  Brain,
  Minimize2,
  Maximize2,
  BookOpen,
  Briefcase,
  CheckCheck,
  Square,
  Image as ImageIcon,
  ImageOff,
  Video,
  VideoOff,
  Download,
  Settings,
  Bot,
  Link2,
  LayoutGrid,
  SlidersHorizontal,
  Columns2,
  Globe,
  PenLine,
  Cpu,
  RefreshCw,
} from "@/components/shared/AppIcon";
import { lunoAgentRunner } from "@/lib/lunoAgentRunner";
import { resolveLunoAiPromptIntent } from "@/lib/lunoAiIntentRouter";
import { agentCursorController } from "@/hooks/useAgentCursor";
import { LunoAIIcon } from "@/components/icons/LunoAIIcon";
import { LunoAiLogoIcon } from "@/components/icons/LunoAiLogoIcon";
import { GinoHorizontalLogoIcon } from "@/components/icons/GinoHorizontalLogoIcon";
import {
  applyThemeToLunoAiClickAnimationSvg,
  createLunoAiClickAnimationUrl,
  loadLunoAiClickAnimationSvg,
  pickRandomLunoAiClickAnimation,
  type LunoAiClickAnimationId,
} from "@/lib/lunoAiClickAnimations";
import {
  GINO_SNEAK_PEEK_DURATION_MS,
  hasPlayedGinoSneakPeekInSession,
  isGinoSneakPeekButtonRevealed,
  loadGinoSneakPeekUrl,
  markGinoSneakPeekAutoPlayed,
  markGinoSneakPeekButtonRevealed,
  nextGinoSneakPeekPlayId,
} from "@/lib/ginoSneakPeek";
import { SparklesIcon as Sparkles } from "@/components/icons/SparklesIcon";
import { WandSparklesIcon as Wand2 } from "@/components/icons/WandSparklesIcon";
import { PencilIcon as Pencil } from "@/components/icons/PencilIcon";
import { renderLunoAiMarkdown } from "@/lib/lunoAiMarkdown";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import {
  copyToClipboard,
  extractClipboardImagesFromPasteEvent,
  inferImageMimeType,
  isImageFileLike,
  type ClipboardImagePayload,
} from "@/lib/clipboardUtils";
import {
  TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT,
  type TextContextPasteImageEventDetail,
} from "@/lib/textContextMenuUtils";
import { useMarkdownCodeCopyTooltip, MarkdownFloatingTooltip } from "@/components/shared/useMarkdownCodeCopyTooltip";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  WorkspaceFolderTree,
  WorkspaceNoteIcon,
  WorkspaceFolderIcon,
  WorkspacePickerSearchBox,
} from "@/components/shared/WorkspaceFolderTree";
import { MediaLightbox } from "@/components/shared/MediaLightbox";
import { LunoAiActionCard } from "@/components/shared/LunoAiActionCard";
import type { LunoAiAttachmentPreviewPayload } from "@/lib/systemTabs";
import VideoPlayer from "@/components/editor/VideoPlayer";
import { copyImageToClipboard, downloadMediaFile } from "@/components/editor/mediaContextMenuUtils";
import { saveImageToIndexedDb, getImageFromIndexedDb, deleteImageFromIndexedDb } from "@/lib/imageStore";
import {
  saveAiImageToWorkspaceAttachment,
  saveAiVideoToWorkspaceAttachment,
  dataUrlToBlob,
  blobToDataUrl,
} from "@/lib/aiImageAttachment";
import { useTranslation } from "@/hooks/useTranslation";
import { translate } from "@/translation/translate";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useLunoAiBridge } from "@/hooks/useLunoAiBridge";
import { formatRelativeDateTime } from "@/lib/dateTimeFormatter";
import {
  transcribeAudioWithGemini,
  cleanVoiceTranscription,
  formatModelName,
  GeminiFreeTierImageError,
  mapAiStatusEventToTranslation,
  type AiChatRuntimeContext,
  type AiGenerationStatusEvent,
  type AttachedBinaryDocumentInput,
  type CitedNoteRef,
  type ImageAspectRatio,
  type ReferenceImageInput,
} from "@/lib/geminiApi";
import {
  buildSmartAttachedFilesContext,
  extractFileBufferForAi,
  extractFileForAi,
  extractTextContentForAi,
  shouldCarryForwardSessionAttachments,
  type ExtractedFileResult,
} from "@/lib/aiFileExtractor";
import { isNoteStrictlyLockedForAi } from "@/lib/lunoAiContext";
import { getStoredFileHandle } from "@/lib/fileHandles";
import type { ValidatedAiAction } from "@/lib/lunoAiActions";
import {
  detectMemorySuggestion,
  generateSmartFollowUpSuggestions,
  type SmartFollowUpChip,
} from "@/lib/lunoAiWorkspaceIntel";
import {
  ensureUniqueChatTitle,
  executeAiChatHistory,
  executeAiImageGeneration,
  executeAiVideoGeneration,
  formatFallbackChatTitle,
  generateAiChatTitle,
  isAiProviderConfigured,
  truncateAtWordBoundary,
  VideoPaidKeyRequiredError,
  type GeneratedVideoItem,
  type ImageGenerationHistoryItem,
  type VideoAspectRatio,
  type VideoDurationSeconds,
} from "@/lib/aiProvider";
import { isAbortError, warmUpOllamaModel } from "@/lib/ollamaApi";
import { getScrollBehavior } from "@/lib/motion";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AiModelIcon } from "@/components/shared/AiModelIcon";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import type { Note } from "@/hooks/useNotes";
import { renderCustomIcon, getToolbarIcon } from "@/lib/iconPacks";
import { getNoteDefaultIconKey, getDefaultFileIconKey, formatDisplayFileName, getNoteDisplayName } from "@/lib/fileIconUtils";
import { isAiEligibleWorkspaceNote } from "@/lib/workspaceVisibility";

function extractDefaultFileName(content: string): string {
  const firstHeading = content.match(/^#+\s+(.+)$/m);
  if (firstHeading && firstHeading[1]) {
    const clean = firstHeading[1].trim().replace(/[^a-zA-Z0-9_\-\u0E00-\u0E7F ]/g, "").slice(0, 30);
    if (clean) return `${clean.replace(/\s+/g, "_")}.md`;
  }
  const firstLine = content.split("\n").map((l) => l.trim()).find((l) => l.length > 0);
  if (firstLine) {
    const clean = firstLine.replace(/[^a-zA-Z0-9_\-\u0E00-\u0E7F ]/g, "").slice(0, 30);
    if (clean) return `${clean.replace(/\s+/g, "_")}.md`;
  }
  return `Luno_Note_${Date.now().toString().slice(-4)}.md`;
}

export interface GeneratedMessageImage {
  id: string;
  mimeType: string;
  alt?: string;
  promptUsed?: string;
  aspectRatio?: ImageAspectRatio;
  dataUrl?: string;
}

function buildImageHistoryItems(msgs: MessageItem[]): ImageGenerationHistoryItem[] {
  return (msgs || []).map((m) => {
    const firstImg = m.generatedImages?.[0];
    const firstVid = m.generatedVideos?.[0];
    return {
      role: m.role,
      content: m.content || "",
      isImageGeneration: Boolean(m.isImageGeneration || m.isVideoGeneration),
      imageTitle: firstImg?.alt || firstVid?.title,
      imagePromptUsed: firstImg?.promptUsed || firstVid?.promptUsed,
    };
  });
}

function renderActiveGenerationStatusIcon(statusKey: string) {
  const cls = "h-3 w-3 shrink-0 text-primary animate-pulse";
  switch (statusKey) {
    case "lunoAi.statusUnderstandingPrompt":
    case "lunoAi.statusToolAiMemory":
      return <Brain className={cls} aria-hidden="true" />;
    case "lunoAi.statusAnalyzingRequest":
      return <LunoAIIcon className={cls} aria-hidden="true" />;
    case "lunoAi.statusReadingAttachments":
      return <Paperclip className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolSearchNotes":
      return <Search className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolReadNotes":
      return <BookOpen className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolExtractTasks":
      return <CheckCheck className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolSuggestLinks":
    case "lunoAi.statusToolWikilinks":
      return <Link2 className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolVersionDiff":
      return <History className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolProposeEdit":
      return <Pencil className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolCanvasBoard":
      return <LayoutGrid className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolDailyNote":
    case "lunoAi.statusToolTemplateNote":
      return <FilePlus className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolManageNote":
      return <FileText className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolExportNote":
    case "lunoAi.statusSavingImage":
      return <Download className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolUpdateSettings":
    case "lunoAi.statusToolAppOptions":
      return <Settings className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolFocusPreset":
      return <Palette className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolToolbarPreset":
      return <SlidersHorizontal className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolFocusTimer":
      return <Clock className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolSplitView":
      return <Columns2 className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolOpenView":
    case "lunoAi.statusToolOpenWeb":
      return <Globe className={cls} aria-hidden="true" />;
    case "lunoAi.statusToolFloatingTool":
      return <Zap className={cls} aria-hidden="true" />;
    case "lunoAi.statusApplyingActions":
      return <Wand2 className={cls} aria-hidden="true" />;
    case "lunoAi.statusWritingReply":
      return <PenLine className={cls} aria-hidden="true" />;
    case "lunoAi.statusConnectingOllama":
    case "lunoAi.statusStillProcessingLocal":
    case "lunoAi.statusFallbackOllama":
      return <Cpu className={cls} aria-hidden="true" />;
    case "lunoAi.statusSwitchingModel":
    case "lunoAi.statusRetryingAction":
      return <RefreshCw className={cls} aria-hidden="true" />;
    case "lunoAi.statusGeneratingImageDetail":
    case "lunoAi.statusPreparingImagePrompt":
    case "lunoAi.statusEditingImage":
    case "lunoAi.statusFallbackPollinations":
      return <ImageIcon className={cls} aria-hidden="true" />;
    case "lunoAi.statusPreparingVideoPrompt":
    case "lunoAi.statusGeneratingVideo":
    case "lunoAi.statusFallbackPollinationsVideo":
    case "lunoAi.statusSavingVideo":
      return <Video className={cls} aria-hidden="true" />;
    default:
      return <LunoAIIcon className={cls} aria-hidden="true" />;
  }
}

function CitedSourcesRow({
  citedNotes,
  showFileExtensions,
  onOpenNote,
}: {
  citedNotes: CitedNoteRef[];
  showFileExtensions: boolean;
  onOpenNote: (noteId: string) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(citedNotes.length);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);

  const recomputeVisibleCount = useCallback(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;

    const availableWidth = container.clientWidth;
    if (availableWidth <= 0) {
      setVisibleCount(Math.min(citedNotes.length, 3));
      return;
    }

    const gap = 6; // gap-1.5 = 6px
    const labelEl = measure.querySelector<HTMLElement>("[data-measure-label]");
    const moreEl = measure.querySelector<HTMLElement>("[data-measure-more]");
    const chipEls = Array.from(measure.querySelectorAll<HTMLElement>("[data-measure-chip]"));

    const labelWidth = (labelEl?.offsetWidth ?? 0) + 2; // includes mr-0.5
    const moreWidth = (moreEl?.offsetWidth ?? 36) + 4;

    // First check if all chips fit on a single line without a +N button
    let totalAll = labelWidth;
    for (let i = 0; i < chipEls.length; i++) {
      totalAll += gap + chipEls[i].offsetWidth;
    }
    if (totalAll <= availableWidth) {
      setVisibleCount(citedNotes.length);
      return;
    }

    // Reserve space for the +N pill and fit as many chips as possible (at least 1)
    let used = labelWidth;
    let count = 0;
    for (let i = 0; i < chipEls.length; i++) {
      const nextWidth = used + gap + chipEls[i].offsetWidth;
      if (nextWidth + gap + moreWidth <= availableWidth) {
        used = nextWidth;
        count += 1;
      } else {
        break;
      }
    }
    setVisibleCount(Math.max(1, count));
  }, [citedNotes.length]);

  useLayoutEffect(() => {
    recomputeVisibleCount();
  }, [recomputeVisibleCount, citedNotes, showFileExtensions]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      recomputeVisibleCount();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [recomputeVisibleCount]);

  const hiddenCount = Math.max(0, citedNotes.length - visibleCount);
  const displayedNotes = expanded ? citedNotes : citedNotes.slice(0, visibleCount);

  return (
    <div ref={containerRef} data-luno-ai-citations="true" className="relative pt-1">
      {/* Hidden single-line measurement layer for accurate responsive overflow detection */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute inset-x-0 top-0 flex flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap"
      >
        <span data-measure-label className="text-[11px] font-medium mr-0.5 shrink-0">
          {t("lunoAi.citedSourcesLabel")}:
        </span>
        {citedNotes.map((cited) => (
          <span
            key={cited.id}
            data-measure-chip
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-medium max-w-[200px] shrink-0"
          >
            <FileText className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {formatDisplayFileName(cited.fileName || cited.title, showFileExtensions)}
            </span>
          </span>
        ))}
        <span
          data-measure-more
          className="inline-flex items-center px-2.5 py-1 rounded-xl border text-[11px] font-medium shrink-0"
        >
          +{citedNotes.length}
        </span>
      </div>

      {/* Visible citation chips */}
      <div
        className={`flex items-center gap-1.5 ${
          expanded ? "flex-wrap" : "flex-nowrap overflow-hidden"
        }`}
      >
        <span className="text-[11px] font-medium text-muted-foreground mr-0.5 shrink-0">
          {t("lunoAi.citedSourcesLabel")}:
        </span>
        {displayedNotes.map((cited) => {
          const displayName = formatDisplayFileName(
            cited.fileName || cited.title,
            showFileExtensions
          );
          return (
            <Tooltip key={cited.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onOpenNote(cited.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/80 hover:border-primary/40 text-[11px] font-medium text-foreground transition-all cursor-pointer max-w-[200px] min-w-0 ${
                    expanded ? "shrink-0" : "shrink"
                  }`}
                >
                  <FileText className="h-3 w-3 text-primary shrink-0" />
                  <span className="truncate">{displayName}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {t("lunoAi.openCitedNoteTooltip", {
                  name: cited.folderPath ? `${cited.folderPath}/${cited.fileName}` : cited.fileName,
                })}
              </TooltipContent>
            </Tooltip>
          );
        })}

        {!expanded && hiddenCount > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-luno-ai-citations-more="true"
                aria-label={t("lunoAi.showMoreCitedSources", { count: hiddenCount })}
                onClick={() => setExpanded(true)}
                className="inline-flex items-center justify-center px-2.5 py-1 rounded-xl border border-border/70 bg-muted/50 hover:bg-muted hover:border-primary/40 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-all cursor-pointer shrink-0"
              >
                +{hiddenCount}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {t("lunoAi.showMoreCitedSources", { count: hiddenCount })}
            </TooltipContent>
          </Tooltip>
        )}

        {expanded && hiddenCount > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-luno-ai-citations-collapse="true"
                aria-label={t("lunoAi.collapseCitedSources")}
                onClick={() => setExpanded(false)}
                className="inline-flex items-center justify-center h-6 w-6 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground transition-all cursor-pointer shrink-0"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("lunoAi.collapseCitedSources")}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export interface LunoAiInsertImagePayload {
  images: Array<{ src: string; alt?: string; relativeSrc?: string }>;
  captionText?: string;
  htmlContent?: string;
}

export interface MessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  modelUsed?: string;
  isFallback?: boolean;
  attachedFileNames?: string[];
  attachedImagePreviews?: Array<{ name: string; dataUrl: string }>;
  attachedAttachments?: LunoAiAttachmentPreviewPayload[];
  generatedImages?: GeneratedMessageImage[];
  isImageGeneration?: boolean;
  imageAspectRatio?: ImageAspectRatio;
  generatedVideos?: GeneratedVideoItem[];
  isVideoGeneration?: boolean;
  videoAspectRatio?: VideoAspectRatio;
  videoDurationSeconds?: VideoDurationSeconds;
  actions?: ValidatedAiAction[];
  citedNotes?: CitedNoteRef[];
  memorySuggestion?: string;
  memorySuggestionState?: "pending" | "saved" | "dismissed";
  followUpChips?: SmartFollowUpChip[];
}

export interface ChatSession {
  id: string;
  title: string;
  isAiTitleGenerated?: boolean;
  isPinned?: boolean;
  pinnedAt?: number;
  createdAt: number;
  updatedAt?: number;
  messages: MessageItem[];
}

export function getSessionLastModified(session: ChatSession): number {
  if (!session) return 0;
  if (session.updatedAt) return session.updatedAt;
  if (session.messages && session.messages.length > 0) {
    let latest = 0;
    for (const m of session.messages) {
      if (m?.timestamp && m.timestamp > latest) {
        latest = m.timestamp;
      }
    }
    if (latest > 0) return latest;
  }
  return session.createdAt || (Number.isFinite(Number(session.id)) ? Number(session.id) : 0);
}

export function compareChatSessions(a: ChatSession, b: ChatSession): number {
  const aPinned = Boolean(a?.isPinned);
  const bPinned = Boolean(b?.isPinned);
  if (aPinned !== bPinned) {
    return aPinned ? -1 : 1;
  }
  if (aPinned && bPinned) {
    const aPinnedAt = a.pinnedAt ?? 0;
    const bPinnedAt = b.pinnedAt ?? 0;
    if (bPinnedAt !== aPinnedAt) {
      return bPinnedAt - aPinnedAt;
    }
  }
  return getSessionLastModified(b) - getSessionLastModified(a);
}

interface LunoAiViewProps {
  notes?: Note[];
  activeNote?: Note | null;
  openedFolderName?: string | null;
  onInsertToActiveNote?: (text: string, imagePayload?: LunoAiInsertImagePayload) => void;
  onInsertToSelectedNote?: (noteId: string, text: string, imagePayload?: LunoAiInsertImagePayload) => void;
  onCreateNewNote?: (fileName: string, content: string, folderPath?: string) => void;
  onOpenSettings?: (category?: string) => void;
  onOpenWebTab?: (url: string) => void;
  onPreviewAttachmentInSplit?: (payload: LunoAiAttachmentPreviewPayload) => void;
  isSidebar?: boolean;
  /** Whether this Luno AI view container is currently visible on screen (active tab or open sidebar section). */
  isVisible?: boolean;
  /** Brings this Luno AI view back into view when the user clicks the reply-ready notification action. */
  onFocusAiView?: () => void;
}

const ASPECT_RATIO_OPTIONS: Array<{ value: ImageAspectRatio; labelKey: string }> = [
  { value: "1:1", labelKey: "lunoAi.aspectRatioSquare" },
  { value: "16:9", labelKey: "lunoAi.aspectRatioLandscape" },
  { value: "9:16", labelKey: "lunoAi.aspectRatioPortrait" },
  { value: "4:3", labelKey: "lunoAi.aspectRatioStandard" },
  { value: "3:4", labelKey: "lunoAi.aspectRatioVertical" },
];

function serializeSessionsForStorage(sessionsToSave: ChatSession[]): ChatSession[] {
  const canUseIdb = typeof indexedDB !== "undefined";
  return sessionsToSave.map((session) => ({
    ...session,
    messages: (session.messages || []).map((msg) => {
      const nextMsg: MessageItem = { ...msg };
      if (nextMsg.attachedImagePreviews) {
        delete nextMsg.attachedImagePreviews;
      }
      if (nextMsg.attachedAttachments) {
        const persistedNoteRefs = nextMsg.attachedAttachments
          .filter((item) => Boolean(item.noteId))
          .map((item) => ({ name: item.name, noteId: item.noteId }));
        if (persistedNoteRefs.length > 0) {
          nextMsg.attachedAttachments = persistedNoteRefs;
        } else {
          delete nextMsg.attachedAttachments;
        }
      }
      if (nextMsg.followUpChips) {
        delete nextMsg.followUpChips;
      }
      if (msg.generatedImages && msg.generatedImages.length > 0) {
        nextMsg.generatedImages = msg.generatedImages.map((img) => ({
          id: img.id,
          mimeType: img.mimeType,
          alt: img.alt,
          ...(img.promptUsed ? { promptUsed: img.promptUsed } : {}),
          aspectRatio: img.aspectRatio,
          ...(canUseIdb ? {} : { dataUrl: img.dataUrl }),
        }));
      }
      if (msg.generatedVideos && msg.generatedVideos.length > 0) {
        nextMsg.generatedVideos = msg.generatedVideos.map((vid) => ({
          id: vid.id,
          mimeType: vid.mimeType,
          title: vid.title,
          ...(vid.promptUsed ? { promptUsed: vid.promptUsed } : {}),
          aspectRatio: vid.aspectRatio,
          durationSeconds: vid.durationSeconds,
          ...(canUseIdb ? {} : { dataUrl: vid.dataUrl }),
        }));
      }
      if (msg.actions && msg.actions.length > 0) {
        nextMsg.actions = msg.actions.map((act) => ({
          id: act.id,
          kind: act.kind,
          tier: act.tier,
          status: act.status === "pending_confirmation" ? "cancelled" : act.status,
          payload: {},
          summaryKey: act.summaryKey,
          summaryVars: act.summaryVars,
          ...(act.reasonKey ? { reasonKey: act.reasonKey } : {}),
        }));
      }
      return nextMsg;
    }),
  }));
}

const CHAT_SESSIONS_STORAGE_KEY = "luno-ai-chat-sessions-v2";
const LAST_ACTIVE_SESSION_STORAGE_KEY = "luno-ai-last-active-session-id";
const HISTORY_PANEL_OPEN_STORAGE_KEY = "luno-ai-history-panel-open";
const MAX_ATTACHED_IMAGES = 4;

const GENERIC_PASTED_IMAGE_NAMES = new Set([
  "image",
  "image.png",
  "image.jpg",
  "image.jpeg",
  "image.webp",
  "image.gif",
  "image.bmp",
  "blob",
]);

const DIRECTLY_SUPPORTED_VISION_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const VALID_IMAGE_DATA_URL_RE = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+$/i;

function getExtensionForImageMime(mimeType: string): string {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("gif")) return "gif";
  return "png";
}

function normalizeImageDataUrl(
  rawDataUrl: string,
  fallbackMime: string
): { dataUrl: string; mimeType: string } | null {
  if (!rawDataUrl || typeof rawDataUrl !== "string") return null;
  let trimmed = rawDataUrl.trim();
  const base64MarkerIdx = trimmed.indexOf(";base64,");
  if (!trimmed.startsWith("data:") || base64MarkerIdx === -1) return null;

  const currentMime = trimmed.slice(5, base64MarkerIdx).trim().toLowerCase();
  let resolvedMime = currentMime;
  if (!currentMime.startsWith("image/")) {
    const safeFallback = fallbackMime.toLowerCase().startsWith("image/") ? fallbackMime.toLowerCase() : "image/png";
    trimmed = `data:${safeFallback}${trimmed.slice(base64MarkerIdx)}`;
    resolvedMime = safeFallback;
  }

  if (!VALID_IMAGE_DATA_URL_RE.test(trimmed)) return null;
  return { dataUrl: trimmed, mimeType: resolvedMime };
}

function convertUnsupportedImageToPngIfNeeded(
  dataUrl: string,
  mimeType: string
): Promise<{ dataUrl: string; mimeType: string; convertedToPng: boolean }> {
  const lowerMime = (mimeType || "image/png").toLowerCase();
  if (DIRECTLY_SUPPORTED_VISION_MIMES.has(lowerMime) || typeof document === "undefined") {
    return Promise.resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
  }

  let hasCanvasSupport = false;
  try {
    const testCanvas = document.createElement("canvas");
    hasCanvasSupport = Boolean(testCanvas && testCanvas.getContext && testCanvas.getContext("2d"));
  } catch {
    hasCanvasSupport = false;
  }

  if (!hasCanvasSupport || typeof Image === "undefined") {
    return Promise.resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
  }

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finishFallback = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
    };

    const timer = setTimeout(finishFallback, 500);
    img.onerror = finishFallback;
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const pngDataUrl = canvas.toDataURL("image/png");
        if (VALID_IMAGE_DATA_URL_RE.test(pngDataUrl)) {
          resolve({ dataUrl: pngDataUrl, mimeType: "image/png", convertedToPng: true });
          return;
        }
      } catch {
        // Fall through to original dataUrl
      }
      resolve({ dataUrl, mimeType: lowerMime, convertedToPng: false });
    };
    img.src = dataUrl;
  });
}

function buildUniqueAttachedImageName(
  existingNames: string[],
  rawName: string | undefined,
  mimeType: string,
  formatUnnamed: (index: number) => string,
  options?: { preferUnnamedForGeneric?: boolean; convertedToPng?: boolean }
): string {
  const existingLower = new Set(existingNames.map((n) => n.toLowerCase()));
  const cleanRaw = (rawName || "").split(/[\\/]/).pop()?.trim() || "";
  const defaultExt = options?.convertedToPng ? "png" : getExtensionForImageMime(mimeType);
  const isGeneric =
    !cleanRaw ||
    (Boolean(options?.preferUnnamedForGeneric) &&
      GENERIC_PASTED_IMAGE_NAMES.has(cleanRaw.toLowerCase()));

  if (isGeneric) {
    let idx = 1;
    while (idx < 1000) {
      const candidate = `${formatUnnamed(idx)}.${defaultExt}`;
      if (!existingLower.has(candidate.toLowerCase())) {
        return candidate;
      }
      idx += 1;
    }
    return `${formatUnnamed(Date.now())}.${defaultExt}`;
  }

  const lastDot = cleanRaw.lastIndexOf(".");
  const hasExt = lastDot > 0 && lastDot < cleanRaw.length - 1;
  const stem = hasExt ? cleanRaw.slice(0, lastDot) : cleanRaw;
  const ext = options?.convertedToPng
    ? "png"
    : hasExt
      ? cleanRaw.slice(lastDot + 1)
      : defaultExt;

  const baseCandidate = `${stem}.${ext}`;
  if (!existingLower.has(baseCandidate.toLowerCase())) {
    return baseCandidate;
  }

  let counter = 2;
  while (counter < 1000) {
    const candidate = `${stem}-${counter}.${ext}`;
    if (!existingLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${stem}-${Date.now()}.${ext}`;
}

export { WorkspaceFolderTree, WorkspaceNoteIcon, WorkspaceFolderIcon };

export function AttachedFileChipIcon({
  fileName,
  dataUrl,
  notes,
  className = "h-3.5 w-3.5 text-primary shrink-0",
}: {
  fileName: string;
  dataUrl?: string;
  notes: Note[];
  className?: string;
}) {
  const { settings } = useAppSettings();
  if (settings?.showFileIcons === false) {
    return null;
  }
  if (dataUrl) {
    return <img src={dataUrl} alt={fileName} className="h-4 w-4 rounded object-cover shrink-0" />;
  }
  const matchedNote = notes.find((n) => (n.fileName || n.title) === fileName);
  if (matchedNote) {
    return <WorkspaceNoteIcon note={matchedNote} className={className} />;
  }
  const defaultKey = getDefaultFileIconKey(fileName);
  const IconComp = getToolbarIcon(defaultKey, settings?.iconPack);
  return <IconComp className={className} />;
}

const renderModelIcon = (
  mKey: "smart" | "fast" | "creative",
  className = "h-4 w-4 text-primary shrink-0"
) => {
  if (mKey === "smart") {
    return <Brain className={className} />;
  }
  if (mKey === "fast") {
    return <Zap className={className} />;
  }
  return <Palette className={className} />;
};

interface AiToolItem {
  id: string;
  icon: React.ReactNode;
  labelEn: string;
  labelTh: string;
  prefixEn: string;
  prefixTh: string;
}

const AI_TOOLS: AiToolItem[] = [
  {
    id: "improve",
    icon: <Wand2 className="h-4 w-4 shrink-0" />,
    labelEn: "Improve Writing",
    labelTh: "ปรับแต่งงานเขียน",
    prefixEn: "Improve writing: ",
    prefixTh: "ปรับแต่งข้อความ: ",
  },
  {
    id: "fix_grammar",
    icon: <CheckCheck className="h-4 w-4 shrink-0" />,
    labelEn: "Fix Grammar",
    labelTh: "แก้ไขไวยากรณ์และคำผิด",
    prefixEn: "Fix spelling and grammar: ",
    prefixTh: "แก้ไขไวยากรณ์และคำผิด: ",
  },
  {
    id: "make_shorter",
    icon: <Minimize2 className="h-4 w-4 shrink-0" />,
    labelEn: "Make Shorter",
    labelTh: "สรุปให้กระชับขึ้น",
    prefixEn: "Make shorter and concise: ",
    prefixTh: "กระชับข้อความให้สั้นลง: ",
  },
  {
    id: "make_longer",
    icon: <Maximize2 className="h-4 w-4 shrink-0" />,
    labelEn: "Make Longer",
    labelTh: "ขยายความเนื้อหา",
    prefixEn: "Make longer and elaborate: ",
    prefixTh: "ขยายความเนื้อหาให้ยาวขึ้น: ",
  },
  {
    id: "simplify",
    icon: <BookOpen className="h-4 w-4 shrink-0" />,
    labelEn: "Simplify",
    labelTh: "ปรับให้อ่านง่ายขึ้น",
    prefixEn: "Simplify and make easy to read: ",
    prefixTh: "ปรับข้อความให้อ่านง่ายขึ้น: ",
  },
  {
    id: "formalize",
    icon: <Briefcase className="h-4 w-4 shrink-0" />,
    labelEn: "Formalize",
    labelTh: "ปรับโทนให้เป็นทางการ",
    prefixEn: "Make tone formal and professional: ",
    prefixTh: "ปรับโทนเสียงให้เป็นทางการ: ",
  },
  {
    id: "make_casual",
    icon: <MessageSquare className="h-4 w-4 shrink-0" />,
    labelEn: "Make Casual",
    labelTh: "ปรับโทนให้เป็นกันเอง",
    prefixEn: "Make tone casual and friendly: ",
    prefixTh: "ปรับโทนเสียงให้เป็นกันเอง: ",
  },
  {
    id: "translate",
    icon: <Languages className="h-4 w-4 shrink-0" />,
    labelEn: "Translate",
    labelTh: "แปลภาษา",
    prefixEn: "Translate to English: ",
    prefixTh: "แปลเป็นภาษาไทย: ",
  },
  {
    id: "continue_writing",
    icon: <ArrowRight className="h-4 w-4 shrink-0" />,
    labelEn: "Continue Writing",
    labelTh: "เขียนเนื้อหาต่อ",
    prefixEn: "Continue writing: ",
    prefixTh: "เขียนเนื้อหาต่อจากเดิม: ",
  },
  {
    id: "rewrite",
    icon: <Pencil className="h-4 w-4 shrink-0" />,
    labelEn: "Rewrite",
    labelTh: "เรียบเรียงสำนวนใหม่",
    prefixEn: "Rewrite with fresh phrasing: ",
    prefixTh: "เรียบเรียงข้อความใหม่: ",
  },
  {
    id: "generate_image",
    icon: <ImageIcon className="h-4 w-4 shrink-0" />,
    labelEn: "Generate Image",
    labelTh: "สร้างภาพด้วย AI",
    prefixEn: "",
    prefixTh: "",
  },
  {
    id: "generate_video",
    icon: <Video className="h-4 w-4 shrink-0" />,
    labelEn: "Generate Video",
    labelTh: "สร้างวิดีโอด้วย AI",
    prefixEn: "",
    prefixTh: "",
  },
];

const VIDEO_ASPECT_RATIO_OPTIONS: Array<{ value: VideoAspectRatio; labelKey: string }> = [
  { value: "16:9", labelKey: "lunoAi.aspectRatioLandscape" },
  { value: "9:16", labelKey: "lunoAi.aspectRatioPortrait" },
  { value: "1:1", labelKey: "lunoAi.aspectRatioSquare" },
];

const VIDEO_DURATION_OPTIONS: VideoDurationSeconds[] = [4, 5, 8];

interface SessionGenerationState {
  runId: number;
  isGenerating: boolean;
  isGeneratingImage: boolean;
  streamingAssistantId: string | null;
  statusKey?: string;
  statusVars?: Record<string, string>;
  statusIsToolStep?: boolean;
  completedSteps?: Array<{ key: string; vars?: Record<string, string> }>;
}

const createUniqueSessionId = (existingSessions: ChatSession[]): string => {
  const existingIds = new Set(existingSessions.map((s) => s.id));
  let candidate = Date.now();
  while (existingIds.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
};

export default function LunoAiView({
  notes = [],
  activeNote,
  openedFolderName,
  onInsertToActiveNote,
  onInsertToSelectedNote,
  onCreateNewNote,
  onOpenSettings,
  onOpenWebTab,
  onPreviewAttachmentInSplit,
  isSidebar = false,
  isVisible = true,
  onFocusAiView,
}: LunoAiViewProps) {
  const { t, language } = useTranslation();
  const lang = (language as "th" | "en") || "th";
  const { settings, updateSetting } = useAppSettings();
  const aiEligibleNotes = useMemo(
    () => notes.filter((n) => isAiEligibleWorkspaceNote(n)),
    [notes]
  );
  const lunoAiBridge = useLunoAiBridge({
    notes,
    activeNote,
    openedFolderName,
    onOpenSettings,
    onOpenWebTab,
    onCreateNewNote,
    onInsertToSelectedNote,
  });

  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState<"smart" | "fast" | "creative">("smart");
  const [isImageMode, setIsImageMode] = useState(false);
  const [isVideoMode, setIsVideoMode] = useState(false);
  const [isAgentMode, setIsAgentMode] = useState(false);

  useEffect(() => {
    agentCursorController.setAgentModeEnabled(isAgentMode);
  }, [isAgentMode]);
  const [imageAspectRatio, setImageAspectRatio] = useState<ImageAspectRatio>("1:1");
  const [videoAspectRatio, setVideoAspectRatio] = useState<VideoAspectRatio>("16:9");
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<VideoDurationSeconds>(5);
  const [generatingBySession, setGeneratingBySession] = useState<Record<string, SessionGenerationState>>({});
  const [freeTierNoticeBySession, setFreeTierNoticeBySession] = useState<Record<string, boolean>>({});
  const [paidVideoNoticeBySession, setPaidVideoNoticeBySession] = useState<
    Record<string, { triedPollinations: boolean }>
  >({});
  const [resolvedImageUrls, setResolvedImageUrls] = useState<Record<string, string>>({});
  const [loadingImageIds, setLoadingImageIds] = useState<Record<string, boolean>>({});
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [resolvedVideoUrls, setResolvedVideoUrls] = useState<Record<string, string>>({});
  const [loadingVideoIds, setLoadingVideoIds] = useState<Record<string, boolean>>({});
  const [failedVideoIds, setFailedVideoIds] = useState<Record<string, boolean>>({});
  const attemptedVideoIdsRef = useRef<Set<string>>(new Set());
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    fileName: string;
    message?: MessageItem;
    mediaType?: "image" | "video";
  } | null>(null);

  const [createNoteContent, setCreateNoteContent] = useState("");
  const [createNoteImages, setCreateNoteImages] = useState<GeneratedMessageImage[] | undefined>(undefined);
  const [createNoteVideos, setCreateNoteVideos] = useState<GeneratedVideoItem[] | undefined>(undefined);
  const [createNoteFileName, setCreateNoteFileName] = useState("");
  const [createNoteFileExt, setCreateNoteFileExt] = useState<"md" | "html" | "txt">("md");
  const [isCreateNoteModalOpen, setIsCreateNoteModalOpen] = useState(false);

  const [isInsertModalOpen, setIsInsertModalOpen] = useState(false);
  const [insertTextContent, setInsertTextContent] = useState("");
  const [insertImagesPayload, setInsertImagesPayload] = useState<GeneratedMessageImage[] | undefined>(undefined);
  const [insertVideosPayload, setInsertVideosPayload] = useState<GeneratedVideoItem[] | undefined>(undefined);
  const [isPreparingInsert, setIsPreparingInsert] = useState(false);
  const [searchInsertNoteQuery, setSearchInsertNoteQuery] = useState("");

  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    try {
      localStorage.removeItem("luno-ai-video-demo-seeded-v1");
      const saved = localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatSession[];
        if (Array.isArray(parsed)) {
          return parsed
            .filter((s) => s.id !== "luno-demo-video-chat-v1")
            .sort(compareChatSessions);
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    try {
      const lastId = localStorage.getItem(LAST_ACTIVE_SESSION_STORAGE_KEY);
      if (!lastId || lastId === "new" || lastId === "luno-demo-video-chat-v1") return null;
      const savedSessions = localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
      const parsed: ChatSession[] = savedSessions ? JSON.parse(savedSessions) : [];

      if (parsed.some((s) => s.id === lastId && s.id !== "luno-demo-video-chat-v1")) {
        return lastId;
      }
    } catch {
      /* ignore */
    }
    return null;
  });

  const [messages, setMessages] = useState<MessageItem[]>(() => {
    try {
      const lastId = localStorage.getItem(LAST_ACTIVE_SESSION_STORAGE_KEY);
      if (!lastId || lastId === "new" || lastId === "luno-demo-video-chat-v1") return [];
      const savedSessions = localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
      const parsed: ChatSession[] = savedSessions ? JSON.parse(savedSessions) : [];

      const targetSession = parsed.find((s) => s.id === lastId);
      if (targetSession && targetSession.messages) {
        return targetSession.messages;
      }
    } catch {
      /* ignore */
    }
    return [];
  });

  const sessionsRef = useRef<ChatSession[]>(sessions);
  sessionsRef.current = sessions;

  const currentSessionIdRef = useRef<string | null>(currentSessionId);
  currentSessionIdRef.current = currentSessionId;

  const sessionAbortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const titleAbortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const titleGeneratingSessionIdsRef = useRef<Set<string>>(new Set());
  const generationRunCounterRef = useRef(0);

  const activeSession = currentSessionId
    ? sessions.find((s) => s.id === currentSessionId)
    : undefined;
  const activeSessionTitle =
    activeSession?.title ||
    formatFallbackChatTitle(messages.find((m) => m.role === "user")?.content);
  const activeGenerationState = currentSessionId ? generatingBySession[currentSessionId] : undefined;
  const isGenerating = Boolean(activeGenerationState?.isGenerating);
  const isGeneratingImage = Boolean(activeGenerationState?.isGeneratingImage);
  const streamingAssistantId = activeGenerationState?.streamingAssistantId ?? null;
  const showFreeTierImageNotice = Boolean(currentSessionId && freeTierNoticeBySession[currentSessionId]);
  const activePaidVideoNotice = currentSessionId ? paidVideoNoticeBySession[currentSessionId] ?? null : null;
  const showPaidVideoNotice = Boolean(activePaidVideoNotice);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const {
    markdownTooltip,
    handleContentMouseOver,
    handleContentMouseOut,
    handleContentClick,
  } = useMarkdownCodeCopyTooltip({
    copiedLabel: t("lunoAi.copied"),
    copyLabel: t("lunoAi.copyCode"),
    onOpenExternalLink: (href) => {
      if (onOpenWebTab) onOpenWebTab(href);
      else window.open(href, "_blank", "noopener,noreferrer");
    },
    onCopied: () => {
      toast({
        title: t("common.copiedToClipboard"),
        description: t("lunoAi.codeCopied"),
      });
    },
  });
  const [attachedFiles, setAttachedFiles] = useState<
    {
      name: string;
      content: string;
      dataUrl?: string;
      noteId?: string;
      extracted?: ExtractedFileResult;
    }[]
  >([]);
  const attachedFilesRef = useRef(attachedFiles);
  attachedFilesRef.current = attachedFiles;
  const pendingFileExtractionsRef = useRef<Set<Promise<void>>>(new Set());
  const sessionAttachmentsCacheRef = useRef<
    Map<
      string,
      {
        messageId: string;
        docs: ExtractedFileResult[];
        images: ReferenceImageInput[];
      }
    >
  >(new Map());
  const messageAttachmentsCacheRef = useRef<
    Map<
      string,
      {
        docs: ExtractedFileResult[];
        images: ReferenceImageInput[];
      }
    >
  >(new Map());
  const activePdfExtractCacheRef = useRef<Map<string, ExtractedFileResult>>(new Map());
  const [editingUserMsgId, setEditingUserMsgId] = useState<string | null>(null);
  const [isWorkspacePickerOpen, setIsWorkspacePickerOpen] = useState(false);
  const [isHistoryRightPanelOpen, setIsHistoryRightPanelOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HISTORY_PANEL_OPEN_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const isViewVisibleRef = useRef(isVisible);
  isViewVisibleRef.current = isVisible;
  const isHistoryRightPanelOpenRef = useRef(isHistoryRightPanelOpen);
  isHistoryRightPanelOpenRef.current = isHistoryRightPanelOpen;
  const onFocusAiViewRef = useRef(onFocusAiView);
  onFocusAiViewRef.current = onFocusAiView;
  const [searchWorkspaceQuery, setSearchWorkspaceQuery] = useState("");
  const [searchHistoryQuery, setSearchHistoryQuery] = useState("");
  const [clearAllHistoryDialogOpen, setClearAllHistoryDialogOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<{ id: string; title: string } | null>(null);

  const QUICK_PREFIXES = useMemo(
    () => [
      "Translate to English: ",
      "Translate to Thai: ",
      "Summarize: ",
      "Improve writing: ",
      "Fix spelling and grammar: ",
      "Make shorter and concise: ",
      "Make longer and elaborate: ",
      "Simplify and make easy to read: ",
      "Make tone formal and professional: ",
      "Make tone casual and friendly: ",
      "Continue writing: ",
      "Rewrite with fresh phrasing: ",
      "Brainstorm: ",
      "Create an outline for: ",
      "Create outline: ",
      "แปลเป็นภาษาอังกฤษ: ",
      "แปลเป็นภาษาไทย: ",
      "สรุปเนื้อหา: ",
      "ปรับแต่งข้อความ: ",
      "แก้ไขไวยากรณ์และคำผิด: ",
      "กระชับข้อความให้สั้นลง: ",
      "ขยายความเนื้อหาให้ยาวขึ้น: ",
      "ปรับข้อความให้อ่านง่ายขึ้น: ",
      "ปรับโทนเสียงให้เป็นทางการ: ",
      "ปรับโทนเสียงให้เป็นกันเอง: ",
      "เขียนเนื้อหาต่อจากเดิม: ",
      "เรียบเรียงข้อความใหม่: ",
      "ระดมความคิด: ",
      "สร้างโครงร่างสำหรับ: ",
      "สร้างโครงร่าง: ",
    ],
    []
  );

  const [activePrefix, setActivePrefix] = useState<string | null>(null);
  const [isSlashMenuOpen, setIsSlashMenuOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [selectedSlashIndex, setSelectedSlashIndex] = useState(0);
  const [menuCoords, setMenuCoords] = useState<{ top?: number; bottom?: number; left: number } | null>(null);

  const slashMenuScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const autoScrollTimerRef = useRef<NodeJS.Timeout | null>(null);

  const updateSlashMenuCoords = () => {
    const activeEl = (textareaRef.current || chatInputRef.current) as HTMLElement | null;
    if (!activeEl) return;
    const rect = activeEl.getBoundingClientRect();
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    if (spaceAbove > 330 || spaceAbove > spaceBelow) {
      setMenuCoords({
        bottom: window.innerHeight - rect.top + 6,
        left: Math.max(16, Math.min(rect.left, window.innerWidth - 220)),
      });
    } else {
      setMenuCoords({
        top: rect.bottom + 6,
        left: Math.max(16, Math.min(rect.left, window.innerWidth - 220)),
      });
    }
  };

  const checkSlashMenuScroll = () => {
    const el = slashMenuScrollRef.current;
    if (!el) return;
    const hasMoreUp = el.scrollTop > 2;
    const hasMoreDown = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setCanScrollUp(hasMoreUp);
    setCanScrollDown(hasMoreDown);
  };

  useEffect(() => {
    if (isSlashMenuOpen) {
      updateSlashMenuCoords();
      setTimeout(checkSlashMenuScroll, 50);
      window.addEventListener("scroll", updateSlashMenuCoords, true);
      window.addEventListener("resize", updateSlashMenuCoords);
      return () => {
        window.removeEventListener("scroll", updateSlashMenuCoords, true);
        window.removeEventListener("resize", updateSlashMenuCoords);
      };
    }
  }, [isSlashMenuOpen, slashQuery]);

  useEffect(() => {
    if (isSlashMenuOpen && slashMenuScrollRef.current) {
      const selectedEl = slashMenuScrollRef.current.querySelector(
        `[data-slash-item="${selectedSlashIndex}"]`
      ) as HTMLElement;
      if (selectedEl) {
        selectedEl.scrollIntoView({ block: "nearest" });
        checkSlashMenuScroll();
      }
    }
  }, [selectedSlashIndex, isSlashMenuOpen]);

  const scrollSlashMenu = (direction: "up" | "down") => {
    const el = slashMenuScrollRef.current;
    if (!el) return;
    const delta = direction === "up" ? -45 : 45;
    el.scrollBy({ top: delta, behavior: "smooth" });
    setTimeout(checkSlashMenuScroll, 100);
  };

  const startAutoScroll = (direction: "up" | "down") => {
    stopAutoScroll();
    scrollSlashMenu(direction);
    autoScrollTimerRef.current = setInterval(() => {
      scrollSlashMenu(direction);
    }, 120);
  };

  const stopAutoScroll = () => {
    if (autoScrollTimerRef.current) {
      clearInterval(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }
  };

  const dynamicPlaceholder = useMemo(() => {
    if (isVideoMode) return t("lunoAi.placeholderGenerateVideo");
    if (isImageMode) return t("lunoAi.placeholderGenerateImage");
    if (!activePrefix) return t("lunoAi.inputPlaceholder");
    if (activePrefix.includes("Translate") || activePrefix.includes("แปล")) {
      return t("lunoAi.placeholderTranslate");
    }
    if (activePrefix.includes("Summarize") || activePrefix.includes("สรุป")) {
      return t("lunoAi.placeholderSummarize");
    }
    if (activePrefix.includes("Fix") || activePrefix.includes("ไวยากรณ์")) {
      return t("lunoAi.placeholderFixGrammar");
    }
    if (activePrefix.includes("shorter") || activePrefix.includes("กระชับ")) {
      return t("lunoAi.placeholderMakeShorter");
    }
    if (activePrefix.includes("longer") || activePrefix.includes("ขยายความ")) {
      return t("lunoAi.placeholderMakeLonger");
    }
    if (activePrefix.includes("Simplify") || activePrefix.includes("อ่านง่าย")) {
      return t("lunoAi.placeholderSimplify");
    }
    if (activePrefix.includes("formal") || activePrefix.includes("ทางการ")) {
      return t("lunoAi.placeholderFormalize");
    }
    if (activePrefix.includes("casual") || activePrefix.includes("เป็นกันเอง")) {
      return t("lunoAi.placeholderMakeCasual");
    }
    if (activePrefix.includes("Continue") || activePrefix.includes("เขียนเนื้อหาต่อ")) {
      return t("lunoAi.placeholderContinueWriting");
    }
    if (activePrefix.includes("Rewrite") || activePrefix.includes("เรียบเรียง")) {
      return t("lunoAi.placeholderRewrite");
    }
    if (activePrefix.includes("Improve") || activePrefix.includes("ปรับแต่ง")) {
      return t("lunoAi.placeholderImprove");
    }
    if (activePrefix.includes("Brainstorm") || activePrefix.includes("ระดมความคิด")) {
      return t("lunoAi.placeholderBrainstorm");
    }
    if (activePrefix.includes("outline") || activePrefix.includes("Outline") || activePrefix.includes("โครงร่าง")) {
      return t("lunoAi.placeholderOutline");
    }
    return t("lunoAi.inputPlaceholder");
  }, [activePrefix, isImageMode, isVideoMode, t]);

  const filteredTools = useMemo(() => {
    if (!slashQuery.trim()) return AI_TOOLS;
    const q = slashQuery.toLowerCase();
    return AI_TOOLS.filter((tool) => {
      return (
        tool.id.includes(q) ||
        tool.labelEn.toLowerCase().includes(q) ||
        tool.labelTh.toLowerCase().includes(q)
      );
    });
  }, [slashQuery]);

  const applySlashTool = (tool: AiToolItem) => {
    if (tool.id === "generate_image") {
      setIsImageMode(true);
      setIsVideoMode(false);
      setIsAgentMode(false);
      setActivePrefix(null);
      setPrompt("");
      setIsSlashMenuOpen(false);
      setTimeout(() => {
        textareaRef.current?.focus();
        chatInputRef.current?.focus();
      }, 50);
      return;
    }
    if (tool.id === "generate_video") {
      setIsVideoMode(true);
      setIsImageMode(false);
      setIsAgentMode(false);
      setActivePrefix(null);
      setPrompt("");
      setIsSlashMenuOpen(false);
      setTimeout(() => {
        textareaRef.current?.focus();
        chatInputRef.current?.focus();
      }, 50);
      return;
    }
    setIsImageMode(false);
    setIsVideoMode(false);
    const prefix = lang === "th" ? tool.prefixTh : tool.prefixEn;
    setActivePrefix(prefix);
    setPrompt("");
    setIsSlashMenuOpen(false);
    setTimeout(() => {
      textareaRef.current?.focus();
      chatInputRef.current?.focus();
    }, 50);
  };

  const handleInputChange = (val: string) => {
    const matched = QUICK_PREFIXES.find((p) => val.startsWith(p));
    if (matched) {
      setActivePrefix(matched);
      setPrompt(val.slice(matched.length));
      setIsSlashMenuOpen(false);
      return;
    }

    setPrompt(val);

    if (val.startsWith("/")) {
      setIsSlashMenuOpen(true);
      setSlashQuery(val.slice(1));
      setSelectedSlashIndex(0);
      setTimeout(updateSlashMenuCoords, 10);
    } else {
      setIsSlashMenuOpen(false);
    }
  };



  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const mainAreaRef = useRef<HTMLDivElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioMonitorIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasAnySpeechRef = useRef(false);
  const hasNewSpeechSinceLastTickRef = useRef(false);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingMimeTypeRef = useRef<string>("audio/webm");
  const liveIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const recordingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isRecordingActiveRef = useRef(false);
  const isTranscribingRef = useRef(false);
  const reqSeqRef = useRef(0);
  const initialPromptRef = useRef("");
  const activePrefixRef = useRef(activePrefix);
  activePrefixRef.current = activePrefix;
  const promptRef = useRef(prompt);
  promptRef.current = prompt;

  const getVoiceInstruction = () => {
    const currentP = (promptRef.current || "").toLowerCase();
    const currentPrefix = (activePrefixRef.current || "").toLowerCase();
    const isTranslate =
      currentPrefix.includes("translate") ||
      currentPrefix.includes("แปล") ||
      currentP.startsWith("translate") ||
      currentP.startsWith("แปล");

    if (isTranslate) {
      return t("lunoAi.translateThisSpokenAudioDirectly");
    }

    return t("lunoAi.youAreASpeechTo");
  };

  const cleanupMediaResources = () => {
    isRecordingActiveRef.current = false;
    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }
    if (liveIntervalRef.current) {
      clearInterval(liveIntervalRef.current);
      liveIntervalRef.current = null;
    }
    if (audioMonitorIntervalRef.current) {
      clearInterval(audioMonitorIntervalRef.current);
      audioMonitorIntervalRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        /* ignore */
      }
      mediaRecorderRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    if (analyserRef.current) {
      analyserRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        /* ignore */
      }
      mediaStreamRef.current = null;
    }
    setIsListening(false);
    setIsTranscribing(false);
    isTranscribingRef.current = false;
    hasAnySpeechRef.current = false;
    hasNewSpeechSinceLastTickRef.current = false;
  };

  useEffect(() => {
    return () => {
      cleanupMediaResources();
    };
  }, []);

  const stopVoiceRecording = async () => {
    if (!isRecordingActiveRef.current && !isListening) return;

    isRecordingActiveRef.current = false;
    setIsListening(false);

    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }
    if (liveIntervalRef.current) {
      clearInterval(liveIntervalRef.current);
      liveIntervalRef.current = null;
    }
    if (audioMonitorIntervalRef.current) {
      clearInterval(audioMonitorIntervalRef.current);
      audioMonitorIntervalRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.requestData();
      } catch { /* ignore */ }

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        try {
          recorder.stop();
        } catch {
          resolve();
        }
      });
    }

    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    if (analyserRef.current) {
      analyserRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }

    // If no speech was ever detected during the recording, do not call Gemini
    if (!hasAnySpeechRef.current) {
      setIsTranscribing(false);
      isTranscribingRef.current = false;
      return;
    }

    setIsTranscribing(true);
    isTranscribingRef.current = true;

    const finalChunks = [...recordedChunksRef.current];
    const mimeType = recordingMimeTypeRef.current || "audio/webm";

    if (finalChunks.length > 0) {
      const finalBlob = new Blob(finalChunks, { type: mimeType });
      if (finalBlob.size >= 800) {
        const mySeq = ++reqSeqRef.current;
        try {
          const instruction = getVoiceInstruction();
          const finalText = await transcribeAudioWithGemini(
            settings.geminiApiKey,
            finalBlob,
            lang,
            instruction,
            settings.aiModel
          );
          const cleanedText = cleanVoiceTranscription(finalText);

          if (mySeq === reqSeqRef.current && cleanedText) {
            const base = initialPromptRef.current;
            const newPromptVal = base ? `${base} ${cleanedText}` : cleanedText;
            setPrompt(newPromptVal);

            setTimeout(() => {
              if (textareaRef.current) {
                textareaRef.current.focus();
                textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
              } else if (chatInputRef.current) {
                chatInputRef.current.focus();
              }
            }, 30);
          }
        } catch (err: any) {
          console.error("Final voice transcription error:", err);
          toast({
            title: t("lunoAi.voiceErrorTitle"),
            description:
              err?.message || (t("lunoAi.voiceErrorDesc")),
          });
        }
      }
    }

    setIsTranscribing(false);
    isTranscribingRef.current = false;
  };

  const startVoiceRecording = async () => {
    if (!settings.geminiApiKey || !settings.geminiApiKey.trim()) {
      toast({
        title: t("lunoAi.apiKeyRequiredTitle"),
        description:
          t("lunoAi.voiceApiKeyRequired"),
      });
      if (onOpenSettings) {
        onOpenSettings();
      }
      return;
    }

    try {
      cleanupMediaResources();
      recordedChunksRef.current = [];
      initialPromptRef.current = (promptRef.current || "").trim();
      hasAnySpeechRef.current = false;
      hasNewSpeechSinceLastTickRef.current = false;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      // Web Audio Analyser for voice energy detection
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.3;
          source.connect(analyser);
          analyserRef.current = analyser;

          // Check voice frequency band every 100ms
          audioMonitorIntervalRef.current = setInterval(() => {
            if (!isRecordingActiveRef.current || !analyserRef.current) return;
            const freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
            analyserRef.current.getByteFrequencyData(freqData);
            let voicePeak = 0;
            // Bins 1 to 24 correspond to ~150Hz - 4000Hz (human voice spectrum)
            const maxBin = Math.min(25, freqData.length);
            for (let i = 1; i < maxBin; i++) {
              if (freqData[i] > voicePeak) voicePeak = freqData[i];
            }
            if (voicePeak > 18) {
              hasAnySpeechRef.current = true;
              hasNewSpeechSinceLastTickRef.current = true;
            }
          }, 100);
        }
      } catch (audioCtxErr) {
        console.warn("Could not create AudioContext for speech detection:", audioCtxErr);
        hasAnySpeechRef.current = true;
        hasNewSpeechSinceLastTickRef.current = true;
      }

      let mimeType = "audio/webm";
      if (typeof MediaRecorder !== "undefined") {
        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          mimeType = "audio/webm;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
          mimeType = "audio/ogg;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        }
      }
      recordingMimeTypeRef.current = mimeType;

      isRecordingActiveRef.current = true;
      setIsListening(true);
      setIsTranscribing(false);
      isTranscribingRef.current = false;

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.start(250);

      let lastSentSize = 0;

      liveIntervalRef.current = setInterval(async () => {
        if (!isRecordingActiveRef.current) return;
        if (isTranscribingRef.current) return;
        if (recordedChunksRef.current.length < 5) return;

        // Skip sending if no speech was detected in this interval (prevents hallucinating on silence)
        if (!hasNewSpeechSinceLastTickRef.current) return;

        const currentBlob = new Blob(recordedChunksRef.current, {
          type: recordingMimeTypeRef.current,
        });
        if (currentBlob.size < 1200) return;
        if (currentBlob.size === lastSentSize) return;

        lastSentSize = currentBlob.size;
        hasNewSpeechSinceLastTickRef.current = false;
        isTranscribingRef.current = true;
        setIsTranscribing(true);
        const mySeq = ++reqSeqRef.current;

        try {
          const instruction = getVoiceInstruction();
          const text = await transcribeAudioWithGemini(
            settings.geminiApiKey,
            currentBlob,
            lang,
            instruction,
            settings.aiModel
          );

          const cleanedText = cleanVoiceTranscription(text);

          if (mySeq === reqSeqRef.current && isRecordingActiveRef.current && cleanedText) {
            const base = initialPromptRef.current;
            const newPromptVal = base ? `${base} ${cleanedText}` : cleanedText;
            setPrompt(newPromptVal);

            setTimeout(() => {
              if (textareaRef.current) {
                textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
              }
            }, 20);
          }
        } catch (liveErr) {
          console.warn("Live transcription interval error:", liveErr);
        } finally {
          isTranscribingRef.current = false;
          if (isRecordingActiveRef.current) {
            setIsTranscribing(false);
          }
        }
      }, 2500);

      recordingTimeoutRef.current = setTimeout(() => {
        stopVoiceRecording();
      }, 120000);

      toast({
        title: t("lunoAi.voiceListeningTitle"),
        description:
          t("lunoAi.voiceListeningDesc"),
      });
    } catch (err: any) {
      console.error("Microphone access error:", err);
      setIsListening(false);
      setIsTranscribing(false);
      isRecordingActiveRef.current = false;
      const isDenied =
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      toast({
        title: t("lunoAi.voiceErrorTitle"),
        description: isDenied
          ? t("lunoAi.voiceNotAllowed")
          : err?.message ||
            (t("lunoAi.voiceErrorDesc")),
      });
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      stopVoiceRecording();
    } else {
      startVoiceRecording();
    }
  };

  const isAnySessionGenerating = useMemo(
    () => Object.values(generatingBySession).some((state) => Boolean(state?.isGenerating)),
    [generatingBySession]
  );

  const [isHeroIdlePlayActive, setIsHeroIdlePlayActive] = useState(false);
  const [activeHeroClickAnimation, setActiveHeroClickAnimation] = useState<{
    id: LunoAiClickAnimationId;
    url: string;
    durationMs: number;
    playId: number;
    isLoaded: boolean;
  } | null>(null);
  const heroClickAnimationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heroClickAnimationRevokeRef = useRef<(() => void) | null>(null);
  const heroClickAnimationSeqRef = useRef(0);
  const lastHeroClickAnimationIdRef = useRef<LunoAiClickAnimationId | null>(null);

  const clearHeroClickAnimation = useCallback((invalidatePending = false) => {
    if (invalidatePending) {
      heroClickAnimationSeqRef.current += 1;
    }
    if (heroClickAnimationTimerRef.current) {
      clearTimeout(heroClickAnimationTimerRef.current);
      heroClickAnimationTimerRef.current = null;
    }
    if (heroClickAnimationRevokeRef.current) {
      heroClickAnimationRevokeRef.current();
      heroClickAnimationRevokeRef.current = null;
    }
    setActiveHeroClickAnimation(null);
  }, []);

  const scheduleHeroClickAnimationEnd = useCallback(
    (playId: number, durationMs: number) => {
      if (heroClickAnimationTimerRef.current) {
        clearTimeout(heroClickAnimationTimerRef.current);
      }
      heroClickAnimationTimerRef.current = setTimeout(() => {
        heroClickAnimationTimerRef.current = null;
        if (heroClickAnimationSeqRef.current !== playId) return;
        clearHeroClickAnimation(false);
      }, durationMs);
    },
    [clearHeroClickAnimation]
  );

  const handleHeroMascotClick = useCallback(() => {
    if (settings.enableAnimations === false) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const chosen = pickRandomLunoAiClickAnimation(lastHeroClickAnimationIdRef.current);
    lastHeroClickAnimationIdRef.current = chosen.id;

    const playId = heroClickAnimationSeqRef.current + 1;
    heroClickAnimationSeqRef.current = playId;
    setIsHeroIdlePlayActive(false);

    if (heroClickAnimationTimerRef.current) {
      clearTimeout(heroClickAnimationTimerRef.current);
      heroClickAnimationTimerRef.current = null;
    }

    void loadLunoAiClickAnimationSvg(chosen.id)
      .then((rawSvg) => {
        if (heroClickAnimationSeqRef.current !== playId) return;
        const themedSvg = applyThemeToLunoAiClickAnimationSvg(
          rawSvg,
          settings.theme,
          settings.customAccentColor
        );
        const asset = createLunoAiClickAnimationUrl(themedSvg);
        if (heroClickAnimationRevokeRef.current) {
          heroClickAnimationRevokeRef.current();
        }
        heroClickAnimationRevokeRef.current = asset.revoke;
        setActiveHeroClickAnimation({
          id: chosen.id,
          url: asset.url,
          durationMs: chosen.durationMs,
          playId,
          isLoaded: false,
        });
        scheduleHeroClickAnimationEnd(playId, chosen.durationMs);
      })
      .catch(() => {
        if (heroClickAnimationSeqRef.current !== playId) return;
        clearHeroClickAnimation(false);
      });
  }, [
    settings.enableAnimations,
    settings.theme,
    settings.customAccentColor,
    scheduleHeroClickAnimationEnd,
    clearHeroClickAnimation,
  ]);

  const handleHeroClickAnimationImageLoad = useCallback(
    (playId: number, durationMs: number) => {
      if (heroClickAnimationSeqRef.current !== playId) return;
      setActiveHeroClickAnimation((prev) =>
        prev && prev.playId === playId && !prev.isLoaded ? { ...prev, isLoaded: true } : prev
      );
      scheduleHeroClickAnimationEnd(playId, durationMs);
    },
    [scheduleHeroClickAnimationEnd]
  );

  // Stop any active/pending hero click animation when leaving the hero view or disabling animations.
  useEffect(() => {
    const canShowHeroMascot =
      messages.length === 0 &&
      isVisible &&
      !(isSidebar && isHistoryRightPanelOpen) &&
      settings.enableAnimations !== false;
    if (!canShowHeroMascot) {
      clearHeroClickAnimation(true);
    }
  }, [
    messages.length,
    isVisible,
    isSidebar,
    isHistoryRightPanelOpen,
    settings.enableAnimations,
    clearHeroClickAnimation,
  ]);

  useEffect(() => () => clearHeroClickAnimation(true), [clearHeroClickAnimation]);

  const [activeGinoSneakPeek, setActiveGinoSneakPeek] = useState<{
    url: string;
    durationMs: number;
    playId: number;
    isLoaded: boolean;
  } | null>(null);
  const [isGinoReplayButtonVisible, setIsGinoReplayButtonVisible] = useState<boolean>(() =>
    isGinoSneakPeekButtonRevealed()
  );
  const ginoSneakPeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ginoSneakPeekActivePlayIdRef = useRef<number | null>(null);
  const ginoSneakPeekHasLoadedCurrentRunRef = useRef(false);

  const revealGinoReplayButton = useCallback(() => {
    markGinoSneakPeekButtonRevealed();
    setIsGinoReplayButtonVisible(true);
  }, []);

  const clearGinoSneakPeek = useCallback(
    (invalidatePending = false, revealIfLoaded = false) => {
      if (invalidatePending) {
        ginoSneakPeekActivePlayIdRef.current = null;
      }
      if (ginoSneakPeekTimerRef.current) {
        clearTimeout(ginoSneakPeekTimerRef.current);
        ginoSneakPeekTimerRef.current = null;
      }
      const hadLoaded = ginoSneakPeekHasLoadedCurrentRunRef.current;
      ginoSneakPeekHasLoadedCurrentRunRef.current = false;
      setActiveGinoSneakPeek(null);
      if (revealIfLoaded && hadLoaded) {
        revealGinoReplayButton();
      }
    },
    [revealGinoReplayButton]
  );

  const scheduleGinoSneakPeekEnd = useCallback(
    (playId: number, durationMs: number) => {
      if (ginoSneakPeekTimerRef.current) {
        clearTimeout(ginoSneakPeekTimerRef.current);
      }
      ginoSneakPeekTimerRef.current = setTimeout(() => {
        ginoSneakPeekTimerRef.current = null;
        if (ginoSneakPeekActivePlayIdRef.current !== playId) return;
        ginoSneakPeekActivePlayIdRef.current = null;
        const hadLoaded = ginoSneakPeekHasLoadedCurrentRunRef.current;
        ginoSneakPeekHasLoadedCurrentRunRef.current = false;
        setActiveGinoSneakPeek(null);
        if (hadLoaded) {
          revealGinoReplayButton();
        }
      }, durationMs);
    },
    [revealGinoReplayButton]
  );

  const startGinoSneakPeek = useCallback(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (
      isSidebar ||
      !isVisible ||
      messages.length > 0 ||
      settings.enableAnimations === false ||
      prefersReducedMotion
    ) {
      return;
    }

    if (ginoSneakPeekTimerRef.current) {
      clearTimeout(ginoSneakPeekTimerRef.current);
      ginoSneakPeekTimerRef.current = null;
    }

    const playId = nextGinoSneakPeekPlayId();
    ginoSneakPeekActivePlayIdRef.current = playId;
    ginoSneakPeekHasLoadedCurrentRunRef.current = false;

    void loadGinoSneakPeekUrl(playId)
      .then((url) => {
        if (ginoSneakPeekActivePlayIdRef.current !== playId) return;
        setActiveGinoSneakPeek({
          url,
          durationMs: GINO_SNEAK_PEEK_DURATION_MS,
          playId,
          isLoaded: false,
        });
        scheduleGinoSneakPeekEnd(playId, GINO_SNEAK_PEEK_DURATION_MS);
      })
      .catch(() => {
        if (ginoSneakPeekActivePlayIdRef.current !== playId) return;
        clearGinoSneakPeek(true, false);
      });
  }, [
    isSidebar,
    isVisible,
    messages.length,
    settings.enableAnimations,
    scheduleGinoSneakPeekEnd,
    clearGinoSneakPeek,
  ]);

  const handleGinoSneakPeekImageLoad = useCallback(
    (playId: number, durationMs: number) => {
      if (ginoSneakPeekActivePlayIdRef.current !== playId) return;
      ginoSneakPeekHasLoadedCurrentRunRef.current = true;
      markGinoSneakPeekAutoPlayed();
      setActiveGinoSneakPeek((prev) =>
        prev && prev.playId === playId && !prev.isLoaded ? { ...prev, isLoaded: true } : prev
      );
      scheduleGinoSneakPeekEnd(playId, durationMs);
    },
    [scheduleGinoSneakPeekEnd]
  );

  const handleReplayGinoSneakPeek = useCallback(() => {
    startGinoSneakPeek();
  }, [startGinoSneakPeek]);

  // Per-app-session Gino AI Agent sneak peek: auto-plays once on the first visit to
  // the Luno AI New Chat screen (`messages.length === 0`), then reveals the top-left GINO replay button.
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canDisplayGinoSneakPeek =
      !isSidebar &&
      isVisible &&
      messages.length === 0 &&
      settings.enableAnimations !== false &&
      !prefersReducedMotion;

    if (!canDisplayGinoSneakPeek) {
      if (ginoSneakPeekActivePlayIdRef.current !== null) {
        clearGinoSneakPeek(true, true);
      }
      return;
    }

    if (isGinoSneakPeekButtonRevealed() && !isGinoReplayButtonVisible) {
      setIsGinoReplayButtonVisible(true);
    }

    if (ginoSneakPeekActivePlayIdRef.current !== null || hasPlayedGinoSneakPeekInSession()) {
      return;
    }

    startGinoSneakPeek();
  }, [
    isSidebar,
    isVisible,
    messages.length,
    settings.enableAnimations,
    isGinoReplayButtonVisible,
    startGinoSneakPeek,
    clearGinoSneakPeek,
  ]);

  useEffect(
    () => () => {
      if (ginoSneakPeekHasLoadedCurrentRunRef.current) {
        markGinoSneakPeekButtonRevealed();
      }
      ginoSneakPeekActivePlayIdRef.current = null;
      ginoSneakPeekHasLoadedCurrentRunRef.current = false;
      if (ginoSneakPeekTimerRef.current) {
        clearTimeout(ginoSneakPeekTimerRef.current);
        ginoSneakPeekTimerRef.current = null;
      }
    },
    []
  );

  const isHeroClickAnimationActive = Boolean(activeHeroClickAnimation);

  // Every 20 seconds of not typing on the visible hero screen (when no chat is processing),
  // play the 3.2s `luno-ai-idle-play` animation once, then return to `idle` and repeat.
  useEffect(() => {
    const canIdlePlay =
      messages.length === 0 &&
      isVisible &&
      !(isSidebar && isHistoryRightPanelOpen) &&
      !isAnySessionGenerating &&
      !isListening &&
      !isHeroClickAnimationActive &&
      settings.enableAnimations !== false;

    if (!canIdlePlay) {
      setIsHeroIdlePlayActive(false);
      return;
    }

    setIsHeroIdlePlayActive(false);
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    let playEndTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNextIdlePlay = () => {
      waitTimer = setTimeout(() => {
        waitTimer = null;
        setIsHeroIdlePlayActive(true);
        playEndTimer = setTimeout(() => {
          playEndTimer = null;
          setIsHeroIdlePlayActive(false);
          scheduleNextIdlePlay();
        }, 3_200);
      }, 20_000);
    };

    scheduleNextIdlePlay();

    return () => {
      if (waitTimer) clearTimeout(waitTimer);
      if (playEndTimer) clearTimeout(playEndTimer);
    };
  }, [
    prompt,
    messages.length,
    isVisible,
    isSidebar,
    isHistoryRightPanelOpen,
    isAnySessionGenerating,
    isListening,
    isHeroClickAnimationActive,
    settings.enableAnimations,
  ]);

  const isAnySessionStreaming = useMemo(
    () => Object.values(generatingBySession).some((state) => Boolean(state?.streamingAssistantId)),
    [generatingBySession]
  );

  // Save sessions to localStorage (stripping raw image dataUrls when IndexedDB is available).
  // Skip intermediate 40ms streaming chunks so main-thread JSON serialization never janks live streaming;
  // once streaming finishes, `isAnySessionStreaming` flips false and persists the completed session immediately.
  useEffect(() => {
    if (isAnySessionStreaming) return;
    try {
      const safeSessions = serializeSessionsForStorage(sessions);
      safeSetLocalStorageItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(safeSessions));
    } catch {
      /* ignore */
    }
  }, [sessions, isAnySessionStreaming]);

  // Hydrate persisted generated images from IndexedDB for current messages
  useEffect(() => {
    let cancelled = false;
    const toLoad: GeneratedMessageImage[] = [];
    for (const msg of messages) {
      if (!msg.generatedImages) continue;
      for (const img of msg.generatedImages) {
        if (!img.dataUrl && !resolvedImageUrls[img.id]) {
          toLoad.push(img);
        }
      }
    }
    if (toLoad.length === 0) return;

    setLoadingImageIds((prev) => {
      const next = { ...prev };
      for (const img of toLoad) next[img.id] = true;
      return next;
    });

    void (async () => {
      for (const img of toLoad) {
        try {
          const blob = await getImageFromIndexedDb(img.id);
          if (!cancelled && blob) {
            const dataUrl = await blobToDataUrl(blob);
            if (!cancelled && dataUrl) {
              setResolvedImageUrls((prev) => ({ ...prev, [img.id]: dataUrl }));
            }
          }
        } catch {
          /* ignore */
        } finally {
          if (!cancelled) {
            setLoadingImageIds((prev) => {
              const next = { ...prev };
              delete next[img.id];
              return next;
            });
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [messages, resolvedImageUrls]);

  // Hydrate generated videos from IndexedDB
  useEffect(() => {
    let cancelled = false;
    const toLoad: GeneratedVideoItem[] = [];
    for (const msg of messages) {
      if (!msg.generatedVideos) continue;
      for (const vid of msg.generatedVideos) {
        if (!vid.dataUrl && !resolvedVideoUrls[vid.id] && !attemptedVideoIdsRef.current.has(vid.id)) {
          attemptedVideoIdsRef.current.add(vid.id);
          toLoad.push(vid);
        }
      }
    }
    if (toLoad.length === 0) return;

    setLoadingVideoIds((prev) => {
      const next = { ...prev };
      for (const vid of toLoad) next[vid.id] = true;
      return next;
    });

    void Promise.all(
      toLoad.map(async (vid) => {
        try {
          const blob = await getImageFromIndexedDb(vid.id);
          if (!cancelled && blob) {
            const videoUrl =
              typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
                ? URL.createObjectURL(blob)
                : await blobToDataUrl(blob);
            if (!cancelled && videoUrl) {
              setResolvedVideoUrls((prev) => ({ ...prev, [vid.id]: videoUrl }));
            }
          }
        } catch {
          /* ignore */
        } finally {
          if (!cancelled) {
            setLoadingVideoIds((prev) => {
              const next = { ...prev };
              delete next[vid.id];
              return next;
            });
          }
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [messages]);

  // Sync current active session ID to localStorage
  useEffect(() => {
    try {
      if (currentSessionId) {
        localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, currentSessionId);
      } else {
        localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, "new");
      }
    } catch {
      /* ignore */
    }
  }, [currentSessionId]);

  // Sync history right panel open state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_PANEL_OPEN_STORAGE_KEY, String(isHistoryRightPanelOpen));
    } catch {
      /* ignore */
    }
  }, [isHistoryRightPanelOpen]);

  // Focus history search input when search shortcut is pressed and history is open
  useEffect(() => {
    if (!isHistoryRightPanelOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key.toLowerCase();
      if (isCmdOrCtrl && (key === "k" || key === "f" || key === "า" || key === "ด")) {
        const historyInput = document.querySelector<HTMLInputElement>('input[data-luno-ai-history-search="true"]');
        if (historyInput && (historyInput.offsetParent !== null || historyInput.getBoundingClientRect().width > 0)) {
          e.preventDefault();
          e.stopPropagation();
          historyInput.focus();
          historyInput.select();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isHistoryRightPanelOpen]);

  const dismissFreeTierImageNotice = (sessionId: string | null = currentSessionIdRef.current) => {
    if (!sessionId) return;
    setFreeTierNoticeBySession((prev) => {
      if (!prev[sessionId]) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const dismissPaidVideoNotice = (sessionId: string | null = currentSessionIdRef.current) => {
    if (!sessionId) return;
    setPaidVideoNoticeBySession((prev) => {
      if (!prev[sessionId]) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const startSessionGeneration = (
    sessionId: string,
    isImage: boolean,
    isVideo = false
  ): number => {
    const runId = ++generationRunCounterRef.current;
    setGeneratingBySession((prev) => ({
      ...prev,
      [sessionId]: {
        runId,
        isGenerating: true,
        isGeneratingImage: isImage || isVideo,
        streamingAssistantId: null,
        statusKey: isVideo
          ? "lunoAi.statusGeneratingVideo"
          : isImage
            ? "lunoAi.statusGeneratingImageDetail"
            : "lunoAi.statusUnderstandingPrompt",
        completedSteps: [],
      },
    }));
    return runId;
  };

  const setSessionGenerationStatus = (
    sessionId: string,
    runId: number,
    event: AiGenerationStatusEvent
  ) => {
    const mapped = mapAiStatusEventToTranslation(event);
    setGeneratingBySession((prev) => {
      const existing = prev[sessionId];
      if (!existing || existing.runId !== runId) {
        return prev;
      }
      if (
        existing.statusKey === mapped.key &&
        JSON.stringify(existing.statusVars || {}) === JSON.stringify(mapped.vars || {})
      ) {
        return prev;
      }
      let nextCompleted = existing.completedSteps ? [...existing.completedSteps] : [];
      if (
        existing.statusIsToolStep &&
        existing.statusKey &&
        existing.statusKey !== mapped.key &&
        !nextCompleted.some((s) => s.key === existing.statusKey)
      ) {
        nextCompleted = [...nextCompleted, { key: existing.statusKey, vars: existing.statusVars }].slice(-3);
      }
      return {
        ...prev,
        [sessionId]: {
          ...existing,
          statusKey: mapped.key,
          statusVars: mapped.vars,
          statusIsToolStep: Boolean(mapped.isToolStep),
          completedSteps: nextCompleted,
        },
      };
    });
  };

  const setSessionStreamingId = (sessionId: string, runId: number, assistantId: string | null) => {
    setGeneratingBySession((prev) => {
      const existing = prev[sessionId];
      if (!existing || existing.runId !== runId || existing.streamingAssistantId === assistantId) {
        return prev;
      }
      return {
        ...prev,
        [sessionId]: { ...existing, streamingAssistantId: assistantId },
      };
    });
  };

  const clearSessionGeneration = (sessionId: string, runId: number) => {
    setGeneratingBySession((prev) => {
      const existing = prev[sessionId];
      if (!existing || existing.runId !== runId) {
        return prev;
      }
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const applySessionTitleUpdate = (
    targetSessionId: string,
    title: string,
    isAiTitleGenerated: boolean
  ) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    setSessions((prevSessions) => {
      const existing = prevSessions.find((s) => s.id === targetSessionId);
      if (!existing) return prevSessions;

      const otherTitles = prevSessions
        .filter((s) => s.id !== targetSessionId)
        .map((s) => s.title)
        .filter((t): t is string => Boolean(t));
      const finalTitle = isAiTitleGenerated
        ? ensureUniqueChatTitle(cleanTitle, otherTitles)
        : cleanTitle;

      const updatedSession: ChatSession = {
        ...existing,
        title: finalTitle,
        isAiTitleGenerated,
      };

      const nextSessions = prevSessions.map((s) =>
        s.id === targetSessionId ? updatedSession : s
      );
      sessionsRef.current = nextSessions;
      return nextSessions;
    });
  };

  const maybeGenerateSessionTitle = async (
    targetSessionId: string,
    firstUserPrompt: string,
    assistantReply?: string
  ) => {
    const targetSession = sessionsRef.current.find((s) => s.id === targetSessionId);
    if (!targetSession || targetSession.isAiTitleGenerated) return;
    if (titleGeneratingSessionIdsRef.current.has(targetSessionId)) return;
    if (!isAiProviderConfigured(settings)) return;

    const cleanPrompt = (firstUserPrompt || targetSession.messages.find((m) => m?.role === "user")?.content || "").trim();
    if (!cleanPrompt) return;

    const existingTitles = sessionsRef.current
      .filter((s) => s.id !== targetSessionId)
      .map((s) => s.title?.trim())
      .filter((title): title is string => Boolean(title) && title !== "Luno AI Chat");

    titleAbortControllersRef.current.get(targetSessionId)?.abort();
    const abortController = new AbortController();
    titleAbortControllersRef.current.set(targetSessionId, abortController);
    titleGeneratingSessionIdsRef.current.add(targetSessionId);

    try {
      const generatedTitle = await generateAiChatTitle(
        settings,
        cleanPrompt,
        assistantReply,
        lang,
        abortController.signal,
        existingTitles
      );
      if (abortController.signal.aborted) return;
      applySessionTitleUpdate(targetSessionId, generatedTitle, true);
    } catch {
      // Keep the user's first question as the fallback chat title if AI title generation fails
    } finally {
      titleGeneratingSessionIdsRef.current.delete(targetSessionId);
      if (titleAbortControllersRef.current.get(targetSessionId) === abortController) {
        titleAbortControllersRef.current.delete(targetSessionId);
      }
    }
  };

  const applySessionMessagesUpdate = (
    targetSessionId: string,
    updater: (prevMessages: MessageItem[]) => MessageItem[]
  ) => {
    setSessions((prevSessions) => {
      const existing = prevSessions.find((s) => s.id === targetSessionId);
      if (!existing) return prevSessions;

      const nextMessages = updater(existing.messages);
      if (nextMessages === existing.messages) return prevSessions;

      let title = existing.title;
      if (!title || title === "Luno AI Chat") {
        const firstUserMsg = nextMessages.find((m) => m?.role === "user");
        if (firstUserMsg?.content) {
          title = formatFallbackChatTitle(firstUserMsg.content);
        }
      }

      const updatedSession: ChatSession = {
        ...existing,
        title: title || existing.title || "Luno AI Chat",
        messages: nextMessages,
        updatedAt: Date.now(),
      };

      const nextSessions = prevSessions
        .map((s) => (s.id === targetSessionId ? updatedSession : s))
        .sort(compareChatSessions);
      sessionsRef.current = nextSessions;
      return nextSessions;
    });

    if (currentSessionIdRef.current === targetSessionId) {
      setMessages(updater);
    }
  };

  const createSessionWithMessage = (initialMessage: MessageItem): string => {
    const targetSessionId = createUniqueSessionId(sessionsRef.current);
    const title = formatFallbackChatTitle(initialMessage.content);
    const now = Date.now();
    const newSession: ChatSession = {
      id: targetSessionId,
      title,
      isAiTitleGenerated: false,
      createdAt: Number(targetSessionId) || now,
      updatedAt: now,
      messages: [initialMessage],
    };

    currentSessionIdRef.current = targetSessionId;
    setCurrentSessionId(targetSessionId);
    setMessages([initialMessage]);
    const nextSessions = [
      newSession,
      ...sessionsRef.current.filter((s) => s.id !== targetSessionId),
    ].sort(compareChatSessions);
    sessionsRef.current = nextSessions;
    setSessions(nextSessions);

    try {
      localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, targetSessionId);
    } catch {
      /* ignore */
    }
    return targetSessionId;
  };

  const handleNewChat = () => {
    setEditingUserMsgId(null);
    currentSessionIdRef.current = null;
    setCurrentSessionId(null);
    setMessages([]);
    setAttachedFiles([]);
    try {
      localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, "new");
    } catch {
      /* ignore */
    }
  };

  const handleSelectSession = (session: ChatSession) => {
    const latestSession = sessionsRef.current.find((s) => s.id === session.id) ?? session;
    setEditingUserMsgId(null);
    currentSessionIdRef.current = latestSession.id;
    setCurrentSessionId(latestSession.id);
    setMessages(latestSession.messages);
    setAttachedFiles([]);
    try {
      localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, latestSession.id);
    } catch {
      /* ignore */
    }
  };

  const handleTogglePinSession = (sessionId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSessions((prevSessions) => {
      const target = prevSessions.find((s) => s.id === sessionId);
      if (!target) return prevSessions;

      const nextIsPinned = !target.isPinned;
      const maxPinnedAt = prevSessions.reduce(
        (max, s) =>
          s.isPinned && typeof s.pinnedAt === "number" && s.pinnedAt > max
            ? s.pinnedAt
            : max,
        0
      );
      const nextPinnedAt = nextIsPinned ? Math.max(Date.now(), maxPinnedAt + 1) : undefined;

      const nextSessions = prevSessions
        .map((s) => {
          if (s.id !== sessionId) return s;
          if (nextIsPinned) {
            return { ...s, isPinned: true, pinnedAt: nextPinnedAt };
          }
          const { isPinned: _omitPinned, pinnedAt: _omitPinnedAt, ...rest } = s;
          return rest;
        })
        .sort(compareChatSessions);
      sessionsRef.current = nextSessions;
      return nextSessions;
    });
  };

  const requestDeleteSession = (session: ChatSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSessionToDelete({ id: session.id, title: session.title || "Luno AI Chat" });
  };

  const handleDeleteSession = (sessionId: string) => {
    const controller = sessionAbortControllersRef.current.get(sessionId);
    if (controller) {
      controller.abort();
      sessionAbortControllersRef.current.delete(sessionId);
    }
    const titleController = titleAbortControllersRef.current.get(sessionId);
    if (titleController) {
      titleController.abort();
      titleAbortControllersRef.current.delete(sessionId);
    }
    titleGeneratingSessionIdsRef.current.delete(sessionId);
    setGeneratingBySession((prev) => {
      if (!(sessionId in prev)) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
    dismissFreeTierImageNotice(sessionId);
    dismissPaidVideoNotice(sessionId);
    sessionAttachmentsCacheRef.current.delete(sessionId);

    const targetSession = sessionsRef.current.find((s) => s.id === sessionId);
    if (targetSession) {
      for (const m of targetSession.messages || []) {
        messageAttachmentsCacheRef.current.delete(m.id);
      }
    }
    if (targetSession && typeof indexedDB !== "undefined") {
      for (const m of targetSession.messages || []) {
        for (const img of m.generatedImages || []) {
          void deleteImageFromIndexedDb(img.id);
        }
        for (const vid of m.generatedVideos || []) {
          void deleteImageFromIndexedDb(vid.id);
        }
      }
    }

    const nextSessions = sessionsRef.current.filter((s) => s.id !== sessionId);
    sessionsRef.current = nextSessions;
    setSessions(nextSessions);

    if (currentSessionIdRef.current === sessionId) {
      setEditingUserMsgId(null);
      if (nextSessions.length > 0) {
        currentSessionIdRef.current = nextSessions[0].id;
        setCurrentSessionId(nextSessions[0].id);
        setMessages(nextSessions[0].messages);
        try {
          localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, nextSessions[0].id);
        } catch {
          /* ignore */
        }
      } else {
        currentSessionIdRef.current = null;
        setCurrentSessionId(null);
        setMessages([]);
        try {
          localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, "new");
        } catch {
          /* ignore */
        }
      }
    }
  };

  const handleConfirmDeleteSession = () => {
    if (!sessionToDelete) return;
    const targetId = sessionToDelete.id;
    setSessionToDelete(null);
    handleDeleteSession(targetId);
  };

  const requestClearAllHistory = () => {
    if (sessionsRef.current.length === 0) return;
    setClearAllHistoryDialogOpen(true);
  };

  const handleClearAllHistory = () => {
    setClearAllHistoryDialogOpen(false);
    sessionAbortControllersRef.current.forEach((controller) => controller.abort());
    sessionAbortControllersRef.current.clear();
    titleAbortControllersRef.current.forEach((controller) => controller.abort());
    titleAbortControllersRef.current.clear();
    titleGeneratingSessionIdsRef.current.clear();
    setGeneratingBySession({});
    setFreeTierNoticeBySession({});
    setPaidVideoNoticeBySession({});
    sessionAttachmentsCacheRef.current.clear();
    messageAttachmentsCacheRef.current.clear();
    activePdfExtractCacheRef.current.clear();

    if (typeof indexedDB !== "undefined") {
      for (const s of sessionsRef.current) {
        for (const m of s.messages || []) {
          for (const img of m.generatedImages || []) {
            void deleteImageFromIndexedDb(img.id);
          }
          for (const vid of m.generatedVideos || []) {
            void deleteImageFromIndexedDb(vid.id);
          }
        }
      }
    }
    sessionsRef.current = [];
    setSessions([]);
    currentSessionIdRef.current = null;
    setCurrentSessionId(null);
    setMessages([]);
    setResolvedImageUrls({});
    setFailedImageIds({});
    setResolvedVideoUrls({});
    setFailedVideoIds({});
    attemptedVideoIdsRef.current.clear();
    try {
      localStorage.removeItem(CHAT_SESSIONS_STORAGE_KEY);
      localStorage.setItem(LAST_ACTIVE_SESSION_STORAGE_KEY, "new");
    } catch {
      /* ignore */
    }
    toast({
      title: t("lunoAi.clearAllSuccessTitle"),
      description: t("lunoAi.clearAllSuccessDesc"),
    });
  };

  useEffect(() => {
    const handleNewChatEvent = () => {
      handleNewChat();
      setIsHistoryRightPanelOpen(false);
    };
    const handleToggleHistoryEvent = () => {
      setIsHistoryRightPanelOpen((prev) => !prev);
    };
    const handleClearHistoryEvent = () => {
      requestClearAllHistory();
    };
    window.addEventListener("luno-ai:new-chat", handleNewChatEvent);
    window.addEventListener("luno-ai:toggle-history", handleToggleHistoryEvent);
    window.addEventListener("luno-ai:clear-history", handleClearHistoryEvent);
    return () => {
      window.removeEventListener("luno-ai:new-chat", handleNewChatEvent);
      window.removeEventListener("luno-ai:toggle-history", handleToggleHistoryEvent);
      window.removeEventListener("luno-ai:clear-history", handleClearHistoryEvent);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("luno-ai:history-state-changed", {
        detail: { isOpen: isHistoryRightPanelOpen },
      })
    );
  }, [isHistoryRightPanelOpen]);

  const resolveWorkspaceNoteFullPath = async (note: Note): Promise<string | null> => {
    const fileName = note.fileName || note.title;
    if (!fileName || typeof window === "undefined") return null;
    const electronAPI = window.electronAPI;
    if (!electronAPI?.getSavedWorkspace) return null;
    try {
      const saved = await electronAPI.getSavedWorkspace();
      const wsFolder = typeof saved === "string" ? saved : saved?.folderPath || saved?.path;
      if (!wsFolder || typeof wsFolder !== "string") return null;
      const relPath = note.folderPath ? `${note.folderPath}/${fileName}` : fileName;
      return `${wsFolder.replace(/[\\/]+$/, "")}/${relPath}`.replace(/\\/g, "/");
    } catch {
      return null;
    }
  };

  const readWorkspaceNoteBinaryBytes = async (note: Note): Promise<Uint8Array | null> => {
    if (isNoteStrictlyLockedForAi(note)) return null;
    const electronAPI = typeof window !== "undefined" ? window.electronAPI : undefined;
    if (electronAPI?.readFileBuffer) {
      const fullPath = await resolveWorkspaceNoteFullPath(note);
      if (fullPath) {
        try {
          const buf = await electronAPI.readFileBuffer(fullPath);
          if (buf instanceof Uint8Array) return buf;
          if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
        } catch {
          /* fall through to Web FS handle */
        }
      }
    }
    try {
      const handle = await getStoredFileHandle(note.id);
      if (handle) {
        const file = await handle.getFile();
        return new Uint8Array(await file.arrayBuffer());
      }
    } catch {
      /* ignore handle errors */
    }
    return null;
  };

  const handleAttachWorkspaceNote = (note: Note) => {
    if (isNoteStrictlyLockedForAi(note)) return;
    const fileName = note.fileName || note.title || "Untitled.md";
    setIsWorkspacePickerOpen(false);

    const isWorkspaceImage =
      note.fileType === "image" ||
      /\.(?:png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i.test(fileName);

    if (isWorkspaceImage) {
      const task = (async () => {
        try {
          let dataUrl =
            typeof note.content === "string" && note.content.startsWith("data:image/")
              ? note.content
              : "";
          if (!dataUrl && window.electronAPI?.readImageDataUrl) {
            const fullPath = await resolveWorkspaceNoteFullPath(note);
            if (fullPath) {
              dataUrl = (await window.electronAPI.readImageDataUrl(fullPath)) || "";
            }
          }
          if (!dataUrl) {
            const bytes = await readWorkspaceNoteBinaryBytes(note);
            if (bytes && bytes.length > 0) {
              const mime = inferImageMimeType(fileName);
              const blob = new Blob([bytes.slice().buffer], { type: mime });
              dataUrl = await blobToDataUrl(blob);
            }
          }
          if (dataUrl) {
            await attachNormalizedImagePayloads([{ dataUrl, fileName }], { fromPaste: false });
          }
        } catch (err) {
          console.warn("Failed attaching workspace image:", fileName, err);
        }
      })();
      pendingFileExtractionsRef.current.add(task);
      void task.finally(() => pendingFileExtractionsRef.current.delete(task));
      toast({
        title: t("lunoAi.attachedTitle"),
        description: t("lunoAi.attachedSuccess", {
          name: getNoteDisplayName(note, settings?.showFileExtensions === true, fileName),
        }),
      });
      return;
    }

    const isBinaryDocNote =
      note.fileType === "binary" ||
      (!note.content?.trim() &&
        /\.(?:pdf|pptx|ppsx|potx|ppt|docx|dotx|docm|doc|xlsx|xlsm|xltx|xls|odp|odt|ods|epub|rtf|zip)$/i.test(
          fileName
        ));

    if (isBinaryDocNote) {
      const task = (async () => {
        try {
          const bytes = await readWorkspaceNoteBinaryBytes(note);
          const extracted =
            bytes && bytes.length > 0
              ? await extractFileBufferForAi(bytes, fileName)
              : extractTextContentForAi(note.content || "", fileName);
          setAttachedFiles((prev) => {
            if (prev.some((f) => (f.noteId && f.noteId === note.id) || f.name === fileName)) {
              return prev;
            }
            const next = [
              ...prev,
              {
                name: fileName,
                content: extracted.previewContent,
                noteId: note.id,
                extracted,
              },
            ];
            attachedFilesRef.current = next;
            return next;
          });
        } catch (err) {
          console.warn("Failed extracting workspace binary document:", fileName, err);
          setAttachedFiles((prev) => {
            if (prev.some((f) => (f.noteId && f.noteId === note.id) || f.name === fileName)) {
              return prev;
            }
            const next = [...prev, { name: fileName, content: note.content || "", noteId: note.id }];
            attachedFilesRef.current = next;
            return next;
          });
        }
      })();
      pendingFileExtractionsRef.current.add(task);
      void task.finally(() => pendingFileExtractionsRef.current.delete(task));
    } else {
      const extracted = extractTextContentForAi(note.content || "", fileName);
      setAttachedFiles((prev) => {
        if (prev.some((f) => (f.noteId && f.noteId === note.id) || f.name === fileName)) return prev;
        const next = [
          ...prev,
          { name: fileName, content: note.content || "", noteId: note.id, extracted },
        ];
        attachedFilesRef.current = next;
        return next;
      });
    }

    toast({
      title: t("lunoAi.attachedTitle"),
      description: t("lunoAi.attachedSuccess", {
        name: getNoteDisplayName(note, settings?.showFileExtensions === true, fileName),
      }),
    });
  };

  const handlePreviewAttachment = (payload: LunoAiAttachmentPreviewPayload) => {
    const matchedNote = payload.noteId
      ? notes.find((n) => n.id === payload.noteId)
      : !payload.dataUrl && payload.content === undefined
        ? notes.find((n) => (n.fileName || n.title) === payload.name)
        : undefined;

    const resolvedPayload: LunoAiAttachmentPreviewPayload = matchedNote
      ? { name: payload.name, noteId: matchedNote.id }
      : payload;

    const hasPreviewableSource = Boolean(
      resolvedPayload.noteId ||
        (resolvedPayload.dataUrl && resolvedPayload.dataUrl.startsWith("data:image/")) ||
        resolvedPayload.content !== undefined
    );

    if (!hasPreviewableSource) {
      toast({
        title: t("lunoAi.attachmentPreviewUnavailableTitle"),
        description: t("lunoAi.attachmentPreviewUnavailableDesc"),
      });
      return;
    }

    if (onPreviewAttachmentInSplit) {
      onPreviewAttachmentInSplit(resolvedPayload);
      return;
    }

    if (resolvedPayload.noteId) {
      lunoAiBridge.openNoteById(resolvedPayload.noteId);
      return;
    }

    if (resolvedPayload.dataUrl) {
      setLightboxImage({
        src: resolvedPayload.dataUrl,
        alt: resolvedPayload.name,
        fileName: resolvedPayload.name,
      });
    }
  };

  const handlePreviewSentAttachment = (msg: MessageItem, name: string, index: number) => {
    const storedByIndex = msg.attachedAttachments?.[index];
    const storedAttachment =
      storedByIndex && storedByIndex.name === name
        ? storedByIndex
        : msg.attachedAttachments?.find((item) => item.name === name);

    if (storedAttachment) {
      handlePreviewAttachment(storedAttachment);
      return;
    }

    const matchedImage = msg.attachedImagePreviews?.find((img) => img.name === name);
    if (matchedImage?.dataUrl) {
      handlePreviewAttachment({ name: matchedImage.name, dataUrl: matchedImage.dataUrl });
      return;
    }

    handlePreviewAttachment({ name });
  };

  useEffect(() => {
    const resizeBox = (el: HTMLTextAreaElement | null, maxPx: number) => {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
    };
    resizeBox(textareaRef.current, isSidebar ? 120 : 150);
    resizeBox(chatInputRef.current, isSidebar ? 108 : 136);
  }, [prompt, messages.length, isSidebar]);

  useEffect(() => {
    if (messages.length > 0) {
      chatBottomRef.current?.scrollIntoView?.({
        behavior: streamingAssistantId ? "auto" : getScrollBehavior(),
      });
    }
  }, [messages, isGenerating, streamingAssistantId]);

  useEffect(() => {
    if (settings.aiProvider === "ollama") {
      void warmUpOllamaModel(settings.ollamaBaseUrl, settings.ollamaModel);
    }
  }, [settings.aiProvider, settings.ollamaBaseUrl, settings.ollamaModel]);

  useEffect(() => {
    return () => {
      sessionAbortControllersRef.current.forEach((controller) => controller.abort());
      sessionAbortControllersRef.current.clear();
      titleAbortControllersRef.current.forEach((controller) => controller.abort());
      titleAbortControllersRef.current.clear();
      titleGeneratingSessionIdsRef.current.clear();
    };
  }, []);

  const persistGeneratedImages = async (generatedImages: GeneratedMessageImage[]) => {
    const urlUpdates: Record<string, string> = {};
    const canUseIdb = typeof indexedDB !== "undefined";
    for (const img of generatedImages) {
      if (img.dataUrl) {
        urlUpdates[img.id] = img.dataUrl;
        if (canUseIdb) {
          const blob = dataUrlToBlob(img.dataUrl);
          if (blob) {
            void saveImageToIndexedDb(img.id, blob);
          }
        }
      }
    }
    if (Object.keys(urlUpdates).length > 0) {
      setResolvedImageUrls((prev) => ({ ...prev, ...urlUpdates }));
    }
  };

  const resolveMessageImageSrc = (img: GeneratedMessageImage): string | null => {
    return img.dataUrl || resolvedImageUrls[img.id] || null;
  };

  const resolveImageDataUrlAsync = async (img: GeneratedMessageImage): Promise<string | null> => {
    const immediate = resolveMessageImageSrc(img);
    if (immediate) return immediate;
    try {
      const blob = await getImageFromIndexedDb(img.id);
      if (blob) {
        const dataUrl = await blobToDataUrl(blob);
        setResolvedImageUrls((prev) => ({ ...prev, [img.id]: dataUrl }));
        return dataUrl;
      }
    } catch {
      /* ignore */
    }
    return null;
  };

  const resolveLatestGeneratedImageFromHistory = async (
    historyMsgs: MessageItem[]
  ): Promise<ReferenceImageInput | null> => {
    for (let i = historyMsgs.length - 1; i >= 0; i--) {
      const imgs = historyMsgs[i]?.generatedImages;
      if (imgs && imgs.length > 0) {
        const latest = imgs[0];
        const dataUrl = await resolveImageDataUrlAsync(latest);
        if (dataUrl && dataUrl.startsWith("data:image/")) {
          return {
            dataUrl,
            mimeType: latest.mimeType || "image/jpeg",
            name: latest.alt || "previous-image",
          };
        }
      }
    }
    return null;
  };

  const prepareImagesForNote = async (
    images: GeneratedMessageImage[],
    captionText: string,
    targetFolderPath?: string
  ): Promise<{ markdown: string; htmlContent: string; imagePayload: LunoAiInsertImagePayload } | null> => {
    const savedItems = [];
    for (const img of images) {
      const dataUrl = await resolveImageDataUrlAsync(img);
      if (!dataUrl) continue;
      const saved = await saveAiImageToWorkspaceAttachment({
        dataUrl,
        prompt: img.alt,
        mimeType: img.mimeType,
        targetFolderPath,
      });
      savedItems.push(saved);
    }
    if (savedItems.length === 0) return null;

    const trimmedCaption = captionText.trim();
    const markdownBlocks = savedItems.map((s) => s.markdown).join("\n\n");
    const htmlBlocks = savedItems.map((s) => s.htmlTag).join("\n");
    const fullMarkdown = trimmedCaption ? `${markdownBlocks}\n\n${trimmedCaption}` : markdownBlocks;
    const fullHtml = trimmedCaption ? `${htmlBlocks}\n<p>${trimmedCaption}</p>` : htmlBlocks;

    return {
      markdown: fullMarkdown,
      htmlContent: fullHtml,
      imagePayload: {
        images: savedItems.map((s) => ({
          src: s.src,
          alt: s.alt,
          relativeSrc: s.relativeSrc,
        })),
        captionText: trimmedCaption || undefined,
        htmlContent: fullHtml,
      },
    };
  };

  const persistGeneratedVideos = async (generatedVideos: GeneratedVideoItem[]) => {
    const urlUpdates: Record<string, string> = {};
    const canUseIdb = typeof indexedDB !== "undefined";
    for (const vid of generatedVideos) {
      if (vid.dataUrl) {
        const blob = dataUrlToBlob(vid.dataUrl);
        if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          urlUpdates[vid.id] = URL.createObjectURL(blob);
        } else {
          urlUpdates[vid.id] = vid.dataUrl;
        }
        if (canUseIdb && blob) {
          void saveImageToIndexedDb(vid.id, blob);
        }
      }
    }
    if (Object.keys(urlUpdates).length > 0) {
      setResolvedVideoUrls((prev) => ({ ...prev, ...urlUpdates }));
    }
  };

  const resolveMessageVideoSrc = (vid: GeneratedVideoItem): string | null => {
    return resolvedVideoUrls[vid.id] || vid.dataUrl || null;
  };

  const resolveVideoSrcAsync = async (vid: GeneratedVideoItem): Promise<string | null> => {
    const immediate = resolveMessageVideoSrc(vid);
    if (immediate) return immediate;
    try {
      const blob = await getImageFromIndexedDb(vid.id);
      if (blob) {
        const url =
          typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(blob)
            : await blobToDataUrl(blob);
        setResolvedVideoUrls((prev) => ({ ...prev, [vid.id]: url }));
        return url;
      }
    } catch {
      /* ignore */
    }
    return null;
  };

  const prepareVideosForNote = async (
    videos: GeneratedVideoItem[],
    captionText: string,
    targetFolderPath?: string
  ): Promise<{ markdown: string; htmlContent: string } | null> => {
    const savedItems = [];
    for (const vid of videos) {
      const src = await resolveVideoSrcAsync(vid);
      if (!src) continue;
      const saved = await saveAiVideoToWorkspaceAttachment({
        src,
        title: vid.title,
        mimeType: vid.mimeType,
        targetFolderPath,
      });
      savedItems.push(saved);
    }
    if (savedItems.length === 0) return null;

    const trimmedCaption = (captionText || "").trim();
    const mdParts = savedItems.map((s) => s.markdown);
    if (trimmedCaption) mdParts.push(trimmedCaption);
    const htmlParts = savedItems.map((s) => s.htmlTag);
    if (trimmedCaption) htmlParts.push(`<p>${sanitizeHtml(trimmedCaption)}</p>`);

    return {
      markdown: mdParts.join("\n\n"),
      htmlContent: htmlParts.join("\n"),
    };
  };

  const handleOpenInsertModalForMessage = (msg: MessageItem) => {
    setInsertTextContent(msg.content || "");
    setInsertImagesPayload(msg.generatedImages && msg.generatedImages.length > 0 ? msg.generatedImages : undefined);
    setInsertVideosPayload(msg.generatedVideos && msg.generatedVideos.length > 0 ? msg.generatedVideos : undefined);
    setSearchInsertNoteQuery("");
    setIsInsertModalOpen(true);
  };

  const handleOpenCreateNoteModalForMessage = (msg: MessageItem) => {
    const hasImages = Boolean(msg.generatedImages && msg.generatedImages.length > 0);
    const hasVideos = Boolean(msg.generatedVideos && msg.generatedVideos.length > 0);
    const seedText =
      msg.content ||
      msg.generatedVideos?.[0]?.title ||
      msg.generatedImages?.[0]?.alt ||
      (hasVideos ? "AI_Generated_Video" : "AI_Generated_Image");
    const fullDefaultName = extractDefaultFileName(seedText);
    const baseName = fullDefaultName.replace(/\.(md|html|txt)$/i, "");
    setCreateNoteContent(msg.content || "");
    setCreateNoteImages(hasImages ? msg.generatedImages : undefined);
    setCreateNoteVideos(hasVideos ? msg.generatedVideos : undefined);
    setCreateNoteFileName(baseName || "Untitled");
    setCreateNoteFileExt("md");
    setIsCreateNoteModalOpen(true);
  };

  const handleConfirmInsertToNote = async (targetNote: Note) => {
    if (isPreparingInsert) return;
    if (insertVideosPayload && insertVideosPayload.length > 0) {
      setIsPreparingInsert(true);
      try {
        const prepared = await prepareVideosForNote(insertVideosPayload, insertTextContent, targetNote.folderPath);
        if (!prepared) {
          toast({
            title: t("common.error"),
            description: t("lunoAi.videoInsertError"),
          });
          return;
        }
        if (onInsertToSelectedNote) {
          onInsertToSelectedNote(targetNote.id, prepared.markdown);
        } else if (onInsertToActiveNote) {
          onInsertToActiveNote(prepared.markdown);
        }
        setIsInsertModalOpen(false);
        setInsertVideosPayload(undefined);
      } finally {
        setIsPreparingInsert(false);
      }
      return;
    }

    if (insertImagesPayload && insertImagesPayload.length > 0) {
      setIsPreparingInsert(true);
      try {
        const prepared = await prepareImagesForNote(insertImagesPayload, insertTextContent, targetNote.folderPath);
        if (!prepared) {
          toast({
            title: t("common.error"),
            description: t("lunoAi.imageInsertError"),
          });
          return;
        }
        if (onInsertToSelectedNote) {
          onInsertToSelectedNote(targetNote.id, prepared.markdown, prepared.imagePayload);
        } else if (onInsertToActiveNote) {
          onInsertToActiveNote(prepared.markdown, prepared.imagePayload);
        }
        setIsInsertModalOpen(false);
        setInsertImagesPayload(undefined);
      } finally {
        setIsPreparingInsert(false);
      }
      return;
    }

    if (onInsertToSelectedNote) {
      onInsertToSelectedNote(targetNote.id, insertTextContent);
    } else if (onInsertToActiveNote) {
      onInsertToActiveNote(insertTextContent);
    }
    setIsInsertModalOpen(false);
  };

  const handleConfirmCreateNewNote = async () => {
    if (!onCreateNewNote || isPreparingInsert) return;
    const cleanName = createNoteFileName.trim() || "Untitled";
    const baseName = cleanName.replace(/\.(md|html|txt)$/i, "");
    const fullFileName = `${baseName}.${createNoteFileExt}`;

    if (createNoteVideos && createNoteVideos.length > 0) {
      setIsPreparingInsert(true);
      try {
        const prepared = await prepareVideosForNote(createNoteVideos, createNoteContent, "");
        if (!prepared) {
          toast({
            title: t("common.error"),
            description: t("lunoAi.videoInsertError"),
          });
          return;
        }
        const finalContent = createNoteFileExt === "html" ? prepared.htmlContent : prepared.markdown;
        onCreateNewNote(fullFileName, finalContent);
        setIsCreateNoteModalOpen(false);
        setCreateNoteVideos(undefined);
      } finally {
        setIsPreparingInsert(false);
      }
      return;
    }

    if (createNoteImages && createNoteImages.length > 0) {
      setIsPreparingInsert(true);
      try {
        const prepared = await prepareImagesForNote(createNoteImages, createNoteContent, "");
        if (!prepared) {
          toast({
            title: t("common.error"),
            description: t("lunoAi.imageInsertError"),
          });
          return;
        }
        const finalContent = createNoteFileExt === "html" ? prepared.htmlContent : prepared.markdown;
        onCreateNewNote(fullFileName, finalContent);
        setIsCreateNoteModalOpen(false);
        setCreateNoteImages(undefined);
      } finally {
        setIsPreparingInsert(false);
      }
      return;
    }

    onCreateNewNote(fullFileName, createNoteContent);
    setIsCreateNoteModalOpen(false);
  };

  const handleCopyGeneratedImage = async (msgId: string, img: GeneratedMessageImage) => {
    const src = await resolveImageDataUrlAsync(img);
    if (!src) {
      toast({
        title: t("common.error"),
        description: t("common.copyFailed"),
      });
      return;
    }
    const ok = await copyImageToClipboard(src);
    if (ok) {
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      toast({
        title: t("common.error"),
        description: t("common.copyFailed"),
      });
    }
  };

  const handleDownloadGeneratedImage = async (img: GeneratedMessageImage) => {
    const src = await resolveImageDataUrlAsync(img);
    if (!src) return;
    const ext = img.mimeType?.includes("jpeg") ? "jpg" : img.mimeType?.includes("webp") ? "webp" : "png";
    const slug = truncateAtWordBoundary(img.alt || "luno-ai-image", 48)
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, "_") || "luno-ai-image";
    downloadMediaFile(src, `${slug}.${ext}`);
  };

  const handleDownloadGeneratedVideo = async (vid: GeneratedVideoItem) => {
    const src = await resolveVideoSrcAsync(vid);
    if (!src) return;
    const ext = vid.mimeType?.includes("webm") ? "webm" : "mp4";
    const slug = truncateAtWordBoundary(vid.title || "luno-ai-video", 48)
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, "_") || "luno-ai-video";
    downloadMediaFile(src, `${slug}.${ext}`);
  };

  const handleAiErrorNotification = (
    error: unknown,
    fallbackMessage: string,
    targetSessionId?: string | null
  ) => {
    if (error instanceof VideoPaidKeyRequiredError) {
      if (targetSessionId) {
        setPaidVideoNoticeBySession((prev) => ({
          ...prev,
          [targetSessionId]: { triedPollinations: error.triedPollinations },
        }));
      }
      toast({
        title: t("lunoAi.videoPaidKeyTitle"),
        description: t("lunoAi.videoPaidKeyToastDesc"),
      });
      return;
    }
    if (error instanceof GeminiFreeTierImageError) {
      if (targetSessionId) {
        setFreeTierNoticeBySession((prev) => ({ ...prev, [targetSessionId]: true }));
      }
      toast({
        title: t("lunoAi.imageFreeTierTitle"),
        description: t("lunoAi.imageFreeTierToastDesc"),
      });
      return;
    }
    const errorMsg = error instanceof Error ? error.message : fallbackMessage;
    toast({
      title: t("lunoAi.generationErrorTitle"),
      description: errorMsg,
    });
  };

  const isViewingTargetChat = (targetSessionId: string): boolean => {
    if (!isViewVisibleRef.current) return false;
    if (isSidebar && isHistoryRightPanelOpenRef.current) return false;
    return currentSessionIdRef.current === targetSessionId;
  };

  const notifyBackgroundReplyReady = (
    targetSessionId: string,
    options?: { isImage?: boolean; isVideo?: boolean }
  ): boolean => {
    if (isViewingTargetChat(targetSessionId)) {
      return false;
    }
    const targetSession = sessionsRef.current.find((s) => s.id === targetSessionId);
    if (!targetSession) {
      return false;
    }
    const rawTitle = (targetSession.title || "").trim();
    const displayTitle =
      rawTitle && rawTitle !== "Luno AI Chat"
        ? truncateAtWordBoundary(rawTitle, 48)
        : t("lunoAi.title");

    toast({
      title: options?.isVideo
        ? t("lunoAi.videoReadyTitle")
        : options?.isImage
          ? t("lunoAi.imageReadyTitle")
          : t("lunoAi.replyReadyTitle"),
      description: options?.isVideo
        ? t("lunoAi.videoReadyDesc", { title: displayTitle })
        : options?.isImage
          ? t("lunoAi.imageReadyDesc", { title: displayTitle })
          : t("lunoAi.replyReadyDesc", { title: displayTitle }),
      action: (
        <ToastAction
          altText={t("lunoAi.openReplyChat")}
          onClick={() => {
            const latest = sessionsRef.current.find((s) => s.id === targetSessionId);
            if (latest) {
              handleSelectSession(latest);
            }
            if (isSidebar) {
              setIsHistoryRightPanelOpen(false);
            }
            onFocusAiViewRef.current?.();
          }}
        >
          {t("lunoAi.openReplyChat")}
        </ToastAction>
      ),
    });
    return true;
  };

  const handleStopGeneration = () => {
    const targetSessionId = currentSessionIdRef.current;
    if (targetSessionId) {
      sessionAbortControllersRef.current.get(targetSessionId)?.abort();
      titleAbortControllersRef.current.get(targetSessionId)?.abort();
    }
    const phase = lunoAgentRunner.getState().phase;
    if (phase === "planning" || phase === "acting" || phase === "observing") {
      lunoAgentRunner.abort();
    }
  };

  const executeStreamingChatTurn = async (params: {
    targetSessionId: string;
    runId: number;
    historyForApi: MessageItem[];
    promptText: string;
    attachedContext?: string;
    attachedImages?: ReferenceImageInput[];
    attachedDocuments?: AttachedBinaryDocumentInput[];
    agentMode?: boolean;
    modelStyle?: "smart" | "fast" | "creative";
    fallbackErrorMessage: string;
    onComplete?: () => void;
  }): Promise<{ completed: boolean; result?: string }> => {
    const { targetSessionId, runId } = params;
    const effectiveAgentMode = params.agentMode ?? isAgentMode;
    const effectiveModelStyle = params.modelStyle ?? model;
    const releaseAutoAgentCursor =
      effectiveAgentMode && !isAgentMode
        ? agentCursorController.beginAutoAgentTurn()
        : null;
    let startedAgentRun = false;
    sessionAbortControllersRef.current.get(targetSessionId)?.abort();
    const abortController = new AbortController();
    sessionAbortControllersRef.current.set(targetSessionId, abortController);

    const assistantMsgId = (Date.now() + 1).toString();
    const initialModelLabel =
      settings.aiProvider === "ollama" && settings.ollamaModel && settings.ollamaModel !== "auto"
        ? settings.ollamaModel
        : undefined;

    let latestVisibleText = "";
    let displayedLength = 0;
    let hasInsertedBubble = false;
    let hasReceivedDynamicStatus = false;
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    let flushRafId: number | null = null;
    let lastFrameTs = 0;
    let charCarry = 0;
    let lastArrivalTs = 0;
    let emaCharsPerSec = 58;

    const advanceGraphemeSafe = (text: string, fromIdx: number, step: number): number => {
      let next = Math.min(text.length, fromIdx + step);
      while (next < text.length) {
        const code = text.charCodeAt(next);
        const isThaiCombining =
          code === 0x0e31 ||
          (code >= 0x0e34 && code <= 0x0e3a) ||
          (code >= 0x0e47 && code <= 0x0e4e);
        const isLowSurrogate = code >= 0xdc00 && code <= 0xdfff;
        if (isThaiCombining || isLowSurrogate) {
          next += 1;
        } else {
          break;
        }
      }
      return next;
    };
    let slowWaitTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      slowWaitTimer = null;
      if (abortController.signal.aborted || hasInsertedBubble || hasReceivedDynamicStatus) return;
      setSessionGenerationStatus(
        targetSessionId,
        runId,
        settings.aiProvider === "ollama"
          ? { stage: "still_processing_local" }
          : { stage: "writing_reply" }
      );
    }, 2600);

    const cancelPendingFlush = () => {
      if (slowWaitTimer) {
        clearTimeout(slowWaitTimer);
        slowWaitTimer = null;
      }
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (flushRafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(flushRafId);
        flushRafId = null;
      }
      lastFrameTs = 0;
      charCarry = 0;
    };

    const flushPartialText = (snapshot: string, syncSessionsState = false) => {
      if (syncSessionsState) {
        applySessionMessagesUpdate(targetSessionId, (prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
        );
        return;
      }
      // Fast path during live streaming: update ref + active messages directly without
      // cloning/sorting the entire sessions history array on every frame.
      sessionsRef.current = sessionsRef.current.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, content: snapshot } : m
              ),
            }
          : s
      );
      if (currentSessionIdRef.current === targetSessionId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
        );
      }
    };

    try {
      const liveContext = lunoAiBridge.getLiveContextSnapshot();
      let activeDocumentContext = lunoAiBridge.getActiveDocumentContext(params.promptText);
      const effectiveAttachedDocuments = params.attachedDocuments ? [...params.attachedDocuments] : [];
      const effectiveAttachedImages = params.attachedImages ? [...params.attachedImages] : [];

      // Enrich currently open unlocked PDF with real extracted page text (and native PDF for scanned files)
      if (activeDocumentContext && activeDocumentContext.format === "pdf") {
        const activePdfNote = notes.find((n) => n.id === activeDocumentContext?.noteId);
        if (activePdfNote && !isNoteStrictlyLockedForAi(activePdfNote)) {
          const cacheKey = `${activePdfNote.id}:${activePdfNote.updatedAt || 0}:${activePdfNote.fileSize || 0}`;
          let extractedPdf = activePdfExtractCacheRef.current.get(cacheKey);
          if (!extractedPdf) {
            const pdfBytes = await readWorkspaceNoteBinaryBytes(activePdfNote);
            if (pdfBytes && pdfBytes.length > 0) {
              extractedPdf = await extractFileBufferForAi(
                pdfBytes,
                activePdfNote.fileName || activeDocumentContext.fileName
              );
              if (activePdfExtractCacheRef.current.size >= 8) {
                const oldestKey = activePdfExtractCacheRef.current.keys().next().value;
                if (oldestKey) activePdfExtractCacheRef.current.delete(oldestKey);
              }
              activePdfExtractCacheRef.current.set(cacheKey, extractedPdf);
            }
          }
          if (extractedPdf) {
            const providerId = settings.aiProvider === "ollama" ? "ollama" : "gemini";
            const pdfContextSlice = buildSmartAttachedFilesContext(
              [extractedPdf],
              params.promptText,
              {
                provider: providerId,
                maxTotalChars: providerId === "ollama" ? 4200 : 28000,
              }
            );
            if (pdfContextSlice) {
              activeDocumentContext = {
                ...activeDocumentContext,
                formattedBlock: `${activeDocumentContext.formattedBlock.replace("</luno_active_document>", "")}\nExtracted PDF Content:\n${pdfContextSlice}\n</luno_active_document>`,
              };
            }
            if (
              providerId === "gemini" &&
              extractedPdf.nativeBinary &&
              effectiveAttachedDocuments.length < 2
            ) {
              effectiveAttachedDocuments.push({
                mimeType: extractedPdf.nativeBinary.mimeType,
                data: extractedPdf.nativeBinary.data,
                name: extractedPdf.nativeBinary.name,
              });
            } else if (
              extractedPdf.supplementaryImages &&
              extractedPdf.supplementaryImages.length > 0 &&
              effectiveAttachedImages.length < MAX_ATTACHED_IMAGES
            ) {
              const room = MAX_ATTACHED_IMAGES - effectiveAttachedImages.length;
              for (const img of extractedPdf.supplementaryImages.slice(0, room)) {
                effectiveAttachedImages.push({
                  dataUrl: img.dataUrl,
                  mimeType: img.mimeType,
                  name: img.name,
                });
              }
            }
          }
        }
      }

      const projectContext = lunoAiBridge.getFolderProjectContext();
      const actionsEnabled = settings.aiAppActionsEnabled !== false;
      const canGenerateInlineImage =
        Boolean(settings.geminiApiKey && settings.geminiApiKey.trim()) ||
        settings.autoFallbackImageToPollinations !== false;

      const ensureAgentRunStarted = () => {
        if (!effectiveAgentMode || startedAgentRun) return;
        startedAgentRun = true;
        const agentSignal = lunoAgentRunner.startRun();
        agentSignal.addEventListener("abort", () => abortController.abort(), { once: true });
      };

      const runtimeContext: AiChatRuntimeContext = {
        liveContext,
        activeDocumentContext,
        projectContext,
        ...(effectiveAttachedImages.length > 0
          ? { attachedImages: effectiveAttachedImages }
          : {}),
        ...(effectiveAttachedDocuments.length > 0
          ? { attachedDocuments: effectiveAttachedDocuments }
          : {}),
        actionsEnabled,
        agentMode: effectiveAgentMode,
        openBrowserSearchOrUrl: lunoAiBridge.openBrowserSearchOrUrl,
        readBrowserPage: lunoAiBridge.readBrowserPage,
        clickBrowserElement: lunoAiBridge.clickBrowserElement,
        waitAndClickBrowserElement: lunoAiBridge.waitAndClickBrowserElement,
        typeInBrowser: lunoAiBridge.typeInBrowser,
        scrollBrowser: lunoAiBridge.scrollBrowser,
        searchUnlockedNotes: lunoAiBridge.searchUnlockedNotes,
        readUnlockedNotes: lunoAiBridge.readUnlockedNotes,
        extractPendingTasks: lunoAiBridge.extractPendingTasks,
        suggestNoteLinksAndTags: lunoAiBridge.suggestNoteLinksAndTags,
        getNoteVersionDiff: lunoAiBridge.getNoteVersionDiff,
        customFontNames: lunoAiBridge.getCustomFontNames(),
        previewProposedActions: actionsEnabled ? lunoAiBridge.classifyProposals : undefined,
        ...(canGenerateInlineImage
          ? {
              generateImage: async (imgParams) => {
                try {
                  const res = await executeAiImageGeneration(settings, imgParams.prompt, {
                    aspectRatio: imgParams.aspectRatio || imageAspectRatio,
                    referenceImages: params.attachedImages,
                    history: buildImageHistoryItems(params.historyForApi),
                    lang,
                    signal: abortController.signal,
                    onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
                  });
                  setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_image" });
                  await persistGeneratedImages(res.images);
                  return {
                    ok: true,
                    images: res.images,
                    modelUsed: res.modelUsed,
                    fallbackFrom: res.fallbackFrom,
                    fallbackReason: res.fallbackReason,
                    referenceImagesOmitted: res.referenceImagesOmitted,
                    imageTitle: res.imageTitle,
                  };
                } catch (err) {
                  if (isAbortError(err) || abortController.signal.aborted) {
                    throw err;
                  }
                  if (err instanceof GeminiFreeTierImageError) {
                    setFreeTierNoticeBySession((prev) => ({ ...prev, [targetSessionId]: true }));
                  }
                  return {
                    ok: false,
                    error: err instanceof Error ? err.message : "Failed to generate image",
                  };
                }
              },
            }
          : {}),
      };

      const {
        result,
        modelUsed,
        fallbackFrom,
        fallbackReason,
        downgradedFrom,
        downgradeReason,
        proposedActions,
        citedNotes,
        followUpSuggestions,
        generatedImages: inlineGeneratedImages,
        imageAspectRatio: inlineImageAspectRatio,
        imageModelUsed: inlineImageModelUsed,
        imageFallbackFrom: inlineImageFallbackFrom,
        imageFallbackReason: inlineImageFallbackReason,
        imageReferenceImagesOmitted: inlineImageRefOmitted,
      } = await executeAiChatHistory(
        settings,
        params.historyForApi,
        params.promptText,
        params.attachedContext,
        effectiveModelStyle,
        lang,
        {
          signal: abortController.signal,
          onStatus: (statusEvent) => {
            if (abortController.signal.aborted) return;
            if (
              statusEvent.stage === "tool" ||
              statusEvent.stage === "switching_model" ||
              statusEvent.stage === "fallback_ollama" ||
              statusEvent.stage === "retrying_action" ||
              statusEvent.stage === "writing_reply"
            ) {
              hasReceivedDynamicStatus = true;
              if (slowWaitTimer) {
                clearTimeout(slowWaitTimer);
                slowWaitTimer = null;
              }
            }
            if (effectiveAgentMode && statusEvent.stage === "tool") {
              ensureAgentRunStarted();
              lunoAgentRunner.pushStep(
                statusEvent.toolName,
                statusEvent.toolName.replace(/_/g, " ")
              );
            }
            setSessionGenerationStatus(targetSessionId, runId, statusEvent);
          },
          onToken: (visibleText) => {
            if (abortController.signal.aborted) return;
            if (!visibleText) return;

            const nowMs =
              typeof performance !== "undefined" && typeof performance.now === "function"
                ? performance.now()
                : Date.now();

            const scheduleSmoothPump = () => {
              if (flushRafId !== null || flushTimer !== null) return;
              const pumpStep = (frameTs?: number) => {
                flushRafId = null;
                flushTimer = null;
                if (abortController.signal.aborted) return;
                if (displayedLength >= latestVisibleText.length) {
                  lastFrameTs = 0;
                  charCarry = 0;
                  return;
                }
                const backlog = latestVisibleText.length - displayedLength;
                if (settings.enableAnimations === false) {
                  displayedLength = latestVisibleText.length;
                  lastFrameTs = 0;
                  charCarry = 0;
                  flushPartialText(latestVisibleText, false);
                  return;
                }
                const currentTs =
                  typeof frameTs === "number"
                    ? frameTs
                    : typeof performance !== "undefined" && typeof performance.now === "function"
                      ? performance.now()
                      : Date.now();
                const dtMs =
                  lastFrameTs > 0 ? Math.max(8, Math.min(50, currentTs - lastFrameTs)) : 16.67;
                lastFrameTs = currentTs;

                // Velocity-adaptive pacing: glide smoothly across bursty SSE intervals
                // while ramping up seamlessly whenever backlog grows.
                const baseCruiseRate = Math.max(36, Math.min(130, emaCharsPerSec * 0.85));
                const tailScale = backlog < 28 ? 0.72 : 1;
                const backlogPressureRate =
                  backlog > 360 ? backlog / 0.45 : backlog > 140 ? backlog / 0.85 : 0;
                const targetCharsPerSec = Math.max(
                  30,
                  Math.max(baseCruiseRate * tailScale, backlogPressureRate)
                );

                charCarry += targetCharsPerSec * (dtMs / 1000);
                const wholeStep = Math.floor(charCarry);
                if (wholeStep >= 1) {
                  charCarry -= wholeStep;
                  displayedLength = advanceGraphemeSafe(
                    latestVisibleText,
                    displayedLength,
                    Math.min(wholeStep, backlog)
                  );
                  flushPartialText(latestVisibleText.slice(0, displayedLength), false);
                }

                if (displayedLength < latestVisibleText.length) {
                  scheduleSmoothPump();
                } else {
                  lastFrameTs = 0;
                  charCarry = 0;
                }
              };
              if (typeof requestAnimationFrame === "function") {
                flushRafId = requestAnimationFrame(pumpStep);
              } else {
                flushTimer = setTimeout(() => pumpStep(), 16);
              }
            };

            if (!hasInsertedBubble) {
              hasInsertedBubble = true;
              latestVisibleText = visibleText;
              lastArrivalTs = nowMs;
              if (slowWaitTimer) {
                clearTimeout(slowWaitTimer);
                slowWaitTimer = null;
              }
              setSessionStreamingId(targetSessionId, runId, assistantMsgId);
              const initialLen =
                settings.enableAnimations === false || visibleText.length <= 6
                  ? visibleText.length
                  : advanceGraphemeSafe(visibleText, 0, Math.min(4, visibleText.length));
              displayedLength = initialLen;
              applySessionMessagesUpdate(targetSessionId, (prev) => [
                ...prev,
                {
                  id: assistantMsgId,
                  role: "assistant",
                  content: visibleText.slice(0, initialLen),
                  timestamp: Date.now(),
                  modelUsed: initialModelLabel,
                },
              ]);
              if (displayedLength < visibleText.length) {
                scheduleSmoothPump();
              }
              return;
            }

            // Detect when a genuinely unrelated stream (e.g. mid-stream model failover) replaces earlier text
            const prevDisplayed = latestVisibleText.slice(0, displayedLength);
            const isFreshStreamReplacement =
              prevDisplayed.length >= 4 &&
              !visibleText.startsWith(prevDisplayed) &&
              !prevDisplayed.startsWith(visibleText);

            const prevLatestLen = latestVisibleText.length;
            latestVisibleText = visibleText;
            if (isFreshStreamReplacement) {
              cancelPendingFlush();
              lastArrivalTs = nowMs;
              emaCharsPerSec = 58;
              displayedLength =
                settings.enableAnimations === false || visibleText.length <= 6
                  ? visibleText.length
                  : advanceGraphemeSafe(visibleText, 0, Math.min(4, visibleText.length));
              flushPartialText(visibleText.slice(0, displayedLength), false);
              if (displayedLength < visibleText.length) {
                scheduleSmoothPump();
              }
              return;
            }

            // Ignore tiny trailing whitespace trims without wiping displayed text
            if (visibleText.length <= displayedLength) {
              return;
            }

            const deltaChars = visibleText.length - prevLatestLen;
            if (deltaChars > 0) {
              if (lastArrivalTs > 0) {
                const gapSec = Math.max(0.08, Math.min(4.0, (nowMs - lastArrivalTs) / 1000));
                const instantRate = Math.max(28, Math.min(420, deltaChars / gapSec));
                emaCharsPerSec = emaCharsPerSec * 0.68 + instantRate * 0.32;
              }
              lastArrivalTs = nowMs;
            }

            scheduleSmoothPump();
          },
        },
        runtimeContext
      );

      cancelPendingFlush();
      setSessionStreamingId(targetSessionId, runId, null);

      let resolvedActions: ValidatedAiAction[] | undefined;
      if (actionsEnabled && proposedActions && proposedActions.length > 0) {
        const classified = lunoAiBridge.classifyProposals(proposedActions);
        const hasAutoExecute = classified.some((item) => item.tier === 0 && item.status === "executed");
        if (hasAutoExecute) {
          setSessionGenerationStatus(targetSessionId, runId, { stage: "applying_actions" });
        }
        const processed: ValidatedAiAction[] = [];
        const hasAutoExec = classified.some((item) => item.tier === 0 && item.status === "executed");
        if (effectiveAgentMode && hasAutoExec) {
          ensureAgentRunStarted();
        }
        for (const item of classified) {
          if (item.tier === 0 && item.status === "executed") {
            const step = effectiveAgentMode
              ? lunoAgentRunner.pushStep(item.kind, item.kind.replace(/_/g, " "))
              : null;
            const executed = await lunoAiBridge.executeAction(item);
            if (step) {
              lunoAgentRunner.finishStep(step.id, executed.status === "executed" ? "done" : "skipped");
            }
            processed.push(executed);
          } else {
            processed.push(item);
          }
        }
        if (processed.length > 0) {
          resolvedActions = processed;
        }
      }
      if (startedAgentRun && !abortController.signal.aborted) {
        lunoAgentRunner.complete();
      }

      const isFallback = fallbackFrom === "gemini";
      const memorySuggestion = detectMemorySuggestion(
        params.promptText,
        settings.aiMemoryNotes || []
      );
      const hasActiveUnlockedNote = Boolean(
        liveContext?.workspace.activeNote && !liveContext.workspace.activeNote.isLocked
      );
      const executedActionKinds = (resolvedActions || [])
        .filter((a) => a.status === "executed" || a.status === "pending_confirmation")
        .map((a) => a.kind);
      const followUpChips = generateSmartFollowUpSuggestions({
        userPrompt: params.promptText,
        assistantReply: result,
        aiSuggestions: followUpSuggestions,
        hasActiveUnlockedNote,
        hasActiveDocumentContext: Boolean(activeDocumentContext),
        hasCitedNotes: Boolean(citedNotes && citedNotes.length > 0),
        hasExecutedAction: Boolean(resolvedActions && resolvedActions.length > 0),
        executedActionKinds,
        isImageGeneration: Boolean(inlineGeneratedImages && inlineGeneratedImages.length > 0),
        uiLang: lang,
      });
      const enrichedMeta: Partial<MessageItem> = {
        ...(resolvedActions ? { actions: resolvedActions } : {}),
        ...(citedNotes && citedNotes.length > 0 ? { citedNotes } : {}),
        ...(inlineGeneratedImages && inlineGeneratedImages.length > 0
          ? {
              generatedImages: inlineGeneratedImages,
              ...(inlineImageAspectRatio ? { imageAspectRatio: inlineImageAspectRatio } : {}),
            }
          : {}),
        ...(memorySuggestion
          ? { memorySuggestion, memorySuggestionState: "pending" as const }
          : {}),
        ...(followUpChips.length > 0 ? { followUpChips } : {}),
      };

      if (hasInsertedBubble) {
        applySessionMessagesUpdate(targetSessionId, (prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: result,
                  modelUsed,
                  isFallback,
                  timestamp: Date.now(),
                  ...enrichedMeta,
                }
              : m
          )
        );
      } else {
        applySessionMessagesUpdate(targetSessionId, (prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: "assistant",
            content: result,
            timestamp: Date.now(),
            modelUsed,
            isFallback,
            ...enrichedMeta,
          },
        ]);
      }

      if (!notifyBackgroundReplyReady(targetSessionId)) {
        if (isFallback) {
          toast({
            title: t("lunoAi.fallbackTitle"),
            description:
              fallbackReason === "quota"
                ? t("lunoAi.fallbackQuotaDesc", { model: modelUsed })
                : t("lunoAi.fallbackOfflineDesc", { model: modelUsed }),
          });
        } else {
          if (downgradedFrom) {
            const fromModel = formatModelName(downgradedFrom);
            const toModel = formatModelName(modelUsed);
            toast({
              title: t("lunoAi.modelDowngradedTitle"),
              description:
                downgradeReason === "unsupported"
                  ? t("lunoAi.modelDowngradedUnavailableDesc", { fromModel, toModel })
                  : downgradeReason === "server"
                    ? t("lunoAi.modelDowngradedTemporaryDesc", { fromModel, toModel })
                    : t("lunoAi.modelDowngradedQuotaDesc", { fromModel, toModel }),
            });
          }
          if (inlineImageFallbackFrom && inlineImageModelUsed) {
            const prettyModel = formatModelName(inlineImageModelUsed);
            toast({
              title: t("lunoAi.imageFallbackTitle"),
              description: inlineImageRefOmitted
                ? t("lunoAi.imageFallbackRefOmittedDesc", { model: prettyModel })
                : inlineImageFallbackReason === "free_tier"
                  ? t("lunoAi.imageFallbackFreeTierDesc", { model: prettyModel })
                  : t("lunoAi.imageFallbackNoKeyDesc", { model: prettyModel }),
            });
          }
          params.onComplete?.();
        }
      }
      return { completed: true, result };
    } catch (error) {
      cancelPendingFlush();
      setSessionStreamingId(targetSessionId, runId, null);

      if (isAbortError(error) || abortController.signal.aborted) {
        if (startedAgentRun) {
          const phase = lunoAgentRunner.getState().phase;
          if (phase === "planning" || phase === "acting" || phase === "observing") {
            lunoAgentRunner.abort();
          }
        }
        const cleanPartial = latestVisibleText.trimEnd();
        if (hasInsertedBubble && cleanPartial) {
          flushPartialText(cleanPartial, true);
        } else if (hasInsertedBubble) {
          applySessionMessagesUpdate(targetSessionId, (prev) =>
            prev.filter((m) => m.id !== assistantMsgId)
          );
        }
        return { completed: false };
      }

      if (startedAgentRun) {
        lunoAgentRunner.setPhase("error");
      }
      if (hasInsertedBubble) {
        applySessionMessagesUpdate(targetSessionId, (prev) =>
          prev.filter((m) => m.id !== assistantMsgId)
        );
      }
      handleAiErrorNotification(error, params.fallbackErrorMessage, targetSessionId);
      return { completed: false };
    } finally {
      cancelPendingFlush();
      releaseAutoAgentCursor?.();
      if (sessionAbortControllersRef.current.get(targetSessionId) === abortController) {
        sessionAbortControllersRef.current.delete(targetSessionId);
      }
    }
  };

  const updateMessageActionState = (msgId: string, updatedAction: ValidatedAiAction) => {
    const targetSessionId = currentSessionIdRef.current;
    if (!targetSessionId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.actions
            ? { ...m, actions: m.actions.map((a) => (a.id === updatedAction.id ? updatedAction : a)) }
            : m
        )
      );
      return;
    }
    applySessionMessagesUpdate(targetSessionId, (prev) =>
      prev.map((m) =>
        m.id === msgId && m.actions
          ? { ...m, actions: m.actions.map((a) => (a.id === updatedAction.id ? updatedAction : a)) }
          : m
      )
    );
  };

  const handleConfirmAiAction = async (msgId: string, action: ValidatedAiAction) => {
    const executed = await lunoAiBridge.executeAction(action);
    updateMessageActionState(msgId, executed);
    if (executed.status === "executed") {
      toast({
        title: t("lunoAi.actionExecutedToastTitle"),
        description: t("lunoAi.actionExecutedToastDesc", {
          summary: t(executed.summaryKey, executed.summaryVars),
        }),
      });
    } else if (executed.status === "failed") {
      toast({
        title: t("lunoAi.actionFailedToastTitle"),
        description: t("lunoAi.actionFailedToastDesc"),
      });
    }
  };

  const handleCancelAiAction = (msgId: string, action: ValidatedAiAction) => {
    updateMessageActionState(msgId, { ...action, status: "cancelled" });
  };

  const handleSaveMemorySuggestion = (msgId: string, memoryText: string) => {
    const clean = memoryText.trim();
    if (!clean) return;
    const currentMemories = [...(settings.aiMemoryNotes || [])];
    const nextMemories = Array.from(new Set([...currentMemories, clean])).slice(0, 20);
    updateSetting("aiMemoryNotes", nextMemories);
    const targetSessionId = currentSessionIdRef.current;
    const updater = (prev: MessageItem[]) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, memorySuggestionState: "saved" as const } : m
      );
    if (targetSessionId) {
      applySessionMessagesUpdate(targetSessionId, updater);
    } else {
      setMessages(updater);
    }
    toast({
      title: t("lunoAi.memorySuggestionSavedToastTitle"),
      description: t("lunoAi.memorySuggestionSavedToastDesc", { memory: clean }),
    });
  };

  const handleDismissMemorySuggestion = (msgId: string) => {
    const targetSessionId = currentSessionIdRef.current;
    const updater = (prev: MessageItem[]) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, memorySuggestionState: "dismissed" as const } : m
      );
    if (targetSessionId) {
      applySessionMessagesUpdate(targetSessionId, updater);
    } else {
      setMessages(updater);
    }
  };

  const handleUndoAiAction = async (msgId: string, action: ValidatedAiAction) => {
    const reverted = await lunoAiBridge.undoAction(action);
    updateMessageActionState(msgId, reverted);
    if (reverted.status === "undone") {
      toast({
        title: t("lunoAi.actionUndoneToastTitle"),
        description: t("lunoAi.actionUndoneToastDesc"),
      });
    } else {
      toast({
        title: t("lunoAi.actionFailedToastTitle"),
        description: t("lunoAi.actionFailedToastDesc"),
      });
    }
  };

  const renderSubmitOrStopButton = (compact = false) => {
    const btnSize = compact ? "h-7 w-7" : "h-8 w-8";
    const iconSize = compact ? "h-3.5 w-3.5" : "h-4 w-4";

    if (isGenerating && !isGeneratingImage) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t("lunoAi.stopGenerating")}
              onClick={handleStopGeneration}
              className={`${btnSize} rounded-full bg-foreground text-background hover:bg-foreground/85 flex items-center justify-center transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring`}
            >
              <Square className="h-3 w-3 fill-current shrink-0" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("lunoAi.stopGenerating")}</TooltipContent>
        </Tooltip>
      );
    }

    const hasAttachedImage = attachedFiles.some((f) =>
      Boolean(f.dataUrl && f.dataUrl.startsWith("data:image/"))
    );
    const canSend = Boolean(prompt.trim() || (hasAttachedImage && !isImageMode && !isVideoMode));

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("lunoAi.send")}
            disabled={!canSend || isGenerating}
            onClick={() => void handleSendPrompt()}
            className={`${btnSize} rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring`}
          >
            <ArrowUp className={`${iconSize} stroke-[2.25] shrink-0`} />
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("lunoAi.send")}</TooltipContent>
      </Tooltip>
    );
  };

  const buildAttachmentPayloadsForChat = (
    docs: ExtractedFileResult[],
    baseImages: ReferenceImageInput[],
    promptText: string,
    isFollowUpReference = false
  ): {
    attachedContext?: string;
    attachedImages?: ReferenceImageInput[];
    attachedDocuments?: AttachedBinaryDocumentInput[];
  } => {
    const providerId: "gemini" | "ollama" = settings.aiProvider === "ollama" ? "ollama" : "gemini";
    const attachedContext =
      docs.length > 0
        ? buildSmartAttachedFilesContext(docs, promptText, {
            provider: providerId,
            isFollowUpReference,
          })
        : undefined;

    const mergedImages: ReferenceImageInput[] = [...baseImages];
    const nativeDocs: AttachedBinaryDocumentInput[] = [];

    if (!isFollowUpReference) {
      for (const doc of docs) {
        if (providerId === "gemini" && doc.nativeBinary && nativeDocs.length < 2) {
          nativeDocs.push({
            mimeType: doc.nativeBinary.mimeType,
            data: doc.nativeBinary.data,
            name: doc.nativeBinary.name,
          });
          // Skip adding page images if Gemini already receives the full native scanned PDF
          continue;
        }
        if (doc.supplementaryImages && doc.supplementaryImages.length > 0) {
          for (const img of doc.supplementaryImages) {
            if (mergedImages.length >= MAX_ATTACHED_IMAGES) break;
            mergedImages.push({
              dataUrl: img.dataUrl,
              mimeType: img.mimeType,
              name: img.name,
            });
          }
        }
      }
    }

    return {
      attachedContext,
      ...(mergedImages.length > 0 ? { attachedImages: mergedImages } : {}),
      ...(nativeDocs.length > 0 ? { attachedDocuments: nativeDocs } : {}),
    };
  };

  const handleSendPrompt = async (customPrompt?: string) => {
    if (isListening) {
      stopVoiceRecording();
    }
    if (pendingFileExtractionsRef.current.size > 0) {
      await Promise.allSettled(Array.from(pendingFileExtractionsRef.current));
    }
    const rawText = customPrompt ?? (activePrefix ? `${activePrefix}${prompt}` : prompt);
    const currentAttachedFiles = [...attachedFilesRef.current];
    const attachedFileNames = currentAttachedFiles.length > 0 ? currentAttachedFiles.map((f) => f.name) : undefined;
    const referenceImages = currentAttachedFiles
      .filter((f) => Boolean(f.dataUrl && f.dataUrl.startsWith("data:image/")))
      .map((f) => ({ dataUrl: f.dataUrl!, name: f.name }));
    const trimmedRawText = rawText.trim();
    const textToSend =
      trimmedRawText ||
      (referenceImages.length > 0 && !isImageMode && !isVideoMode
        ? t("lunoAi.defaultImagePrompt")
        : "");
    if (!textToSend || isGenerating) return;
    const attachedImagePreviews =
      referenceImages.length > 0
        ? referenceImages.slice(0, 4).map((img) => ({ name: img.name, dataUrl: img.dataUrl }))
        : undefined;
    const attachedAttachments: LunoAiAttachmentPreviewPayload[] | undefined =
      currentAttachedFiles.length > 0
        ? currentAttachedFiles.map((f) => ({
            name: f.name,
            ...(f.noteId ? { noteId: f.noteId } : {}),
            ...(f.dataUrl ? { dataUrl: f.dataUrl } : { content: f.content }),
          }))
        : undefined;
    const nonImageFiles = currentAttachedFiles.filter(
      (f) => !(f.dataUrl && f.dataUrl.startsWith("data:image/"))
    );
    const extractedDocsForTurn: ExtractedFileResult[] = nonImageFiles.map(
      (f) => f.extracted ?? extractTextContentForAi(f.content || "", f.name)
    );

    const editIdx = editingUserMsgId ? messages.findIndex((m) => m.id === editingUserMsgId) : -1;
    const historyBeforeSend = editIdx !== -1 ? messages.slice(0, editIdx) : [...messages];

    const resolvedIntent = resolveLunoAiPromptIntent({
      prompt: textToSend,
      explicitImageMode: isImageMode,
      explicitVideoMode: isVideoMode,
      explicitAgentMode: isAgentMode,
      selectedModelStyle: model,
      selectedAspectRatio: imageAspectRatio,
      selectedVideoAspectRatio: videoAspectRatio,
      selectedVideoDurationSeconds: videoDurationSeconds,
      hasActivePrefix: Boolean(activePrefix && !customPrompt),
      attachedImageCount: referenceImages.length,
      hasAttachedTextFiles: nonImageFiles.length > 0,
      history: buildImageHistoryItems(historyBeforeSend),
      actionsEnabled: settings.aiAppActionsEnabled !== false,
    });

    const runVideoMode = resolvedIntent.runVideoMode;
    const runImageMode = resolvedIntent.runImageMode;
    const runAgentMode = resolvedIntent.runAgentMode;
    const effectiveModelStyle = resolvedIntent.effectiveModelStyle;
    const selectedAspect = resolvedIntent.aspectRatio;
    const selectedVideoAspect = resolvedIntent.videoAspectRatio;
    const selectedVideoDuration = resolvedIntent.videoDurationSeconds;

    if (runVideoMode) {
      // Allow sending to enter the video flow cleanly (even without a paid key, the handler
      // shows the inline Paid Key notice card with 1-click Open Video Demo & AI Settings).
    } else if (runImageMode) {
      const canFallbackImage = settings.autoFallbackImageToPollinations !== false;
      if ((!settings.geminiApiKey || !settings.geminiApiKey.trim()) && !canFallbackImage) {
        toast({
          title: t("lunoAi.apiKeyRequiredTitle"),
          description: t("lunoAi.imageRequiresGeminiDesc"),
        });
        onOpenSettings?.("ai");
        return;
      }
    } else if (!isAiProviderConfigured(settings)) {
      toast({
        title: t("lunoAi.apiKeyRequiredTitle"),
        description: t("lunoAi.apiKeyRequired"),
      });
      onOpenSettings?.("ai");
      return;
    }

    let targetSessionId: string;
    let historyForApi: MessageItem[];
    let firstUserPromptForTitle: string;
    let sentUserMsgId: string;

    if (editIdx !== -1) {
      // In-place Replace Mode: Truncate messages after editIdx, replace user prompt, generate new AI response
      historyForApi = historyBeforeSend;
      sentUserMsgId = editingUserMsgId!;
      const updatedUserMessage: MessageItem = {
        id: sentUserMsgId,
        role: "user",
        content: textToSend,
        timestamp: Date.now(),
        attachedFileNames,
        ...(attachedImagePreviews ? { attachedImagePreviews } : {}),
        ...(attachedAttachments ? { attachedAttachments } : {}),
        ...(runImageMode ? { isImageGeneration: true, imageAspectRatio: selectedAspect } : {}),
        ...(runVideoMode
          ? {
              isVideoGeneration: true,
              videoAspectRatio: selectedVideoAspect,
              videoDurationSeconds: selectedVideoDuration,
            }
          : {}),
      };

      if (currentSessionIdRef.current) {
        targetSessionId = currentSessionIdRef.current;
        applySessionMessagesUpdate(targetSessionId, () => [...historyForApi, updatedUserMessage]);
        if (editIdx === 0) {
          applySessionTitleUpdate(targetSessionId, formatFallbackChatTitle(textToSend), false);
        }
      } else {
        targetSessionId = createSessionWithMessage(updatedUserMessage);
      }
      firstUserPromptForTitle =
        historyForApi.find((m) => m.role === "user")?.content || textToSend;
      setEditingUserMsgId(null);
    } else {
      // Normal Mode: Append new prompt at bottom
      historyForApi = [...messages];
      const userMsgId = Date.now().toString();
      sentUserMsgId = userMsgId;
      const userMessage: MessageItem = {
        id: userMsgId,
        role: "user",
        content: textToSend,
        timestamp: Date.now(),
        attachedFileNames,
        ...(attachedImagePreviews ? { attachedImagePreviews } : {}),
        ...(attachedAttachments ? { attachedAttachments } : {}),
        ...(runImageMode ? { isImageGeneration: true, imageAspectRatio: selectedAspect } : {}),
        ...(runVideoMode
          ? {
              isVideoGeneration: true,
              videoAspectRatio: selectedVideoAspect,
              videoDurationSeconds: selectedVideoDuration,
            }
          : {}),
      };

      if (currentSessionIdRef.current) {
        targetSessionId = currentSessionIdRef.current;
        applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, userMessage]);
      } else {
        targetSessionId = createSessionWithMessage(userMessage);
      }
      firstUserPromptForTitle =
        historyForApi.find((m) => m.role === "user")?.content || textToSend;
      if (!customPrompt) {
        setActivePrefix(null);
      }
    }

    if (!customPrompt) setPrompt("");
    attachedFilesRef.current = [];
    setAttachedFiles([]);
    dismissFreeTierImageNotice(targetSessionId);
    dismissPaidVideoNotice(targetSessionId);
    const runId = startSessionGeneration(targetSessionId, runImageMode, runVideoMode);

    try {
      if (runVideoMode) {
        const videoPromise = executeAiVideoGeneration(settings, textToSend, {
          aspectRatio: selectedVideoAspect,
          durationSeconds: selectedVideoDuration,
          referenceImages,
          history: buildImageHistoryItems(historyForApi),
          lang,
          onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
        });

        void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle);

        const { videos, text, modelUsed, fallbackFrom } = await videoPromise;

        setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_video" });
        await persistGeneratedVideos(videos);

        const assistantMsg: MessageItem = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: text || "",
          timestamp: Date.now(),
          modelUsed,
          isFallback: Boolean(fallbackFrom),
          generatedVideos: videos,
          isVideoGeneration: true,
          videoAspectRatio: selectedVideoAspect,
          videoDurationSeconds: selectedVideoDuration,
        };

        applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, assistantMsg]);
        const notifiedBackground = notifyBackgroundReplyReady(targetSessionId, { isVideo: true });
        if (fallbackFrom && !notifiedBackground) {
          toast({
            title: t("lunoAi.videoFallbackTitle"),
            description: t("lunoAi.videoFallbackPaidDesc", { model: formatModelName(modelUsed) }),
          });
        }
      } else if (runImageMode) {
        const previousGeneratedImage =
          referenceImages.length === 0
            ? await resolveLatestGeneratedImageFromHistory(historyForApi)
            : null;
        const imagePromise = executeAiImageGeneration(
          settings,
          textToSend,
          {
            aspectRatio: selectedAspect,
            referenceImages,
            previousGeneratedImage,
            history: buildImageHistoryItems(historyForApi),
            lang,
            onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
          }
        );

        // Start AI title generation immediately in parallel so it finishes before output arrives
        void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle);

        const {
          images,
          text,
          modelUsed,
          fallbackFrom,
          fallbackReason,
          referenceImagesOmitted,
        } = await imagePromise;

        setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_image" });
        await persistGeneratedImages(images);

        const assistantMsg: MessageItem = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: text || "",
          timestamp: Date.now(),
          modelUsed,
          isFallback: Boolean(fallbackFrom),
          generatedImages: images,
          isImageGeneration: true,
          imageAspectRatio: selectedAspect,
        };

        applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, assistantMsg]);
        const notifiedBackground = notifyBackgroundReplyReady(targetSessionId, { isImage: true });
        if (fallbackFrom && !notifiedBackground) {
          const prettyModel = formatModelName(modelUsed);
          toast({
            title: t("lunoAi.imageFallbackTitle"),
            description: referenceImagesOmitted
              ? t("lunoAi.imageFallbackRefOmittedDesc", { model: prettyModel })
              : fallbackReason === "free_tier"
                ? t("lunoAi.imageFallbackFreeTierDesc", { model: prettyModel })
                : t("lunoAi.imageFallbackNoKeyDesc", { model: prettyModel }),
          });
        }
      } else {
        // Store extracted attachments in memory for follow-up Q&A and Regenerate support
        if (extractedDocsForTurn.length > 0 || referenceImages.length > 0) {
          if (messageAttachmentsCacheRef.current.size >= 25) {
            const oldestKey = messageAttachmentsCacheRef.current.keys().next().value;
            if (oldestKey) messageAttachmentsCacheRef.current.delete(oldestKey);
          }
          messageAttachmentsCacheRef.current.set(sentUserMsgId, {
            docs: extractedDocsForTurn,
            images: referenceImages,
          });
          if (extractedDocsForTurn.length > 0) {
            sessionAttachmentsCacheRef.current.set(targetSessionId, {
              messageId: sentUserMsgId,
              docs: extractedDocsForTurn,
              images: referenceImages,
            });
          }
        }

        // Carry forward recently attached documents on follow-up turns within the same session
        let turnPayload = buildAttachmentPayloadsForChat(
          extractedDocsForTurn,
          referenceImages,
          textToSend,
          false
        );

        if (extractedDocsForTurn.length === 0) {
          const cachedSessionAtt = sessionAttachmentsCacheRef.current.get(targetSessionId);
          if (cachedSessionAtt && cachedSessionAtt.docs.length > 0) {
            const anchorIdx = historyForApi.findIndex((m) => m.id === cachedSessionAtt.messageId);
            if (anchorIdx !== -1) {
              const userTurnsSince =
                historyForApi.slice(anchorIdx + 1).filter((m) => m.role === "user").length + 1;
              if (shouldCarryForwardSessionAttachments(textToSend, userTurnsSince)) {
                turnPayload = buildAttachmentPayloadsForChat(
                  cachedSessionAtt.docs,
                  referenceImages,
                  textToSend,
                  true
                );
              }
            }
          }
        }

        const chatPromise = executeStreamingChatTurn({
          targetSessionId,
          runId,
          historyForApi,
          promptText: textToSend,
          attachedContext: turnPayload.attachedContext,
          attachedImages: turnPayload.attachedImages,
          attachedDocuments: turnPayload.attachedDocuments,
          agentMode: runAgentMode,
          modelStyle: effectiveModelStyle,
          fallbackErrorMessage: "Failed to generate AI response",
        });

        // On cloud Gemini, generate title in parallel so it updates immediately; on local Ollama,
        // wait until the chat turn finishes so title generation never competes for single-slot CPU/GPU or swaps models.
        if (settings.aiProvider !== "ollama") {
          void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle);
        }

        const chatRes = await chatPromise;
        if (settings.aiProvider === "ollama" && chatRes.completed) {
          void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle, chatRes.result);
        }
      }
    } catch (error) {
      handleAiErrorNotification(error, "Failed to generate AI response", targetSessionId);
    } finally {
      clearSessionGeneration(targetSessionId, runId);
    }
  };

  const handleEditUserPrompt = (userMsgId: string, text: string = "", originalMsg?: MessageItem) => {
    const safeText = text || "";
    setEditingUserMsgId(userMsgId);
    setActivePrefix(null);
    if (originalMsg?.isVideoGeneration) {
      setIsVideoMode(true);
      setIsImageMode(false);
      setIsAgentMode(false);
      if (originalMsg.videoAspectRatio) {
        setVideoAspectRatio(originalMsg.videoAspectRatio);
      }
      if (originalMsg.videoDurationSeconds) {
        setVideoDurationSeconds(originalMsg.videoDurationSeconds);
      }
    } else if (originalMsg?.isImageGeneration) {
      setIsImageMode(true);
      setIsVideoMode(false);
      if (originalMsg.imageAspectRatio) {
        setImageAspectRatio(originalMsg.imageAspectRatio);
      }
    }
    setPrompt(safeText);
    setTimeout(() => {
      textareaRef.current?.focus();
      const len = safeText.length;
      textareaRef.current?.setSelectionRange(len, len);
      if (chatInputRef.current) {
        chatInputRef.current.focus();
        chatInputRef.current.setSelectionRange(len, len);
      }
    }, 50);
    toast({
      title: t("lunoAi.editPromptTitle"),
      description: t("lunoAi.editPromptDesc"),
    });
  };

  const handleRegenerateResponse = async (assistantMsgId: string) => {
    if (isGenerating) return;

    const msgIndex = messages.findIndex((m) => m.id === assistantMsgId);
    if (msgIndex === -1) return;

    const targetAssistantMsg = messages[msgIndex];
    let userMsgIndex = -1;
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        userMsgIndex = i;
        break;
      }
    }

    if (userMsgIndex === -1) return;

    const targetUserMsg = messages[userMsgIndex];
    const historyForApi = messages.slice(0, userMsgIndex);
    const shouldGenerateVideo = Boolean(
      targetAssistantMsg.isVideoGeneration ||
        (targetAssistantMsg.generatedVideos && targetAssistantMsg.generatedVideos.length > 0) ||
        targetUserMsg.isVideoGeneration
    );
    const shouldGenerateImage =
      !shouldGenerateVideo &&
      Boolean(targetAssistantMsg.isImageGeneration || targetUserMsg.isImageGeneration);

    if (shouldGenerateVideo) {
      // Paid Key validation happens inside executeAiVideoGeneration so the inline Paid Key notice card renders cleanly.
    } else if (shouldGenerateImage) {
      const canFallbackImage = settings.autoFallbackImageToPollinations !== false;
      if ((!settings.geminiApiKey || !settings.geminiApiKey.trim()) && !canFallbackImage) {
        toast({
          title: t("lunoAi.apiKeyRequiredTitle"),
          description: t("lunoAi.imageRequiresGeminiDesc"),
        });
        onOpenSettings?.("ai");
        return;
      }
    } else if (!isAiProviderConfigured(settings)) {
      toast({
        title: t("lunoAi.apiKeyRequiredTitle"),
        description: t("lunoAi.apiKeyRequired"),
      });
      onOpenSettings?.("ai");
      return;
    }

    const targetSessionId = currentSessionIdRef.current;
    if (!targetSessionId) return;

    const aspectForRegen: ImageAspectRatio =
      targetAssistantMsg.imageAspectRatio || targetUserMsg.imageAspectRatio || imageAspectRatio;
    const videoAspectForRegen: VideoAspectRatio =
      targetAssistantMsg.videoAspectRatio || targetUserMsg.videoAspectRatio || videoAspectRatio;
    const videoDurationForRegen: VideoDurationSeconds =
      targetAssistantMsg.videoDurationSeconds ||
      targetUserMsg.videoDurationSeconds ||
      videoDurationSeconds;
    const firstUserPromptForTitle =
      historyForApi.find((m) => m.role === "user")?.content || targetUserMsg.content;

    applySessionMessagesUpdate(targetSessionId, (prev) => prev.slice(0, userMsgIndex + 1));
    dismissFreeTierImageNotice(targetSessionId);
    dismissPaidVideoNotice(targetSessionId);
    const runId = startSessionGeneration(targetSessionId, shouldGenerateImage, shouldGenerateVideo);

    try {
      if (shouldGenerateVideo) {
        const refImagesForRegen = (targetUserMsg.attachedImagePreviews || []).map((img) => ({
          dataUrl: img.dataUrl,
          name: img.name,
        }));
        const { videos, text, modelUsed, fallbackFrom } = await executeAiVideoGeneration(
          settings,
          targetUserMsg.content,
          {
            aspectRatio: videoAspectForRegen,
            durationSeconds: videoDurationForRegen,
            referenceImages: refImagesForRegen,
            history: buildImageHistoryItems(historyForApi),
            lang,
            onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
          }
        );

        setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_video" });
        await persistGeneratedVideos(videos);

        const newAssistantMsg: MessageItem = {
          id: Date.now().toString(),
          role: "assistant",
          content: text || "",
          timestamp: Date.now(),
          modelUsed,
          isFallback: Boolean(fallbackFrom),
          generatedVideos: videos,
          isVideoGeneration: true,
          videoAspectRatio: videoAspectForRegen,
          videoDurationSeconds: videoDurationForRegen,
        };

        applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, newAssistantMsg]);
        if (!notifyBackgroundReplyReady(targetSessionId, { isVideo: true })) {
          if (fallbackFrom) {
            toast({
              title: t("lunoAi.videoFallbackTitle"),
              description: t("lunoAi.videoFallbackPaidDesc", { model: formatModelName(modelUsed) }),
            });
          } else {
            toast({
              title: t("lunoAi.videoRegenerateSuccessTitle"),
              description: t("lunoAi.videoRegenerateSuccessDesc"),
            });
          }
        }
        void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle, text);
      } else if (shouldGenerateImage) {
        const previousGeneratedImage = await resolveLatestGeneratedImageFromHistory(historyForApi);
        const {
          images,
          text,
          modelUsed,
          fallbackFrom,
          fallbackReason,
        } = await executeAiImageGeneration(
          settings,
          targetUserMsg.content,
          {
            aspectRatio: aspectForRegen,
            previousGeneratedImage,
            history: buildImageHistoryItems(historyForApi),
            lang,
            onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
          }
        );

        setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_image" });
        await persistGeneratedImages(images);

        const newAssistantMsg: MessageItem = {
          id: Date.now().toString(),
          role: "assistant",
          content: text || "",
          timestamp: Date.now(),
          modelUsed,
          isFallback: Boolean(fallbackFrom),
          generatedImages: images,
          isImageGeneration: true,
          imageAspectRatio: aspectForRegen,
        };

        applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, newAssistantMsg]);
        if (!notifyBackgroundReplyReady(targetSessionId, { isImage: true })) {
          if (fallbackFrom) {
            const prettyModel = formatModelName(modelUsed);
            toast({
              title: t("lunoAi.imageFallbackTitle"),
              description:
                fallbackReason === "free_tier"
                  ? t("lunoAi.imageFallbackFreeTierDesc", { model: prettyModel })
                  : t("lunoAi.imageFallbackNoKeyDesc", { model: prettyModel }),
            });
          } else {
            toast({
              title: t("lunoAi.imageRegenerateSuccessTitle"),
              description: t("lunoAi.imageRegenerateSuccessDesc"),
            });
          }
        }
        void maybeGenerateSessionTitle(targetSessionId, firstUserPromptForTitle, text);
      } else {
        const cachedRegenAtt = messageAttachmentsCacheRef.current.get(targetUserMsg.id);
        let regenDocs: ExtractedFileResult[] = cachedRegenAtt?.docs || [];
        const regenImages: ReferenceImageInput[] =
          cachedRegenAtt?.images ||
          (targetUserMsg.attachedImagePreviews || []).map((img) => ({
            dataUrl: img.dataUrl,
            name: img.name,
          }));

        if (regenDocs.length === 0 && targetUserMsg.attachedAttachments && targetUserMsg.attachedAttachments.length > 0) {
          regenDocs = targetUserMsg.attachedAttachments
            .filter((att) => !(att.dataUrl && att.dataUrl.startsWith("data:image/")) && typeof att.content === "string")
            .map((att) => extractTextContentForAi(att.content || "", att.name));
        }

        const regenPayload = buildAttachmentPayloadsForChat(
          regenDocs,
          regenImages,
          targetUserMsg.content,
          false
        );

        const regenIntent = resolveLunoAiPromptIntent({
          prompt: targetUserMsg.content,
          explicitImageMode: false,
          explicitVideoMode: false,
          explicitAgentMode: isAgentMode,
          selectedModelStyle: model,
          selectedAspectRatio: imageAspectRatio,
          selectedVideoAspectRatio: videoAspectRatio,
          selectedVideoDurationSeconds: videoDurationSeconds,
          attachedImageCount: regenImages.length,
          hasAttachedTextFiles: regenDocs.length > 0,
          history: buildImageHistoryItems(historyForApi),
          actionsEnabled: settings.aiAppActionsEnabled !== false,
        });
        const turnOutcome = await executeStreamingChatTurn({
          targetSessionId,
          runId,
          historyForApi,
          promptText: targetUserMsg.content,
          attachedContext: regenPayload.attachedContext,
          attachedImages: regenPayload.attachedImages,
          attachedDocuments: regenPayload.attachedDocuments,
          agentMode: regenIntent.runAgentMode,
          modelStyle: regenIntent.effectiveModelStyle,
          fallbackErrorMessage: "Failed to regenerate AI response",
          onComplete: () => {
            toast({
              title: t("lunoAi.regenerateSuccessTitle"),
              description: t("lunoAi.regenerateSuccessDesc"),
            });
          },
        });
        if (turnOutcome.completed) {
          void maybeGenerateSessionTitle(
            targetSessionId,
            firstUserPromptForTitle,
            turnOutcome.result
          );
        }
      }
    } catch (error) {
      handleAiErrorNotification(error, "Failed to regenerate AI response", targetSessionId);
    } finally {
      clearSessionGeneration(targetSessionId, runId);
    }
  };

  const handleQuickAction = (
    actionKey: "summarize" | "improve" | "brainstorm" | "outline" | "translate" | "generate_image"
  ) => {
    if (actionKey === "generate_image") {
      setIsImageMode(true);
      setIsVideoMode(false);
      setIsAgentMode(false);
      setActivePrefix(null);
      setTimeout(() => {
        textareaRef.current?.focus();
        chatInputRef.current?.focus();
      }, 50);
      return;
    }

    setIsImageMode(false);
    setIsVideoMode(false);
    let prefixText = "";
    if (lang === "th") {
      if (actionKey === "summarize") {
        prefixText = "สรุปเนื้อหา: ";
      } else if (actionKey === "improve") {
        prefixText = "ปรับแต่งข้อความ: ";
      } else if (actionKey === "brainstorm") {
        prefixText = "ระดมความคิด: ";
      } else if (actionKey === "outline") {
        prefixText = "สร้างโครงร่าง: ";
      } else if (actionKey === "translate") {
        prefixText = "แปลเป็นภาษาไทย: ";
      }
    } else {
      if (actionKey === "summarize") {
        prefixText = "Summarize: ";
      } else if (actionKey === "improve") {
        prefixText = "Improve writing: ";
      } else if (actionKey === "brainstorm") {
        prefixText = "Brainstorm: ";
      } else if (actionKey === "outline") {
        prefixText = "Create outline: ";
      } else if (actionKey === "translate") {
        prefixText = "Translate to English: ";
      }
    }

    setActivePrefix(prefixText);
    setTimeout(() => {
      textareaRef.current?.focus();
      chatInputRef.current?.focus();
    }, 50);
  };

  const handleCopy = async (id: string, text: string, isUserMessage = false) => {
    const success = await copyToClipboard(text);
    if (success) {
      setCopiedId(id);
      toast({
        title: isUserMessage
          ? (t("lunoAi.copyPromptTitle"))
          : (t("lunoAi.copyTitle")),
        description: isUserMessage
          ? (t("lunoAi.copyPromptDesc"))
          : (t("lunoAi.copyDesc")),
      });
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      toast({
        title: t("common.error"),
        description: t("common.copyFailed"),
      });
    }
  };

  // Markdown tooltip & copy handlers provided by useMarkdownCodeCopyTooltip

  const focusActiveComposerInput = () => {
    if (messages.length > 0) {
      chatInputRef.current?.focus();
    } else {
      textareaRef.current?.focus();
    }
  };

  const attachNormalizedImagePayloads = async (
    rawPayloads: ClipboardImagePayload[],
    options?: { fromPaste?: boolean }
  ) => {
    if (!rawPayloads || rawPayloads.length === 0) return;

    const prepared: Array<{ dataUrl: string; mimeType: string; fileName?: string; convertedToPng: boolean }> = [];
    for (const item of rawPayloads) {
      const fallbackMime = item.mimeType || inferImageMimeType(item.fileName);
      const normalized = normalizeImageDataUrl(item.dataUrl, fallbackMime);
      if (!normalized) continue;
      const converted = await convertUnsupportedImageToPngIfNeeded(normalized.dataUrl, normalized.mimeType);
      prepared.push({
        dataUrl: converted.dataUrl,
        mimeType: converted.mimeType,
        fileName: item.fileName,
        convertedToPng: converted.convertedToPng,
      });
    }

    if (prepared.length === 0) return;

    const snapshotCount = attachedFilesRef.current.filter((f) =>
      Boolean(f.dataUrl && f.dataUrl.startsWith("data:image/"))
    ).length;
    const hitLimit = snapshotCount + prepared.length > MAX_ATTACHED_IMAGES;

    if (snapshotCount >= MAX_ATTACHED_IMAGES) {
      toast({
        title: t("lunoAi.imageAttachLimitTitle"),
        description: t("lunoAi.imageAttachLimitDesc", { max: String(MAX_ATTACHED_IMAGES) }),
      });
      return;
    }

    setAttachedFiles((prev) => {
      const currentImageCount = prev.filter((f) =>
        Boolean(f.dataUrl && f.dataUrl.startsWith("data:image/"))
      ).length;
      const remainingSlots = Math.max(0, MAX_ATTACHED_IMAGES - currentImageCount);
      if (remainingSlots <= 0) return prev;

      const accepted = prepared.slice(0, remainingSlots);
      const usedNames = prev.map((f) => f.name);
      const additions: { name: string; content: string; dataUrl: string }[] = [];

      for (const item of accepted) {
        const resolvedName = buildUniqueAttachedImageName(
          usedNames,
          item.fileName,
          item.mimeType,
          (index) => t("lunoAi.pastedImageName", { index: String(index) }),
          {
            preferUnnamedForGeneric: Boolean(options?.fromPaste),
            convertedToPng: item.convertedToPng,
          }
        );
        usedNames.push(resolvedName);
        additions.push({
          name: resolvedName,
          content: `[Attached Image: ${resolvedName}]`,
          dataUrl: item.dataUrl,
        });
      }

      if (additions.length === 0) return prev;
      const next = [...prev, ...additions];
      attachedFilesRef.current = next;
      return next;
    });

    if (hitLimit) {
      toast({
        title: t("lunoAi.imageAttachLimitTitle"),
        description: t("lunoAi.imageAttachLimitDesc", { max: String(MAX_ATTACHED_IMAGES) }),
      });
    }
  };

  const attachImageFiles = async (imageFiles: File[], options?: { fromPaste?: boolean }) => {
    if (!imageFiles || imageFiles.length === 0) return;

    const readPayloads = await Promise.all(
      imageFiles.map(
        (file) =>
          new Promise<ClipboardImagePayload | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const rawResult = typeof event.target?.result === "string" ? event.target.result : "";
              if (!rawResult) {
                resolve(null);
                return;
              }
              resolve({
                dataUrl: rawResult,
                fileName: file.name,
                mimeType: file.type || inferImageMimeType(file.name),
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );

    const validPayloads = readPayloads.filter((p): p is ClipboardImagePayload => Boolean(p));
    if (validPayloads.length > 0) {
      await attachNormalizedImagePayloads(validPayloads, options);
    }
  };

  const handleProcessFiles = (files: FileList | File[]) => {
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    const imageFiles: File[] = [];
    const docFiles: File[] = [];

    for (const file of fileArray) {
      if (isImageFileLike(file)) {
        imageFiles.push(file);
      } else {
        docFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      void attachImageFiles(imageFiles, { fromPaste: false });
    }

    for (const file of docFiles) {
      const task = (async () => {
        try {
          const extracted = await extractFileForAi(file);
          setAttachedFiles((prev) => {
            const next = [
              ...prev,
              {
                name: file.name,
                content: extracted.previewContent,
                extracted,
              },
            ];
            attachedFilesRef.current = next;
            return next;
          });
        } catch (err) {
          console.warn("Failed to extract uploaded file:", file.name, err);
        }
      })();
      pendingFileExtractionsRef.current.add(task);
      void task.finally(() => pendingFileExtractionsRef.current.delete(task));
    }
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLElement>) => {
    if (e.defaultPrevented) return;

    const extracted = extractClipboardImagesFromPasteEvent(e.clipboardData);

    if (extracted.files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void attachImageFiles(extracted.files, { fromPaste: true });
      focusActiveComposerInput();
      return;
    }

    if (extracted.dataUrls.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void attachNormalizedImagePayloads(extracted.dataUrls, { fromPaste: true });
      focusActiveComposerInput();
      return;
    }

    if (extracted.shouldCheckAsyncElectron && window.electronAPI?.readClipboardImage) {
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        try {
          const clipImg = await window.electronAPI?.readClipboardImage?.();
          if (clipImg?.hasImage && clipImg.dataUrl) {
            await attachNormalizedImagePayloads(
              [{ dataUrl: clipImg.dataUrl, fileName: clipImg.fileName }],
              { fromPaste: true }
            );
            focusActiveComposerInput();
          }
        } catch (err) {
          console.warn("Failed reading native clipboard image on Luno AI paste:", err);
        }
      })();
    }
  };

  const handleContextPasteImageRef = useRef<(detail: TextContextPasteImageEventDetail) => void>(() => {});
  handleContextPasteImageRef.current = (detail) => {
    if (!detail?.dataUrl) return;
    void attachNormalizedImagePayloads([detail], { fromPaste: true });
    focusActiveComposerInput();
  };

  useEffect(() => {
    const container = mainAreaRef.current;
    if (!container) return;

    const onContextMenuPasteImage = (event: Event) => {
      const detail = (event as CustomEvent<TextContextPasteImageEventDetail>).detail;
      if (!detail?.dataUrl) return;
      event.preventDefault();
      handleContextPasteImageRef.current(detail);
    };

    container.addEventListener(TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT, onContextMenuPasteImage);
    return () => {
      container.removeEventListener(TEXT_CONTEXT_MENU_PASTE_IMAGE_EVENT, onContextMenuPasteImage);
    };
  }, [isSidebar, isHistoryRightPanelOpen]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) handleProcessFiles(files);
    e.target.value = "";
  };

  const modelLabels = {
    smart: t("lunoAi.modelSmart"),
    fast: t("lunoAi.modelFast"),
    creative: t("lunoAi.modelCreative"),
  };

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (!searchHistoryQuery.trim()) return true;
        const q = searchHistoryQuery.toLowerCase();
        const title = (s.title || "").toLowerCase();
        const contentText = (s.messages || []).map((m) => m.content).join(" ").toLowerCase();
        return title.includes(q) || contentText.includes(q);
      })
      .sort(compareChatSessions);
  }, [sessions, searchHistoryQuery]);

  const pinnedSessions = useMemo(
    () => filteredSessions.filter((s) => Boolean(s.isPinned)),
    [filteredSessions]
  );

  const unpinnedSessions = useMemo(
    () => filteredSessions.filter((s) => !s.isPinned),
    [filteredSessions]
  );

  const renderHistorySessionCard = (session: ChatSession, mode: "sidebar" | "panel") => {
    const isSidebarCard = mode === "sidebar";
    const isActive = session.id === currentSessionId;
    const isPinned = Boolean(session.isPinned);
    const timeStr = formatRelativeDateTime(
      getSessionLastModified(session) || Date.now(),
      settings.dateFormat,
      settings.timeFormat,
      settings.language
    );
    const pinLabel = isPinned ? t("lunoAi.unpinChat") : t("lunoAi.pinChat");

    const selectSession = () => {
      handleSelectSession(session);
      if (isSidebarCard) {
        setIsHistoryRightPanelOpen(false);
      }
    };

    return (
      <ContextMenu key={session.id}>
        <ContextMenuTrigger asChild>
          <div
            data-luno-ai-history-card="true"
            data-luno-ai-history-pinned={isPinned ? "true" : "false"}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                selectSession();
              }
            }}
            onClick={selectSession}
            className={
              isSidebarCard
                ? `group relative flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive
                      ? "bg-sidebar-accent text-foreground font-semibold"
                      : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                  }`
                : `group relative flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive
                      ? "bg-sidebar-accent text-foreground font-semibold"
                      : "text-foreground/80 hover:bg-sidebar-accent/50 hover:text-foreground"
                  }`
            }
          >
            <div className="min-w-0 flex-1">
              <div
                className={`truncate ${isSidebarCard ? "text-xs" : "text-[13px]"} leading-snug ${
                  isActive ? "font-semibold text-primary" : "font-normal"
                }`}
              >
                {session.title || "Luno AI Chat"}
              </div>
              <div className="mt-0.5 truncate text-[10.5px] font-normal leading-tight text-muted-foreground/80">
                {timeStr}
              </div>
            </div>

            <div
              className="shrink-0"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("lunoAi.moreOptions")}
                        data-luno-ai-history-menu-btn="true"
                        onClick={(e) => e.stopPropagation()}
                        className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-opacity cursor-pointer [&_svg]:size-3.5"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("lunoAi.moreOptions")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="w-44"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <DropdownMenuItem
                    onSelect={() => handleTogglePinSession(session.id)}
                    className="gap-2"
                  >
                    {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                    <span>{pinLabel}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => requestDeleteSession(session)}
                    className="gap-2 text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                    <span>{t("lunoAi.deleteChat")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-44">
          <ContextMenuItem
            onSelect={() => handleTogglePinSession(session.id)}
            className="gap-2"
          >
            {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            <span>{pinLabel}</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onSelect={() => requestDeleteSession(session)}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 text-destructive" />
            <span>{t("lunoAi.deleteChat")}</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  const renderImageModeControls = (compact = false) => {
    const btnHeight = compact ? "h-7" : "h-8";
    const iconBtnSize = compact ? "h-7 w-7" : "h-8 w-8";
    const iconSize = compact ? "h-3.5 w-3.5" : "h-4 w-4";
    const activePillPad = isSidebar ? (compact ? "w-7 px-0 justify-center" : "w-8 px-0 justify-center") : "px-2.5 gap-1.5";

    return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("lunoAi.agentModeLabel")}
            aria-pressed={isAgentMode}
            data-luno-ai-agent-mode-toggle="true"
            onClick={() => {
              setIsAgentMode((prev) => {
                const next = !prev;
                if (next) {
                  setIsImageMode(false);
                  setIsVideoMode(false);
                } else {
                  agentCursorController.hide();
                }
                return next;
              });
              setTimeout(() => {
                textareaRef.current?.focus();
                chatInputRef.current?.focus();
              }, 30);
            }}
            className={`${
              isAgentMode
                ? `${btnHeight} ${activePillPad} bg-primary/15 text-primary hover:bg-primary/20 font-medium`
                : `${iconBtnSize} justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70`
            } rounded-full text-xs flex items-center transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
          >
            <Bot className={`${isAgentMode ? "h-3.5 w-3.5" : iconSize} shrink-0`} />
            {isAgentMode && !isSidebar && (
              <>
                <span>{t("lunoAi.agentModeAgent")}</span>
                <X className="h-3 w-3 opacity-70 shrink-0" />
              </>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {isAgentMode ? t("lunoAi.exitImageMode") : t("lunoAi.agentModeTooltip")}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("lunoAi.generateImage")}
            aria-pressed={isImageMode}
            data-luno-ai-image-mode-toggle="true"
            onClick={() => {
              setIsImageMode((prev) => {
                const next = !prev;
                if (next) {
                  setIsVideoMode(false);
                  setIsAgentMode(false);
                  setActivePrefix(null);
                }
                return next;
              });
              setTimeout(() => {
                textareaRef.current?.focus();
                chatInputRef.current?.focus();
              }, 30);
            }}
            className={`${
              isImageMode
                ? `${btnHeight} ${activePillPad} bg-primary/15 text-primary hover:bg-primary/20 font-medium`
                : `${iconBtnSize} justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70`
            } rounded-full text-xs flex items-center transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
          >
            <ImageIcon className={`${isImageMode ? "h-3.5 w-3.5" : iconSize} shrink-0`} />
            {isImageMode && !isSidebar && (
              <>
                <span>{t("lunoAi.generateImage")}</span>
                <X className="h-3 w-3 opacity-70 shrink-0" />
              </>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {isImageMode ? t("lunoAi.exitImageMode") : t("lunoAi.generateImage")}
        </TooltipContent>
      </Tooltip>

      {isImageMode && (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t("lunoAi.aspectRatio")}
                  data-luno-ai-aspect-ratio="true"
                  className={`${btnHeight} px-2.5 rounded-full bg-muted/60 hover:bg-muted text-xs font-medium text-foreground transition-colors flex items-center gap-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
                >
                  <span>{imageAspectRatio}</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{t("lunoAi.aspectRatio")}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="start"
            className="w-44 rounded-xl p-1.5 shadow-lg border border-border bg-popover text-popover-foreground z-[60]"
          >
            {ASPECT_RATIO_OPTIONS.map((opt) => {
              const isSelected = imageAspectRatio === opt.value;
              return (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => setImageAspectRatio(opt.value)}
                  className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                      : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus:bg-primary/[0.08] focus:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
                  }`}
                >
                  <span>{t(opt.labelKey as any)}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0 ml-1.5" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("lunoAi.generateVideo")}
            aria-pressed={isVideoMode}
            data-luno-ai-video-mode-toggle="true"
            onClick={() => {
              setIsVideoMode((prev) => {
                const next = !prev;
                if (next) {
                  setIsImageMode(false);
                  setIsAgentMode(false);
                  setActivePrefix(null);
                }
                return next;
              });
              setTimeout(() => {
                textareaRef.current?.focus();
                chatInputRef.current?.focus();
              }, 30);
            }}
            className={`${
              isVideoMode
                ? `${btnHeight} ${activePillPad} bg-primary/15 text-primary hover:bg-primary/20 font-medium`
                : `${iconBtnSize} justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70`
            } rounded-full text-xs flex items-center transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
          >
            <Video className={`${isVideoMode ? "h-3.5 w-3.5" : iconSize} shrink-0`} />
            {isVideoMode && !isSidebar && (
              <>
                <span>{t("lunoAi.generateVideo")}</span>
                <X className="h-3 w-3 opacity-70 shrink-0" />
              </>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {isVideoMode ? t("lunoAi.exitImageMode") : t("lunoAi.generateVideo")}
        </TooltipContent>
      </Tooltip>

      {isVideoMode && (
        <>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("lunoAi.videoAspectRatio")}
                    data-luno-ai-video-aspect-ratio="true"
                    className={`${btnHeight} px-2.5 rounded-full bg-muted/60 hover:bg-muted text-xs font-medium text-foreground transition-colors flex items-center gap-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
                  >
                    <span>{videoAspectRatio}</span>
                    <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("lunoAi.videoAspectRatio")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="start"
              className="w-44 rounded-xl p-1.5 shadow-lg border border-border bg-popover text-popover-foreground z-[60]"
            >
              {VIDEO_ASPECT_RATIO_OPTIONS.map((opt) => {
                const isSelected = videoAspectRatio === opt.value;
                return (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => setVideoAspectRatio(opt.value)}
                    className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                        : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus:bg-primary/[0.08] focus:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
                    }`}
                  >
                    <span>{t(opt.labelKey as any)}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0 ml-1.5" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("lunoAi.videoDuration")}
                    data-luno-ai-video-duration="true"
                    className={`${btnHeight} px-2.5 rounded-full bg-muted/60 hover:bg-muted text-xs font-medium text-foreground transition-colors flex items-center gap-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
                  >
                    <span>{t("lunoAi.videoDurationLabel", { seconds: String(videoDurationSeconds) })}</span>
                    <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("lunoAi.videoDuration")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="start"
              className="w-36 rounded-xl p-1.5 shadow-lg border border-border bg-popover text-popover-foreground z-[60]"
            >
              {VIDEO_DURATION_OPTIONS.map((sec) => {
                const isSelected = videoDurationSeconds === sec;
                return (
                  <DropdownMenuItem
                    key={sec}
                    onClick={() => setVideoDurationSeconds(sec)}
                    className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                        : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus:bg-primary/[0.08] focus:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
                    }`}
                  >
                    <span>{t("lunoAi.videoDurationLabel", { seconds: String(sec) })}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0 ml-1.5" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </>
    );
  };

  const renderComposerAttachedFiles = () => {
    if (attachedFiles.length === 0) return null;
    return (
      <div data-luno-ai-composer-attachments="true" className="flex flex-wrap items-center gap-1.5 px-0.5 luno-bar-enter">
        {attachedFiles.map((file, idx) => {
          const displayChipName = formatDisplayFileName(file.name, settings?.showFileExtensions === true);
          return (
            <div
              key={idx}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-border/80 bg-muted/60 hover:border-primary/40 text-xs font-medium text-foreground transition-all shadow-sm"
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-luno-ai-attachment-preview-trigger="true"
                    aria-label={t("lunoAi.previewAttachmentInSplit", { name: displayChipName })}
                    onClick={() =>
                      handlePreviewAttachment({
                        name: file.name,
                        ...(file.noteId ? { noteId: file.noteId } : {}),
                        ...(file.dataUrl ? { dataUrl: file.dataUrl } : { content: file.content }),
                      })
                    }
                    className="inline-flex items-center gap-1.5 min-w-0 text-left text-foreground hover:text-primary transition-colors cursor-pointer outline-none focus-visible:underline"
                  >
                    <AttachedFileChipIcon fileName={file.name} dataUrl={file.dataUrl} notes={notes} />
                    <span className="max-w-[180px] truncate text-xs font-medium">{displayChipName}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("lunoAi.previewAttachmentInSplit", { name: displayChipName })}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("common.delete")}
                    onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded-md hover:bg-muted cursor-pointer ml-0.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("common.delete")}</TooltipContent>
              </Tooltip>
            </div>
          );
        })}
      </div>
    );
  };

  const renderComposerToolbar = (compact = false) => {
    const btnHeight = compact ? "h-7" : "h-8";
    const iconBtnSize = compact ? "h-7 w-7" : "h-8 w-8";
    const iconSize = compact ? "h-3.5 w-3.5" : "h-4 w-4";
    const activeProviderLabel =
      settings.aiProvider === "ollama"
        ? t("settings.aiProviderOllama")
        : t("settings.aiProviderGemini");
    const modelTooltipLabel = `${activeProviderLabel} · ${modelLabels[model]}`;

    return (
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1 min-w-0 flex-wrap">
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileUpload} />
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("lunoAi.attachFile")}
                    className={`${iconBtnSize} rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors flex items-center justify-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
                  >
                    <Paperclip className={`${iconSize} shrink-0`} />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("lunoAi.attachFile")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start" className="w-auto min-w-[240px]">
              <DropdownMenuItem
                onClick={() => {
                  setSearchWorkspaceQuery("");
                  setIsWorkspacePickerOpen(true);
                }}
                className="whitespace-nowrap"
              >
                <Folder className="h-4 w-4 text-primary shrink-0" />
                <span className="whitespace-nowrap">{t("lunoAi.attachFromWorkspace")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="whitespace-nowrap">
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="whitespace-nowrap">{t("lunoAi.uploadComputer")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {renderImageModeControls(compact)}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("lunoAi.providerLabel")}
                    className={`${btnHeight} ${isSidebar ? "px-2" : "px-2.5"} rounded-full bg-transparent hover:bg-muted/70 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring`}
                  >
                    {isSidebar ? (
                      renderModelIcon(model, "h-3.5 w-3.5 shrink-0")
                    ) : (
                      <>
                        <AiModelIcon
                          modelId={settings.aiProvider || "gemini"}
                          className="h-3 w-3 shrink-0"
                        />
                        <span>
                          {settings.aiProvider === "ollama"
                            ? `Ollama · ${modelLabels[model]}`
                            : modelLabels[model]}
                        </span>
                      </>
                    )}
                    <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{modelTooltipLabel}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5 shadow-lg border border-border bg-popover text-popover-foreground z-[60]">
              <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground select-none">
                {t("lunoAi.providerLabel")}
              </div>
              {(
                [
                  { id: "gemini" as const, label: t("settings.aiProviderGemini") },
                  { id: "ollama" as const, label: t("settings.aiProviderOllama") },
                ]
              ).map((prov) => {
                const isProvSelected = (settings.aiProvider || "gemini") === prov.id;
                return (
                  <DropdownMenuItem
                    key={prov.id}
                    onClick={() => updateSetting("aiProvider", prov.id)}
                    className={`flex items-center justify-between text-[13px] px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      isProvSelected
                        ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                        : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus:bg-primary/[0.08] focus:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <AiModelIcon modelId={prov.id} className="h-4 w-4 shrink-0" />
                      <span>{prov.label}</span>
                    </div>
                    {isProvSelected && <Check className="h-4 w-4 text-primary shrink-0 ml-1.5" />}
                  </DropdownMenuItem>
                );
              })}
              <div className="my-1 border-t border-border/50" />
              <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground select-none">
                {t("lunoAi.styleLabel")}
              </div>
              {(["smart", "fast", "creative"] as const).map((mKey) => {
                const isSelected = model === mKey;
                return (
                  <DropdownMenuItem
                    key={mKey}
                    onClick={() => setModel(mKey)}
                    className={`flex items-center justify-between text-[13px] px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
                        : "text-foreground hover:bg-primary/[0.08] hover:text-primary focus:bg-primary/[0.08] focus:text-primary data-[highlighted]:bg-primary/[0.08] data-[highlighted]:text-primary"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {renderModelIcon(mKey)}
                      <span>{modelLabels[mKey]}</span>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-primary shrink-0 ml-1.5" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                disabled={!isListening && isTranscribing}
                aria-label={
                  isListening
                    ? t("lunoAi.stopListening")
                    : isTranscribing
                    ? t("lunoAi.voiceTranscribing")
                    : t("lunoAi.voiceInput")
                }
                className={`${iconBtnSize} rounded-full flex items-center justify-center transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  isListening
                    ? "bg-destructive/15 text-destructive hover:bg-destructive/20 animate-pulse"
                    : isTranscribing
                    ? "bg-primary/15 text-primary cursor-wait"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                }`}
              >
                {isListening ? (
                  <Square className="h-3 w-3 fill-current shrink-0" />
                ) : isTranscribing ? (
                  <Loader2 className={`${iconSize} animate-spin shrink-0`} />
                ) : (
                  <Mic className={`${iconSize} shrink-0`} />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {isListening
                ? t("lunoAi.stopListening")
                : isTranscribing
                ? t("lunoAi.voiceTranscribing")
                : t("lunoAi.voiceInput")}
            </TooltipContent>
          </Tooltip>

          {renderSubmitOrStopButton(compact)}
        </div>
      </div>
    );
  };

  return (
    <div data-luno-ai-view="true" className={`w-full flex-1 flex h-full overflow-hidden ${isSidebar ? "bg-transparent" : "bg-background"} text-foreground`}>
      {/* If in sidebar mode and history is open, render history view inside panel */}
      {isSidebar && isHistoryRightPanelOpen ? (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent">
          {/* Search History Filter */}
          <div className="px-3 py-1 space-y-1.5 shrink-0">
            <div data-search-box="true" className="flex h-9 items-center gap-2 rounded-xl bg-sidebar-accent/50 px-3 border border-sidebar-border/40 focus-within:border-primary focus-within:ring-0 shadow-none transition-all">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                data-luno-ai-history-search="true"
                type="text"
                value={searchHistoryQuery}
                onChange={(e) => setSearchHistoryQuery(e.target.value)}
                placeholder={t("lunoAi.searchHistory")}
                className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
              />
              {searchHistoryQuery && (
                <button
                  type="button"
                  onClick={() => setSearchHistoryQuery("")}
                  aria-label={t("webViewer.clear")}
                  className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* History List */}
          <div className={`flex-1 min-h-0 overflow-y-auto px-1.5 pb-4 ${filteredSessions.length === 0 ? "flex flex-col" : "space-y-2.5"}`}>
            {filteredSessions.length === 0 ? (
              <EmptyState
                icon={searchHistoryQuery.trim() ? <Search /> : <Clock />}
                title={searchHistoryQuery.trim() ? t("lunoAi.noMatchingHistory") : t("lunoAi.noHistory")}
                description={searchHistoryQuery.trim() ? t("lunoAi.noMatchingHistoryDesc") : t("lunoAi.noHistoryDesc")}
                variant="compact"
              />
            ) : (
              <>
                {pinnedSessions.length > 0 && (
                  <div className="space-y-0.5 luno-section-enter" data-luno-ai-history-section="pinned">
                    <div className="flex items-center justify-between px-2.5 pt-1 pb-0.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider select-none">
                      <span>{t("lunoAi.pinnedChats")}</span>
                    </div>
                    {pinnedSessions.map((session) => renderHistorySessionCard(session, "sidebar"))}
                  </div>
                )}

                {unpinnedSessions.length > 0 && (
                  <div className="space-y-0.5" data-luno-ai-history-section="recent">
                    <div className={`flex items-center justify-between px-2.5 ${pinnedSessions.length > 0 ? "pt-1.5" : "pt-1"} pb-0.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider select-none`}>
                      <span>{t("lunoAi.recentChats")}</span>
                    </div>
                    {unpinnedSessions.map((session) => renderHistorySessionCard(session, "sidebar"))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Main Chat Area */
        <div
          ref={mainAreaRef}
          data-luno-ai-main-area="true"
          onPaste={(e) => {
            if (e.defaultPrevented) return;
            const target = e.target as HTMLElement | null;
            if (
              target &&
              (target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.isContentEditable)
            ) {
              return;
            }
            handleComposerPaste(e);
          }}
          className="@container relative flex-1 flex flex-col h-full min-w-0 overflow-hidden"
        >
          {/* Top Header Bar (Only in full tab mode) */}
          {!isSidebar && (
            <div data-luno-ai-header="true" className="w-full h-10 shrink-0 px-4 bg-transparent flex items-center justify-between z-10">
              <div className="flex items-center gap-2 min-w-0">
                {messages.length > 0 && (
                  <span className="text-[13px] font-bold text-foreground truncate">
                    {activeSessionTitle}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {messages.length === 0 &&
                  isGinoReplayButtonVisible &&
                  settings.enableAnimations !== false && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          data-luno-ai-gino-replay-btn="true"
                          aria-label={t("lunoAi.ginoSneakPeekReplay")}
                          onClick={handleReplayGinoSneakPeek}
                          className={`flex items-center gap-1.5 text-xs transition-colors px-2.5 py-1.5 rounded-lg font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer animate-in fade-in duration-200 ${
                            activeGinoSneakPeek
                              ? "bg-muted text-foreground"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          <GinoHorizontalLogoIcon className="h-4 w-auto shrink-0" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("lunoAi.ginoSneakPeekReplay")}</TooltipContent>
                    </Tooltip>
                  )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setIsHistoryRightPanelOpen((prev) => !prev)}
                      className={`flex items-center gap-1.5 text-xs transition-colors px-2.5 py-1.5 rounded-lg font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer ${
                        isHistoryRightPanelOpen
                          ? "bg-muted text-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      <History className="h-4 w-4" />
                      <span>{t("lunoAi.chatHistory")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("lunoAi.chatHistory")}</TooltipContent>
                </Tooltip>

                {messages.length > 0 && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={handleNewChat}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-lg hover:bg-muted font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{t("lunoAi.newChat")}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("lunoAi.newChat")}</TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          )}

          {/* Upper Container / Messages Stream */}
          <div className="flex-1 overflow-y-auto w-full flex flex-col justify-between">
            {messages.length === 0 ? (
              /* Hero Content in Hero Mode */
              <div className={`w-full max-w-[50.4rem] mx-auto ${isSidebar ? "px-2 py-2 h-full flex-1 flex flex-col justify-between" : "px-4 py-7 -mt-6 @sm:-mt-10 space-y-5 flex-1 flex flex-col items-center justify-center"}`}>
                {/* Hero Logo & Header - Centered */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex flex-col items-center text-center ${isSidebar ? "flex-1 justify-center space-y-1.5" : "space-y-2 mb-5 @sm:mb-7"}`}
                >
                  <button
                    type="button"
                    onClick={handleHeroMascotClick}
                    aria-label={t("lunoAi.heroMascotAction")}
                    data-luno-ai-hero-mascot="true"
                    className={`${isSidebar ? "h-8 w-8" : "h-11 w-11"} relative mb-1 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background`}
                  >
                    {(!activeHeroClickAnimation || !activeHeroClickAnimation.isLoaded) && (
                      <LunoAiLogoIcon
                        animation={
                          activeHeroClickAnimation
                            ? "none"
                            : isAnySessionGenerating
                              ? "thinking"
                              : isHeroIdlePlayActive
                                ? "idle-play"
                                : "idle"
                        }
                        className="h-full w-full shrink-0 select-none"
                      />
                    )}
                    {activeHeroClickAnimation && (
                      <img
                        key={activeHeroClickAnimation.playId}
                        src={activeHeroClickAnimation.url}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        data-luno-ai-click-animation={activeHeroClickAnimation.id}
                        onLoad={() =>
                          handleHeroClickAnimationImageLoad(
                            activeHeroClickAnimation.playId,
                            activeHeroClickAnimation.durationMs
                          )
                        }
                        onError={() => {
                          if (heroClickAnimationSeqRef.current === activeHeroClickAnimation.playId) {
                            clearHeroClickAnimation(false);
                          }
                        }}
                        className={`pointer-events-none h-full w-full select-none object-contain ${
                          activeHeroClickAnimation.isLoaded ? "opacity-100" : "absolute inset-0 opacity-0"
                        }`}
                      />
                    )}
                  </button>
                  <h1 className={`${isSidebar ? "text-base" : "text-xl @md:text-2xl"} font-bold tracking-tight text-foreground font-krona`}>
                    Luno AI
                  </h1>
                  <p className="text-xs text-muted-foreground max-w-sm text-center px-2">
                    {t("lunoAi.subtitle")}
                  </p>
                </motion.div>

                {/* Main Input Box Card in Hero Mode - Bottom Docked */}
                <div className={`w-full ${isSidebar ? "shrink-0 space-y-2" : "space-y-3"}`}>
                  {editingUserMsgId && (
                    <div className="flex items-center justify-between text-xs px-3.5 py-2 rounded-xl bg-muted/60 border border-border/70 shadow-sm text-foreground font-medium">
                      <div className="flex items-center gap-2">
                        <Pencil className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="text-foreground">{t("lunoAi.editingPrompt")}</span>
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUserMsgId(null);
                              setPrompt("");
                            }}
                            className="text-muted-foreground hover:text-foreground p-0.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
                            aria-label={t("lunoAi.cancelEdit")}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" sideOffset={4}>
                          {t("lunoAi.cancelEdit")}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  )}
                  {renderComposerAttachedFiles()}

                  <div
                    data-luno-ai-composer="true"
                    className={`relative w-full rounded-2xl border border-border/80 bg-card ${isSidebar ? "px-2.5 pt-2.5 pb-2 space-y-1.5" : "px-3.5 pt-3 pb-2.5 space-y-2"} shadow-none focus-within:border-primary focus-within:ring-0 transition-all`}
                  >
                    <div className="flex flex-wrap items-baseline gap-1 min-h-[34px] max-h-[150px]">
                      {activePrefix && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              onClick={() => setActivePrefix(null)}
                              className="text-primary font-bold text-xs @sm:text-[13px] select-none cursor-pointer hover:opacity-80 shrink-0"
                              aria-label={t("lunoAi.clickOrBackspaceToRemove")}
                            >
                              {activePrefix}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top" sideOffset={4}>
                            {t("lunoAi.clickOrBackspaceToRemove")}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      <textarea
                        ref={textareaRef}
                        data-luno-accept-image-paste="true"
                        rows={1}
                        value={prompt}
                        onChange={(e) => handleInputChange(e.target.value)}
                        onPaste={handleComposerPaste}
                        onKeyDown={(e) => {
                          if (isSlashMenuOpen && filteredTools.length > 0) {
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              setSelectedSlashIndex((prev) => (prev + 1) % filteredTools.length);
                              return;
                            }
                            if (e.key === "ArrowUp") {
                              e.preventDefault();
                              setSelectedSlashIndex((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
                              return;
                            }
                            if (e.key === "Enter") {
                              e.preventDefault();
                              applySlashTool(filteredTools[selectedSlashIndex]);
                              return;
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              setIsSlashMenuOpen(false);
                              return;
                            }
                          }

                          if (e.key === "Backspace" && activePrefix) {
                            const target = e.currentTarget as HTMLTextAreaElement;
                            if (!prompt || target.selectionStart === 0) {
                              e.preventDefault();
                              setActivePrefix(null);
                            }
                          } else if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendPrompt();
                          }
                        }}
                        placeholder={dynamicPlaceholder}
                        className={`flex-1 min-w-[140px] bg-transparent text-xs @sm:text-sm text-foreground font-normal placeholder:text-muted-foreground border-0 border-none outline-none ring-0 shadow-none focus:border-0 focus:border-none focus:outline-none focus:ring-0 focus:shadow-none resize-none overflow-y-auto ${isSidebar ? "min-h-[32px] max-h-[120px]" : "min-h-[36px] max-h-[150px]"} leading-relaxed py-0.5`}
                      />
                    </div>

                    {renderComposerToolbar(false)}
                  </div>

                  {/* 6 Quick Action Cards Grid (Only in full tab mode, hidden in sidebar mode) */}
                  {!isSidebar && (
                    <div data-luno-ai-actions="true" className="grid grid-cols-1 @xs:grid-cols-2 @sm:grid-cols-3 @md:grid-cols-6 gap-2 w-full pt-1">
                      <button
                        type="button"
                        onClick={() => handleQuickAction("summarize")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.summarizeTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.summarizeDesc")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAction("improve")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <Wand2 className="h-4 w-4 text-purple-600 dark:text-purple-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.improveTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.improveDesc")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAction("brainstorm")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.brainstormTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.brainstormDesc")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAction("outline")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <ListOrdered className="h-4 w-4 text-blue-600 dark:text-blue-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.outlineTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.outlineDesc")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAction("translate")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <Languages className="h-4 w-4 text-teal-600 dark:text-teal-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.translateTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.translateDesc")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAction("generate_image")}
                        className="flex flex-col text-left p-2.5 rounded-xl bg-card border border-border/70 hover:border-primary/40 hover:bg-muted/50 transition-all group shadow-sm cursor-pointer"
                      >
                        <ImageIcon className="h-4 w-4 text-rose-600 dark:text-rose-400 mb-1.5 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-[11.5px] font-semibold text-foreground transition-colors">
                          {t("lunoAi.generateImageTitle")}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">
                          {t("lunoAi.generateImageDesc")}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Messages Stream View in Chat Mode */
              <div className={`w-full max-w-[50.4rem] mx-auto ${isSidebar ? "px-2 py-3" : "px-4 py-6"}`}>
                <div className="w-full space-y-6 mb-4 pt-2">
                {messages.map((msg, msgIndex) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.role === "user" ? (
                      /* User Prompt Bubble */
                      <div className="max-w-[85%] ml-auto flex flex-col items-end gap-1.5 group/user-turn">
                        {msg.attachedImagePreviews && msg.attachedImagePreviews.length > 0 && (
                          <div
                            data-luno-ai-user-images="true"
                            className="flex flex-wrap items-center gap-1.5 justify-end"
                          >
                            {msg.attachedImagePreviews.map((img, i) => {
                              const attachedKey = `attached:${msg.id}:${i}`;
                              if (failedImageIds[attachedKey] || !img.dataUrl) {
                                return (
                                  <div
                                    key={`${img.name}-${i}`}
                                    data-luno-ai-image-error="true"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full transition-all duration-150"
                                  >
                                    <ImageOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                    <span className="truncate max-w-[280px]">
                                      {img.name || t("editor.imageLoadError")}
                                    </span>
                                  </div>
                                );
                              }
                              const imgDisplayName = formatDisplayFileName(
                                img.name,
                                settings?.showFileExtensions === true
                              );
                              return (
                                <Tooltip key={`${img.name}-${i}`}>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      data-luno-ai-user-image-preview-trigger="true"
                                      aria-label={
                                        onPreviewAttachmentInSplit
                                          ? t("lunoAi.previewAttachmentInSplit", { name: imgDisplayName })
                                          : t("lunoAi.viewFullImage")
                                      }
                                      onClick={() => {
                                        if (onPreviewAttachmentInSplit) {
                                          handlePreviewAttachment({ name: img.name, dataUrl: img.dataUrl });
                                        } else {
                                          setLightboxImage({
                                            src: img.dataUrl,
                                            alt: img.name,
                                            fileName: img.name,
                                            message: msg,
                                          });
                                        }
                                      }}
                                      className="relative h-16 w-16 rounded-xl overflow-hidden border border-border/80 bg-muted/50 shadow-sm hover:border-primary/60 transition-all cursor-pointer shrink-0"
                                    >
                                      <img
                                        src={img.dataUrl}
                                        alt={img.name}
                                        onError={() =>
                                          setFailedImageIds((prev) => ({ ...prev, [attachedKey]: true }))
                                        }
                                        className="h-full w-full object-cover"
                                      />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {onPreviewAttachmentInSplit
                                      ? t("lunoAi.previewAttachmentInSplit", { name: imgDisplayName })
                                      : imgDisplayName}
                                  </TooltipContent>
                                </Tooltip>
                              );
                            })}
                          </div>
                        )}
                        {msg.attachedFileNames && msg.attachedFileNames.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 justify-end">
                            {msg.attachedFileNames.map((name, i) => {
                              const displayChipName = formatDisplayFileName(
                                name,
                                settings?.showFileExtensions === true
                              );
                              return (
                                <Tooltip key={i}>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      data-luno-ai-sent-attachment-trigger="true"
                                      aria-label={t("lunoAi.previewAttachmentInSplit", { name: displayChipName })}
                                      onClick={() => handlePreviewSentAttachment(msg, name, i)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-muted/60 hover:bg-muted/80 hover:border-primary/40 text-foreground hover:text-primary font-medium text-xs shadow-sm transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    >
                                      <AttachedFileChipIcon fileName={name} notes={notes} />
                                      <span className="truncate max-w-[200px] text-xs font-medium">{displayChipName}</span>
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t("lunoAi.previewAttachmentInSplit", { name: displayChipName })}
                                  </TooltipContent>
                                </Tooltip>
                              );
                            })}
                          </div>
                        )}

                        {/* Text Prompt Bubble */}
                        <div className="bg-primary/10 text-foreground font-medium px-4 py-2.5 rounded-2xl border border-primary/15 text-xs @sm:text-[13px] leading-relaxed shadow-sm space-y-1">
                          {msg.isImageGeneration && (
                            <div className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary">
                              <ImageIcon className="h-3 w-3 shrink-0" />
                              <span>{t("lunoAi.generateImage")}</span>
                              {msg.imageAspectRatio && (
                                <span className="opacity-75">({msg.imageAspectRatio})</span>
                              )}
                            </div>
                          )}
                          {msg.isVideoGeneration && (
                            <div className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary">
                              <Video className="h-3 w-3 shrink-0" />
                              <span>{t("lunoAi.generateVideo")}</span>
                              {(msg.videoAspectRatio || msg.videoDurationSeconds) && (
                                <span className="opacity-75">
                                  ({[
                                    msg.videoAspectRatio,
                                    msg.videoDurationSeconds
                                      ? t("lunoAi.videoDurationLabel", {
                                          seconds: String(msg.videoDurationSeconds),
                                        })
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")})
                                </span>
                              )}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap">{msg.content}</div>
                        </div>

                        {/* Action Buttons under the text bubble (Icon-only with Tooltips) */}
                        <div className="opacity-0 group-hover/user-turn:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1 pt-1 justify-end">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={t("lunoAi.copyPrompt")}
                                onClick={() => void handleCopy(msg.id, msg.content, true)}
                                className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                              >
                                {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>{copiedId === msg.id ? (t("lunoAi.copied")) : (t("lunoAi.copyPrompt"))}</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={t("common.edit")}
                                onClick={() => handleEditUserPrompt(msg.id, msg.content, msg)}
                                className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>{t("common.edit")}</TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    ) : (
                      /* AI Output */
                      <div className="w-full space-y-2 py-1">
                        {msg.generatedImages && msg.generatedImages.length > 0 && (
                          <div
                            data-luno-ai-generated-images="true"
                            className={`grid gap-3 ${msg.generatedImages.length > 1 ? "grid-cols-1 @sm:grid-cols-2" : "grid-cols-1"}`}
                          >
                            {msg.generatedImages.map((imgItem, imgIdx) => {
                              const imgSrc = resolveMessageImageSrc(imgItem);
                              const isImgLoading = Boolean(loadingImageIds[imgItem.id]);
                              const hasImgError = Boolean(failedImageIds[imgItem.id]);
                              const ext = imgItem.mimeType?.includes("jpeg")
                                ? "jpg"
                                : imgItem.mimeType?.includes("webp")
                                ? "webp"
                                : "png";
                              const safeDownloadStem =
                                truncateAtWordBoundary(imgItem.alt || "luno-ai-image", 48)
                                  .trim()
                                  .replace(/[\\/:*?"<>|]+/g, "") || "luno-ai-image";
                              const downloadName = `${safeDownloadStem}.${ext}`;

                              if (!imgSrc && isImgLoading) {
                                return (
                                  <div
                                    key={imgItem.id || imgIdx}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full w-fit"
                                  >
                                    <Loader2 className="w-3.5 h-3.5 animate-spin opacity-70 shrink-0" />
                                    <span className="truncate max-w-[280px]">{t("lunoAi.imageRestoring")}</span>
                                  </div>
                                );
                              }

                              if (!imgSrc || hasImgError) {
                                return (
                                  <div
                                    key={imgItem.id || imgIdx}
                                    data-luno-ai-image-error="true"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full w-fit transition-all duration-150"
                                  >
                                    <ImageOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                    <span className="truncate max-w-[280px]">
                                      {imgItem.alt || t("editor.imageLoadError")}
                                    </span>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={imgItem.id || imgIdx}
                                  className="group/gen-img relative inline-block max-w-md w-fit rounded-2xl overflow-hidden border border-border/80 bg-card shadow-sm"
                                >
                                  <img
                                    src={imgSrc}
                                    alt={imgItem.alt || t("lunoAi.generatedImagePreview")}
                                    onError={() =>
                                      setFailedImageIds((prev) => ({ ...prev, [imgItem.id]: true }))
                                    }
                                    onClick={() =>
                                      setLightboxImage({
                                        src: imgSrc,
                                        alt: imgItem.alt || t("lunoAi.generatedImagePreview"),
                                        fileName: downloadName,
                                        message: msg,
                                      })
                                    }
                                    className="block max-h-[420px] w-auto max-w-full object-contain cursor-zoom-in transition-transform duration-200"
                                  />
                                  <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-0 group-hover/gen-img:opacity-100 focus-within:opacity-100 transition-opacity z-10">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          aria-label={t("lunoAi.viewFullImage")}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxImage({
                                              src: imgSrc,
                                              alt: imgItem.alt || t("lunoAi.generatedImagePreview"),
                                              fileName: downloadName,
                                              message: msg,
                                            });
                                          }}
                                          className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all cursor-pointer flex items-center justify-center"
                                        >
                                          <Maximize2 className="h-3.5 w-3.5" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent side="left">{t("lunoAi.viewFullImage")}</TooltipContent>
                                    </Tooltip>

                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          aria-label={t("lunoAi.downloadImage")}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleDownloadGeneratedImage(imgItem);
                                          }}
                                          className="p-1.5 rounded-lg bg-background/90 text-muted-foreground hover:text-foreground border border-border/80 shadow-sm backdrop-blur-sm transition-all cursor-pointer flex items-center justify-center"
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent side="left">{t("lunoAi.downloadImage")}</TooltipContent>
                                    </Tooltip>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {msg.generatedVideos && msg.generatedVideos.length > 0 && (
                          <div
                            data-luno-ai-generated-videos="true"
                            className="grid gap-3 grid-cols-1"
                          >
                            {msg.generatedVideos.map((vidItem, vidIdx) => {
                              const vidSrc = resolveMessageVideoSrc(vidItem);
                              const isVidLoading = Boolean(loadingVideoIds[vidItem.id]);
                              const hasVidError = Boolean(failedVideoIds[vidItem.id]);
                              const vidTitle = vidItem.title || t("lunoAi.generatedVideoPreview");
                              const ext = vidItem.mimeType?.includes("webm") ? "webm" : "mp4";
                              const safeDownloadStem =
                                truncateAtWordBoundary(vidTitle || "luno-ai-video", 48)
                                  .trim()
                                  .replace(/[\\/:*?"<>|]+/g, "") || "luno-ai-video";
                              const downloadName = `${safeDownloadStem}.${ext}`;

                              if (!vidSrc && isVidLoading) {
                                return (
                                  <div
                                    key={vidItem.id || vidIdx}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full w-fit"
                                  >
                                    <Loader2 className="w-3.5 h-3.5 animate-spin opacity-70 shrink-0" />
                                    <span className="truncate max-w-[280px]">{t("lunoAi.videoRestoring")}</span>
                                  </div>
                                );
                              }

                              if (!vidSrc || hasVidError) {
                                return (
                                  <div
                                    key={vidItem.id || vidIdx}
                                    data-luno-ai-video-error="true"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-border/80 bg-muted/40 text-muted-foreground text-xs select-none max-w-full w-fit transition-all duration-150"
                                  >
                                    <VideoOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                    <span className="truncate max-w-[280px]">
                                      {vidItem.title || t("editor.videoLoadError")}
                                    </span>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={vidItem.id || vidIdx}
                                  className="group/gen-vid relative max-w-md w-full rounded-2xl overflow-hidden border border-border/80 bg-card shadow-sm"
                                >
                                  <VideoPlayer
                                    src={vidSrc}
                                    title={vidTitle}
                                    fitContainer
                                    hideLoadingOverlay
                                    onError={() =>
                                      setFailedVideoIds((prev) => ({ ...prev, [vidItem.id]: true }))
                                    }
                                    onViewFull={() =>
                                      setLightboxImage({
                                        src: vidSrc,
                                        alt: vidTitle,
                                        fileName: downloadName,
                                        message: msg,
                                        mediaType: "video",
                                      })
                                    }
                                    className="w-full"
                                  />
                                  <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border/50 bg-card text-xs">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <Video className="h-3.5 w-3.5 text-primary shrink-0" />
                                      <span className="font-medium text-foreground truncate">{vidTitle}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 text-[10.5px] text-muted-foreground">
                                      {vidItem.aspectRatio && <span>{vidItem.aspectRatio}</span>}
                                      {vidItem.durationSeconds && (
                                        <span>
                                          {t("lunoAi.videoDurationLabel", {
                                            seconds: String(vidItem.durationSeconds),
                                          })}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {msg.content && (
                          <div
                            className="editor-markdown-content text-xs @sm:text-sm leading-relaxed text-foreground"
                            data-accent-headings={settings?.accentHeadings ? "true" : undefined}
                            onClick={handleContentClick}
                            onMouseOver={handleContentMouseOver}
                            onMouseOut={handleContentMouseOut}
                            dangerouslySetInnerHTML={{
                              __html: renderLunoAiMarkdown(msg.content, {
                                showCodeLineNumbers: settings?.showCodeLineNumbers,
                                accentHeadings: settings?.accentHeadings,
                                copyButtonText: t("lunoAi.copyCode"),
                                skipCache: msg.id === streamingAssistantId,
                              }),
                            }}
                          />
                        )}

                        {msg.id !== streamingAssistantId && msg.actions && msg.actions.length > 0 && (
                          <div className="space-y-2 pt-1" data-luno-ai-actions-list="true">
                            {msg.actions.map((actionItem) => (
                              <LunoAiActionCard
                                key={actionItem.id}
                                action={actionItem}
                                isSidebar={isSidebar}
                                onConfirm={(act) => handleConfirmAiAction(msg.id, act)}
                                onCancel={(act) => handleCancelAiAction(msg.id, act)}
                                onUndo={(act) => handleUndoAiAction(msg.id, act)}
                              />
                            ))}
                          </div>
                        )}

                        {/* #1 Clickable Citation Chips (single-line with +N overflow expand) */}
                        {msg.id !== streamingAssistantId &&
                          msg.citedNotes &&
                          msg.citedNotes.length > 0 && (
                            <CitedSourcesRow
                              citedNotes={msg.citedNotes}
                              showFileExtensions={settings?.showFileExtensions === true}
                              onOpenNote={(noteId) => lunoAiBridge.openNoteById(noteId)}
                            />
                          )}

                        {/* #6b Opt-in Smart Memory Suggestion Pill */}
                        {msg.id !== streamingAssistantId &&
                          msg.memorySuggestion &&
                          msg.memorySuggestionState === "pending" && (
                            <div
                              data-luno-ai-memory-suggestion="true"
                              className="mt-1.5 inline-flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/35 px-3 py-1.5 text-xs"
                            >
                              <Brain className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span className="text-muted-foreground">
                                {t("lunoAi.memorySuggestionLabel")}
                              </span>
                              <span className="font-medium text-foreground truncate max-w-[220px]">
                                &ldquo;{msg.memorySuggestion}&rdquo;
                              </span>
                              <div className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveMemorySuggestion(msg.id, msg.memorySuggestion!)
                                  }
                                  className="h-6 px-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-[11px] font-medium inline-flex items-center gap-1 transition-all cursor-pointer"
                                >
                                  <Check className="h-3 w-3 shrink-0" />
                                  <span>{t("lunoAi.memorySuggestionSave")}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDismissMemorySuggestion(msg.id)}
                                  className="h-6 px-2 rounded-lg border border-border/60 bg-background hover:bg-muted text-muted-foreground hover:text-foreground text-[11px] font-medium transition-all cursor-pointer"
                                >
                                  {t("lunoAi.memorySuggestionDismiss")}
                                </button>
                              </div>
                            </div>
                          )}

                        {/* #7 Contextual Follow-up Chips (latest completed assistant reply only; hidden while an action card awaits confirmation) */}
                        {msg.id !== streamingAssistantId &&
                          !isGenerating &&
                          msgIndex === messages.length - 1 &&
                          !(msg.actions && msg.actions.some((a) => a.status === "pending_confirmation")) &&
                          msg.followUpChips &&
                          msg.followUpChips.length > 0 && (
                            <div
                              data-luno-ai-follow-ups="true"
                              className="flex flex-wrap items-center gap-1.5 pt-1.5 luno-bar-enter"
                            >
                              {msg.followUpChips.map((chip) => {
                                const chipLabel = chip.label
                                  ? chip.label
                                  : chip.labelKey
                                    ? chip.lang
                                      ? translate(chip.lang, chip.labelKey)
                                      : t(chip.labelKey)
                                    : "";
                                const chipPrompt = chip.prompt
                                  ? chip.prompt
                                  : chip.promptKey
                                    ? chip.lang
                                      ? translate(chip.lang, chip.promptKey)
                                      : t(chip.promptKey)
                                    : chipLabel;
                                if (!chipLabel) return null;
                                return (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    onClick={() => void handleSendPrompt(chipPrompt)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-border/70 bg-card hover:bg-muted/70 hover:border-primary/40 text-[11.5px] font-medium text-foreground/90 transition-all shadow-sm cursor-pointer"
                                  >
                                    <Sparkles className="h-3 w-3 text-primary shrink-0" />
                                    <span>{chipLabel}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                        {/* Action Toolbar under AI Output (Icon-only with Tooltips) */}
                        {msg.id !== streamingAssistantId && (
                        <div className="flex items-center gap-1 pt-1 text-xs text-muted-foreground flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-[10.5px] text-muted-foreground/85 mr-1">
                            {msg.modelUsed && (
                              <AiModelIcon
                                modelId={msg.modelUsed}
                                provider={
                                  msg.isFallback && !msg.isImageGeneration && !msg.isVideoGeneration
                                    ? "ollama"
                                    : undefined
                                }
                                className="h-3 w-3 shrink-0"
                              />
                            )}
                            <span>
                              {msg.modelUsed
                                ? `Model: ${formatModelName(msg.modelUsed)}${msg.isFallback ? ` · ${t("lunoAi.fallbackBadge")}` : ""}`
                                : "Luno AI"}
                            </span>
                          </span>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={t("lunoAi.regenerate")}
                                disabled={isGenerating}
                                onClick={() => handleRegenerateResponse(msg.id)}
                                className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className={`h-3.5 w-3.5 ${isGenerating ? "animate-spin" : ""}`} />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>{t("lunoAi.regenerate")}</TooltipContent>
                          </Tooltip>

                          {msg.generatedVideos && msg.generatedVideos.length > 0 ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("lunoAi.downloadVideo")}
                                  onClick={() => void handleDownloadGeneratedVideo(msg.generatedVideos![0])}
                                  className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>{t("lunoAi.downloadVideo")}</TooltipContent>
                            </Tooltip>
                          ) : msg.generatedImages && msg.generatedImages.length > 0 ? (
                            <>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={t("lunoAi.copyImage")}
                                    onClick={() => void handleCopyGeneratedImage(msg.id, msg.generatedImages![0])}
                                    className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                                  >
                                    {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>{copiedId === msg.id ? t("lunoAi.copied") : t("lunoAi.copyImage")}</TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={t("lunoAi.downloadImage")}
                                    onClick={() => void handleDownloadGeneratedImage(msg.generatedImages![0])}
                                    className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>{t("lunoAi.downloadImage")}</TooltipContent>
                              </Tooltip>
                            </>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("lunoAi.copyResponse")}
                                  onClick={() => void handleCopy(msg.id, msg.content, false)}
                                  className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all flex items-center justify-center cursor-pointer"
                                >
                                  {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>{copiedId === msg.id ? (t("lunoAi.copied")) : (t("lunoAi.copyResponse"))}</TooltipContent>
                            </Tooltip>
                          )}

                          {(onInsertToSelectedNote || onInsertToActiveNote) && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={
                                    msg.generatedVideos && msg.generatedVideos.length > 0
                                      ? t("lunoAi.insertVideoToNote")
                                      : msg.generatedImages && msg.generatedImages.length > 0
                                        ? t("lunoAi.insertImageToNote")
                                        : t("lunoAi.insertToNote")
                                  }
                                  onClick={() => handleOpenInsertModalForMessage(msg)}
                                  className="h-7 w-7 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all flex items-center justify-center cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>
                                {msg.generatedVideos && msg.generatedVideos.length > 0
                                  ? t("lunoAi.insertVideoToNote")
                                  : msg.generatedImages && msg.generatedImages.length > 0
                                    ? t("lunoAi.insertImageToNote")
                                    : t("lunoAi.insertToNote")}
                              </TooltipContent>
                            </Tooltip>
                          )}

                          {onCreateNewNote && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("lunoAi.createAsNewNote")}
                                  onClick={() => handleOpenCreateNoteModalForMessage(msg)}
                                  className="h-7 w-7 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all flex items-center justify-center cursor-pointer"
                                >
                                  <FilePlus className="h-3.5 w-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>{t("lunoAi.createAsNewNote")}</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                ))}

                {isGenerating &&
                  streamingAssistantId &&
                  activeGenerationState?.statusIsToolStep &&
                  activeGenerationState?.statusKey && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      data-luno-ai-live-status="true"
                      className="flex items-center gap-1.5 py-1 text-[11.5px] text-muted-foreground"
                    >
                      {renderActiveGenerationStatusIcon(activeGenerationState.statusKey)}
                      <span className="truncate">
                        {t(activeGenerationState.statusKey, activeGenerationState.statusVars)}
                      </span>
                    </motion.div>
                  )}

                {isGenerating && !streamingAssistantId && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    data-luno-ai-live-status="true"
                    className="flex flex-col gap-1.5 py-2"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-foreground/90">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                      <span>{isGeneratingImage ? t("lunoAi.generatingImage") : t("lunoAi.thinking")}</span>
                    </div>
                    {activeGenerationState?.completedSteps &&
                      activeGenerationState.completedSteps.length > 0 && (
                        <div className="flex flex-col gap-1 pl-5">
                          {activeGenerationState.completedSteps.map((step, idx) => (
                            <div
                              key={`${step.key}-${idx}`}
                              className="flex items-center gap-1.5 text-[11px] text-muted-foreground/75"
                            >
                              <Check className="h-3 w-3 shrink-0 text-primary" />
                              <span className="truncate">{t(step.key, step.vars)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    {activeGenerationState?.statusKey && (
                      <div
                        data-luno-ai-status-detail="true"
                        className="flex items-center gap-1.5 pl-5 text-[11.5px] text-muted-foreground"
                      >
                        {renderActiveGenerationStatusIcon(activeGenerationState.statusKey)}
                        <span className="truncate">
                          {t(activeGenerationState.statusKey, activeGenerationState.statusVars)}
                        </span>
                      </div>
                    )}
                  </motion.div>
                )}

                {showFreeTierImageNotice && !isGenerating && (
                  <motion.div
                    data-luno-ai-free-tier-notice="true"
                    data-luno-ai-notice="true"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border border-border/60 bg-card ${isSidebar ? "p-3" : "p-4"} shadow-sm`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-semibold text-foreground leading-snug">
                          {t("lunoAi.imageFreeTierTitle")}
                        </h4>
                        <button
                          type="button"
                          aria-label={t("common.close")}
                          onClick={() => dismissFreeTierImageNotice()}
                          className="h-6 w-6 -mt-0.5 -mr-1 shrink-0 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                        {t("lunoAi.imageFreeTierNoticeDesc")}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-luno-ai-try-pollinations="true"
                          onClick={async () => {
                            const targetSessionId = currentSessionIdRef.current;
                            if (!targetSessionId || isGenerating) return;
                            let lastUserIdx = -1;
                            for (let i = messages.length - 1; i >= 0; i--) {
                              if (messages[i].role === "user" && Boolean(messages[i].content?.trim())) {
                                lastUserIdx = i;
                                break;
                              }
                            }
                            if (lastUserIdx === -1) return;
                            const lastUserImgMsg = messages[lastUserIdx];
                            const priorHistory = messages.slice(0, lastUserIdx);
                            const aspect = lastUserImgMsg.imageAspectRatio || imageAspectRatio;
                            dismissFreeTierImageNotice(targetSessionId);
                            const runId = startSessionGeneration(targetSessionId, true);
                            try {
                              const previousGeneratedImage =
                                await resolveLatestGeneratedImageFromHistory(priorHistory);
                              const { images, text, modelUsed } = await executeAiImageGeneration(
                                settings,
                                lastUserImgMsg.content,
                                {
                                  aspectRatio: aspect,
                                  previousGeneratedImage,
                                  history: buildImageHistoryItems(priorHistory),
                                  lang,
                                  forcePollinations: true,
                                  onStatus: (event) => setSessionGenerationStatus(targetSessionId, runId, event),
                                }
                              );
                              setSessionGenerationStatus(targetSessionId, runId, { stage: "saving_image" });
                              await persistGeneratedImages(images);
                              const assistantMsg: MessageItem = {
                                id: Date.now().toString(),
                                role: "assistant",
                                content: text || "",
                                timestamp: Date.now(),
                                modelUsed,
                                isFallback: true,
                                generatedImages: images,
                                isImageGeneration: true,
                                imageAspectRatio: aspect,
                              };
                              applySessionMessagesUpdate(targetSessionId, (prev) => [...prev, assistantMsg]);
                              if (!notifyBackgroundReplyReady(targetSessionId, { isImage: true })) {
                                toast({
                                  title: t("lunoAi.imageFallbackTitle"),
                                  description: t("lunoAi.imageFallbackFreeTierDesc", {
                                    model: formatModelName(modelUsed),
                                  }),
                                });
                              }
                            } catch (err) {
                              handleAiErrorNotification(err, "Failed to generate image", targetSessionId);
                            } finally {
                              clearSessionGeneration(targetSessionId, runId);
                            }
                          }}
                          className="h-8 px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{t("lunoAi.tryPollinationsImage")}</span>
                        </button>
                        {onOpenSettings && (
                          <button
                            type="button"
                            onClick={() => onOpenSettings("ai")}
                            className="h-8 px-3 rounded-xl border border-border/60 bg-background hover:bg-muted text-foreground text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                          >
                            <Settings className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>{t("lunoAi.openAiSettings")}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                {showPaidVideoNotice && !isGenerating && (
                  <motion.div
                    data-luno-ai-video-paid-notice="true"
                    data-luno-ai-notice="true"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border border-border/60 bg-card ${isSidebar ? "p-3" : "p-4"} shadow-sm`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-semibold text-foreground leading-snug">
                          {t("lunoAi.videoPaidKeyTitle")}
                        </h4>
                        <button
                          type="button"
                          aria-label={t("common.close")}
                          onClick={() => dismissPaidVideoNotice()}
                          className="h-6 w-6 -mt-0.5 -mr-1 shrink-0 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                        {t("lunoAi.videoPaidKeyNoticeDesc")}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {Boolean(settings.pollinationsApiKey?.trim()) &&
                          !activePaidVideoNotice?.triedPollinations && (
                            <button
                              type="button"
                              data-luno-ai-try-pollinations-video="true"
                              onClick={async () => {
                                const targetSessionId = currentSessionIdRef.current;
                                if (!targetSessionId || isGenerating) return;
                                let lastUserIdx = -1;
                                for (let i = messages.length - 1; i >= 0; i--) {
                                  if (messages[i].role === "user" && Boolean(messages[i].content?.trim())) {
                                    lastUserIdx = i;
                                    break;
                                  }
                                }
                                if (lastUserIdx === -1) return;
                                const lastUserVidMsg = messages[lastUserIdx];
                                const priorHistory = messages.slice(0, lastUserIdx);
                                const aspect = lastUserVidMsg.videoAspectRatio || videoAspectRatio;
                                const duration =
                                  lastUserVidMsg.videoDurationSeconds || videoDurationSeconds;
                                const refImgs = (lastUserVidMsg.attachedImagePreviews || []).map(
                                  (img) => ({ dataUrl: img.dataUrl, name: img.name })
                                );
                                dismissPaidVideoNotice(targetSessionId);
                                const runId = startSessionGeneration(targetSessionId, false, true);
                                try {
                                  const { videos, text, modelUsed } = await executeAiVideoGeneration(
                                    settings,
                                    lastUserVidMsg.content,
                                    {
                                      aspectRatio: aspect,
                                      durationSeconds: duration,
                                      referenceImages: refImgs,
                                      history: buildImageHistoryItems(priorHistory),
                                      lang,
                                      forcePollinations: true,
                                      onStatus: (event) =>
                                        setSessionGenerationStatus(targetSessionId, runId, event),
                                    }
                                  );
                                  setSessionGenerationStatus(targetSessionId, runId, {
                                    stage: "saving_video",
                                  });
                                  await persistGeneratedVideos(videos);
                                  const assistantMsg: MessageItem = {
                                    id: Date.now().toString(),
                                    role: "assistant",
                                    content: text || "",
                                    timestamp: Date.now(),
                                    modelUsed,
                                    isFallback: true,
                                    generatedVideos: videos,
                                    isVideoGeneration: true,
                                    videoAspectRatio: aspect,
                                    videoDurationSeconds: duration,
                                  };
                                  applySessionMessagesUpdate(targetSessionId, (prev) => [
                                    ...prev,
                                    assistantMsg,
                                  ]);
                                  if (!notifyBackgroundReplyReady(targetSessionId, { isVideo: true })) {
                                    toast({
                                      title: t("lunoAi.videoFallbackTitle"),
                                      description: t("lunoAi.videoFallbackPaidDesc", {
                                        model: formatModelName(modelUsed),
                                      }),
                                    });
                                  }
                                } catch (err) {
                                  handleAiErrorNotification(
                                    err,
                                    "Failed to generate video",
                                    targetSessionId
                                  );
                                } finally {
                                  clearSessionGeneration(targetSessionId, runId);
                                }
                              }}
                              className="h-8 px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                            >
                              <Video className="h-3.5 w-3.5 shrink-0" />
                              <span>{t("lunoAi.tryPollinationsImage")}</span>
                            </button>
                          )}
                        {onOpenSettings && (
                          <button
                            type="button"
                            onClick={() => onOpenSettings("ai")}
                            className={`h-8 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ${
                              Boolean(settings.pollinationsApiKey?.trim()) &&
                              !activePaidVideoNotice?.triedPollinations
                                ? "border border-border/60 bg-background hover:bg-muted text-foreground"
                                : "bg-primary text-primary-foreground hover:bg-primary/90"
                            }`}
                          >
                            <Settings
                              className={`h-3.5 w-3.5 shrink-0 ${
                                Boolean(settings.pollinationsApiKey?.trim()) &&
                                !activePaidVideoNotice?.triedPollinations
                                  ? "text-primary"
                                  : ""
                              }`}
                            />
                            <span>{t("lunoAi.openAiSettings")}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                <div ref={chatBottomRef} />
              </div>
            </div>
          )}

          {/* Footer Disclaimer in Hero Mode */}
          {messages.length === 0 && (
            <div className={`w-full shrink-0 ${isSidebar ? "px-2 py-1 text-[10px]" : "py-2.5 text-[10.5px]"} text-center flex items-center justify-center gap-1.5 text-muted-foreground select-none overflow-hidden`}>
              <Lock className={`${isSidebar ? "h-2.5 w-2.5" : "h-3 w-3"} shrink-0 opacity-70`} />
              <span className={isSidebar ? "truncate" : ""}>{t("lunoAi.disclaimer")}</span>
            </div>
          )}
        </div>

        {/* Docked Bottom Input Bar in Chat Mode */}
        {messages.length > 0 && (
          <div className={`w-full shrink-0 bg-transparent ${isSidebar ? "px-2 py-1.5" : "px-3 py-1.5"} space-y-1`}>
            <div className="w-full max-w-[50.4rem] mx-auto space-y-1.5">
              {editingUserMsgId && (
                <div className="flex items-center justify-between text-xs px-3.5 py-2 rounded-xl bg-muted/60 border border-border/70 shadow-sm text-foreground font-medium">
                  <div className="flex items-center gap-2">
                    <Pencil className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-foreground">{t("lunoAi.editingPrompt")}</span>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUserMsgId(null);
                          setPrompt("");
                        }}
                        className="text-muted-foreground hover:text-foreground p-0.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
                        aria-label={t("lunoAi.cancelEdit")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={4}>
                      {t("lunoAi.cancelEdit")}
                    </TooltipContent>
                  </Tooltip>
                </div>
              )}
              {renderComposerAttachedFiles()}

              <div
                data-luno-ai-composer="true"
                data-luno-ai-composer-compact="true"
                className={`relative w-full rounded-2xl border border-border/80 bg-card ${isSidebar ? "px-2.5 pt-2 pb-1.5 space-y-1" : "px-3.5 pt-2.5 pb-2 space-y-1.5"} shadow-none focus-within:border-primary focus-within:ring-0 transition-all`}
              >
                <div className="flex flex-wrap items-baseline gap-1 min-h-[26px] max-h-[136px]">
                  {activePrefix && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          onClick={() => setActivePrefix(null)}
                          className="text-primary font-bold text-xs @sm:text-[13px] select-none cursor-pointer hover:opacity-80 shrink-0"
                          aria-label={t("lunoAi.clickOrBackspaceToRemove")}
                        >
                          {activePrefix}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" sideOffset={4}>
                        {t("lunoAi.clickOrBackspaceToRemove")}
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <textarea
                    ref={chatInputRef}
                    data-luno-accept-image-paste="true"
                    rows={1}
                    value={prompt}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onPaste={handleComposerPaste}
                    onKeyDown={(e) => {
                      if (isSlashMenuOpen && filteredTools.length > 0) {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setSelectedSlashIndex((prev) => (prev + 1) % filteredTools.length);
                          return;
                        }
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setSelectedSlashIndex((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
                          return;
                        }
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applySlashTool(filteredTools[selectedSlashIndex]);
                          return;
                        }
                        if (e.key === "Escape") {
                          e.preventDefault();
                          setIsSlashMenuOpen(false);
                          return;
                        }
                      }

                      if (e.key === "Backspace" && activePrefix) {
                        const target = e.currentTarget as HTMLTextAreaElement;
                        if (!prompt || target.selectionStart === 0) {
                          e.preventDefault();
                          setActivePrefix(null);
                        }
                      } else if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendPrompt();
                      }
                    }}
                    placeholder={dynamicPlaceholder}
                    className={`flex-1 min-w-[140px] bg-transparent text-xs @sm:text-sm text-foreground font-normal placeholder:text-muted-foreground border-0 border-none outline-none ring-0 shadow-none focus:border-0 focus:border-none focus:outline-none focus:ring-0 focus:shadow-none resize-none overflow-y-auto ${isSidebar ? "min-h-[26px] max-h-[108px]" : "min-h-[26px] max-h-[136px]"} leading-relaxed py-0.5`}
                  />
                </div>

                {renderComposerToolbar(true)}
              </div>
            </div>

            {/* Footer Disclaimer in Chat Mode - Below Input Box */}
            <div className={`w-full text-center flex items-center justify-center gap-1.5 ${isSidebar ? "px-2 text-[10px]" : "text-[10.5px]"} text-muted-foreground select-none overflow-hidden`}>
              <Lock className={`${isSidebar ? "h-2.5 w-2.5" : "h-3 w-3"} shrink-0 opacity-70`} />
              <span className={isSidebar ? "truncate" : ""}>{t("lunoAi.disclaimer")}</span>
            </div>
          </div>
        )}

        {/* Per-session Gino AI Agent Sneak Peek Overlay (bounded to Main Chat Area so it never overlaps the Chat History panel) */}
        {!isSidebar && messages.length === 0 && activeGinoSneakPeek && (
          <div
            data-luno-ai-gino-sneak-peek="true"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden select-none"
          >
            <img
              key={activeGinoSneakPeek.playId}
              src={activeGinoSneakPeek.url}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-luno-ai-gino-sneak-peek-img="true"
              onLoad={() =>
                handleGinoSneakPeekImageLoad(
                  activeGinoSneakPeek.playId,
                  activeGinoSneakPeek.durationMs
                )
              }
              onError={() => {
                if (ginoSneakPeekActivePlayIdRef.current === activeGinoSneakPeek.playId) {
                  clearGinoSneakPeek(true, false);
                }
              }}
              className={`pointer-events-none block w-full h-auto select-none ${
                activeGinoSneakPeek.isLoaded ? "opacity-100" : "opacity-0"
              }`}
            />
          </div>
        )}
      </div>
      )}

      {/* Modal Dialog: Create New Note File from Luno AI */}
      <Dialog open={isCreateNoteModalOpen} onOpenChange={setIsCreateNoteModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("sidebar.createFileTitle")}</DialogTitle>
            <DialogDescription>
              {t("sidebar.createFileDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label htmlFor="luno-create-file-name" className="mb-2 block text-sm font-medium text-foreground">
                {t("sidebar.fileNameLabel")}
              </label>
              <input
                id="luno-create-file-name"
                type="text"
                value={createNoteFileName}
                onChange={(e) => setCreateNoteFileName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleConfirmCreateNewNote();
                  }
                }}
                placeholder="Untitled"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="luno-create-file-ext" className="mb-2 block text-sm font-medium text-foreground">
                {t("sidebar.fileTypeLabel")}
              </label>
              <Select value={createNoteFileExt} onValueChange={(v) => setCreateNoteFileExt(v as "md" | "html" | "txt")}>
                <SelectTrigger id="luno-create-file-ext" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="txt">{t("sidebar.fileTypeTxt")}</SelectItem>
                  <SelectItem value="md">{t("sidebar.fileTypeMd")}</SelectItem>
                  <SelectItem value="html">{t("sidebar.fileTypeHtml")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsCreateNoteModalOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={isPreparingInsert}
              onClick={() => void handleConfirmCreateNewNote()}
            >
              {t("sidebar.createFileAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Dialog: Select Note to Insert AI Content */}
      <Dialog open={isInsertModalOpen} onOpenChange={setIsInsertModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {t("lunoAi.selectNoteToInsert")}
            </DialogTitle>
            <DialogDescription>
              {insertVideosPayload && insertVideosPayload.length > 0
                ? t("lunoAi.selectNoteToInsertVideoDesc")
                : insertImagesPayload && insertImagesPayload.length > 0
                  ? t("lunoAi.selectNoteToInsertImageDesc")
                  : t("lunoAi.selectNoteToInsertDesc")}
            </DialogDescription>
          </DialogHeader>

          {/* Search Box */}
          <WorkspacePickerSearchBox
            value={searchInsertNoteQuery}
            onChange={setSearchInsertNoteQuery}
            placeholder={t("lunoAi.searchWorkspaceNotes")}
            className="my-1"
          />

          {/* Notes Folder Tree */}
          <div className="max-h-64 overflow-y-auto pr-1 py-1">
            <WorkspaceFolderTree
              notes={aiEligibleNotes}
              searchQuery={searchInsertNoteQuery}
              activeNoteId={activeNote?.id}
              actionType="insert"
              openedFolderName={openedFolderName}
              onSelectNote={(n) => {
                void handleConfirmInsertToNote(n);
              }}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsInsertModalOpen(false)}>
              {t("common.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Dialog: Select Workspace Note to Attach */}
      <Dialog open={isWorkspacePickerOpen} onOpenChange={setIsWorkspacePickerOpen}>
        <DialogContent className="max-w-md rounded-2xl p-4 gap-3">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-base font-bold">
              {t("lunoAi.selectWorkspaceNotes")}
            </DialogTitle>
          </DialogHeader>

          {/* Search Box */}
          <WorkspacePickerSearchBox
            value={searchWorkspaceQuery}
            onChange={setSearchWorkspaceQuery}
            placeholder={t("lunoAi.searchWorkspaceNotes")}
          />

          {/* Notes Folder Tree */}
          <div className="max-h-60 overflow-y-auto pr-1 py-1">
            <WorkspaceFolderTree
              notes={aiEligibleNotes}
              searchQuery={searchWorkspaceQuery}
              attachedFileNames={attachedFiles.map((f) => f.name)}
              actionType="attach"
              openedFolderName={openedFolderName}
              onSelectNote={(n) => handleAttachWorkspaceNote(n)}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Right Panel: Chat History Panel (Matches RightPanel.tsx 100%) */}
      <AnimatePresence>
        {!isSidebar && isHistoryRightPanelOpen && (
          <motion.aside
            data-luno-ai-history-panel="true"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 268, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="h-full w-[268px] shrink-0 border-l border-border bg-background flex flex-col select-none overflow-hidden"
          >
            {/* Header Tabs (Matches RightPanel.tsx) */}
            <div className="flex h-10 items-center justify-between border-b border-border/50 px-3.5 shrink-0">
              <AppTabs
                variant="underline"
                size="md"
                fit="content"
                showBorder={false}
                ariaLabel={t("lunoAi.chatHistory")}
                value="history"
                onValueChange={() => {}}
                layoutId="lunoAiHistoryPanelTab"
                items={[{ id: "history", label: t("lunoAi.chatHistory") }]}
              />

              <div className="flex items-center gap-1">
                {sessions.length > 0 && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("lunoAi.clearAll")}
                        onClick={requestClearAllHistory}
                        className="h-7 w-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("lunoAi.clearAll")}</TooltipContent>
                  </Tooltip>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("lunoAi.closePanel")}
                      onClick={() => setIsHistoryRightPanelOpen(false)}
                      className="h-7 w-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("lunoAi.closePanel")}</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Scrollable Content Body (Matches RightPanel.tsx padding & typography) */}
            <div className={`flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-xs ${filteredSessions.length === 0 ? "flex flex-col" : ""}`}>
              {/* Search History Filter (Matches Search Note UI) */}
              <div data-search-box="true" className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 h-9 border border-border/50 focus-within:border-primary focus-within:ring-0 shadow-none transition-all shrink-0">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  data-luno-ai-history-search="true"
                  type="text"
                  value={searchHistoryQuery}
                  onChange={(e) => setSearchHistoryQuery(e.target.value)}
                  placeholder={t("lunoAi.searchHistory")}
                  className="w-full bg-transparent text-[13px] font-medium text-foreground placeholder:text-muted-foreground outline-none"
                />
                {searchHistoryQuery && (
                  <button
                    type="button"
                    aria-label={t("webViewer.clear")}
                    onClick={() => setSearchHistoryQuery("")}
                    className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-0.5 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Chat Sessions List */}
              <div className={filteredSessions.length === 0 ? "flex-1 flex flex-col" : "space-y-3"}>
                {filteredSessions.length === 0 ? (
                  <EmptyState
                    icon={searchHistoryQuery.trim() ? <Search /> : <Clock />}
                    title={searchHistoryQuery.trim() ? t("lunoAi.noMatchingHistory") : t("lunoAi.noHistory")}
                    description={searchHistoryQuery.trim() ? t("lunoAi.noMatchingHistoryDesc") : t("lunoAi.noHistoryDesc")}
                    variant="compact"
                  />
                ) : (
                  <>
                    {pinnedSessions.length > 0 && (
                      <div className="space-y-1 luno-section-enter" data-luno-ai-history-section="pinned">
                        <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider shrink-0 select-none">
                          {t("lunoAi.pinnedChats")}
                        </div>
                        <div className="space-y-0.5">
                          {pinnedSessions.map((session) => renderHistorySessionCard(session, "panel"))}
                        </div>
                      </div>
                    )}

                    {unpinnedSessions.length > 0 && (
                      <div className="space-y-1" data-luno-ai-history-section="recent">
                        <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider shrink-0 select-none">
                          {t("lunoAi.recentChats")}
                        </div>
                        <div className="space-y-0.5">
                          {unpinnedSessions.map((session) => renderHistorySessionCard(session, "panel"))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Floating Slash Commands Menu (100% Identical to Editor UI) */}
      {isSlashMenuOpen && filteredTools.length > 0 && menuCoords && (
        <div
          role="menu"
          data-slash-menu="true"
          className="fixed z-[60] w-56 rounded-xl border border-border/80 bg-popover p-1.5 shadow-xl animate-in fade-in-80 zoom-in-95 flex flex-col max-h-72 overflow-hidden text-popover-foreground select-none"
          style={{
            ...(menuCoords.bottom !== undefined ? { bottom: `${menuCoords.bottom}px` } : { top: `${menuCoords.top}px` }),
            left: `${menuCoords.left}px`,
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground tracking-wider border-b border-border/40 shrink-0">
            {t("editor.slashMenuTitle")}
          </div>

          {canScrollUp && (
            <div
              role="button"
              tabIndex={-1}
              onMouseEnter={() => startAutoScroll("up")}
              onMouseLeave={stopAutoScroll}
              onClick={() => scrollSlashMenu("up")}
              className="flex cursor-default items-center justify-center py-1 shrink-0 text-muted-foreground select-none hover:text-foreground transition-colors"
            >
              <ChevronUp className="h-4 w-4" />
            </div>
          )}

          <div
            ref={slashMenuScrollRef}
            onScroll={checkSlashMenuScroll}
            className="overflow-y-auto no-scrollbar flex-1 py-1"
          >
            {filteredTools.map((tool, idx) => {
              const isSelected = idx === selectedSlashIndex;
              return (
                <div
                  key={tool.id}
                  role="menuitem"
                  tabIndex={0}
                  data-slash-item={idx}
                  data-selected={isSelected ? "true" : undefined}
                  onClick={() => applySlashTool(tool)}
                  onMouseEnter={() => setSelectedSlashIndex(idx)}
                  className={`flex cursor-pointer items-center rounded-lg px-3 py-1.5 text-[13px] transition-colors select-none gap-2.5 [&>span>svg]:h-4 [&>span>svg]:w-4 [&>span>svg]:shrink-0 [&>span>svg]:text-muted-foreground ${
                    isSelected
                      ? "bg-primary/15 text-primary font-medium [&>span>svg]:text-primary hover:bg-primary/[0.08] hover:text-primary hover:[&>span>svg]:text-primary hover:[&_svg]:text-primary"
                      : "text-foreground font-normal hover:bg-primary/[0.08] hover:text-primary hover:[&>span>svg]:text-primary hover:[&_svg]:text-primary"
                  }`}
                >
                  <span className="shrink-0">{tool.icon}</span>
                  <span className="flex-1 truncate">
                    {lang === "th" ? tool.labelTh : tool.labelEn}
                  </span>
                </div>
              );
            })}
          </div>

          {canScrollDown && (
            <div
              role="button"
              tabIndex={-1}
              onMouseEnter={() => startAutoScroll("down")}
              onMouseLeave={stopAutoScroll}
              onClick={() => scrollSlashMenu("down")}
              className="flex cursor-default items-center justify-center py-1 shrink-0 text-muted-foreground select-none hover:text-foreground transition-colors"
            >
              <ChevronDown className="h-4 w-4" />
            </div>
          )}
        </div>
      )}

      <MediaLightbox
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        ariaLabel={
          lightboxImage?.alt ||
          (lightboxImage?.mediaType === "video"
            ? t("lunoAi.generatedVideoPreview")
            : t("lunoAi.generatedImagePreview"))
        }
        footer={lightboxImage?.alt}
        topControls={
          lightboxImage && (
            <>
              {lightboxImage.message && (onInsertToSelectedNote || onInsertToActiveNote) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={
                        lightboxImage.mediaType === "video"
                          ? t("lunoAi.insertVideoToNote")
                          : t("lunoAi.insertImageToNote")
                      }
                      onClick={() => {
                        const targetMsg = lightboxImage.message;
                        setLightboxImage(null);
                        if (targetMsg) {
                          handleOpenInsertModalForMessage(targetMsg);
                        }
                      }}
                      className="p-2 rounded-xl bg-background/20 hover:bg-background/40 text-white border border-white/20 shadow-lg backdrop-blur-md transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {lightboxImage.mediaType === "video"
                      ? t("lunoAi.insertVideoToNote")
                      : t("lunoAi.insertImageToNote")}
                  </TooltipContent>
                </Tooltip>
              )}
              {lightboxImage.mediaType !== "video" && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("lunoAi.copyImage")}
                      onClick={() => void copyImageToClipboard(lightboxImage.src)}
                      className="p-2 rounded-xl bg-background/20 hover:bg-background/40 text-white border border-white/20 shadow-lg backdrop-blur-md transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Copy className="h-5 w-5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("lunoAi.copyImage")}</TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      lightboxImage.mediaType === "video"
                        ? t("lunoAi.downloadVideo")
                        : t("lunoAi.downloadImage")
                    }
                    onClick={() => downloadMediaFile(lightboxImage.src, lightboxImage.fileName)}
                    className="p-2 rounded-xl bg-background/20 hover:bg-background/40 text-white border border-white/20 shadow-lg backdrop-blur-md transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    <Download className="h-5 w-5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {lightboxImage.mediaType === "video"
                    ? t("lunoAi.downloadVideo")
                    : t("lunoAi.downloadImage")}
                </TooltipContent>
              </Tooltip>
            </>
          )
        }
      >
        {lightboxImage &&
          (lightboxImage.mediaType === "video" ? (
            <div className="w-[min(88vw,960px)] max-h-[82vh] rounded-xl overflow-hidden shadow-2xl">
              <VideoPlayer
                src={lightboxImage.src}
                title={lightboxImage.alt}
                fitContainer
                hideLoadingOverlay
                autoPlay
                className="w-full"
              />
            </div>
          ) : (
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              className="max-w-[92vw] max-h-[82vh] rounded-xl object-contain shadow-2xl"
            />
          ))}
      </MediaLightbox>

      <MarkdownFloatingTooltip tooltip={markdownTooltip} />

      {/* Confirmation Dialog: Clear All Chat History */}
      <AlertDialog open={clearAllHistoryDialogOpen} onOpenChange={setClearAllHistoryDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("lunoAi.clearAllConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("lunoAi.clearAllConfirmDesc", { count: sessions.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleClearAllHistory}
            >
              {t("lunoAi.clearAll")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog: Delete Single Chat Session */}
      <AlertDialog open={Boolean(sessionToDelete)} onOpenChange={(open) => !open && setSessionToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("lunoAi.deleteChatConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("lunoAi.deleteChatConfirmDesc", { title: sessionToDelete?.title || "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSessionToDelete(null)}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmDeleteSession}
            >
              {t("lunoAi.deleteChat")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
