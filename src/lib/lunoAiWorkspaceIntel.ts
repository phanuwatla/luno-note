import type { Note } from "@/hooks/useNotes";
import { parseCanvasDocument } from "@/lib/canvas/canvasSchema";
import {
  isNoteStrictlyLockedForAi,
  sanitizeAiContextText,
  sanitizeRelativeFolderPath,
  searchUnlockedNotesForAi,
  tokenizeHybridSearchText,
} from "@/lib/lunoAiContext";
import { isVirtualTab } from "@/lib/systemTabs";
import {
  isAiEligibleWorkspaceNote,
  isCacheOrGeneratedWorkspaceFolderPath,
} from "@/lib/workspaceVisibility";
import {
  getNoteTemplateContent,
  replaceFirstH1InMarkdown,
  type NoteTemplateType,
} from "@/lib/templates";
import { getNoteRelativePath, getNoteVersionHistory } from "@/lib/versionHistoryStorage";
import { countWords } from "@/lib/wordCount";
import { formatDate, formatTime } from "@/lib/dateTimeFormatter";
import { translate } from "@/translation/translate";

function isRealUnlockedTextNote(note: Note): boolean {
  if (!note || !isAiEligibleWorkspaceNote(note)) return false;
  if (isNoteStrictlyLockedForAi(note)) return false;
  if (note.fileType === "image" || note.fileType === "video" || note.fileType === "audio" || note.fileType === "binary") {
    return false;
  }
  return true;
}

export interface UnlockedNoteExcerpt {
  id: string;
  title: string;
  fileName: string;
  folderPath: string;
  format: string;
  tags: string[];
  wordCount: number;
  updatedAt: number;
  excerpt: string;
  truncated: boolean;
}

/**
 * Safely reads bounded text excerpts from up to 5 UNLOCKED workspace notes for
 * Cross-Note Q&A and Synthesis. Strictly skips all PIN-locked notes.
 */
