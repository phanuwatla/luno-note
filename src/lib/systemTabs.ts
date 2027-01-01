import type { Note } from "@/hooks/useNotes";

export const SYSTEM_TAB_IDS = [
  "home",
  "trash",
  "settings",
  "help",
  "luno-ai",
  "templates",
  "relations",
  "favorites",
  "tags",
  "whats-new",
] as const;

export type SystemTabId = (typeof SYSTEM_TAB_IDS)[number];

const SYSTEM_TAB_SET = new Set<string>(SYSTEM_TAB_IDS);

export function isSystemTabId(id?: string | null): boolean {
  if (!id) return false;
  if (SYSTEM_TAB_SET.has(id)) return true;
  for (const prefix of SYSTEM_TAB_IDS) {
    if (id.startsWith(`${prefix}:`)) return true;
  }
  return false;
}

export const AI_PREVIEW_TAB_PREFIX = "ai-preview:";

export function isWebViewerTabId(id?: string | null): boolean {
  return Boolean(id && id.startsWith("web:"));
}

export function isAttachmentPreviewTabId(id?: string | null): boolean {
  return Boolean(id && id.startsWith(AI_PREVIEW_TAB_PREFIX));
}

export function isVirtualTabId(id?: string | null): boolean {
  return isSystemTabId(id) || isWebViewerTabId(id) || isAttachmentPreviewTabId(id);
}

export function isSystemTab(note?: Pick<Note, "id" | "fileType"> | null): boolean {
  if (!note) return false;
  if (note.fileType && SYSTEM_TAB_SET.has(note.fileType)) return true;
  return isSystemTabId(note.id);
}

export function isWebViewerTab(note?: Pick<Note, "id" | "fileType"> | null): boolean {
  if (!note) return false;
  return note.fileType === "web-viewer" || isWebViewerTabId(note.id);
}

export function isAttachmentPreviewTab(note?: Pick<Note, "id" | "fileType"> | null): boolean {
  if (!note) return false;
  return isAttachmentPreviewTabId(note.id);
}

export function isVirtualTab(note?: Pick<Note, "id" | "fileType"> | null): boolean {
  return isSystemTab(note) || isWebViewerTab(note) || isAttachmentPreviewTab(note);
}

export interface LunoAiAttachmentPreviewPayload {
  name: string;
  noteId?: string;
  content?: string;
  dataUrl?: string;
}

export interface AiAttachmentPreviewTabData {
  id: string;
  name: string;
  kind: "image" | "text";
  dataUrl?: string;
  content?: string;
  createdAt: number;
}

function fnv1aHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Generates a deterministic virtual tab ID (`ai-preview:<hash>`) so clicking the
 * same attached file chip focuses its existing Split View preview tab instead of
 * opening duplicate tabs.
 */
export function buildAiAttachmentPreviewTabId(payload: LunoAiAttachmentPreviewPayload): string {
  const isImage = Boolean(payload.dataUrl && payload.dataUrl.startsWith("data:image/"));
  const body = isImage ? payload.dataUrl || "" : payload.content || "";
  const sample =
    body.length > 512
      ? `${body.length}:${body.slice(0, 256)}:${body.slice(-256)}`
      : `${body.length}:${body}`;
  const fingerprint = fnv1aHash(`${isImage ? "img" : "txt"}|${payload.name}|${sample}`);
  return `${AI_PREVIEW_TAB_PREFIX}${fingerprint}`;
}

const SAFE_PREVIEW_IMAGE_DATA_URL_RE = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+$/i;

function inferPreviewContentFormat(fileName: string): Note["contentFormat"] {
  const lower = (fileName || "").trim().toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
  if (lower.endsWith(".canvas")) return "canvas";
  return "plain";
}

function estimatePreviewByteSize(preview: AiAttachmentPreviewTabData): number | undefined {
  if (preview.kind === "image" && preview.dataUrl) {
    const commaIdx = preview.dataUrl.indexOf(",");
    if (commaIdx !== -1) {
      const base64Len = preview.dataUrl.length - commaIdx - 1;
      if (base64Len > 0) {
        return Math.floor((base64Len * 3) / 4);
      }
    }
    return undefined;
  }
  if (typeof preview.content === "string") {
    return new Blob([preview.content]).size;
  }
  return undefined;
}

/**
 * Converts an ephemeral Luno AI attachment preview entry into a virtual `Note`
 * rendered directly by Luno Note's standard `<Editor />` tab preview UI.
 */
export function buildAiAttachmentPreviewNote(preview: AiAttachmentPreviewTabData): Note {
  if (preview.kind === "image") {
    const rawDataUrl = (preview.dataUrl || "").trim();
    const safeDataUrl = SAFE_PREVIEW_IMAGE_DATA_URL_RE.test(rawDataUrl) ? rawDataUrl : "";
    return {
      id: preview.id,
      title: preview.name,
      content: safeDataUrl,
      createdAt: preview.createdAt,
      updatedAt: preview.createdAt,
      fileName: preview.name,
      fileType: "image",
      fileSize: estimatePreviewByteSize(preview),
    };
  }

  return {
    id: preview.id,
    title: preview.name,
    content: preview.content || "",
    createdAt: preview.createdAt,
    updatedAt: preview.createdAt,
    fileName: preview.name,
    contentFormat: inferPreviewContentFormat(preview.name),
    fileSize: estimatePreviewByteSize(preview),
  };
}
