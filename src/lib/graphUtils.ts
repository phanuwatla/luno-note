import type { Note } from "@/hooks/useNotes";
import { isSystemOrWebTab } from "@/hooks/useTabs";
import { isEncryptedNote } from "./noteCrypto";
import {
  isWorkspaceVisibleNote,
  isCacheOrGeneratedWorkspaceFolderPath,
  isCacheOrGeneratedWorkspaceFileName,
} from "./workspaceVisibility";
import { isAudioMedia, isVideoMedia } from "./webmClassifier";
import { extractCanvasLinkedTargets } from "./canvas/canvasSchema";

export type GraphNodeType = "note" | "image" | "video" | "audio" | "file";

export interface GraphNode {
  id: string;
  title: string;
  label: string;
  folderPath?: string;
  tags?: string[];
  degree: number;
  connectionIds: Set<string>;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isFavorite?: boolean;
  nodeType?: GraphNodeType;
  imageSrc?: string;
  mediaSrc?: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
}

export interface NoteGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export const IMAGE_EXTENSIONS_REGEX = /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|tiff?|heic|heif)(?:[?#].*)?$/i;
export const VIDEO_EXTENSIONS_REGEX = /\.(mp4|webm|mkv|avi|mov|wmv|flv|m4v|3gp|ogv|m2ts|mts|mpg|mpeg)(?:[?#].*)?$/i;
export const AUDIO_EXTENSIONS_REGEX = /\.(mp3|wav|ogg|m4a|aac|flac|wma|aiff|opus|mid|midi|weba)(?:[?#].*)?$/i;
export const ATTACHMENT_EXTENSIONS_REGEX = /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz)(?:[?#].*)?$/i;

const KNOWN_EXT_BASENAME_RE = /\.(7z|3gp|[a-zA-Z][a-zA-Z0-9]{0,9})$/i;
const WEB_HTML_EXTENSIONS = new Set([".html", ".htm"]);
const WEB_CSS_EXTENSIONS = new Set([".css"]);
const WEB_SCRIPT_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx"]);
const NON_DOCUMENT_FILE_TYPES = new Set(["image", "video", "audio", "binary"]);

function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isExternalLinkUrl(raw?: string): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return /^(?:https?:\/\/|\/\/|mailto:|tel:|javascript:|vbscript:|file:|about:|luno-browser:)/i.test(trimmed);
}

function isInlineBlobOrDataUrl(raw?: string): boolean {
  if (!raw || typeof raw !== "string") return false;
  return /^(?:data:|blob:)/i.test(raw.trim());
}

/**
 * Strips fenced code blocks, HTML `<pre>`/`<code>`, HTML comments (including page sticker metadata),
 * and inline code spans so syntax examples and decorative metadata never create false graph links.
 */
export function stripNonContentMarkdown(content?: string): string {
  if (!content || typeof content !== "string") return "";

  // 1. Fenced code blocks (```...``` or ~~~...~~~)
  let clean = content.replace(
    /(^|\r?\n)([ \t]*)(`{3,}|~{3,})[^\r\n]*(?:\r?\n[\s\S]*?)?(?:\r?\n[ \t]*\3[ \t]*(?=\r?\n|$)|$)/g,
    "$1"
  );
  // 2. HTML <pre> and <code> blocks
  clean = clean.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, " ");
  clean = clean.replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, " ");
  // 3. HTML comments (including <!--luno:stickers ...--> and commented-out links)
  clean = clean.replace(/<!--[\s\S]*?-->/g, " ");
  // 4. Inline code spans (`...`, ``...``)
  clean = clean.replace(/(`+)[^\r\n]*?\1/g, " ");

  return clean;
}

function stripJsComments(code: string): string {
  return code.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
    (match, strLiteral) => (strLiteral ? strLiteral : " ")
  );
}

/**
 * Extracts a trailing file extension from a path/filename (e.g. ".pdf", ".md", ".canvas"),
 * ignoring numeric dot labels such as "Version 1.2".
 */
export function extractKnownFileExtension(pathStr?: string): string | null {
  if (!pathStr || typeof pathStr !== "string") return null;
  const clean = pathStr.split(/[?#]/)[0].trim().replace(/\\/g, "/");
  const base = clean.split("/").pop() || "";
  if (!base || (base.startsWith(".") && base.indexOf(".", 1) === -1)) return null;
  const match = KNOWN_EXT_BASENAME_RE.exec(base);
  return match ? `.${match[1].toLowerCase()}` : null;
}

function normalizeFolderSegments(folderPath?: string): string[] {
  if (!folderPath) return [];
  return folderPath
    .replace(/\\/g, "/")
    .split("/")
    .filter((seg) => seg && seg !== ".");
}

function resolvePathSegments(rawPath: string, baseSegments: string[]): string {
  const result = [...baseSegments];
  for (const seg of rawPath.replace(/\\/g, "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (result.length > 0) result.pop();
    } else {
      result.push(seg);
    }
  }
  return result.join("/");
}

/**
 * Cleans a raw Markdown/HTML/wikilink target by removing angle brackets, optional trailing quoted
 * titles, hash fragments (`#heading` / `#^block`), query parameters, and percent-encoding.
 */
function cleanLinkTarget(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  let cleaned = raw.trim();
  if (!cleaned) return "";
  cleaned = cleaned.replace(/^<|>$/g, "").trim();
  cleaned = cleaned.replace(/\s+["'][^"']*["']$/, "").trim();
  if (!cleaned || cleaned.startsWith("#")) return "";
  if (isExternalLinkUrl(cleaned) || isInlineBlobOrDataUrl(cleaned)) return "";
  cleaned = cleaned.split("#")[0].split("?")[0].trim();
  if (!cleaned) return "";
  cleaned = safeDecodeUri(cleaned).replace(/\\/g, "/").trim();
  return cleaned;
}

export function isImageSource(src?: string): boolean {
  if (!src || typeof src !== "string") return false;
  const trimmed = src.trim();
  if (trimmed.startsWith("data:image/")) return true;
  if (trimmed.startsWith("blob:")) {
    if (isAudioMedia(trimmed) || isVideoMedia(trimmed)) return false;
    return true;
  }
  return IMAGE_EXTENSIONS_REGEX.test(trimmed);
}

type MediaMeta = { contentFormat?: string; fileType?: string; fileName?: string; title?: string } | null;

export function isVideoSource(src?: string, meta?: MediaMeta): boolean {
  if (!src || typeof src !== "string") return false;
  const trimmed = src.trim();
  if (trimmed.startsWith("data:video/")) return true;
  if (trimmed.startsWith("data:image/") || trimmed.startsWith("data:audio/")) return false;
  return isVideoMedia(trimmed, meta);
}

export function isAudioSource(src?: string, meta?: MediaMeta): boolean {
  if (!src || typeof src !== "string") return false;
  const trimmed = src.trim();
  if (trimmed.startsWith("data:audio/")) return true;
  if (trimmed.startsWith("data:image/") || trimmed.startsWith("data:video/")) return false;
  return isAudioMedia(trimmed, meta);
}

export function isAttachmentFileSource(src?: string): boolean {
  if (!src || typeof src !== "string") return false;
  const trimmed = src.trim();
  return ATTACHMENT_EXTENSIONS_REGEX.test(trimmed);
}

function isMediaOrAttachmentTarget(src?: string): boolean {
  if (!src) return false;
  const clean = src.split(/[?#]/)[0].trim();
  if (!clean) return false;
  return (
    isImageSource(clean) ||
    isVideoSource(clean) ||
    isAudioSource(clean) ||
    isAttachmentFileSource(clean)
  );
}

export function classifyMediaSource(
  src: string,
  fallbackType: GraphNodeType = "image"
): GraphNodeType {
  if (!src) return fallbackType;
  const clean = src.split(/[?#]/)[0].trim().toLowerCase();

  if (clean.startsWith("data:image/")) return "image";
  if (clean.startsWith("data:video/")) return "video";
  if (clean.startsWith("data:audio/")) return "audio";

  if (isAudioMedia(clean)) return "audio";
  if (isVideoMedia(clean)) return "video";
  if (IMAGE_EXTENSIONS_REGEX.test(clean)) return "image";
  if (ATTACHMENT_EXTENSIONS_REGEX.test(clean)) return "file";

  return fallbackType;
}

export interface ExtractedImageLink {
  src: string;
  alt?: string;
}

export interface ExtractedMediaLink {
  src: string;
  alt?: string;
  mediaType: GraphNodeType;
}

/**
 * Extracts all local embedded / referenced media and attachment files from note content:
 * 1. Wikilink embeds: ![[image.png]], ![[video.mp4|640]], ![[voice.mp3]], ![[doc.pdf]]
 * 2. Markdown media: ![alt](path/to/media.png|mp4|mp3)
 * 3. HTML images: <img src="..." alt="..." /> (excluding decorative data-sticker="true")
 * 4. HTML video: <video src="..."></video> or <video><source src="..." /></video>
 * 5. HTML audio: <audio src="..."></audio> or <audio><source src="..." /></audio>
 * 6. Wikilinks to media/attachments: [[video.mp4]], [[audio.mp3]], [[image.png]], [[doc.pdf]]
 * 7. Markdown links to media/attachments: [watch](video.mp4), [listen](audio.mp3), [view](doc.pdf)
 *
 * Excludes fenced/inline code, HTML comments, decorative stickers, external web URLs, and raw blob/data URLs.
 */
export function extractNoteMediaLinks(content?: string): ExtractedMediaLink[] {
  if (!content || typeof content !== "string") return [];

  const sanitizedContent = stripNonContentMarkdown(content);
  const results: ExtractedMediaLink[] = [];
  const seenSrc = new Set<string>();

  const addMedia = (rawSrc: string, alt?: string, explicitType?: GraphNodeType) => {
    let cleanSrc = rawSrc.trim();
    if (!cleanSrc) return;
    cleanSrc = cleanSrc.replace(/^<|>$/g, "").replace(/\s+["'][^"']*["']$/, "").trim();
    if (!cleanSrc || cleanSrc.startsWith("#")) return;
    if (isExternalLinkUrl(cleanSrc) || isInlineBlobOrDataUrl(cleanSrc)) return;

    const decodedForCheck = safeDecodeUri(cleanSrc.split(/[?#]/)[0].trim());
    if (!decodedForCheck) return;

    const mediaType = explicitType || classifyMediaSource(decodedForCheck);
    const isQr = /\bqrcode\b/i.test(decodedForCheck) || /\bdata-qr-code\b/i.test(alt || "");

    const isValid =
      isImageSource(decodedForCheck) ||
      isVideoSource(decodedForCheck) ||
      isAudioSource(decodedForCheck) ||
      isAttachmentFileSource(decodedForCheck) ||
      explicitType !== undefined ||
      isQr;

    if (!isValid) return;

    const dedupeKey = decodedForCheck.replace(/\\/g, "/").toLowerCase();
    if (!seenSrc.has(dedupeKey)) {
      seenSrc.add(dedupeKey);
      results.push({
        src: decodedForCheck,
        alt: alt?.trim(),
        mediaType,
      });
    }
  };

  // 1. Wikilink embeds: ![[path]] or ![[path|alt_or_width]]
  const embedRegex = /!\[\[([^\]|\r\n]+)(?:\|([^\]\r\n]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = embedRegex.exec(sanitizedContent)) !== null) {
    const rawTarget = match[1]?.trim();
    const altOrWidth = match[2]?.trim();
    if (rawTarget) {
      addMedia(rawTarget, altOrWidth);
    }
  }

  // 2. Standard Markdown images / media: ![alt](url)
  const mdImgRegex = /!\[([^\]]*)\]\(([^)\r\n]+)\)/g;
  while ((match = mdImgRegex.exec(sanitizedContent)) !== null) {
    const alt = match[1]?.trim();
    const rawUrlPart = match[2]?.trim();
    if (rawUrlPart) {
      addMedia(rawUrlPart, alt);
    }
  }

  // 3. HTML img tags: <img src="..." alt="..." /> or <img data-relative-src="..." ... />
  const htmlImgRegex = /<img\b([^>]+)>/gi;
  while ((match = htmlImgRegex.exec(sanitizedContent)) !== null) {
    const tagAttrs = match[1];
    // Decorative inline stickers are not knowledge attachments
    if (/\bdata-sticker=["']true["']/i.test(tagAttrs)) continue;

    const srcMatch = /\bsrc=["']([^"']+)["']/i.exec(tagAttrs);
    const relMatch = /\bdata-relative-src=["']([^"']+)["']/i.exec(tagAttrs);
    const altMatch = /\balt=["']([^"']*)["']/i.exec(tagAttrs);
    const isQr = /\bdata-qr-code=["']true["']/i.test(tagAttrs) || /\bdata-qr-text=/i.test(tagAttrs);

    const chosenSrc = relMatch?.[1]?.trim() || srcMatch?.[1]?.trim();
    if (chosenSrc) {
      const cleanSrc = chosenSrc.replace(/^<|>$/g, "").replace(/\s+["'][^"']*["']$/, "").trim();
      if (cleanSrc && !isExternalLinkUrl(cleanSrc) && !isInlineBlobOrDataUrl(cleanSrc) && (isImageSource(cleanSrc) || isQr)) {
        addMedia(cleanSrc, altMatch?.[1]?.trim(), "image");
      }
    }
  }

  // 4. HTML video tags: <video ...> or <video ...><source src="..." ...></video>
  const htmlVideoRegex = /<video\b([^>]*)>([\s\S]*?)(?:<\/video>|$)/gi;
  while ((match = htmlVideoRegex.exec(sanitizedContent)) !== null) {
    const tagAttrs = match[1];
    const innerHtml = match[2] || "";
    const srcMatch = /\bsrc=["']([^"']+)["']/i.exec(tagAttrs);
    const relMatch = /\bdata-relative-src=["']([^"']+)["']/i.exec(tagAttrs);
    const titleMatch = /\b(?:data-title|title)=["']([^"']*)["']/i.exec(tagAttrs);

    let chosenSrc = relMatch?.[1]?.trim() || srcMatch?.[1]?.trim();
    if (!chosenSrc && innerHtml) {
      const sourceMatch = /<source\b[^>]*\bsrc=["']([^"']+)["']/i.exec(innerHtml);
      if (sourceMatch?.[1]?.trim()) {
        chosenSrc = sourceMatch[1].trim();
      }
    }

    if (chosenSrc) {
      const cleanSrc = chosenSrc.replace(/^<|>$/g, "").replace(/\s+["'][^"']*["']$/, "").trim();
      if (cleanSrc && !isExternalLinkUrl(cleanSrc) && !isInlineBlobOrDataUrl(cleanSrc)) {
        const isExplicitAudio = /\.(mp3|wav|ogg|m4a|aac|flac|wma|aiff|opus|mid|midi|weba)$/i.test(cleanSrc);
        const type = isExplicitAudio ? "audio" : "video";
        addMedia(cleanSrc, titleMatch?.[1]?.trim(), type);
      }
    }
  }

  // 5. HTML audio tags: <audio ...> or <audio ...><source src="..." ...></audio>
  const htmlAudioRegex = /<audio\b([^>]*)>([\s\S]*?)(?:<\/audio>|$)/gi;
  while ((match = htmlAudioRegex.exec(sanitizedContent)) !== null) {
    const tagAttrs = match[1];
    const innerHtml = match[2] || "";
    const srcMatch = /\bsrc=["']([^"']+)["']/i.exec(tagAttrs);
    const relMatch = /\bdata-relative-src=["']([^"']+)["']/i.exec(tagAttrs);
    const titleMatch = /\b(?:data-title|title)=["']([^"']*)["']/i.exec(tagAttrs);

    let chosenSrc = relMatch?.[1]?.trim() || srcMatch?.[1]?.trim();
    if (!chosenSrc && innerHtml) {
      const sourceMatch = /<source\b[^>]*\bsrc=["']([^"']+)["']/i.exec(innerHtml);
      if (sourceMatch?.[1]?.trim()) {
        chosenSrc = sourceMatch[1].trim();
      }
    }

    if (chosenSrc) {
      const cleanSrc = chosenSrc.replace(/^<|>$/g, "").replace(/\s+["'][^"']*["']$/, "").trim();
      if (cleanSrc && !isExternalLinkUrl(cleanSrc) && !isInlineBlobOrDataUrl(cleanSrc)) {
        const isExplicitVideo = /\.(mp4|mkv|avi|mov|wmv|flv|m4v|3gp|ogv|m2ts|mts|mpg|mpeg)$/i.test(cleanSrc);
        const type = isExplicitVideo ? "video" : "audio";
        addMedia(cleanSrc, titleMatch?.[1]?.trim(), type);
      }
    }
  }

  // 6. Wikilinks to media/attachments: [[file.mp4]], [[song.mp3]], [[image.png]], [[doc.pdf]]
  const wikilinkRegex = /(?:^|[^!])\[\[([^\]|\r\n]+)(?:\|([^\]\r\n]+))?\]\]/g;
  while ((match = wikilinkRegex.exec(sanitizedContent)) !== null) {
    const rawTarget = match[1]?.trim();
    const alias = match[2]?.trim();
    if (rawTarget) {
      const clean = safeDecodeUri(rawTarget.split(/[?#]/)[0].trim());
      if (isMediaOrAttachmentTarget(clean)) {
        addMedia(rawTarget, alias);
      }
    }
  }

  // 7. Markdown standard links to media/attachments: [text](file.mp4), [text](song.mp3), [text](doc.pdf)
  const mdLinkRegex = /(?:^|[^!])\[([^\]]*)\]\(([^)\r\n]+)\)/g;
  while ((match = mdLinkRegex.exec(sanitizedContent)) !== null) {
    const alt = match[1]?.trim();
    const rawUrlPart = match[2]?.trim();
    if (rawUrlPart) {
      const clean = cleanLinkTarget(rawUrlPart);
      if (clean && isMediaOrAttachmentTarget(clean)) {
        addMedia(rawUrlPart, alt);
      }
    }
  }

  return results;
}

/**
 * Extracts all embedded / inserted images from note content (backwards compatibility wrapper).
 */
export function extractNoteImageLinks(content?: string): ExtractedImageLink[] {
  return extractNoteMediaLinks(content)
    .filter((m) => m.mediaType === "image")
    .map((m) => ({ src: m.src, alt: m.alt }));
}

/**
 * Resolves a local media/attachment path to a corresponding workspace note (if present),
 * prioritizing exact relative path resolution before falling back to same-folder or filename match.
 */
export function resolveLinkedMediaNote(
  src: string,
  notes: Note[],
  sourceFolderPath?: string
): Note | null {
  if (!src || !notes || notes.length === 0) return null;

  // Direct ID match
  const directId = notes.find((n) => n.id === src);
  if (directId) return directId;

  const clean = safeDecodeUri(src.split(/[?#]/)[0].trim()).replace(/\\/g, "/");
  if (!clean || isExternalLinkUrl(clean) || isInlineBlobOrDataUrl(clean)) return null;

  const attachMatch = clean.match(/^(?:\/|\.\.\/|\.\/)*(attachments?(?:\/[^/]+)*)\/([^/]+)$/i);
  const canonicalAttachLower = attachMatch ? `${attachMatch[1]}/${attachMatch[2]}`.toLowerCase() : "";

  const sourceSegments = normalizeFolderSegments(sourceFolderPath);
  const sourceFolderLower = sourceSegments.join("/").toLowerCase();

  const resolvedFromSource = clean.startsWith("/")
    ? resolvePathSegments(clean.replace(/^\/+/, ""), [])
    : resolvePathSegments(clean, sourceSegments);
  const resolvedFromSourceLower = resolvedFromSource.toLowerCase();

  let cleanRoot = clean.replace(/^\/+/, "");
  while (cleanRoot.startsWith("./") || cleanRoot.startsWith("../")) {
    cleanRoot = cleanRoot.replace(/^(\.\/|\.\.\/)+/, "");
  }
  const cleanRootLower = cleanRoot.toLowerCase();
  const fileName = cleanRoot.split("/").pop()?.toLowerCase() || "";
  const hasExplicitFolderPath = clean.includes("/") && !clean.startsWith("./");

  const candidates = notes
    .filter((n) => n && n.id && !isSystemOrWebTab(n.id))
    .map((n) => {
      const nFileName = (n.fileName || "").toLowerCase();
      const nTitle = (n.title || "").toLowerCase();
      const normFolder = normalizeFolderSegments(n.folderPath).join("/").toLowerCase();
      const nRelPath = n.fileName
        ? (normFolder ? `${normFolder}/${nFileName}` : nFileName)
        : "";
      return { note: n, nFileName, nTitle, normFolder, nRelPath };
    });

  // 0. If the path explicitly targets workspace attachments/ or attachment/, only bind to a note
  // inside that attachment path — never hijack an unrelated workspace image/media with the same basename.
  if (canonicalAttachLower) {
    const exactAttach = candidates.find((c) => c.nRelPath && c.nRelPath === canonicalAttachLower);
    return exactAttach ? exactAttach.note : null;
  }

  // 1. Exact relative path resolved from source folder
  if (resolvedFromSourceLower) {
    const exactSource = candidates.find((c) => c.nRelPath && c.nRelPath === resolvedFromSourceLower);
    if (exactSource) return exactSource.note;
  }

  // 2. Exact root-relative path
  if (cleanRootLower) {
    const exactRoot = candidates.find((c) => c.nRelPath && c.nRelPath === cleanRootLower);
    if (exactRoot) return exactRoot.note;
  }

  // 3. Same-folder filename match
  if (sourceFolderLower && fileName) {
    const sameFolder = candidates.find(
      (c) => c.normFolder === sourceFolderLower && c.nFileName && c.nFileName === fileName
    );
    if (sameFolder) return sameFolder.note;
  }

  // 4. Suffix path match
  if (cleanRootLower) {
    const suffixMatch = candidates.find(
      (c) => c.nRelPath && cleanRootLower.endsWith(`/${c.nRelPath}`)
    );
    if (suffixMatch) return suffixMatch.note;
  }

  // 5. Fallback filename or title match
  // If an explicit folder path was given and not found, only fall back when the filename is unique in workspace.
  const fileNameMatches = candidates.filter((c) => c.nFileName && c.nFileName === fileName);
  if (hasExplicitFolderPath) {
    return fileNameMatches.length === 1 ? fileNameMatches[0].note : null;
  }
  if (fileNameMatches.length > 0) {
    return fileNameMatches[0].note;
  }

  const titleMatch = candidates.find(
    (c) =>
      NON_DOCUMENT_FILE_TYPES.has(c.note.fileType || "") &&
      c.nTitle &&
      (c.nTitle === fileName || c.nTitle === cleanRootLower)
  );
  return titleMatch ? titleMatch.note : null;
}

/**
 * Resolves an image link/source to a corresponding note in workspace notes (if present).
 */
export function resolveLinkedImageNote(
  src: string,
  notes: Note[],
  sourceFolderPath?: string
): Note | null {
  return resolveLinkedMediaNote(src, notes, sourceFolderPath);
}

/**
 * Extracts all raw internal document link targets from Markdown / Plain Text content:
 * - Wikilinks: [[Target]], [[Target|Alias]], [[Target#Heading]]
 * - Document embeds (transclusion): ![[Target]], ![[Board.canvas]]
 * - HTML wikilinks / internal links: data-wikilink="...", href="wikilink:...", relative <a href="...">
 * - Standard Markdown internal links: [label](target.md), [label](My%20Board.canvas), [label](../notes.txt)
 *
 * Excludes code blocks, inline code, HTML comments, external URLs, heading-only `#anchors`,
 * and media/attachment targets (handled separately by `extractNoteMediaLinks`).
 */
export function extractNoteLinks(content?: string): string[] {
  if (!content || typeof content !== "string") return [];

  const sanitizedContent = stripNonContentMarkdown(content);
  const targets: string[] = [];
  const seen = new Set<string>();

  const pushTarget = (raw?: string) => {
    const clean = cleanLinkTarget(raw);
    if (!clean || isMediaOrAttachmentTarget(clean)) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      targets.push(clean);
    }
  };

  // 1. Wikilinks and document embeds: [[Target]], [[Target|Alias]], ![[Note]], ![[Board.canvas]]
  const wikilinkOrEmbedRegex = /!?\[\[([^\]|\r\n]+)(?:\|([^\]\r\n]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = wikilinkOrEmbedRegex.exec(sanitizedContent)) !== null) {
    pushTarget(match[1]);
  }

  // 2. HTML data-wikilink or href="wikilink:..."
  const dataWikiRegex = /data-wikilink=["']([^"']+)["']/gi;
  while ((match = dataWikiRegex.exec(sanitizedContent)) !== null) {
    pushTarget(match[1]);
  }

  const hrefWikiRegex = /href=["']wikilink:([^"']+)["']/gi;
  while ((match = hrefWikiRegex.exec(sanitizedContent)) !== null) {
    pushTarget(match[1]);
  }

  // 3. Relative HTML anchor links: <a href="./other.md"> (non-wikilink, non-external)
  const htmlAnchorRegex = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi;
  while ((match = htmlAnchorRegex.exec(sanitizedContent)) !== null) {
    const rawHref = match[1]?.trim();
    if (!rawHref || /^wikilink:/i.test(rawHref)) continue;
    pushTarget(rawHref);
  }

  // 4. Standard Markdown internal links: [text](target.md), [text](./note.txt), [text](../board.canvas)
  const mdLinkRegex = /(?:^|[^!])\[[^\]]*\]\(([^)\r\n]+)\)/g;
  while ((match = mdLinkRegex.exec(sanitizedContent)) !== null) {
    pushTarget(match[1]);
  }

  return targets;
}

/**
 * Resolves a raw document link target to an existing workspace document ID using deterministic priority:
 * 1. Exact path resolved relative to `sourceFolderPath`
 * 2. Exact workspace-relative path from root
 * 3. Exact full filename match (preferring same folder)
 * 4. Basename / title match (only when target does not specify an incompatible extension)
 */
export function resolveLinkedNoteId(
  target: string,
  notes: Note[],
  sourceFolderPath?: string
): string | null {
  if (!target || !notes || notes.length === 0) return null;

  const cleaned = cleanLinkTarget(target);
  if (!cleaned) return null;

  const targetExt = extractKnownFileExtension(cleaned);
  const sourceSegments = normalizeFolderSegments(sourceFolderPath);
  const sourceFolderLower = sourceSegments.join("/").toLowerCase();

  const resolvedFromSource = cleaned.startsWith("/")
    ? resolvePathSegments(cleaned.replace(/^\/+/, ""), [])
    : resolvePathSegments(cleaned, sourceSegments);
  const resolvedFromSourceLower = resolvedFromSource.toLowerCase();

  const rootClean = resolvePathSegments(cleaned.replace(/^\/+/, ""), []);
  const rootCleanLower = rootClean.toLowerCase();

  const fileNameOnly = rootCleanLower.split("/").pop() || "";
  const baseOnly = targetExt ? fileNameOnly.slice(0, -targetExt.length) : fileNameOnly;

  const candidates = notes
    .filter(
      (n) =>
        n &&
        n.id &&
        !isSystemOrWebTab(n.id) &&
        !NON_DOCUMENT_FILE_TYPES.has(n.fileType || "") &&
        !(n as Note & { isFolder?: boolean }).isFolder
    )
    .map((n) => {
      const fullFileName = (n.fileName || "").toLowerCase();
      const noteExt = extractKnownFileExtension(fullFileName);
      const nameWithoutExt = noteExt
        ? fullFileName.slice(0, -noteExt.length)
        : (n.fileName || n.title || "").toLowerCase();
      const title = (n.title || "").toLowerCase();
      const normFolder = normalizeFolderSegments(n.folderPath).join("/").toLowerCase();
      const relPath = fullFileName ? (normFolder ? `${normFolder}/${fullFileName}` : fullFileName) : "";
      const relPathWithoutExt = nameWithoutExt
        ? normFolder
          ? `${normFolder}/${nameWithoutExt}`
          : nameWithoutExt
        : "";
      return {
        note: n,
        fullFileName,
        noteExt,
        nameWithoutExt,
        title,
        normFolder,
        relPath,
        relPathWithoutExt,
      };
    });

  // Extension guard: if the target explicitly specifies an extension (e.g. ".pdf" or ".txt"),
  // never cross-match a document with a different extension (e.g. ".md").
  const isExtCompatible = (noteExt: string | null): boolean => {
    if (!targetExt) return true;
    return noteExt === targetExt;
  };

  // Tier 1: Exact path resolved from source folder
  if (resolvedFromSourceLower) {
    const exactSourceWithExt = candidates.find(
      (c) => isExtCompatible(c.noteExt) && c.relPath && c.relPath === resolvedFromSourceLower
    );
    if (exactSourceWithExt) return exactSourceWithExt.note.id;

    if (!targetExt) {
      const exactSourceNoExt = candidates.find(
        (c) => c.relPathWithoutExt && c.relPathWithoutExt === resolvedFromSourceLower
      );
      if (exactSourceNoExt) return exactSourceNoExt.note.id;
    }
  }

  // Tier 2: Exact workspace-relative path from root
  if (rootCleanLower) {
    const exactRootWithExt = candidates.find(
      (c) => isExtCompatible(c.noteExt) && c.relPath && c.relPath === rootCleanLower
    );
    if (exactRootWithExt) return exactRootWithExt.note.id;

    if (!targetExt) {
      const exactRootNoExt = candidates.find(
        (c) => c.relPathWithoutExt && c.relPathWithoutExt === rootCleanLower
      );
      if (exactRootNoExt) return exactRootNoExt.note.id;
    }
  }

  // If the link explicitly contained a directory path (e.g. a moved file like "Chapter 2/Note.md"),
  // fall back ONLY when there is a single unambiguous workspace document with that exact filename.
  const hasExplicitPath = cleaned.includes("/");
  if (hasExplicitPath) {
    if (fileNameOnly) {
      const uniqueFullMatches = candidates.filter(
        (c) => isExtCompatible(c.noteExt) && c.fullFileName === fileNameOnly
      );
      if (uniqueFullMatches.length === 1) {
        return uniqueFullMatches[0].note.id;
      }
    }
    if (!targetExt && baseOnly) {
      const uniqueBaseMatches = candidates.filter((c) => c.nameWithoutExt === baseOnly);
      if (uniqueBaseMatches.length === 1) {
        return uniqueBaseMatches[0].note.id;
      }
    }
    return null;
  }

  // Tier 3: Full filename match (prefer same folder)
  if (fileNameOnly) {
    const sameFolderFull = sourceFolderLower
      ? candidates.find(
          (c) =>
            isExtCompatible(c.noteExt) &&
            c.normFolder === sourceFolderLower &&
            c.fullFileName === fileNameOnly
        )
      : undefined;
    if (sameFolderFull) return sameFolderFull.note.id;

    const anyFull = candidates.find(
      (c) => isExtCompatible(c.noteExt) && c.fullFileName === fileNameOnly
    );
    if (anyFull) return anyFull.note.id;
  }

  // Tier 4: Basename / title match (strictly when target had no explicit file extension)
  if (!targetExt) {
    if (sourceFolderLower) {
      const sameFolderBase = candidates.find(
        (c) =>
          c.normFolder === sourceFolderLower &&
          (c.nameWithoutExt === baseOnly || c.title === rootCleanLower)
      );
      if (sameFolderBase) return sameFolderBase.note.id;
    }

    const anyBase = candidates.find(
      (c) => c.nameWithoutExt === baseOnly || c.title === rootCleanLower
    );
    if (anyBase) return anyBase.note.id;
  }

  return null;
}

function isGraphVisibleDocumentNote(n: Note): boolean {
  if (!n || !n.id) return false;
  if (!isWorkspaceVisibleNote(n)) return false;
  if (isCacheOrGeneratedWorkspaceFolderPath(n.folderPath)) return false;
  if (isCacheOrGeneratedWorkspaceFileName(n.fileName)) return false;
  if ((n as Note & { isFolder?: boolean }).isFolder) return false;
  return true;
}

export function isMarkdownFile(n: Note): boolean {
  if (!isGraphVisibleDocumentNote(n) || NON_DOCUMENT_FILE_TYPES.has(n.fileType || "")) {
    return false;
  }
  const fileName = (n.fileName || "").toLowerCase();
  if (fileName) {
    return fileName.endsWith(".md") || fileName.endsWith(".markdown");
  }
  return n.contentFormat === "markdown" && !!n.title && n.title !== "Untitled";
}

export function isCanvasGraphFile(n: Note): boolean {
  if (!isGraphVisibleDocumentNote(n) || NON_DOCUMENT_FILE_TYPES.has(n.fileType || "")) {
    return false;
  }
  if (n.contentFormat === "canvas") return true;
  const fileName = (n.fileName || "").toLowerCase();
  return fileName.endsWith(".canvas");
}

export function isPlainTextGraphFile(n: Note): boolean {
  if (!isGraphVisibleDocumentNote(n) || NON_DOCUMENT_FILE_TYPES.has(n.fileType || "")) {
    return false;
  }
  const fileName = (n.fileName || "").toLowerCase();
  if (fileName) {
    return fileName.endsWith(".txt");
  }
  return n.contentFormat === "plain" && !!n.title && n.title !== "Untitled";
}

/**
 * Primary workspace documents that always appear as graph nodes (even when unlinked):
 * Markdown (.md/.markdown), Infinite Canvas (.canvas), and Plain Text (.txt).
 */
export function isPrimaryGraphDocument(n: Note): boolean {
  return isMarkdownFile(n) || isCanvasGraphFile(n) || isPlainTextGraphFile(n);
}

/**
 * Authored non-primary text/code workspace documents (e.g. .html, .css, .js, .ts, .json)
 * that join the graph automatically whenever they participate in a real explicit link.
 */
export function isConnectedOnlyWorkspaceDocument(n: Note): boolean {
  if (!isGraphVisibleDocumentNote(n) || NON_DOCUMENT_FILE_TYPES.has(n.fileType || "")) {
    return false;
  }
  if (isPrimaryGraphDocument(n)) return false;
  if (!n.fileName) return false;
  const ext = extractKnownFileExtension(n.fileName);
  if (ext && isMediaOrAttachmentTarget(`file${ext}`)) return false;
  return true;
}

function getWebCodeKind(note: Note): "html" | "css" | "script" | null {
  const ext = extractKnownFileExtension(note.fileName);
  if (note.contentFormat === "html" || (ext && WEB_HTML_EXTENSIONS.has(ext))) return "html";
  if (note.contentFormat === "css" || (ext && WEB_CSS_EXTENSIONS.has(ext))) return "css";
  if (
    note.contentFormat === "javascript" ||
    note.contentFormat === "js" ||
    (ext && WEB_SCRIPT_EXTENSIONS.has(ext))
  ) {
    return "script";
  }
  return null;
}

function extractCssReferences(
  cssText: string,
  addDoc: (raw?: string) => void,
  addMedia: (raw?: string, alt?: string, explicitType?: GraphNodeType) => void
) {
  if (!cssText) return;
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, " ");

  const importRegex = /@import\s+(?:url\(\s*['"]?([^'"()]+)['"]?\s*\)|['"]([^'"]+)['"])/gi;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(stripped)) !== null) {
    const raw = (match[1] || match[2] || "").trim();
    if (raw) addDoc(raw);
  }

  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  while ((match = urlRegex.exec(stripped)) !== null) {
    const raw = (match[2] || "").trim();
    if (raw) {
      const clean = cleanLinkTarget(raw);
      if (clean && isMediaOrAttachmentTarget(clean)) {
        addMedia(clean);
      }
    }
  }
}

function extractScriptReferences(
  codeText: string,
  addDoc: (raw?: string) => void,
  addMedia: (raw?: string, alt?: string, explicitType?: GraphNodeType) => void
) {
  if (!codeText) return;
  const stripped = stripJsComments(codeText);

  const pushRelativeModule = (raw?: string) => {
    const clean = cleanLinkTarget(raw);
    if (!clean || !(clean.startsWith("./") || clean.startsWith("../"))) return;
    if (isMediaOrAttachmentTarget(clean)) {
      addMedia(clean);
    } else {
      addDoc(clean);
    }
  };

  const staticImportExportRegex =
    /\b(?:import|export)\s+(?:[^"'`\r\n;]*?\s+from\s+)?["'](\.\.?\/[^"'\r\n]+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = staticImportExportRegex.exec(stripped)) !== null) {
    pushRelativeModule(match[1]);
  }

  const dynamicImportOrRequireRegex =
    /\b(?:import|require)\s*\(\s*["'](\.\.?\/[^"'\r\n]+)["']\s*\)/g;
  while ((match = dynamicImportOrRequireRegex.exec(stripped)) !== null) {
    pushRelativeModule(match[1]);
  }
}

function extractHtmlReferences(
  htmlText: string,
  addDoc: (raw?: string) => void,
  addMedia: (raw?: string, alt?: string, explicitType?: GraphNodeType) => void
) {
  if (!htmlText) return;
  const stripped = htmlText.replace(/<!--[\s\S]*?-->/g, " ");

  // 1. Inline <style> blocks
  const styleBlockRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = styleBlockRegex.exec(stripped)) !== null) {
    extractCssReferences(match[1] || "", addDoc, addMedia);
  }

  // 2. <script> tags (external src OR inline script imports)
  const scriptBlockRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  while ((match = scriptBlockRegex.exec(stripped)) !== null) {
    const attrs = match[1] || "";
    const body = match[2] || "";
    const srcMatch = /\bsrc=["']([^"']+)["']/i.exec(attrs);
    if (srcMatch?.[1]) {
      addDoc(srcMatch[1]);
    } else if (body.trim()) {
      extractScriptReferences(body, addDoc, addMedia);
    }
  }

  // Strip inline <style> and <script> blocks before scanning HTML tags so code strings never create false links
  const htmlMarkupOnly = stripped
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ");

  // 3. <link href="..."> (stylesheets & local icons/assets)
  const linkTagRegex = /<link\b([^>]+)>/gi;
  while ((match = linkTagRegex.exec(htmlMarkupOnly)) !== null) {
    const attrs = match[1] || "";
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(attrs);
    if (!hrefMatch?.[1]) continue;
    const clean = cleanLinkTarget(hrefMatch[1]);
    if (!clean) continue;
    if (isMediaOrAttachmentTarget(clean)) {
      addMedia(clean);
    } else {
      addDoc(clean);
    }
  }

  // 4. <a href="..."> and <iframe src="...">
  const anchorTagRegex = /<a\b([^>]+)>/gi;
  while ((match = anchorTagRegex.exec(htmlMarkupOnly)) !== null) {
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(match[1] || "");
    if (!hrefMatch?.[1]) continue;
    const clean = cleanLinkTarget(hrefMatch[1]);
    if (!clean) continue;
    if (isMediaOrAttachmentTarget(clean)) {
      addMedia(clean);
    } else {
      addDoc(clean);
    }
  }

  const iframeTagRegex = /<iframe\b([^>]+)>/gi;
  while ((match = iframeTagRegex.exec(htmlMarkupOnly)) !== null) {
    const srcMatch = /\bsrc=["']([^"']+)["']/i.exec(match[1] || "");
    if (srcMatch?.[1]) addDoc(srcMatch[1]);
  }

  // 5. Local <img>, <video>, <audio>, <source> tags
  for (const media of extractNoteMediaLinks(htmlMarkupOnly)) {
    addMedia(media.src, media.alt, media.mediaType);
  }
}

interface OutgoingNoteReferences {
  docTargets: string[];
  mediaLinks: ExtractedMediaLink[];
}

function extractOutgoingReferencesForNote(
  note: Note,
  allLinkableDocs: Note[]
): OutgoingNoteReferences {
  const isLocked = Boolean((note.isLocked && !note.isDecrypted) || isEncryptedNote(note.content));
  if (isLocked || !note.content) {
    return { docTargets: [], mediaLinks: [] };
  }

  // 1. Infinite Canvas (.canvas)
  if (isCanvasGraphFile(note)) {
    const canvasTargets = extractCanvasLinkedTargets(note.content);
    const docTargets: string[] = [...canvasTargets.wikilinks];
    const mediaLinks: ExtractedMediaLink[] = [...canvasTargets.media];
    const seenMedia = new Set(mediaLinks.map((m) => m.src.toLowerCase()));

    for (const filePath of canvasTargets.files) {
      if (isExternalLinkUrl(filePath) || isInlineBlobOrDataUrl(filePath)) continue;
      if (resolveLinkedNoteId(filePath, allLinkableDocs, note.folderPath)) {
        docTargets.push(filePath);
      } else {
        const clean = cleanLinkTarget(filePath);
        if (clean && isMediaOrAttachmentTarget(clean) && !seenMedia.has(clean.toLowerCase())) {
          seenMedia.add(clean.toLowerCase());
          mediaLinks.push({
            src: clean,
            mediaType: classifyMediaSource(clean, "file"),
          });
        }
      }
    }

    return { docTargets, mediaLinks };
  }

  // 2. Web & Code files (.html, .css, .js/.mjs/.cjs/.ts/.tsx/.jsx)
  const webCodeKind = getWebCodeKind(note);
  if (webCodeKind) {
    const docTargets: string[] = [];
    const seenDocs = new Set<string>();
    const mediaLinks: ExtractedMediaLink[] = [];
    const seenMedia = new Set<string>();

    const addDoc = (raw?: string) => {
      const clean = cleanLinkTarget(raw);
      if (!clean || isMediaOrAttachmentTarget(clean)) return;
      const key = clean.toLowerCase();
      if (!seenDocs.has(key)) {
        seenDocs.add(key);
        docTargets.push(clean);
      }
    };

    const addMedia = (raw?: string, alt?: string, explicitType?: GraphNodeType) => {
      const clean = cleanLinkTarget(raw);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seenMedia.has(key)) {
        seenMedia.add(key);
        mediaLinks.push({
          src: clean,
          alt: alt?.trim(),
          mediaType: explicitType || classifyMediaSource(clean, "file"),
        });
      }
    };

    if (webCodeKind === "html") {
      extractHtmlReferences(note.content, addDoc, addMedia);
    } else if (webCodeKind === "css") {
      extractCssReferences(note.content, addDoc, addMedia);
    } else {
      extractScriptReferences(note.content, addDoc, addMedia);
    }

    return { docTargets, mediaLinks };
  }

  // 3. Markdown (.md/.markdown) and Plain Text (.txt)
  if (isMarkdownFile(note) || isPlainTextGraphFile(note)) {
    return {
      docTargets: extractNoteLinks(note.content),
      mediaLinks: extractNoteMediaLinks(note.content),
    };
  }

  return { docTargets: [], mediaLinks: [] };
}

function canonicalizeMediaPath(
  rawSrc: string,
  sourceFolderPath?: string
): { canonicalPath: string; deducedFolderPath?: string; baseName: string } {
  const clean = safeDecodeUri(rawSrc.split(/[?#]/)[0].trim()).replace(/\\/g, "/");
  if (!clean) {
    return { canonicalPath: "", deducedFolderPath: undefined, baseName: "" };
  }

  // Workspace attachment folders (attachments/... or attachment/...) are canonical workspace-root paths
  const attachMatch = clean.match(/^(?:\/|\.\.\/|\.\/)*(attachments?(?:\/[^/]+)*)\/([^/]+)$/i);
  if (attachMatch) {
    const folder = attachMatch[1];
    const baseName = attachMatch[2];
    return {
      canonicalPath: `${folder}/${baseName}`,
      deducedFolderPath: folder,
      baseName,
    };
  }

  const sourceSegments = normalizeFolderSegments(sourceFolderPath);

  if (clean.startsWith("/")) {
    const canonicalPath = resolvePathSegments(clean.replace(/^\/+/, ""), []);
    const parts = canonicalPath.split("/").filter(Boolean);
    const baseName = parts.pop() || clean;
    return {
      canonicalPath,
      deducedFolderPath: parts.length > 0 ? parts.join("/") : undefined,
      baseName,
    };
  }

  if (clean.startsWith("./") || clean.startsWith("../")) {
    const canonicalPath = resolvePathSegments(clean, sourceSegments);
    const parts = canonicalPath.split("/").filter(Boolean);
    const baseName = parts.pop() || clean;
    return {
      canonicalPath,
      deducedFolderPath: parts.length > 0 ? parts.join("/") : undefined,
      baseName,
    };
  }

  if (clean.includes("/")) {
    const canonicalPath = resolvePathSegments(clean, sourceSegments);
    const parts = canonicalPath.split("/").filter(Boolean);
    const baseName = parts.pop() || clean;
    return {
      canonicalPath,
      deducedFolderPath: parts.length > 0 ? parts.join("/") : undefined,
      baseName,
    };
  }

  // Bare filename (e.g. "shared-asset.png"): keep canonical key path-independent so multiple notes share one node
  return {
    canonicalPath: clean,
    deducedFolderPath: sourceSegments.length > 0 ? sourceSegments.join("/") : undefined,
    baseName: clean,
  };
}

/**
 * Returns all visible unlocked workspace notes that explicitly reference or embed `targetNote`.
 * Uses the exact same link extraction and resolution rules as Relations Graph (`buildNoteGraph`)
 * so the Right Panel Backlinks list and Relations Graph always stay 100% consistent.
 */
export function getBacklinksForNote(
  targetNote: Note | null | undefined,
  notes: Note[]
): Note[] {
  if (!targetNote || !targetNote.id || !notes || notes.length === 0) return [];

  const visibleNotes = notes.filter(
    (n) => n && n.id && isWorkspaceVisibleNote(n) && !(n as Note & { isFolder?: boolean }).isFolder
  );
  const allLinkableDocs = visibleNotes.filter(
    (n) => isPrimaryGraphDocument(n) || isConnectedOnlyWorkspaceDocument(n)
  );
  const targetIsDocument =
    !NON_DOCUMENT_FILE_TYPES.has(targetNote.fileType || "") &&
    (isPrimaryGraphDocument(targetNote) || isConnectedOnlyWorkspaceDocument(targetNote));

  const results: Note[] = [];

  for (const other of allLinkableDocs) {
    if (other.id === targetNote.id) continue;
    const isLocked = Boolean((other.isLocked && !other.isDecrypted) || isEncryptedNote(other.content));
    if (isLocked) continue;

    const { docTargets, mediaLinks } = extractOutgoingReferencesForNote(other, allLinkableDocs);

    let linked = false;
    if (targetIsDocument) {
      linked = docTargets.some(
        (rawTarget) => resolveLinkedNoteId(rawTarget, allLinkableDocs, other.folderPath) === targetNote.id
      );
    }

    if (!linked && mediaLinks.length > 0) {
      linked = mediaLinks.some((media) => {
        const resolved = resolveLinkedMediaNote(media.src, notes, other.folderPath);
        return resolved?.id === targetNote.id;
      });
    }

    if (linked) {
      results.push(other);
    }
  }

  return results;
}

/**
 * Builds the complete relationship graph (nodes and edges) from workspace notes:
 * - Primary documents (Markdown, Canvas, Plain Text) always appear as nodes.
 * - Authored web/code documents (.html, .css, .js, etc.) appear automatically when connected.
 * - Referenced local media and attachment files (images, video, audio, PDF/office/archives)
 *   appear as resource nodes connected to every referencing document.
 * - Decorative stickers, external web URLs, hidden/system files, and locked note interiors are excluded.
 */
export function buildNoteGraph(notes: Note[]): NoteGraphData {
  const visibleNotes = (notes || []).filter(
    (n) => n && n.id && isWorkspaceVisibleNote(n) && !(n as Note & { isFolder?: boolean }).isFolder
  );

  const primaryDocs = visibleNotes.filter((n) => isPrimaryGraphDocument(n));
  const connectedOnlyDocs = visibleNotes.filter((n) => isConnectedOnlyWorkspaceDocument(n));
  const allLinkableDocs = [...primaryDocs, ...connectedOnlyDocs];
  const docById = new Map<string, Note>(allLinkableDocs.map((n) => [n.id, n]));

  const nodeMap = new Map<string, GraphNode>();
  const mediaNodesMap = new Map<string, GraphNode>();

  const ensureDocumentNode = (n: Note): GraphNode => {
    const existing = nodeMap.get(n.id);
    if (existing) return existing;

    const title = n.title || n.fileName || "Untitled";
    const label = (n.fileName || n.title || "Untitled").replace(/\.[^/.]+$/, "");
    const created: GraphNode = {
      id: n.id,
      title,
      label,
      folderPath: n.folderPath,
      tags: n.tags,
      degree: 0,
      connectionIds: new Set<string>(),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      isFavorite: n.isFavorite,
      nodeType: "note",
    };
    nodeMap.set(n.id, created);
    return created;
  };

  // 1. Always seed primary workspace documents (Markdown, Canvas, Plain Text)
  primaryDocs.forEach((n) => {
    ensureDocumentNode(n);
  });

  const edges: GraphEdge[] = [];
  const edgeSet = new Set<string>();

  // 2. Extract explicit references across all linkable documents (skipping locked content)
  allLinkableDocs.forEach((note) => {
    const isNoteLocked = Boolean((note.isLocked && !note.isDecrypted) || isEncryptedNote(note.content));
    if (isNoteLocked) return;

    const { docTargets, mediaLinks } = extractOutgoingReferencesForNote(note, allLinkableDocs);

    // 2a. Document-to-Document explicit edges
    docTargets.forEach((target) => {
      const targetId = resolveLinkedNoteId(target, allLinkableDocs, note.folderPath);
      if (!targetId || targetId === note.id) return;
      const targetDoc = docById.get(targetId);
      if (!targetDoc) return;

      const sourceNode = ensureDocumentNode(note);
      const targetNode = ensureDocumentNode(targetDoc);

      const edgeKey = [note.id, targetId].sort().join("<->");
      if (!edgeSet.has(edgeKey)) {
        edgeSet.add(edgeKey);
        edges.push({
          id: edgeKey,
          source: note.id,
          target: targetId,
        });

        sourceNode.degree += 1;
        sourceNode.connectionIds.add(targetId);
        targetNode.degree += 1;
        targetNode.connectionIds.add(note.id);
      }
    });

    // 2b. Document-to-Local-Resource edges (images, videos, audio, PDF/attachments)
    mediaLinks.forEach((media) => {
      if (isExternalLinkUrl(media.src) || isInlineBlobOrDataUrl(media.src)) return;

      const resolved = resolveLinkedMediaNote(media.src, notes, note.folderPath);

      // Absolute invariant: never duplicate a document node inside mediaNodesMap
      if (resolved && (nodeMap.has(resolved.id) || docById.has(resolved.id))) {
        if (resolved.id !== note.id) {
          const sourceNode = ensureDocumentNode(note);
          const targetDoc = docById.get(resolved.id) || resolved;
          const targetNode = ensureDocumentNode(targetDoc);
          const edgeKey = [note.id, resolved.id].sort().join("<->");
          if (!edgeSet.has(edgeKey)) {
            edgeSet.add(edgeKey);
            edges.push({ id: edgeKey, source: note.id, target: resolved.id });
            sourceNode.degree += 1;
            sourceNode.connectionIds.add(resolved.id);
            targetNode.degree += 1;
            targetNode.connectionIds.add(note.id);
          }
        }
        return;
      }

      let resolvedMediaType = media.mediaType;
      if (resolved) {
        if (resolved.fileType === "image") {
          resolvedMediaType = "image";
        } else if (isAudioMedia(resolved.fileName || resolved.title || "", resolved)) {
          resolvedMediaType = "audio";
        } else if (isVideoMedia(resolved.fileName || resolved.title || "", resolved)) {
          resolvedMediaType = "video";
        } else if (resolved.fileType === "binary") {
          resolvedMediaType = "file";
        }
      }

      const typePrefix =
        resolvedMediaType === "image"
          ? "img"
          : resolvedMediaType === "video"
          ? "vid"
          : resolvedMediaType === "audio"
          ? "aud"
          : "file";

      const { canonicalPath, deducedFolderPath: canonicalFolder, baseName: canonicalBase } =
        canonicalizeMediaPath(media.src, note.folderPath);
      if (!resolved && !canonicalPath) return;

      const mediaId = resolved ? resolved.id : `${typePrefix}:${canonicalPath.toLowerCase()}`;
      const baseName = resolved?.fileName || canonicalBase || media.alt || "attachment";

      const mediaTitle = resolved
        ? resolved.title || resolved.fileName || baseName
        : media.alt && media.alt !== "QR Code"
        ? media.alt
        : baseName;
      const mediaLabel = baseName || mediaTitle;
      const deducedFolderPath = resolved?.folderPath ?? canonicalFolder;

      const sourceNode = ensureDocumentNode(note);

      if (!mediaNodesMap.has(mediaId)) {
        const nodeSrc = resolved ? resolved.content || resolved.fileName : canonicalPath;
        mediaNodesMap.set(mediaId, {
          id: mediaId,
          title: mediaTitle,
          label: mediaLabel,
          folderPath: deducedFolderPath,
          tags: resolved?.tags,
          degree: 0,
          connectionIds: new Set<string>(),
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          isFavorite: resolved?.isFavorite,
          nodeType: resolvedMediaType,
          imageSrc: nodeSrc,
          mediaSrc: nodeSrc,
        });
      }

      const edgeKey = [note.id, mediaId].sort().join("<->");
      if (!edgeSet.has(edgeKey)) {
        edgeSet.add(edgeKey);
        edges.push({
          id: edgeKey,
          source: note.id,
          target: mediaId,
        });

        const mediaNode = mediaNodesMap.get(mediaId);
        if (mediaNode) {
          sourceNode.degree += 1;
          sourceNode.connectionIds.add(mediaId);
          mediaNode.degree += 1;
          mediaNode.connectionIds.add(note.id);
        }
      }
    });
  });

  // Separate connected notes, orphan notes, and media nodes for clean layout
  const connectedNodes: GraphNode[] = [];
  const orphanNotes: GraphNode[] = [];
  const mediaNodes: GraphNode[] = Array.from(mediaNodesMap.values());

  nodeMap.forEach((node) => {
    if (node.degree > 0) connectedNodes.push(node);
    else orphanNotes.push(node);
  });

  // Layout connected notes in central cluster
  connectedNodes.forEach((node, idx) => {
    const count = connectedNodes.length;
    const angle = (idx / Math.max(count, 1)) * 2 * Math.PI - Math.PI / 2;
    const radius = count <= 1 ? 0 : Math.min(130 + count * 20, 210);
    node.x = Math.cos(angle) * radius;
    node.y = Math.sin(angle) * radius;
  });

  // Layout connected media nodes around their parent notes
  mediaNodes.forEach((mNode, mIdx) => {
    const parentId = Array.from(mNode.connectionIds)[0];
    const parent = parentId ? nodeMap.get(parentId) : null;
    if (parent) {
      const angle = (mIdx * 1.618) * 2 * Math.PI;
      const dist = 90 + (mIdx % 3) * 20;
      mNode.x = parent.x + Math.cos(angle) * dist;
      mNode.y = parent.y + Math.sin(angle) * dist;
    } else {
      const angle = (mIdx / Math.max(mediaNodes.length, 1)) * 2 * Math.PI;
      mNode.x = Math.cos(angle) * 120;
      mNode.y = Math.sin(angle) * 120;
    }
  });

  // Layout orphan notes comfortably outside the connected cluster
  orphanNotes.forEach((node, idx) => {
    const count = orphanNotes.length;
    const offsetAngle = Math.PI / 4 + (idx / Math.max(count, 1)) * 2 * Math.PI;
    const radius = connectedNodes.length > 0 ? 220 + idx * 25 : Math.min(120 + count * 25, 240);
    node.x = Math.cos(offsetAngle) * radius;
    node.y = Math.sin(offsetAngle) * radius;
  });

  return {
    nodes: [...Array.from(nodeMap.values()), ...mediaNodes],
    edges,
  };
}

/**
 * Wraps text into multiple lines for node labels (supports Thai and English word breaking).
 * - Fits within maxWidth
 * - If text is long, wraps to line 2 (up to maxLines, default 2)
 * - If text exceeds maxLines (2 lines), truncates with ellipsis "..." on the last line
 */
let cachedWordSegmenter: { segment: (input: string) => Iterable<{ segment: string }> } | null | undefined;

function getWordSegmenter() {
  if (cachedWordSegmenter !== undefined) return cachedWordSegmenter;
  const intlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      opts?: { granularity?: string }
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };
  if (typeof Intl !== "undefined" && intlWithSegmenter.Segmenter) {
    try {
      cachedWordSegmenter = new intlWithSegmenter.Segmenter(undefined, { granularity: "word" });
      return cachedWordSegmenter;
    } catch {
      cachedWordSegmenter = null;
      return null;
    }
  }
  cachedWordSegmenter = null;
  return null;
}

export function wrapNodeText(
  ctxOrMeasure: CanvasRenderingContext2D | ((str: string) => number),
  text: string,
  maxWidth: number,
  maxLines: number = 2
): string[] {
  if (!text) return [];
  const trimmed = text.trim();
  if (!trimmed) return [];

  const measure =
    typeof ctxOrMeasure === "function"
      ? ctxOrMeasure
      : (str: string) => ctxOrMeasure.measureText(str).width;

  // If entire text fits on one line, return immediately
  if (measure(trimmed) <= maxWidth) {
    return [trimmed];
  }

  // Segment text into words/tokens: use cached Intl.Segmenter if available, fallback to regex
  let segments: string[] = [];
  const segmenter = getWordSegmenter();
  if (segmenter) {
    try {
      segments = Array.from(segmenter.segment(trimmed), (s) => s.segment);
    } catch {
      segments = trimmed.split(/(\s+)/);
    }
  } else {
    segments = trimmed.split(/(\s+)/);
  }

  const lines: string[] = [];
  let currentLine = "";
  let didTruncate = false;
  let segIndex = 0;

  while (segIndex < segments.length) {
    const seg = segments[segIndex];
    if (!seg) {
      segIndex++;
      continue;
    }

    // Skip leading whitespace if currentLine is empty
    if (!currentLine && !seg.trim()) {
      segIndex++;
      continue;
    }

    const testLine = currentLine ? currentLine + seg : seg;
    if (measure(testLine) <= maxWidth) {
      currentLine = testLine;
      segIndex++;
    } else {
      if (currentLine) {
        lines.push(currentLine.trim());
        currentLine = "";
        if (lines.length >= maxLines) {
          didTruncate = true;
          break;
        }
      } else {
        // Single segment exceeds maxWidth on empty line: break by char/grapheme
        let chunk = "";
        const chars = Array.from(seg);
        let charIndex = 0;
        while (charIndex < chars.length) {
          const c = chars[charIndex];
          if (measure(chunk + c) <= maxWidth) {
            chunk += c;
            charIndex++;
          } else {
            if (chunk) {
              lines.push(chunk.trim());
              chunk = "";
              if (lines.length >= maxLines) {
                didTruncate = true;
                break;
              }
            } else {
              lines.push(c);
              charIndex++;
              if (lines.length >= maxLines) {
                didTruncate = true;
                break;
              }
            }
          }
        }

        if (didTruncate) break;
        if (chunk) {
          currentLine = chunk;
        }
        segIndex++;
      }
    }
  }

  if (currentLine.trim() && lines.length < maxLines && !didTruncate) {
    lines.push(currentLine.trim());
  } else if (currentLine.trim() && lines.length >= maxLines) {
    didTruncate = true;
  }

  if (segIndex < segments.length) {
    didTruncate = true;
  }

  // If text exceeded maxLines, apply ellipsis '...' to the last line
  if (didTruncate && lines.length > 0) {
    let last = lines[lines.length - 1].trim();
    while (last.length > 0 && measure(last + "...") > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = (last ? last.trimEnd() : "") + "...";
  }

  return lines.map((l) => l.trim()).filter(Boolean).slice(0, maxLines);
}

/**
 * Calculates the dynamic base radius of a node based on its connection degree.
 * Nodes with more links/edges are larger so hubs stand out clearly while staying sleek and proportional.
 */
export function getNodeBaseRadius(degree: number): number {
  if (degree <= 0) return 3.12;
  // Scaled smoothly using square root so high-degree nodes grow elegantly without overwhelming the canvas (increased by 20%)
  return Math.min(9.0, 3.12 + Math.sqrt(degree) * 1.14);
}