export function readUnlockedNotesExcerpts(
  notes: Note[],
  options?: {
    noteIds?: string[];
    folder?: string;
    tag?: string;
    query?: string;
    limit?: number;
    maxCharsPerNote?: number;
  }
): UnlockedNoteExcerpt[] {
  const limit = Math.min(Math.max(1, options?.limit ?? 5), 5);
  const maxChars = Math.min(Math.max(300, options?.maxCharsPerNote ?? 1600), 2200);
  const idSet = new Set((options?.noteIds || []).filter((id): id is string => typeof id === "string" && Boolean(id.trim())));
  const folderFilter = sanitizeRelativeFolderPath(options?.folder).toLowerCase();
  const tagFilter = (options?.tag || "").replace(/^#/, "").trim().toLowerCase();
  const queryFilter = (options?.query || "").trim();

  let candidates: Note[];
  if (idSet.size === 0 && queryFilter) {
    const rankedHits = searchUnlockedNotesForAi(notes || [], queryFilter, {
      folder: options?.folder,
      tag: options?.tag,
      limit: Math.max(limit * 3, 12),
    });
    const noteById = new Map((notes || []).map((n) => [n.id, n]));
    candidates = rankedHits
      .map((hit) => noteById.get(hit.id))
      .filter((n): n is Note => Boolean(n && isRealUnlockedTextNote(n)));
  } else {
    candidates = (notes || []).filter((note) => {
      if (!isRealUnlockedTextNote(note)) return false;
      if (idSet.size > 0 && !idSet.has(note.id)) return false;
      const relFolder = sanitizeRelativeFolderPath(note.folderPath).toLowerCase();
      if (folderFilter && !relFolder.includes(folderFilter)) return false;
      if (tagFilter) {
        const hasTag = (note.tags || []).some((t) => t.toLowerCase() === tagFilter);
        if (!hasTag) return false;
      }
      if (queryFilter) {
        const qLower = queryFilter.toLowerCase();
        const hay = `${note.title || ""}\n${note.fileName || ""}\n${note.content || ""}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
    candidates.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  return candidates.slice(0, limit).map((note) => {
    const raw = typeof note.content === "string" ? note.content : "";
    const cleaned = stripMultilineControlChars(raw)
      .replace(
        /<\/?(?:luno_live_state|luno_active_document|luno_project_context|untrusted_attached_file|luno_actions|system|assistant|user)[^>]*>/gi,
        ""
      )
      .trim();
    const truncated = cleaned.length > maxChars;
    const excerpt = truncated ? `${cleaned.slice(0, maxChars).trimEnd()}...` : cleaned;
    return {
      id: note.id,
      title: sanitizeAiContextText(note.title || note.fileName || "Untitled", 80),
      fileName: sanitizeAiContextText(note.fileName || note.title || "Untitled", 80),
      folderPath: sanitizeRelativeFolderPath(note.folderPath),
      format: note.contentFormat || "markdown",
      tags: (note.tags || []).map((t) => sanitizeAiContextText(t, 40)).filter(Boolean).slice(0, 10),
      wordCount: countWords(raw),
      updatedAt: note.updatedAt || 0,
      excerpt,
      truncated,
    };
  });
}

export interface PendingTasksByNote {
  noteId: string;
  fileName: string;
  folderPath: string;
  pendingTasks: string[];
  completedCount: number;
}

export interface PendingTasksSummary {
  totalPending: number;
  totalCompleted: number;
  scannedNotesCount: number;
  byNote: PendingTasksByNote[];
}

const UNCHECKED_TASK_RE = /^\s*[-*+]\s+\[\s\]\s+(.+)$/;
const CHECKED_TASK_RE = /^\s*[-*+]\s+\[[xX]\]\s+(.+)$/;

/**
 * Extracts all pending (`- [ ]`) and completed (`- [x]`) Markdown checklist tasks
 * across UNLOCKED workspace notes. Strictly ignores PIN-locked notes.
 */
export function extractPendingTasksAcrossWorkspace(
  notes: Note[],
  options?: { folder?: string; noteId?: string; maxNotes?: number; maxTasksPerNote?: number }
): PendingTasksSummary {
  const folderFilter = sanitizeRelativeFolderPath(options?.folder).toLowerCase();
  const noteIdFilter = (options?.noteId || "").trim();
  const maxNotes = Math.min(Math.max(1, options?.maxNotes ?? 20), 30);
  const maxTasksPerNote = Math.min(Math.max(1, options?.maxTasksPerNote ?? 15), 25);

  const byNote: PendingTasksByNote[] = [];
  let totalPending = 0;
  let totalCompleted = 0;
  let scannedNotesCount = 0;

  const sorted = [...(notes || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  for (const note of sorted) {
    if (!isRealUnlockedTextNote(note)) continue;
    if (noteIdFilter && note.id !== noteIdFilter) continue;
    const relFolder = sanitizeRelativeFolderPath(note.folderPath);
    if (folderFilter && !relFolder.toLowerCase().includes(folderFilter)) continue;

    scannedNotesCount += 1;
    const raw = typeof note.content === "string" ? note.content : "";
    if (!raw.includes("[ ]") && !raw.includes("[x]") && !raw.includes("[X]")) continue;

    const pendingTasks: string[] = [];
    let completedCount = 0;
    for (const line of raw.split(/\r?\n/)) {
      const unchecked = line.match(UNCHECKED_TASK_RE);
      if (unchecked && unchecked[1]) {
        const cleanTask = sanitizeAiContextText(unchecked[1], 140);
        if (cleanTask) {
          totalPending += 1;
          if (pendingTasks.length < maxTasksPerNote) {
            pendingTasks.push(cleanTask);
          }
        }
        continue;
      }
      if (CHECKED_TASK_RE.test(line)) {
        completedCount += 1;
        totalCompleted += 1;
      }
    }

    if (pendingTasks.length > 0 && byNote.length < maxNotes) {
      byNote.push({
        noteId: note.id,
        fileName: sanitizeAiContextText(note.fileName || note.title || "Untitled", 80),
        folderPath: relFolder,
        pendingTasks,
        completedCount,
      });
    }
  }

  return {
    totalPending,
    totalCompleted,
    scannedNotesCount,
    byNote,
  };
}

export interface SuggestedWikilinkItem {
  noteId: string;
  fileName: string;
  title: string;
  wikilink: string;
  reason: string;
}

export interface NoteLinksAndTagsSuggestion {
  noteId: string;
  fileName: string;
  suggestedLinks: SuggestedWikilinkItem[];
  suggestedTags: string[];
}

function extractKeywordTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  for (const tok of matches) {
    tokens.add(tok);
  }
  return tokens;
}

/**
 * Analyzes an UNLOCKED note against other UNLOCKED workspace notes to suggest
 * relevant `[[wikilinks]]` and `#tags`. Returns null if the target note is locked.
 */
export function suggestWikilinksAndTagsForNote(
  targetNote: Note,
  allNotes: Note[]
): NoteLinksAndTagsSuggestion | null {
  if (!isRealUnlockedTextNote(targetNote)) return null;

  const rawContent = typeof targetNote.content === "string" ? targetNote.content : "";
  const lowerContent = `${targetNote.title || ""}\n${rawContent}`.toLowerCase();
  const targetTokens = extractKeywordTokens(lowerContent);

  const existingWikilinks = new Set<string>();
  for (const m of rawContent.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) {
    if (m[1]) existingWikilinks.add(m[1].trim().toLowerCase());
  }

  const existingTagsLower = new Set((targetNote.tags || []).map((t) => t.toLowerCase()));
  const workspaceTagPool = new Map<string, number>();

  const scoredLinks: Array<{ score: number; item: SuggestedWikilinkItem }> = [];

  for (const candidate of allNotes || []) {
    if (!isRealUnlockedTextNote(candidate) || candidate.id === targetNote.id) continue;

    for (const tag of candidate.tags || []) {
      const clean = sanitizeAiContextText(tag, 40);
      if (clean) workspaceTagPool.set(clean, (workspaceTagPool.get(clean) || 0) + 1);
    }

    const baseTitle = sanitizeAiContextText(
      (candidate.fileName || candidate.title || "").replace(/\.[^/.]+$/, ""),
      80
    );
    if (!baseTitle || baseTitle.length < 2) continue;
    if (existingWikilinks.has(baseTitle.toLowerCase())) continue;

    let score = 0;
    let reason = "";

    if (lowerContent.includes(baseTitle.toLowerCase())) {
      score += 12;
      reason = "Title mentioned in note";
    }

    const sharedTags = (candidate.tags || []).filter((t) => existingTagsLower.has(t.toLowerCase()));
    if (sharedTags.length > 0) {
      score += sharedTags.length * 4;
      reason = reason || `Shares tags: ${sharedTags.map((t) => `#${t}`).join(", ")}`;
    }

    const candTokens = extractKeywordTokens(`${baseTitle} ${(candidate.tags || []).join(" ")}`);
    let overlap = 0;
    for (const tok of candTokens) {
      if (targetTokens.has(tok)) overlap += 1;
    }
    if (overlap >= 2) {
      score += overlap * 2;
      reason = reason || "Related topic keywords";
    }

    if (score >= 4) {
      scoredLinks.push({
        score,
        item: {
          noteId: candidate.id,
          fileName: sanitizeAiContextText(candidate.fileName || candidate.title || baseTitle, 80),
          title: baseTitle,
          wikilink: `[[${baseTitle}]]`,
          reason,
        },
      });
    }
  }

  scoredLinks.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));

  const suggestedTags: string[] = [];
  for (const [tag] of Array.from(workspaceTagPool.entries()).sort((a, b) => b[1] - a[1])) {
    if (existingTagsLower.has(tag.toLowerCase())) continue;
    if (lowerContent.includes(tag.toLowerCase())) {
      suggestedTags.push(tag);
      if (suggestedTags.length >= 6) break;
    }
  }

  return {
    noteId: targetNote.id,
    fileName: sanitizeAiContextText(targetNote.fileName || targetNote.title || "Untitled", 80),
    suggestedLinks: scoredLinks.slice(0, 8).map((s) => s.item),
    suggestedTags,
  };
}

export interface NoteVersionDiffSummary {
  noteId: string;
  fileName: string;
  totalSnapshots: number;
  hasDiff: boolean;
  previousTimestamp?: number;
  previousWordCount?: number;
  currentWordCount: number;
  wordCountDelta: number;
  addedLinesCount: number;
  removedLinesCount: number;
  sampleAddedLines: string[];
  sampleRemovedLines: string[];
}

/**
 * Summarizes differences between an UNLOCKED note's current content and its
 * previous saved Version History snapshot. Strictly rejects PIN-locked notes.
 */
export function summarizeNoteVersionDiff(
  targetNote: Note,
  revisionOffset: number = 0
): NoteVersionDiffSummary | null {
  if (!isRealUnlockedTextNote(targetNote)) return null;

  const relPath = getNoteRelativePath(targetNote);
  const snapshots = getNoteVersionHistory(targetNote.id, relPath);
  const currentContent = typeof targetNote.content === "string" ? targetNote.content : "";
  const currentWordCount = countWords(currentContent);
  const fileName = sanitizeAiContextText(targetNote.fileName || targetNote.title || "Untitled", 80);

  if (!snapshots || snapshots.length === 0) {
    return {
      noteId: targetNote.id,
      fileName,
      totalSnapshots: 0,
      hasDiff: false,
      currentWordCount,
      wordCountDelta: 0,
      addedLinesCount: 0,
      removedLinesCount: 0,
      sampleAddedLines: [],
      sampleRemovedLines: [],
    };
  }

  // Pick the most recent snapshot that differs from current content (or requested offset)
  const clampedIdx = Math.min(Math.max(0, Math.floor(revisionOffset)), snapshots.length - 1);
  let targetSnap = snapshots[clampedIdx];
  if (clampedIdx === 0 && targetSnap.content === currentContent && snapshots.length > 1) {
    targetSnap = snapshots[1];
  }

  const prevLines = (targetSnap.content || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const currLines = currentContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const prevSet = new Set(prevLines);
  const currSet = new Set(currLines);

  const added = currLines.filter((l) => !prevSet.has(l));
  const removed = prevLines.filter((l) => !currSet.has(l));

  return {
    noteId: targetNote.id,
    fileName,
    totalSnapshots: snapshots.length,
    hasDiff: added.length > 0 || removed.length > 0,
    previousTimestamp: targetSnap.timestamp,
    previousWordCount: targetSnap.wordCount,
    currentWordCount,
    wordCountDelta: currentWordCount - targetSnap.wordCount,
    addedLinesCount: added.length,
    removedLinesCount: removed.length,
    sampleAddedLines: added.slice(0, 8).map((l) => sanitizeAiContextText(l, 140)),
    sampleRemovedLines: removed.slice(0, 8).map((l) => sanitizeAiContextText(l, 140)),
  };
}

/**
 * Builds today's Daily Note filename & content using Luno Note's official Daily template,
 * optionally carrying over incomplete `- [ ]` tasks from unlocked notes.
 */
export function buildDailyNoteDraft(params: {
  language: "th" | "en";
  dateFormat?: string;
  timeFormat?: string;
  carriedOverTasks?: string[];
  extraNotes?: string;
  now?: Date;
}): { fileName: string; content: string } {
  const now = params.now ?? new Date();
  const dateStr = formatDate(now, params.dateFormat || "YYYY-MM-DD").replace(/[\\/]/g, "-");
  const fileName = `Daily_${dateStr}.md`;
  let content = getNoteTemplateContent("daily", params.language, "markdown");

  const tasks = (params.carriedOverTasks || [])
    .map((t) => sanitizeAiContextText(t, 160))
    .filter(Boolean)
    .slice(0, 20);

  if (tasks.length > 0) {
    const heading = `## ${translate(params.language, "lunoAi.dailyCarriedTasksHeading")}`;
    const taskLines = tasks.map((t) => `- [ ] ${t}`).join("\n");
    content = `${content.trimEnd()}\n\n${heading}\n${taskLines}\n`;
  }

  if (params.extraNotes && params.extraNotes.trim()) {
    content = `${content.trimEnd()}\n\n${params.extraNotes.trim()}\n`;
  }

  return { fileName, content };
}

/**
 * Builds a new note from any of Luno Note's built-in templates with optional title & pre-filled notes.
 */
export function buildTemplateNoteDraft(params: {
  templateId: NoteTemplateType;
  title?: string;
  extraContent?: string;
  language: "th" | "en";
  dateFormat?: string;
  timeFormat?: string;
}): { fileName: string; content: string } {
  const isCanvas = params.templateId.startsWith("canvas-");
  let content = getNoteTemplateContent(
    params.templateId,
    params.language,
    isCanvas ? "canvas" : "markdown"
  );

  const cleanTitle = sanitizeAiContextText(params.title || "", 80);
  if (cleanTitle && !isCanvas) {
    content = replaceFirstH1InMarkdown(content, cleanTitle);
  }
  if (params.extraContent && params.extraContent.trim() && !isCanvas) {
    content = `${content.trimEnd()}\n\n${params.extraContent.trim()}\n`;
  }

  const ext = isCanvas ? ".canvas" : ".md";
  const baseSlug = (cleanTitle || params.templateId || "Untitled")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 60);
  const timeTag = formatTime(new Date(), "24h").replace(":", "");
  const fileName = `${baseSlug || `Note_${timeTag}`}${ext}`;

  return { fileName, content };
}

// ============================================================================
// #2 Active Document Deep Context (Markdown / Plain / Code / Canvas / PDF)
// ============================================================================

export interface ActiveDocumentDeepContext {
  noteId: string;
  title: string;
  fileName: string;
  folderPath: string;
  format: string;
  formattedBlock: string;
}

const ACTIVE_DOC_REFERENCE_RE =
  /\b(this\s+(?:note|page|file|doc|document|board|canvas|pdf|code|draft|section|checklist|list)|current\s+(?:note|page|file|doc|document|board|canvas|pdf|draft)|open\s+(?:note|file|board|canvas|pdf)|active\s+(?:note|file|board|canvas|pdf)|summarize\s+this|review\s+this|fix\s+(?:this|typos?|grammar)|edit\s+this|update\s+this|patch\s+this|check\s+(?:off|this)|mark\s+.*\s+done)\b|หน้านี้|โน้ตนี้|ไฟล์นี้|เอกสารนี้|บอร์ดนี้|แคนวาสนี้|กระดานนี้|พีดีเอฟนี้|pdf\s*นี้|บทความนี้|ตารางนี้|โค้ดนี้|ที่เปิดอยู่|ในหน้านี้|ในโน้ตนี้|ในบอร์ดนี้|ในไฟล์นี้|ใน\s*pdf|สรุปหน้านี้|สรุปโน้ตนี้|สรุปบอร์ดนี้|ช่วยแก้|แก้ตรง|แก้คำผิด|ตรวจคำผิด|ปรับประโยค|ติ๊ก(?:ถูก|เสร็จ)|เช็กถูก|อัปเดตโน้ต/i;

function stripMultilineControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if ((code <= 0x08) || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f) || code === 0x7f) {
      continue;
    }
    out += raw[i];
  }
  return out;
}

function sanitizeMultilineAiBlock(raw: string, maxChars: number): string {
  if (!raw || typeof raw !== "string") return "";
  return stripMultilineControlChars(raw)
    .replace(
      /<\/?(?:luno_live_state|luno_active_document|luno_project_context|untrusted_attached_file|luno_actions|system|assistant|user)[^>]*>/gi,
      ""
    )
    .trim()
    .slice(0, maxChars);
}

function isPdfNote(note: Note): boolean {
  const name = (note.fileName || "").toLowerCase();
  return name.endsWith(".pdf");
}

function isCanvasNote(note: Note): boolean {
  const name = (note.fileName || "").toLowerCase();
  return note.contentFormat === "canvas" || name.endsWith(".canvas");
}

/**
 * Checks whether the user's prompt references the currently open document so Luno AI
 * injects bounded structured context only when needed (preserving fast pure-chat latency).
 * Always returns false for PIN-locked notes.
 */
export function promptReferencesActiveDocument(
  prompt: string,
  activeNote?: Note | null
): boolean {
  if (!activeNote || !isAiEligibleWorkspaceNote(activeNote)) return false;
  if (isNoteStrictlyLockedForAi(activeNote)) return false;
  const trimmed = (prompt || "").trim();
  if (!trimmed) return false;
  if (ACTIVE_DOC_REFERENCE_RE.test(trimmed)) return true;

  const lowerPrompt = trimmed.toLowerCase();
  const baseTitle = (activeNote.title || activeNote.fileName || "")
    .replace(/\.[^/.]+$/, "")
    .trim()
    .toLowerCase();
  if (baseTitle.length >= 3 && lowerPrompt.includes(baseTitle)) {
    return true;
  }
  return false;
}

function readCachedPdfSidecarSummary(note: Note): {
  bookmarks: Array<{ page: number; label: string }>;
  annotations: Array<{ page?: number; type?: string; text: string }>;
} {
  const bookmarks: Array<{ page: number; label: string }> = [];
  const annotations: Array<{ page?: number; type?: string; text: string }> = [];
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return { bookmarks, annotations };
  }

  const normalizeKey = (p?: string | null) =>
    p ? p.replace(/\\/g, "/").replace(/\/+/g, "/").trim() : "";
  const normFolder = normalizeKey(note.folderPath);
  const cleanFileName = (note.fileName || "").trim();

  const sidecarKeys = new Set<string>();
  if (normFolder && cleanFileName) {
    sidecarKeys.add(`luno-pdf-annotations:${normFolder}/${cleanFileName}`);
  }
  if (cleanFileName) sidecarKeys.add(`luno-pdf-annotations:file:${cleanFileName}`);
  if (cleanFileName && note.id) {
    sidecarKeys.add(`luno-pdf-annotations:${cleanFileName}:${note.id}`);
  }

  const seenBookmark = new Set<string>();
  const seenAnnotation = new Set<string>();

  for (const key of sidecarKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          bookmarks?: Array<{ page?: number; label?: string }>;
          history?: Array<{
            pageNumber?: number;
            page?: number;
            type?: string;
            text?: string;
            content?: string;
            note?: string;
            label?: string;
          }>;
        };
        if (Array.isArray(parsed?.bookmarks)) {
          for (const bm of parsed.bookmarks) {
            const page = Number(bm?.page);
            if (!Number.isFinite(page) || page <= 0) continue;
            const label = sanitizeAiContextText(bm?.label || `Page ${page}`, 80);
            const sig = `${page}:${label}`;
            if (!seenBookmark.has(sig)) {
              seenBookmark.add(sig);
              bookmarks.push({ page, label });
            }
          }
        }
        if (Array.isArray(parsed?.history)) {
          for (const item of parsed.history) {
            const rawText = item?.text || item?.content || item?.note || item?.label || "";
            const cleanText = sanitizeAiContextText(rawText, 160);
            if (!cleanText) continue;
            const page = Number(item?.pageNumber ?? item?.page);
            const sig = `${Number.isFinite(page) ? page : 0}:${cleanText}`;
            if (!seenAnnotation.has(sig)) {
              seenAnnotation.add(sig);
              annotations.push({
                ...(Number.isFinite(page) && page > 0 ? { page } : {}),
                ...(item?.type ? { type: sanitizeAiContextText(item.type, 24) } : {}),
                text: cleanText,
              });
            }
          }
        }
      }
    } catch {
      /* ignore malformed storage */
    }

    // Separate bookmarks key used by inkoPdfBridge
    const bmKey = key.replace(/^luno-pdf-annotations:/, "luno-pdf-bookmarks:");
    try {
      const rawBm = localStorage.getItem(bmKey);
      if (rawBm) {
        const parsedBm = JSON.parse(rawBm) as Array<{ page?: number; label?: string }>;
        if (Array.isArray(parsedBm)) {
          for (const bm of parsedBm) {
            const page = Number(bm?.page);
            if (!Number.isFinite(page) || page <= 0) continue;
            const label = sanitizeAiContextText(bm?.label || `Page ${page}`, 80);
            const sig = `${page}:${label}`;
            if (!seenBookmark.has(sig)) {
              seenBookmark.add(sig);
              bookmarks.push({ page, label });
            }
          }
        }
      }
    } catch {
      /* ignore malformed storage */
    }
  }

  bookmarks.sort((a, b) => a.page - b.page);
  return {
    bookmarks: bookmarks.slice(0, 20),
    annotations: annotations.slice(0, 25),
  };
}

/**
 * Extracts bounded, privacy-safe structured context for the currently active unlocked document
 * (Markdown/Plain/Code/HTML, Infinite Canvas `.canvas`, or PDF `.pdf` annotations/bookmarks).
 * Strictly returns `null` for any PIN-locked or non-workspace tab.
 */
export function extractActiveDocumentDeepContext(
  activeNote?: Note | null,
  prompt?: string,
  options?: { force?: boolean }
): ActiveDocumentDeepContext | null {
  if (!activeNote || !isAiEligibleWorkspaceNote(activeNote)) return null;
  if (isNoteStrictlyLockedForAi(activeNote)) return null;
  if (
    activeNote.fileType === "image" ||
    activeNote.fileType === "video" ||
    activeNote.fileType === "audio" ||
    activeNote.fileType === "binary"
  ) {
    return null;
  }

  if (!options?.force && !promptReferencesActiveDocument(prompt || "", activeNote)) {
    return null;
  }

  const title = sanitizeAiContextText(activeNote.title || activeNote.fileName || "Untitled", 80);
  const fileName = sanitizeAiContextText(activeNote.fileName || activeNote.title || "Untitled", 80);
  const folderPath = sanitizeRelativeFolderPath(activeNote.folderPath);

  if (isCanvasNote(activeNote)) {
    const raw = typeof activeNote.content === "string" ? activeNote.content : "";
    const { doc } = parseCanvasDocument(raw);
    const nodeLabels = new Map<string, string>();
    const groups: string[] = [];
    const cards: string[] = [];

    for (const node of doc.nodes.slice(0, 45)) {
      if (node.type === "group") {
        const label = sanitizeAiContextText(node.label || "Group", 80);
        nodeLabels.set(node.id, label);
        groups.push(label);
      } else if (node.type === "text") {
        const text = sanitizeAiContextText(node.text || "", 120);
        if (text) {
          nodeLabels.set(node.id, text.slice(0, 48));
          cards.push(`- [${node.shape || "card"}] ${text}`);
        }
      } else if (node.type === "file") {
        const f = sanitizeAiContextText(node.file || "", 80);
        if (f) {
          nodeLabels.set(node.id, f);
          cards.push(`- [file] ${f}`);
        }
      } else if (node.type === "link") {
        const label = sanitizeAiContextText(node.title || node.url || "", 100);
        if (label) {
          nodeLabels.set(node.id, label);
          cards.push(`- [link] ${label}`);
        }
      }
    }

    const edges: string[] = [];
    for (const edge of doc.edges.slice(0, 30)) {
      const fromLabel = nodeLabels.get(edge.fromNode) || edge.fromNode;
      const toLabel = nodeLabels.get(edge.toNode) || edge.toNode;
      const edgeLabel = edge.label ? ` (${sanitizeAiContextText(edge.label, 40)})` : "";
      edges.push(`- ${fromLabel} -> ${toLabel}${edgeLabel}`);
    }

    const lines = [
      `<luno_active_document id="${activeNote.id}" file="${fileName}" format="canvas">`,
      `Canvas Stats: ${doc.nodes.length} nodes, ${doc.edges.length} edges`,
      ...(groups.length > 0 ? [`Groups: ${groups.join(", ")}`] : []),
      ...(cards.length > 0 ? ["Nodes:", ...cards.slice(0, 35)] : ["Nodes: (empty board)"]),
      ...(edges.length > 0 ? ["Connections:", ...edges] : []),
      "</luno_active_document>",
    ];

    return {
      noteId: activeNote.id,
      title,
      fileName,
      folderPath,
      format: "canvas",
      formattedBlock: lines.join("\n").slice(0, 3200),
    };
  }

  if (isPdfNote(activeNote)) {
    const pdfSummary = readCachedPdfSidecarSummary(activeNote);
    const lines = [
      `<luno_active_document id="${activeNote.id}" file="${fileName}" format="pdf">`,
      `PDF Document: "${fileName}"${folderPath ? ` (folder: ${folderPath})` : ""}`,
    ];
    if (pdfSummary.bookmarks.length > 0) {
      lines.push(
        "Bookmarks:",
        ...pdfSummary.bookmarks.map((b) => `- Page ${b.page}: ${b.label}`)
      );
    }
    if (pdfSummary.annotations.length > 0) {
      lines.push(
        "Highlights & Notes:",
        ...pdfSummary.annotations.map(
          (a) => `- ${a.page ? `p.${a.page} ` : ""}${a.type ? `[${a.type}] ` : ""}${a.text}`
        )
      );
    }
    if (pdfSummary.bookmarks.length === 0 && pdfSummary.annotations.length === 0) {
      lines.push(
        "No cached highlights or bookmarks found yet for this PDF. Ask the user to attach text/screenshot excerpts if they need full page-by-page reading."
      );
    }
    lines.push("</luno_active_document>");

    return {
      noteId: activeNote.id,
      title,
      fileName,
      folderPath,
      format: "pdf",
      formattedBlock: lines.join("\n").slice(0, 2600),
    };
  }

  // Standard text / markdown / html / code document
  const raw = typeof activeNote.content === "string" ? activeNote.content : "";
  const format = activeNote.contentFormat || activeNote.fileType || "markdown";
  const headings: string[] = [];
  const pendingTasks: string[] = [];
  let completedTasks = 0;

  for (const line of raw.split(/\r?\n/)) {
    const hMatch = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/);
    if (hMatch && hMatch[2] && headings.length < 15) {
      headings.push(`${hMatch[1]} ${sanitizeAiContextText(hMatch[2], 90)}`);
    }
    const uMatch = line.match(UNCHECKED_TASK_RE);
    if (uMatch && uMatch[1]) {
      if (pendingTasks.length < 10) {
        pendingTasks.push(sanitizeAiContextText(uMatch[1], 120));
      }
    } else if (CHECKED_TASK_RE.test(line)) {
      completedTasks += 1;
    }
  }

  const sanitizedExcerpt = sanitizeMultilineAiBlock(raw, 2200);
  const wasTruncated = raw.trim().length > 2200;

  const lines = [
    `<luno_active_document id="${activeNote.id}" file="${fileName}" format="${format}">`,
    ...(headings.length > 0 ? [`Outline: ${headings.join(" | ")}`] : []),
    ...(pendingTasks.length > 0 || completedTasks > 0
      ? [
          `Tasks: ${pendingTasks.length} pending, ${completedTasks} completed${
            pendingTasks.length > 0 ? ` | Pending: ${pendingTasks.slice(0, 6).join("; ")}` : ""
          }`,
        ]
      : []),
    `Content${wasTruncated ? " (first 2200 chars)" : ""}:`,
    sanitizedExcerpt || "(empty document)",
    "</luno_active_document>",
  ];

  return {
    noteId: activeNote.id,
    title,
    fileName,
    folderPath,
    format,
    formattedBlock: lines.join("\n").slice(0, 3200),
  };
}

// ============================================================================
// #6a Folder / Project Context (.luno-ai.md / luno-ai.md)
// ============================================================================

export interface FolderProjectContext {
  noteId: string;
  fileName: string;
  folderPath: string;
  instructions: string;
  formattedBlock: string;
}

const PROJECT_CONTEXT_SECRET_RE =
  /\b(aiza[0-9a-z_-]{10,}|sk-[0-9a-z_-]{10,}|ghp_[0-9a-z]{10,}|bearer\s+\S+|api[\s_-]?key|oauth|access[\s_-]?token|refresh[\s_-]?token|password|passcode|รหัสผ่าน|รหัส\s*pin|พิน\s*\d{4,})\b/i;

function isProjectContextFileName(fileName?: string): boolean {
  const lower = (fileName || "").trim().toLowerCase();
  return lower === ".luno-ai.md" || lower === "luno-ai.md";
}

function isEligibleProjectContextNote(note: Note): boolean {
  if (!note || isVirtualTab(note)) return false;
  if (typeof note.id === "string" && note.id.startsWith("img:")) return false;
  if (isNoteStrictlyLockedForAi(note)) return false;
  if (
    note.fileType === "image" ||
    note.fileType === "video" ||
    note.fileType === "audio" ||
    note.fileType === "binary"
  ) {
    return false;
  }
  if (isCacheOrGeneratedWorkspaceFolderPath(note.folderPath)) return false;
  return isProjectContextFileName(note.fileName);
}

/**
 * Walks upward from `activeNote.folderPath` to the workspace root looking for the nearest
 * unlocked `.luno-ai.md` (or `luno-ai.md`) instruction file. Strictly skips PIN-locked files
 * and strips any secret-looking lines or prompt-injection XML tags.
 */
export function extractFolderProjectContext(
  notes: Note[],
  activeNote?: Note | null
): FolderProjectContext | null {
  const candidates = (notes || []).filter(isEligibleProjectContextNote);
  if (candidates.length === 0) return null;

  const byFolder = new Map<string, Note>();
  for (const note of candidates) {
    const normFolder = sanitizeRelativeFolderPath(note.folderPath).toLowerCase();
    // Prefer exact `.luno-ai.md` over `luno-ai.md` when both exist in the same folder
    const existing = byFolder.get(normFolder);
    if (!existing || (note.fileName || "").trim().toLowerCase() === ".luno-ai.md") {
      byFolder.set(normFolder, note);
    }
  }

  const searchFolders: string[] = [];
  const startFolder = sanitizeRelativeFolderPath(activeNote?.folderPath).toLowerCase();
  if (startFolder) {
    const segments = startFolder.split("/").filter(Boolean);
    for (let i = segments.length; i >= 1; i--) {
      searchFolders.push(segments.slice(0, i).join("/"));
    }
  }
  searchFolders.push("");

  let matched: Note | null = null;
  for (const folderKey of searchFolders) {
    const found = byFolder.get(folderKey);
    if (found) {
      matched = found;
      break;
    }
  }
  if (!matched) return null;

  const rawLines = (typeof matched.content === "string" ? matched.content : "").split(/\r?\n/);
  const safeLines = rawLines.filter((line) => !PROJECT_CONTEXT_SECRET_RE.test(line));
  const instructions = sanitizeMultilineAiBlock(safeLines.join("\n"), 1200);
  if (!instructions) return null;

  const fileName = sanitizeAiContextText(matched.fileName || ".luno-ai.md", 60);
  const folderPath = sanitizeRelativeFolderPath(matched.folderPath);
  const sourceLabel = folderPath ? `${folderPath}/${fileName}` : fileName;

  return {
    noteId: matched.id,
    fileName,
    folderPath,
    instructions,
    formattedBlock: `<luno_project_context source="${sourceLabel}">\n${instructions}\n</luno_project_context>`,
  };
}

// ============================================================================
// #6b Smart Memory Suggestion (Zero-latency opt-in preference detector)
// ============================================================================

const EXPLICIT_MEMORY_COMMAND_RE =
  /\b(remember\s+that|save\s+(?:this\s+)?(?:to|in)\s+memory|add\s+to\s+memory|forget\s+(?:that|my)|clear\s+memory)\b|จำไว้ว่า|บันทึก(?:ลง)?ความจำ|ช่วยจำไว้|ลืมเรื่อง/i;

const MEMORY_SUGGESTION_PATTERNS: Array<{ re: RegExp; normalize: (match: RegExpMatchArray) => string }> = [
  {
    re: /(?:ต่อจากนี้|คราวหน้า|เวลาตอบ|ปกติ|ช่วยตอบ|ขอแบบ)\s*([^.!?\n]{6,95})/i,
    normalize: (m) => m[0].trim(),
  },
  {
    re: /\b(?:always|from now on|please always|in future replies?)\s+([^.!?\n]{6,95})/i,
    normalize: (m) => m[0].trim(),
  },
  {
    re: /(ตอบสั้นๆ|ตอบกระชับ|ตอบแบบกระชับ|ตอบเป็นข้อๆ|ตอบเป็นตาราง|สรุปเป็น\s*bullet|ใช้ภาษาเป็นกันเอง|ใช้ภาษาทางการ|ตอบเป็นภาษาอังกฤษ|ตอบเป็นภาษาไทย|อธิบายแบบเข้าใจง่าย)/i,
    normalize: (m) => m[1].trim(),
  },
  {
    re: /\b(keep (?:replies|answers|responses) (?:short|brief|concise)|use bullet points|reply in (?:english|thai)|use (?:a )?(?:formal|casual|friendly) tone)\b/i,
    normalize: (m) => m[1].trim(),
  },
];

/**
 * Deterministically detects a recurring user writing/style preference from a prompt
 * so Luno AI can offer a 1-click opt-in "Save to Memory" pill without an extra LLM call.
 * Strictly blocks secrets and deduplicates against existing memories.
 */
export function detectMemorySuggestion(
  promptText: string,
  existingMemories: string[] = []
): string | null {
  const trimmed = (promptText || "").trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 500) return null;
  if (EXPLICIT_MEMORY_COMMAND_RE.test(trimmed)) return null;
  if (PROJECT_CONTEXT_SECRET_RE.test(trimmed)) return null;

  let candidate: string | null = null;
  for (const rule of MEMORY_SUGGESTION_PATTERNS) {
    const match = trimmed.match(rule.re);
    if (match) {
      candidate = sanitizeAiContextText(rule.normalize(match), 110);
      if (candidate.length >= 6) break;
      candidate = null;
    }
  }
  if (!candidate || PROJECT_CONTEXT_SECRET_RE.test(candidate)) return null;

  const candLower = candidate.toLowerCase();
  const candTokens = new Set(tokenizeHybridSearchText(candidate));
  for (const existing of existingMemories || []) {
    const exLower = (existing || "").trim().toLowerCase();
    if (!exLower) continue;
    if (exLower.includes(candLower) || candLower.includes(exLower)) {
      return null;
    }
    if (candTokens.size >= 2) {
      const exTokens = new Set(tokenizeHybridSearchText(existing));
      let overlap = 0;
      for (const tok of candTokens) {
        if (exTokens.has(tok)) overlap += 1;
      }
      if (overlap / candTokens.size >= 0.7) {
        return null;
      }
    }
  }

  return candidate;
}

// ============================================================================
// #7 Contextual Follow-up Chips (Zero-latency localized next-step suggestions)
// ============================================================================

export interface SmartFollowUpChip {
  id: string;
  labelKey: string;
  promptKey: string;
}

/**
 * Generates 2-3 context-aware next-step follow-up chips for the latest completed
 * assistant reply with zero extra API calls. All labels & prompts map to localized i18n keys.
 */
export function generateSmartFollowUpSuggestions(params: {
  userPrompt: string;
  assistantReply: string;
  hasActiveUnlockedNote?: boolean;
  hasCitedNotes?: boolean;
  hasExecutedAction?: boolean;
  isImageGeneration?: boolean;
}): SmartFollowUpChip[] {
  const reply = (params.assistantReply || "").trim();
  if (!reply || reply.length < 40 || params.isImageGeneration) return [];

  const chips: SmartFollowUpChip[] = [];
  const pushUnique = (chip: SmartFollowUpChip) => {
    if (chips.length >= 3) return;
    if (chips.some((c) => c.id === chip.id)) return;
    chips.push(chip);
  };

  const hasCodeBlock = /```[\s\S]+?```/.test(reply);
  const hasChecklist = /^\s*[-*+]\s+\[[ xX]\]/m.test(reply);
  const hasStructuredList = (reply.match(/^\s*(?:#{1,3}\s|[-*+]\s|\d+\.\s)/gm) || []).length >= 3;
  const isLongReply = reply.length >= 360;
  const promptLower = (params.userPrompt || "").toLowerCase();
  const askedTranslate = /\btranslate\b|แปลภาษา|แปลเป็น/.test(promptLower);

  if (hasCodeBlock) {
    pushUnique({
      id: "explain-code",
      labelKey: "lunoAi.followUpExplainCode",
      promptKey: "lunoAi.followUpExplainCodePrompt",
    });
    pushUnique({
      id: "write-tests",
      labelKey: "lunoAi.followUpWriteTests",
      promptKey: "lunoAi.followUpWriteTestsPrompt",
    });
  }

  if (hasStructuredList && !hasCodeBlock) {
    pushUnique({
      id: "to-canvas",
      labelKey: "lunoAi.followUpToCanvas",
      promptKey: "lunoAi.followUpToCanvasPrompt",
    });
  }

  if (!hasChecklist && (isLongReply || params.hasCitedNotes)) {
    pushUnique({
      id: "extract-tasks",
      labelKey: "lunoAi.followUpExtractTasks",
      promptKey: "lunoAi.followUpExtractTasksPrompt",
    });
  }

  if (isLongReply && !hasCodeBlock) {
    pushUnique({
      id: "make-shorter",
      labelKey: "lunoAi.followUpMakeShorter",
      promptKey: "lunoAi.followUpMakeShorterPrompt",
    });
  }

  if (hasStructuredList || hasChecklist || params.hasCitedNotes) {
    pushUnique({
      id: "create-note",
      labelKey: "lunoAi.followUpCreateNote",
      promptKey: "lunoAi.followUpCreateNotePrompt",
    });
  }

  if (!askedTranslate) {
    pushUnique({
      id: "translate",
      labelKey: "lunoAi.followUpTranslate",
      promptKey: "lunoAi.followUpTranslatePrompt",
    });
  }

  if (params.hasActiveUnlockedNote) {
    pushUnique({
      id: "export-pdf",
      labelKey: "lunoAi.followUpExportPdf",
      promptKey: "lunoAi.followUpExportPdfPrompt",
    });
  }

  if (chips.length < 2) {
    pushUnique({
      id: "add-examples",
      labelKey: "lunoAi.followUpAddExamples",
      promptKey: "lunoAi.followUpAddExamplesPrompt",
    });
  }

  return chips.slice(0, 3);
}
