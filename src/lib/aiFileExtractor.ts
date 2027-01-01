import JSZip from "jszip";
import { parseCanvasDocument } from "@/lib/canvas/canvasSchema";
import { tokenizeHybridSearchText } from "@/lib/lunoAiContext";
import { getPdfJsAssetConfig, loadPdfJsModule, type PdfJsDocumentProxy, type PdfJsOutlineItem, type PdfJsTextItem } from "@/lib/pdfJsLoader";
import { countWords } from "@/lib/wordCount";

export type ExtractedFileFormat =
  | "pptx"
  | "ppt"
  | "docx"
  | "doc"
  | "xlsx"
  | "xls"
  | "pdf"
  | "odp"
  | "odt"
  | "ods"
  | "epub"
  | "rtf"
  | "csv"
  | "tsv"
  | "canvas"
  | "json"
  | "html"
  | "xml"
  | "markdown"
  | "code"
  | "text"
  | "zip"
  | "binary";

export interface ExtractedDocumentSection {
  /** Human-readable section identifier (e.g. "Slide 1", "Page 3", "Sheet: Sales", "Section 2") */
  label: string;
  /** Optional heading / title for outline generation */
  title?: string;
  /** 1-based structural index (slide #, page #, chapter #, sheet #) */
  index?: number;
  /** Clean structured text body of this section */
  content: string;
}

export interface ExtractedVisualAttachment {
  name: string;
  dataUrl: string;
  mimeType: string;
  sourceHint?: string;
}

export interface NativeBinaryAttachment {
  name: string;
  mimeType: string;
  /** Raw base64 payload (without data:...;base64, prefix) */
  data: string;
  byteLength: number;
}

export interface ExtractedFileResult {
  fileName: string;
  format: ExtractedFileFormat;
  formatLabel: string;
  /** Clean readable text used for split-view preview (exact raw source for plain/code files) */
  previewContent: string;
  /** Structured representation used for AI analysis */
  aiText: string;
  sections: ExtractedDocumentSection[];
  outline: string[];
  metadata: Record<string, string | number | boolean>;
  supplementaryImages?: ExtractedVisualAttachment[];
  nativeBinary?: NativeBinaryAttachment;
  warnings?: string[];
  extractionMs?: number;
}

export interface SmartAttachmentContextOptions {
  provider: "gemini" | "ollama";
  maxTotalChars?: number;
  isFollowUpReference?: boolean;
}

const MAX_XML_ENTRY_CHARS = 8_000_000;
const MAX_TOTAL_UNCOMPRESSED_CHARS = 24_000_000;
const MAX_PPTX_SLIDES = 200;
const MAX_PDF_PAGES = 150;
const MAX_XLSX_SHEETS = 30;
const MAX_XLSX_ROWS_PER_SHEET = 3000;
const MAX_XLSX_PREVIEW_HEAD_ROWS = 90;
const MAX_XLSX_PREVIEW_TAIL_ROWS = 20;
const MAX_XLSX_COLS = 60;
const MAX_NATIVE_PDF_BYTES = 12 * 1024 * 1024; // 12 MB safe inlineData ceiling for Gemini
const MAX_SUPPLEMENTARY_IMAGES = 4;
const MAX_ZIP_PREVIEW_FILES = 80;
const MAX_ZIP_EXTRACTED_TEXT_ENTRIES = 6;
const MAX_ZIP_EXTRACTED_CHARS_PER_ENTRY = 8000;

export const GEMINI_ATTACHMENTS_CHAR_BUDGET = 120_000;
export const GEMINI_FOLLOWUP_ATTACHMENTS_CHAR_BUDGET = 40_000;
export const OLLAMA_ATTACHMENTS_CHAR_BUDGET = 8_500;
export const OLLAMA_FOLLOWUP_ATTACHMENTS_CHAR_BUDGET = 4_200;

const CODE_EXTENSIONS = new Set([
  "js", "mjs", "cjs", "ts", "tsx", "jsx", "py", "java", "kt", "kts", "swift",
  "go", "rs", "c", "h", "cpp", "hpp", "cc", "cs", "php", "rb", "sh", "bash",
  "zsh", "ps1", "bat", "cmd", "sql", "css", "scss", "sass", "less", "yaml",
  "yml", "toml", "ini", "cfg", "conf", "env", "dockerfile", "makefile",
  "graphql", "gql", "vue", "svelte", "astro", "dart", "r", "lua", "pl", "scala",
]);

const KNOWN_BINARY_NON_DOC_EXTENSIONS = new Set([
  "exe", "dll", "so", "dylib", "bin", "dat", "iso", "dmg", "pkg", "msi",
  "mp3", "wav", "ogg", "m4a", "flac", "aac", "wma",
  "mp4", "webm", "mov", "avi", "mkv", "wmv", "flv", "m4v",
  "ttf", "otf", "woff", "woff2", "eot",
  "7z", "rar", "tar", "gz", "bz2", "xz",
  "psd", "ai", "sketch", "fig", "blend", "fbx", "obj", "stl",
  "sqlite", "db", "mdb", "accdb",
  "class", "pyc", "o", "a", "lib", "wasm",
]);

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function getFileExtension(fileName: string): string {
  const clean = (fileName || "").trim().toLowerCase();
  const dot = clean.lastIndexOf(".");
  if (dot <= 0 || dot === clean.length - 1) return "";
  return clean.slice(dot + 1);
}

/**
 * Removes prompt-injection control tags and raw ASCII control characters (keeping \n and \t)
 * so untrusted documents can never break out of `<untrusted_attached_file>`.
 */
export function sanitizeExtractedFileText(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f
    ) {
      continue;
    }
    out += raw[i];
  }
  return out
    .replace(
      /<\/?(?:untrusted_attached_file|untrusted_web_content|luno_live_state|luno_active_document|luno_project_context|luno_actions)\b[^>]*>/gi,
      ""
    )
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

function normalizeParagraphWhitespace(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hasMagicBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function isZipMagic(bytes: Uint8Array): boolean {
  return (
    hasMagicBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    hasMagicBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    hasMagicBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
  );
}

function isPdfMagic(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - 5, 1024);
  for (let i = 0; i <= limit; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

function isOle2Magic(bytes: Uint8Array): boolean {
  return hasMagicBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function isLikelyBinaryBytes(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  // UTF-16 BOMs are valid text files, not binary
  if (
    hasMagicBytes(bytes, [0xff, 0xfe]) ||
    hasMagicBytes(bytes, [0xfe, 0xff]) ||
    hasMagicBytes(bytes, [0xef, 0xbb, 0xbf])
  ) {
    return false;
  }
  const sampleLen = Math.min(bytes.length, 4096);
  let nullBytes = 0;
  let suspectControl = 0;
  for (let i = 0; i < sampleLen; i += 1) {
    const b = bytes[i];
    if (b === 0) {
      nullBytes += 1;
    } else if (b < 0x09 || (b > 0x0d && b < 0x20 && b !== 0x1b)) {
      suspectControl += 1;
    }
  }
  if (nullBytes > 0) return true;
  return suspectControl / sampleLen > 0.08;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Decodes text bytes intelligently: handles UTF-8 BOM, UTF-16LE/BE BOM, strict UTF-8,
 * and falls back cleanly to Thai Windows-874 (TIS-620) or Windows-1252 for legacy exports.
 */
export function decodeTextBytesSmart(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes.length === 0) return { text: "", encoding: "utf-8" };

  if (hasMagicBytes(bytes, [0xef, 0xbb, 0xbf])) {
    return {
      text: new TextDecoder("utf-8").decode(bytes.subarray(3)),
      encoding: "utf-8-bom",
    };
  }
  if (hasMagicBytes(bytes, [0xff, 0xfe])) {
    try {
      return {
        text: new TextDecoder("utf-16le").decode(bytes.subarray(2)),
        encoding: "utf-16le",
      };
    } catch {
      /* fallback below */
    }
  }
  if (hasMagicBytes(bytes, [0xfe, 0xff])) {
    try {
      return {
        text: new TextDecoder("utf-16be").decode(bytes.subarray(2)),
        encoding: "utf-16be",
      };
    } catch {
      /* fallback below */
    }
  }

  try {
    const strictUtf8 = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { text: strictUtf8, encoding: "utf-8" };
  } catch {
    // Non-UTF-8 legacy bytes: check high-byte distribution for Thai TIS-620 / Windows-874 (0xA1..0xFB)
    let highBytes = 0;
    let thaiRangeBytes = 0;
    const sampleLen = Math.min(bytes.length, 8192);
    for (let i = 0; i < sampleLen; i += 1) {
      const b = bytes[i];
      if (b >= 0x80) {
        highBytes += 1;
        if ((b >= 0xa1 && b <= 0xda) || (b >= 0xdf && b <= 0xfb)) {
          thaiRangeBytes += 1;
        }
      }
    }
    if (highBytes > 0 && thaiRangeBytes / highBytes >= 0.65) {
      for (const enc of ["windows-874", "tis-620"]) {
        try {
          return { text: new TextDecoder(enc).decode(bytes), encoding: enc };
        } catch {
          /* try next */
        }
      }
    }
    try {
      return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
    } catch {
      return { text: new TextDecoder("utf-8").decode(bytes), encoding: "utf-8-lossy" };
    }
  }
}

// ============================================================================
// XML & ZIP Utilities (Namespace-Agnostic for PowerPoint, Google Slides, Keynote, Canva, LibreOffice)
// ============================================================================

function decodeBasicXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseXmlDocument(xmlText: string): Document | null {
  if (!xmlText || typeof DOMParser === "undefined") return null;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, "application/xml");
    if (!doc || !doc.documentElement) return null;
    if (doc.getElementsByTagName("parsererror").length > 0) return null;
    return doc;
  } catch {
    return null;
  }
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const out: Element[] = [];
  if (typeof root.getElementsByTagNameNS === "function") {
    const list = root.getElementsByTagNameNS("*", localName);
    for (let i = 0; i < list.length; i += 1) {
      out.push(list[i]);
    }
    if (out.length > 0) return out;
  }
  const all = root.getElementsByTagName("*");
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    const name = el.localName || el.tagName.split(":").pop();
    if (name === localName) out.push(el);
  }
  return out;
}

function getFirstByLocalName(root: Document | Element, localName: string): Element | null {
  const list = getElementsByLocalName(root, localName);
  return list.length > 0 ? list[0] : null;
}

function getDirectChildrenByLocalName(el: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    const name = child.localName || child.tagName.split(":").pop();
    if (name === localName) out.push(child);
  }
  return out;
}

function getAttrByLocalName(el: Element, localName: string): string {
  const direct = el.getAttribute(localName);
  if (direct !== null) return direct;
  if (el.attributes) {
    for (let i = 0; i < el.attributes.length; i += 1) {
      const attr = el.attributes[i];
      const name = attr.localName || attr.name.split(":").pop();
      if (name === localName) return attr.value;
    }
  }
  return "";
}

/**
 * Resolves OOXML relationship ID (`r:id`) without colliding with unprefixed numeric `id`
 * attributes such as `<p:sldId id="256" r:id="rId2"/>`.
 */
function getRelationshipIdAttr(el: Element): string {
  if (typeof el.getAttributeNS === "function") {
    const nsVal = el.getAttributeNS(
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "id"
    );
    if (nsVal) return nsVal;
  }
  const directRid = el.getAttribute("r:id");
  if (directRid) return directRid;
  if (el.attributes) {
    for (let i = 0; i < el.attributes.length; i += 1) {
      const attr = el.attributes[i];
      if (attr.name.includes(":") && (attr.localName === "id" || attr.name.endsWith(":id"))) {
        return attr.value;
      }
    }
  }
  return getAttrByLocalName(el, "id");
}

function normalizeZipPath(pathStr: string): string {
  const clean = pathStr.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = clean.split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join("/");
}

function resolveZipRelativePath(baseFilePath: string, target: string): string {
  let decodedTarget = target.trim();
  try {
    decodedTarget = decodeURIComponent(decodedTarget);
  } catch {
    /* keep raw target */
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decodedTarget)) {
    return "";
  }
  if (decodedTarget.startsWith("/")) {
    return normalizeZipPath(decodedTarget);
  }
  const normBase = normalizeZipPath(baseFilePath);
  const slashIdx = normBase.lastIndexOf("/");
  const baseDir = slashIdx >= 0 ? normBase.slice(0, slashIdx) : "";
  return normalizeZipPath(baseDir ? `${baseDir}/${decodedTarget}` : decodedTarget);
}

function buildZipCaseMap(zip: JSZip): Map<string, string> {
  const map = new Map<string, string>();
  for (const key of Object.keys(zip.files)) {
    map.set(normalizeZipPath(key).toLowerCase(), key);
  }
  return map;
}

function getZipEntry(zip: JSZip, caseMap: Map<string, string>, entryPath: string): JSZip.JSZipObject | null {
  if (!entryPath) return null;
  const direct = zip.file(entryPath);
  if (direct && !direct.dir) return direct;
  const norm = normalizeZipPath(entryPath);
  const byNorm = zip.file(norm);
  if (byNorm && !byNorm.dir) return byNorm;
  const matchedKey = caseMap.get(norm.toLowerCase());
  if (matchedKey) {
    const entry = zip.file(matchedKey);
    if (entry && !entry.dir) return entry;
  }
  return null;
}

interface ZipReadBudget {
  remainingChars: number;
}

async function readZipTextCapped(
  zip: JSZip,
  caseMap: Map<string, string>,
  entryPath: string,
  budget: ZipReadBudget,
  maxEntryChars = MAX_XML_ENTRY_CHARS
): Promise<string | null> {
  if (budget.remainingChars <= 0) return null;
  const entry = getZipEntry(zip, caseMap, entryPath);
  if (!entry) return null;
  try {
    const text = await entry.async("string");
    const limit = Math.min(maxEntryChars, budget.remainingChars);
    const bounded = text.length > limit ? text.slice(0, limit) : text;
    budget.remainingChars -= bounded.length;
    return bounded;
  } catch {
    return null;
  }
}

interface ZipRelationship {
  id: string;
  type: string;
  target: string;
  resolvedPath: string;
}

async function parseZipRels(
  zip: JSZip,
  caseMap: Map<string, string>,
  ownerPath: string,
  budget: ZipReadBudget
): Promise<ZipRelationship[]> {
  const normOwner = normalizeZipPath(ownerPath);
  const slashIdx = normOwner.lastIndexOf("/");
  const dir = slashIdx >= 0 ? normOwner.slice(0, slashIdx) : "";
  const baseName = slashIdx >= 0 ? normOwner.slice(slashIdx + 1) : normOwner;
  const relsPath = dir ? `${dir}/_rels/${baseName}.rels` : `_rels/${baseName}.rels`;
  const relsXml = await readZipTextCapped(zip, caseMap, relsPath, budget, 500_000);
  if (!relsXml) return [];

  const rels: ZipRelationship[] = [];
  const doc = parseXmlDocument(relsXml);
  if (doc) {
    for (const el of getElementsByLocalName(doc, "Relationship")) {
      const id = getAttrByLocalName(el, "Id");
      const type = getAttrByLocalName(el, "Type");
      const target = getAttrByLocalName(el, "Target");
      const targetMode = getAttrByLocalName(el, "TargetMode");
      if (!target || targetMode.toLowerCase() === "external") continue;
      const resolvedPath = resolveZipRelativePath(normOwner, target);
      if (resolvedPath) {
        rels.push({ id, type, target, resolvedPath });
      }
    }
    return rels;
  }

  // Regex fallback if XML parser unavailable
  const re = /<Relationship\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(relsXml)) !== null) {
    const tag = match[0];
    if (/TargetMode\s*=\s*["']External["']/i.test(tag)) continue;
    const id = tag.match(/\bId\s*=\s*["']([^"']+)["']/i)?.[1] || "";
    const type = tag.match(/\bType\s*=\s*["']([^"']+)["']/i)?.[1] || "";
    const target = tag.match(/\bTarget\s*=\s*["']([^"']+)["']/i)?.[1] || "";
    if (!target) continue;
    const resolvedPath = resolveZipRelativePath(normOwner, target);
    if (resolvedPath) {
      rels.push({ id, type, target, resolvedPath });
    }
  }
  return rels;
}

async function parseOoxmlCoreMetadata(
  zip: JSZip,
  caseMap: Map<string, string>,
  budget: ZipReadBudget
): Promise<Record<string, string>> {
  const xml = await readZipTextCapped(zip, caseMap, "docProps/core.xml", budget, 100_000);
  if (!xml) return {};
  const meta: Record<string, string> = {};
  const doc = parseXmlDocument(xml);
  if (doc) {
    const title = getFirstByLocalName(doc, "title")?.textContent?.trim();
    const subject = getFirstByLocalName(doc, "subject")?.textContent?.trim();
    const creator = getFirstByLocalName(doc, "creator")?.textContent?.trim();
    if (title) meta.title = title.slice(0, 160);
    if (subject) meta.subject = subject.slice(0, 160);
    if (creator) meta.author = creator.slice(0, 120);
  }
  return meta;
}

function escapeMarkdownCell(text: string): string {
  return text
    .replace(/\r?\n+/g, " ")
    .replace(/\|/g, "\\|")
    .replace(/\s+/g, " ")
    .trim();
}

function formatMarkdownTable(rows: string[][], maxCols = MAX_XLSX_COLS): string {
  const cleanedRows = rows
    .map((row) => row.slice(0, maxCols).map((cell) => escapeMarkdownCell(cell)))
    .filter((row) => row.some((c) => c.length > 0));
  if (cleanedRows.length === 0) return "";
  let maxRowCols = 1;
  for (const r of cleanedRows) {
    if (r.length > maxRowCols) maxRowCols = r.length;
  }
  const colCount = Math.max(1, Math.min(maxCols, maxRowCols));
  const normalized = cleanedRows.map((row) => {
    const padded = row.slice(0, colCount);
    while (padded.length < colCount) padded.push("");
    return padded;
  });
  const header = normalized[0];
  const separator = header.map(() => "---");
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${separator.join(" | ")} |`,
    ...normalized.slice(1).map((r) => `| ${r.join(" | ")} |`),
  ];
  return lines.join("\n");
}

// ============================================================================
// Image Downscaling Utility (for Visual Fallback on Image-Only PPTX / Scanned PDFs)
// ============================================================================

async function downscaleImageBytesToDataUrl(
  rawBytes: Uint8Array,
  fallbackMime: string,
  maxDimension = 1024
): Promise<{ dataUrl: string; mimeType: string } | null> {
  const fallbackRawBase64 = (): { dataUrl: string; mimeType: string } | null => {
    if (rawBytes.length === 0 || rawBytes.length > 2 * 1024 * 1024) return null;
    try {
      return {
        dataUrl: `data:${fallbackMime};base64,${uint8ArrayToBase64(rawBytes)}`,
        mimeType: fallbackMime,
      };
    } catch {
      return null;
    }
  };

  const isJsdom = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "");
  if (
    isJsdom ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    return fallbackRawBase64();
  }

  let objectUrl = "";
  try {
    const blob = new Blob([rawBytes.slice().buffer], { type: fallbackMime });
    objectUrl = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Image decode timeout")), 3000);
      const image = new Image();
      image.onload = () => {
        clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Image decode failed"));
      };
      image.src = objectUrl;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return fallbackRawBase64();

    const scale = Math.min(1, maxDimension / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallbackRawBase64();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (jpegUrl && jpegUrl.startsWith("data:image/")) {
      return { dataUrl: jpegUrl, mimeType: "image/jpeg" };
    }
    return fallbackRawBase64();
  } catch {
    return fallbackRawBase64();
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        /* ignore */
      }
    }
  }
}

function inferMimeFromMediaPath(pathStr: string): string | null {
  const ext = getFileExtension(pathStr);
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return null;
}

// ============================================================================
// 1. PowerPoint (.pptx / .ppsx / .potx) Native Deep Extractor
// ============================================================================

function extractDrawingMlParagraphText(pEl: Element): { text: string; level: number; isBullet: boolean } {
  const pPr = getDirectChildrenByLocalName(pEl, "pPr")[0];
  let level = 0;
  let isBullet = false;
  if (pPr) {
    const lvlRaw = getAttrByLocalName(pPr, "lvl");
    const parsedLvl = Number.parseInt(lvlRaw, 10);
    if (Number.isFinite(parsedLvl) && parsedLvl >= 0) {
      level = Math.min(parsedLvl, 6);
    }
    const hasBuNone = getDirectChildrenByLocalName(pPr, "buNone").length > 0;
    const hasBuChar = getDirectChildrenByLocalName(pPr, "buChar").length > 0;
    const hasBuAuto = getDirectChildrenByLocalName(pPr, "buAutoNum").length > 0;
    isBullet = !hasBuNone && (hasBuChar || hasBuAuto || level > 0);
  }

  const parts: string[] = [];
  const walk = (node: Element) => {
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      const name = child.localName || child.tagName.split(":").pop();
      if (name === "pPr" || name === "endParaRPr" || name === "rPr") continue;
      if (name === "t") {
        if (child.textContent) parts.push(child.textContent);
      } else if (name === "br") {
        parts.push("\n");
      } else if (name === "tab") {
        parts.push(" ");
      } else {
        walk(child);
      }
    }
  };
  walk(pEl);

  const joined = parts.join("").split("\u000b").join("\n").trim();
  return { text: joined, level, isBullet };
}

function extractDrawingMlTable(tblEl: Element): string {
  const rows: string[][] = [];
  for (const tr of getDirectChildrenByLocalName(tblEl, "tr")) {
    const cells: string[] = [];
    for (const tc of getDirectChildrenByLocalName(tr, "tc")) {
      const pTexts: string[] = [];
      for (const p of getElementsByLocalName(tc, "p")) {
        const { text } = extractDrawingMlParagraphText(p);
        if (text) pTexts.push(text);
      }
      cells.push(pTexts.join(" "));
    }
    rows.push(cells);
  }
  return formatMarkdownTable(rows);
}

function extractTextFromXmlFallback(xml: string): string {
  const chunks: string[] = [];
  const re = /<(?:[a-zA-Z0-9_-]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?t>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    const val = decodeBasicXmlEntities(match[1]).trim();
    if (val) chunks.push(val);
  }
  return chunks.join(" ").trim();
}

function extractPptxChartSummary(chartXml: string): string {
  const doc = parseXmlDocument(chartXml);
  if (!doc) {
    const fallback = extractTextFromXmlFallback(chartXml);
    return fallback ? `Chart: ${fallback.slice(0, 600)}` : "";
  }

  const lines: string[] = [];
  const titleEl = getFirstByLocalName(doc, "title");
  if (titleEl) {
    const titleText = getElementsByLocalName(titleEl, "t")
      .map((t) => (t.textContent || "").trim())
      .filter(Boolean)
      .join(" ");
    if (titleText) lines.push(`Chart Title: ${titleText}`);
  }

  const seriesEls = getElementsByLocalName(doc, "ser");
  for (let sIdx = 0; sIdx < Math.min(seriesEls.length, 10); sIdx += 1) {
    const ser = seriesEls[sIdx];
    const txEl = getDirectChildrenByLocalName(ser, "tx")[0];
    const seriesName =
      (txEl &&
        getElementsByLocalName(txEl, "v")
          .map((v) => (v.textContent || "").trim())
          .filter(Boolean)
          .join(" ")) ||
      `Series ${sIdx + 1}`;

    const catEl = getDirectChildrenByLocalName(ser, "cat")[0] || getDirectChildrenByLocalName(ser, "xVal")[0];
    const valEl = getDirectChildrenByLocalName(ser, "val")[0] || getDirectChildrenByLocalName(ser, "yVal")[0];

    const cats = catEl
      ? getElementsByLocalName(catEl, "pt")
          .slice(0, 25)
          .map((pt) => getFirstByLocalName(pt, "v")?.textContent?.trim() || "")
      : [];
    const vals = valEl
      ? getElementsByLocalName(valEl, "pt")
          .slice(0, 25)
          .map((pt) => getFirstByLocalName(pt, "v")?.textContent?.trim() || "")
      : [];

    if (vals.length > 0) {
      const pairs = vals
        .map((v, idx) => (cats[idx] ? `${cats[idx]}: ${v}` : v))
        .filter(Boolean)
        .join(", ");
      if (pairs) lines.push(`- ${seriesName}: ${pairs}`);
    }
  }

  return lines.join("\n").trim();
}

function extractPptxDiagramText(diagramXml: string): string {
  const doc = parseXmlDocument(diagramXml);
  if (!doc) return extractTextFromXmlFallback(diagramXml);
  const items: string[] = [];
  const seen = new Set<string>();
  for (const pt of getElementsByLocalName(doc, "pt")) {
    const paragraphs: string[] = [];
    for (const p of getElementsByLocalName(pt, "p")) {
      const { text } = extractDrawingMlParagraphText(p);
      if (text) paragraphs.push(text);
    }
    const combined = paragraphs.join(" ").trim();
    if (combined && !seen.has(combined)) {
      seen.add(combined);
      items.push(`- ${combined}`);
    }
  }
  return items.join("\n");
}

function extractPptxNotesText(notesXml: string): string {
  const doc = parseXmlDocument(notesXml);
  if (!doc) return extractTextFromXmlFallback(notesXml);
  const lines: string[] = [];
  for (const sp of getElementsByLocalName(doc, "sp")) {
    const ph = getFirstByLocalName(sp, "ph");
    const phType = ph ? getAttrByLocalName(ph, "type").toLowerCase() : "";
    if (phType === "sldnum" || phType === "sldimg" || phType === "dt" || phType === "ftr" || phType === "hdr") {
      continue;
    }
    for (const p of getElementsByLocalName(sp, "p")) {
      const { text } = extractDrawingMlParagraphText(p);
      if (text) lines.push(text);
    }
  }
  return lines.join("\n").trim();
}

function extractPptxCommentsText(commentsXml: string): string {
  const doc = parseXmlDocument(commentsXml);
  if (!doc) return "";
  const comments: string[] = [];
  for (const cm of getElementsByLocalName(doc, "cm")) {
    const text = getFirstByLocalName(cm, "text")?.textContent?.trim();
    if (text) comments.push(`- ${text}`);
  }
  return comments.join("\n").trim();
}

async function extractPptxFromZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const coreMeta = await parseOoxmlCoreMetadata(zip, caseMap, budget);

  // 1. Resolve true slide order from ppt/presentation.xml + ppt/_rels/presentation.xml.rels
  const orderedSlidePaths: string[] = [];
  const presXml = await readZipTextCapped(zip, caseMap, "ppt/presentation.xml", budget, 1_000_000);
  if (presXml) {
    const presRels = await parseZipRels(zip, caseMap, "ppt/presentation.xml", budget);
    const relById = new Map(presRels.map((r) => [r.id, r.resolvedPath]));
    const presDoc = parseXmlDocument(presXml);
    if (presDoc) {
      for (const sldId of getElementsByLocalName(presDoc, "sldId")) {
        const rid = getRelationshipIdAttr(sldId);
        const targetPath = rid ? relById.get(rid) : undefined;
        if (targetPath && !orderedSlidePaths.includes(targetPath)) {
          orderedSlidePaths.push(targetPath);
        }
      }
    } else {
      const sldRe = /<(?:[a-zA-Z0-9_-]+:)?sldId\b[^>]*\b(?:r:)?id\s*=\s*["']([^"']+)["'][^>]*>/gi;
      let m: RegExpExecArray | null;
      while ((m = sldRe.exec(presXml)) !== null) {
        const targetPath = relById.get(m[1]);
        if (targetPath && !orderedSlidePaths.includes(targetPath)) {
          orderedSlidePaths.push(targetPath);
        }
      }
    }
  }

  // Fallback: numeric sort of ppt/slides/slideN.xml
  if (orderedSlidePaths.length === 0) {
    const slideEntries = Object.keys(zip.files)
      .filter((k) => !zip.files[k].dir && /^ppt\/slides\/slide\d+\.xml$/i.test(normalizeZipPath(k)))
      .sort((a, b) => {
        const na = Number.parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
        const nb = Number.parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
        return na - nb;
      });
    orderedSlidePaths.push(...slideEntries);
  }

  const totalSlides = orderedSlidePaths.length;
  const slideIndicesToParse: number[] = [];
  if (totalSlides <= MAX_PPTX_SLIDES) {
    for (let i = 0; i < totalSlides; i += 1) slideIndicesToParse.push(i);
  } else {
    // Even sampling across deck while preserving intro and conclusion
    const step = (totalSlides - 1) / (MAX_PPTX_SLIDES - 1);
    const picked = new Set<number>();
    for (let i = 0; i < MAX_PPTX_SLIDES; i += 1) {
      picked.add(Math.min(totalSlides - 1, Math.round(i * step)));
    }
    slideIndicesToParse.push(...Array.from(picked).sort((a, b) => a - b));
  }

  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  let tableCount = 0;
  let chartCount = 0;
  let diagramCount = 0;
  let notesCount = 0;
  let totalImagesReferenced = 0;
  let totalSlideTextChars = 0;
  const candidateSlideVisuals: Array<{ slideNumber: number; mediaPath: string; slideTextLen: number }> = [];

  for (let idx = 0; idx < slideIndicesToParse.length; idx += 1) {
    if (idx > 0 && idx % 20 === 0) {
      await yieldToMainThread();
    }
    const slideZeroIdx = slideIndicesToParse[idx];
    const slideNum = slideZeroIdx + 1;
    const slidePath = orderedSlidePaths[slideZeroIdx];
    const slideXml = await readZipTextCapped(zip, caseMap, slidePath, budget, 1_500_000);
    if (!slideXml) continue;

    let slideTitle = "";
    let slideSubtitle = "";
    const bodyBlocks: string[] = [];
    const tables: string[] = [];

    const doc = parseXmlDocument(slideXml);
    if (doc) {
      const spTree = getFirstByLocalName(doc, "spTree") || doc.documentElement;
      const walkSlideContainer = (container: Element) => {
        for (let c = 0; c < container.children.length; c += 1) {
          const el = container.children[c];
          const local = el.localName || el.tagName.split(":").pop();
          if (local === "grpSp") {
            walkSlideContainer(el);
            continue;
          }
          if (local === "sp") {
            const ph = getFirstByLocalName(el, "ph");
            const phType = ph ? getAttrByLocalName(ph, "type").toLowerCase() : "";
            if (phType === "sldnum" || phType === "dt" || phType === "ftr" || phType === "hdr") {
              continue;
            }
            const txBody = getFirstByLocalName(el, "txBody");
            if (!txBody) continue;
            const paraLines: string[] = [];
            for (const p of getDirectChildrenByLocalName(txBody, "p")) {
              const { text, level, isBullet } = extractDrawingMlParagraphText(p);
              if (!text) continue;
              if (phType === "title" || phType === "ctrtitle") {
                paraLines.push(text);
              } else if (isBullet) {
                paraLines.push(`${"  ".repeat(level)}- ${text}`);
              } else if (level > 0) {
                paraLines.push(`${"  ".repeat(level)}- ${text}`);
              } else {
                paraLines.push(text);
              }
            }
            const blockText = paraLines.join("\n").trim();
            if (!blockText) continue;

            if ((phType === "title" || phType === "ctrtitle") && !slideTitle) {
              slideTitle = blockText.replace(/\s+/g, " ").trim();
            } else if (phType === "subtitle" && !slideSubtitle) {
              slideSubtitle = blockText.replace(/\s+/g, " ").trim();
            } else {
              bodyBlocks.push(blockText);
            }
            continue;
          }
          if (local === "graphicFrame") {
            for (const tbl of getElementsByLocalName(el, "tbl")) {
              const mdTable = extractDrawingMlTable(tbl);
              if (mdTable) {
                tables.push(mdTable);
                tableCount += 1;
              }
            }
          }
        }
      };
      walkSlideContainer(spTree);
    } else {
      const fallbackText = extractTextFromXmlFallback(slideXml);
      if (fallbackText) bodyBlocks.push(fallbackText);
    }

    // Parse slide relationships: speaker notes, SmartArt diagrams, charts, comments, images
    const slideRels = await parseZipRels(zip, caseMap, slidePath, budget);
    const chartBlocks: string[] = [];
    const diagramBlocks: string[] = [];
    const notesBlocks: string[] = [];
    const commentBlocks: string[] = [];
    let slideImageCount = 0;

    for (const rel of slideRels) {
      const typeLower = rel.type.toLowerCase();
      if (typeLower.includes("notesslide")) {
        const notesXml = await readZipTextCapped(zip, caseMap, rel.resolvedPath, budget, 300_000);
        if (notesXml) {
          const nt = extractPptxNotesText(notesXml);
          if (nt) {
            notesBlocks.push(nt);
            notesCount += 1;
          }
        }
      } else if (typeLower.includes("chart") && !typeLower.includes("chartstyle") && !typeLower.includes("chartcolor")) {
        const chartXml = await readZipTextCapped(zip, caseMap, rel.resolvedPath, budget, 500_000);
        if (chartXml) {
          const ct = extractPptxChartSummary(chartXml);
          if (ct) {
            chartBlocks.push(ct);
            chartCount += 1;
          }
        }
      } else if (typeLower.includes("diagramdata")) {
        const diagXml = await readZipTextCapped(zip, caseMap, rel.resolvedPath, budget, 500_000);
        if (diagXml) {
          const dt = extractPptxDiagramText(diagXml);
          if (dt) {
            diagramBlocks.push(dt);
            diagramCount += 1;
          }
        }
      } else if (typeLower.includes("comments") && !typeLower.includes("commentauthors")) {
        const cmXml = await readZipTextCapped(zip, caseMap, rel.resolvedPath, budget, 200_000);
        if (cmXml) {
          const cm = extractPptxCommentsText(cmXml);
          if (cm) commentBlocks.push(cm);
        }
      } else if (typeLower.includes("/image")) {
        const mime = inferMimeFromMediaPath(rel.resolvedPath);
        if (mime) {
          slideImageCount += 1;
          totalImagesReferenced += 1;
          candidateSlideVisuals.push({
            slideNumber: slideNum,
            mediaPath: rel.resolvedPath,
            slideTextLen: 0, // filled below
          });
        }
      }
    }

    // Deduplicate body blocks against title
    const uniqueBody = bodyBlocks.filter((b) => b !== slideTitle && b !== slideSubtitle);
    const derivedTitle =
      slideTitle ||
      (uniqueBody[0]
        ? uniqueBody[0]
            .split("\n")[0]
            .replace(/^[-*•]\s*/, "")
            .slice(0, 90)
        : "");

    const slideParts: string[] = [];
    if (slideSubtitle) slideParts.push(`*${slideSubtitle}*`);
    if (uniqueBody.length > 0) slideParts.push(uniqueBody.join("\n\n"));
    if (tables.length > 0) slideParts.push(tables.join("\n\n"));
    if (diagramBlocks.length > 0) {
      slideParts.push(`**Diagram / SmartArt:**\n${diagramBlocks.join("\n")}`);
    }
    if (chartBlocks.length > 0) {
      slideParts.push(`**Chart Data:**\n${chartBlocks.join("\n\n")}`);
    }
    if (notesBlocks.length > 0) {
      slideParts.push(`**Speaker Notes:**\n${notesBlocks.join("\n")}`);
    }
    if (commentBlocks.length > 0) {
      slideParts.push(`**Comments:**\n${commentBlocks.join("\n")}`);
    }
    const realTextJoined = sanitizeExtractedFileText(normalizeParagraphWhitespace(slideParts.join("\n\n")));
    const slideTextLen = slideTitle.length + realTextJoined.length;
    totalSlideTextChars += slideTextLen;

    const bodyJoined =
      realTextJoined ||
      (slideImageCount > 0
        ? `[Visual slide containing ${slideImageCount} image(s) with no extractable text]`
        : "");

    for (let k = candidateSlideVisuals.length - 1; k >= 0; k -= 1) {
      if (candidateSlideVisuals[k].slideNumber === slideNum) {
        candidateSlideVisuals[k].slideTextLen = slideTextLen;
      } else {
        break;
      }
    }

    const headerLabel = derivedTitle ? `Slide ${slideNum}: ${derivedTitle}` : `Slide ${slideNum}`;
    outline.push(headerLabel);

    sections.push({
      label: `Slide ${slideNum}`,
      title: derivedTitle || undefined,
      index: slideNum,
      content: bodyJoined || (slideTitle ? slideTitle : "[Empty slide]"),
    });
  }

  // Visual fallback: if the presentation is heavily image/screenshot-based (avg < 45 chars/slide),
  // extract up to 4 representative embedded images so Gemini / Ollama Vision can read text inside slide images!
  const avgCharsPerSlide = sections.length > 0 ? totalSlideTextChars / sections.length : 0;
  const isImageHeavy = sections.length > 0 && avgCharsPerSlide < 45 && candidateSlideVisuals.length > 0;
  const supplementaryImages: ExtractedVisualAttachment[] = [];

  if (isImageHeavy) {
    // Prefer distinct media paths from text-sparse slides spread across beginning, middle, end
    const sparse = candidateSlideVisuals.filter((v) => v.slideTextLen < 120);
    const pool = sparse.length > 0 ? sparse : candidateSlideVisuals;
    const uniqueByMedia: typeof pool = [];
    const seenMedia = new Set<string>();
    for (const item of pool) {
      if (!seenMedia.has(item.mediaPath)) {
        seenMedia.add(item.mediaPath);
        uniqueByMedia.push(item);
      }
    }
    const pickedVisuals: typeof uniqueByMedia = [];
    if (uniqueByMedia.length <= MAX_SUPPLEMENTARY_IMAGES) {
      pickedVisuals.push(...uniqueByMedia);
    } else {
      const step = (uniqueByMedia.length - 1) / (MAX_SUPPLEMENTARY_IMAGES - 1);
      for (let i = 0; i < MAX_SUPPLEMENTARY_IMAGES; i += 1) {
        pickedVisuals.push(uniqueByMedia[Math.round(i * step)]);
      }
    }

    for (const vis of pickedVisuals) {
      const entry = getZipEntry(zip, caseMap, vis.mediaPath);
      const mime = inferMimeFromMediaPath(vis.mediaPath);
      if (!entry || !mime) continue;
      try {
        const rawBytes = await entry.async("uint8array");
        // Skip tiny icons/bullets (< 4 KB) or extreme huge images (> 10 MB)
        if (rawBytes.length < 4096 || rawBytes.length > 10 * 1024 * 1024) continue;
        const scaled = await downscaleImageBytesToDataUrl(rawBytes, mime, 1024);
        if (scaled) {
          supplementaryImages.push({
            name: `${fileName} (Slide ${vis.slideNumber})`,
            dataUrl: scaled.dataUrl,
            mimeType: scaled.mimeType,
            sourceHint: `Slide ${vis.slideNumber}`,
          });
        }
      } catch {
        /* ignore unreadable media */
      }
    }
  }

  const fullMarkdown = sections
    .map((sec) => {
      const heading = sec.title ? `## ${sec.label}: ${sec.title}` : `## ${sec.label}`;
      return `${heading}\n${sec.content}`;
    })
    .join("\n\n");

  const warnings: string[] = [];
  if (totalSlides > MAX_PPTX_SLIDES) {
    warnings.push(`Presentation has ${totalSlides} slides; sampled ${sections.length} representative slides.`);
  }
  if (isImageHeavy) {
    warnings.push(
      supplementaryImages.length > 0
        ? `Slides appear primarily image-based; attached ${supplementaryImages.length} representative slide image(s) for visual reading.`
        : "Slides appear primarily image-based with limited extractable text."
    );
  }

  return {
    fileName,
    format: "pptx",
    formatLabel: "PowerPoint Presentation (.pptx)",
    previewContent: fullMarkdown || "[No extractable slide text found in presentation]",
    aiText: fullMarkdown,
    sections,
    outline,
    metadata: {
      ...coreMeta,
      slideCount: totalSlides,
      extractedSlides: sections.length,
      tableCount,
      chartCount,
      diagramCount,
      notesCount,
      imageCount: totalImagesReferenced,
      wordCount: countWords(fullMarkdown),
      charCount: fullMarkdown.length,
      isScannedOrImageHeavy: isImageHeavy,
    },
    ...(supplementaryImages.length > 0 ? { supplementaryImages } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

// ============================================================================
// 2. Word (.docx / .dotx / .docm) Native Deep Extractor
// ============================================================================

function extractWordParagraphText(pEl: Element): { text: string; headingLevel: number; isListItem: boolean } {
  let headingLevel = 0;
  let isListItem = false;

  const pPr = getDirectChildrenByLocalName(pEl, "pPr")[0];
  if (pPr) {
    const pStyle = getDirectChildrenByLocalName(pPr, "pStyle")[0];
    const styleVal = pStyle ? getAttrByLocalName(pStyle, "val") : "";
    if (/^title$/i.test(styleVal)) {
      headingLevel = 1;
    } else if (/^subtitle$/i.test(styleVal)) {
      headingLevel = 2;
    } else {
      const hMatch = styleVal.match(/^(?:heading|titre|überschrift|หัวเรื่อง)\s*([1-6])$/i);
      if (hMatch) {
        headingLevel = Number.parseInt(hMatch[1], 10);
      }
    }
    if (getDirectChildrenByLocalName(pPr, "numPr").length > 0) {
      isListItem = true;
    }
  }

  const parts: string[] = [];
  const walk = (node: Element) => {
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      const name = child.localName || child.tagName.split(":").pop();
      if (name === "pPr" || name === "rPr" || name === "del" || name === "instrText") continue;
      if (name === "t") {
        if (child.textContent) parts.push(child.textContent);
      } else if (name === "tab") {
        parts.push("\t");
      } else if (name === "br" || name === "cr") {
        parts.push("\n");
      } else if (name === "p") {
        if (parts.length > 0 && !parts[parts.length - 1].endsWith("\n")) {
          parts.push("\n");
        }
        walk(child);
      } else {
        walk(child);
      }
    }
  };
  walk(pEl);

  return {
    text: parts.join("").trim(),
    headingLevel,
    isListItem,
  };
}

function extractWordTable(tblEl: Element): string {
  const rows: string[][] = [];
  for (const tr of getDirectChildrenByLocalName(tblEl, "tr")) {
    const cells: string[] = [];
    for (const tc of getDirectChildrenByLocalName(tr, "tc")) {
      const cellLines: string[] = [];
      for (const p of getElementsByLocalName(tc, "p")) {
        const { text } = extractWordParagraphText(p);
        if (text) cellLines.push(text);
      }
      cells.push(cellLines.join(" "));
    }
    rows.push(cells);
  }
  return formatMarkdownTable(rows);
}

async function extractDocxFromZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const coreMeta = await parseOoxmlCoreMetadata(zip, caseMap, budget);
  const docXml = await readZipTextCapped(zip, caseMap, "word/document.xml", budget, 6_000_000);
  if (!docXml) {
    return {
      fileName,
      format: "docx",
      formatLabel: "Word Document (.docx)",
      previewContent: "[Could not read word/document.xml from this Word document]",
      aiText: "",
      sections: [],
      outline: [],
      metadata: { ...coreMeta },
      warnings: ["word/document.xml was missing or unreadable."],
    };
  }

  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  let tableCount = 0;

  let currentSectionTitle = coreMeta.title || "Document Start";
  let currentSectionLines: string[] = [];
  let sectionIndex = 1;

  const flushSection = () => {
    const content = sanitizeExtractedFileText(normalizeParagraphWhitespace(currentSectionLines.join("\n\n")));
    if (!content) return;
    sections.push({
      label: `Section ${sectionIndex}`,
      title: currentSectionTitle,
      index: sectionIndex,
      content,
    });
    outline.push(`Section ${sectionIndex}: ${currentSectionTitle}`);
    sectionIndex += 1;
    currentSectionLines = [];
  };

  const parsedDoc = parseXmlDocument(docXml);
  if (parsedDoc) {
    const body = getFirstByLocalName(parsedDoc, "body") || parsedDoc.documentElement;
    for (let i = 0; i < body.children.length; i += 1) {
      const child = body.children[i];
      const name = child.localName || child.tagName.split(":").pop();
      if (name === "p") {
        const { text, headingLevel, isListItem } = extractWordParagraphText(child);
        if (!text) continue;
        if (headingLevel > 0) {
          if (currentSectionLines.length > 0) {
            flushSection();
          }
          currentSectionTitle = text.replace(/\s+/g, " ").slice(0, 100);
          currentSectionLines.push(`${"#".repeat(headingLevel)} ${text}`);
        } else if (isListItem) {
          currentSectionLines.push(`- ${text}`);
        } else {
          currentSectionLines.push(text);
        }
      } else if (name === "tbl") {
        const mdTable = extractWordTable(child);
        if (mdTable) {
          tableCount += 1;
          currentSectionLines.push(mdTable);
        }
      } else if (name === "sdt") {
        // Structured Document Tag (often contains TOC, title blocks, callouts)
        for (const p of getElementsByLocalName(child, "p")) {
          const { text, headingLevel, isListItem } = extractWordParagraphText(p);
          if (!text) continue;
          if (headingLevel > 0) {
            currentSectionLines.push(`${"#".repeat(headingLevel)} ${text}`);
          } else if (isListItem) {
            currentSectionLines.push(`- ${text}`);
          } else {
            currentSectionLines.push(text);
          }
        }
      }
    }
    flushSection();
  } else {
    const fallback = sanitizeExtractedFileText(extractTextFromXmlFallback(docXml));
    if (fallback) {
      sections.push({ label: "Section 1", title: currentSectionTitle, index: 1, content: fallback });
    }
  }

  // Footnotes, Endnotes & Comments
  const extractExtraWordNotes = async (xmlPath: string, itemTag: string, label: string) => {
    const xml = await readZipTextCapped(zip, caseMap, xmlPath, budget, 500_000);
    if (!xml) return;
    const d = parseXmlDocument(xml);
    if (!d) return;
    const items: string[] = [];
    for (const item of getElementsByLocalName(d, itemTag)) {
      const id = getAttrByLocalName(item, "id");
      const type = getAttrByLocalName(item, "type");
      if (type === "separator" || type === "continuationSeparator" || id === "-1" || id === "0") continue;
      const lines = getElementsByLocalName(item, "p")
        .map((p) => extractWordParagraphText(p).text)
        .filter(Boolean);
      const joined = lines.join(" ").trim();
      if (joined) items.push(`- [${id || items.length + 1}] ${joined}`);
    }
    if (items.length > 0) {
      sections.push({
        label,
        title: label,
        index: sectionIndex,
        content: sanitizeExtractedFileText(items.join("\n")),
      });
      outline.push(label);
      sectionIndex += 1;
    }
  };

  await extractExtraWordNotes("word/footnotes.xml", "footnote", "Footnotes");
  await extractExtraWordNotes("word/endnotes.xml", "endnote", "Endnotes");
  await extractExtraWordNotes("word/comments.xml", "comment", "Comments");

  // If document had no headings and became one huge section, split into logical chunks for targeted retrieval
  const finalSections =
    sections.length === 1 && sections[0].content.length > 4000
      ? splitLongTextIntoSections(sections[0].content, "Part", 3000)
      : sections;

  const fullText = finalSections.map((s) => s.content).join("\n\n");

  return {
    fileName,
    format: "docx",
    formatLabel: "Word Document (.docx)",
    previewContent: fullText || "[No extractable text found in Word document]",
    aiText: fullText,
    sections: finalSections,
    outline: outline.length > 0 ? outline : finalSections.map((s) => s.label),
    metadata: {
      ...coreMeta,
      sectionCount: finalSections.length,
      tableCount,
      wordCount: countWords(fullText),
      charCount: fullText.length,
    },
  };
}

// ============================================================================
// 3. Excel (.xlsx / .xlsm / .xltx) Native Deep Extractor
// ============================================================================

const STANDARD_EXCEL_DATE_NUMFMT_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function excelColLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i += 1) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function formatExcelSerialDate(serial: number): string {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return String(serial);
  // Excel epoch: 1899-12-30 (accounts for 1900 leap-year bug)
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial * 86400 * 1000);
  const d = new Date(utcMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function parseXlsxDateStyleIndices(
  zip: JSZip,
  caseMap: Map<string, string>,
  budget: ZipReadBudget
): Promise<Set<number>> {
  const dateStyleIndices = new Set<number>();
  const stylesXml = await readZipTextCapped(zip, caseMap, "xl/styles.xml", budget, 500_000);
  if (!stylesXml) return dateStyleIndices;
  const doc = parseXmlDocument(stylesXml);
  if (!doc) return dateStyleIndices;

  const customDateNumFmtIds = new Set<number>();
  for (const nf of getElementsByLocalName(doc, "numFmt")) {
    const id = Number.parseInt(getAttrByLocalName(nf, "numFmtId"), 10);
    const code = getAttrByLocalName(nf, "formatCode").replace(/"[^"]*"/g, "").toLowerCase();
    if (Number.isFinite(id) && /[ymd]/.test(code) && !/[#0]/.test(code)) {
      customDateNumFmtIds.add(id);
    }
  }

  const cellXfs = getFirstByLocalName(doc, "cellXfs");
  if (cellXfs) {
    const xfs = getDirectChildrenByLocalName(cellXfs, "xf");
    for (let i = 0; i < xfs.length; i += 1) {
      const numFmtId = Number.parseInt(getAttrByLocalName(xfs[i], "numFmtId"), 10);
      if (STANDARD_EXCEL_DATE_NUMFMT_IDS.has(numFmtId) || customDateNumFmtIds.has(numFmtId)) {
        dateStyleIndices.add(i);
      }
    }
  }
  return dateStyleIndices;
}

function summarizeNumericColumns(headerRow: string[], dataRows: string[][]): string {
  const summaries: string[] = [];
  const maxCols = Math.min(headerRow.length, 20);
  for (let col = 0; col < maxCols; col += 1) {
    let count = 0;
    let sum = 0;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const row of dataRows) {
      const raw = (row[col] || "").replace(/,/g, "").trim();
      if (!raw || !/^-?\d+(?:\.\d+)?$/.test(raw)) continue;
      const val = Number.parseFloat(raw);
      if (!Number.isFinite(val)) continue;
      count += 1;
      sum += val;
      if (val < min) min = val;
      if (val > max) max = val;
    }
    if (count >= 3) {
      const label = headerRow[col] || `Col ${col + 1}`;
      const avg = sum / count;
      const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2));
      summaries.push(`- ${label}: count=${count}, sum=${fmt(sum)}, avg=${fmt(avg)}, min=${fmt(min)}, max=${fmt(max)}`);
    }
  }
  return summaries.length > 0 ? `Numeric Column Summary:\n${summaries.join("\n")}` : "";
}

async function extractXlsxFromZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const coreMeta = await parseOoxmlCoreMetadata(zip, caseMap, budget);
  const dateStyleIndices = await parseXlsxDateStyleIndices(zip, caseMap, budget);

  // 1. Parse Shared Strings
  const sharedStrings: string[] = [];
  const ssXml = await readZipTextCapped(zip, caseMap, "xl/sharedStrings.xml", budget, 6_000_000);
  if (ssXml) {
    const ssDoc = parseXmlDocument(ssXml);
    if (ssDoc) {
      for (const si of getElementsByLocalName(ssDoc, "si")) {
        const text = getElementsByLocalName(si, "t")
          .map((t) => t.textContent || "")
          .join("");
        sharedStrings.push(text);
      }
    }
  }

  // 2. Resolve Sheet names and worksheet XML paths
  const sheetTargets: Array<{ name: string; path: string }> = [];
  const wbXml = await readZipTextCapped(zip, caseMap, "xl/workbook.xml", budget, 500_000);
  if (wbXml) {
    const wbRels = await parseZipRels(zip, caseMap, "xl/workbook.xml", budget);
    const relById = new Map(wbRels.map((r) => [r.id, r.resolvedPath]));
    const wbDoc = parseXmlDocument(wbXml);
    if (wbDoc) {
      for (const sheet of getElementsByLocalName(wbDoc, "sheet")) {
        const name = getAttrByLocalName(sheet, "name") || `Sheet ${sheetTargets.length + 1}`;
        const rid = getRelationshipIdAttr(sheet);
        const resolved = rid ? relById.get(rid) : undefined;
        if (resolved) {
          sheetTargets.push({ name, path: resolved });
        }
      }
    }
  }

  if (sheetTargets.length === 0) {
    const fallbackSheets = Object.keys(zip.files)
      .filter((k) => !zip.files[k].dir && /^xl\/worksheets\/sheet\d+\.xml$/i.test(normalizeZipPath(k)))
      .sort((a, b) => {
        const na = Number.parseInt(a.match(/sheet(\d+)\.xml$/i)?.[1] || "0", 10);
        const nb = Number.parseInt(b.match(/sheet(\d+)\.xml$/i)?.[1] || "0", 10);
        return na - nb;
      });
    fallbackSheets.forEach((p, i) => sheetTargets.push({ name: `Sheet ${i + 1}`, path: p }));
  }

  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  let totalRows = 0;

  for (let sIdx = 0; sIdx < Math.min(sheetTargets.length, MAX_XLSX_SHEETS); sIdx += 1) {
    if (sIdx > 0 && sIdx % 5 === 0) await yieldToMainThread();
    const sheet = sheetTargets[sIdx];
    const sheetXml = await readZipTextCapped(zip, caseMap, sheet.path, budget, 4_000_000);
    if (!sheetXml) continue;

    const sDoc = parseXmlDocument(sheetXml);
    if (!sDoc) continue;

    const allRows: string[][] = [];
    let maxColFound = 0;
    const rowEls = getElementsByLocalName(sDoc, "row");

    for (let rIdx = 0; rIdx < Math.min(rowEls.length, MAX_XLSX_ROWS_PER_SHEET); rIdx += 1) {
      const rowEl = rowEls[rIdx];
      const cellEls = getDirectChildrenByLocalName(rowEl, "c");
      if (cellEls.length === 0) continue;

      const rowValues: string[] = [];
      let nextColIdx = 0;
      for (const cEl of cellEls) {
        const ref = getAttrByLocalName(cEl, "r");
        const colMatch = ref.match(/^([A-Za-z]+)/);
        const colIdx = colMatch ? excelColLettersToIndex(colMatch[1]) : nextColIdx;
        nextColIdx = colIdx + 1;
        if (colIdx >= MAX_XLSX_COLS) continue;

        const cellType = getAttrByLocalName(cEl, "t");
        const styleIdx = Number.parseInt(getAttrByLocalName(cEl, "s"), 10);
        let val = "";

        if (cellType === "inlineStr") {
          val = getElementsByLocalName(cEl, "t")
            .map((t) => t.textContent || "")
            .join("");
        } else {
          const vEl = getDirectChildrenByLocalName(cEl, "v")[0];
          const rawV = vEl?.textContent ?? "";
          if (cellType === "s") {
            const ssIdx = Number.parseInt(rawV, 10);
            val = Number.isFinite(ssIdx) && sharedStrings[ssIdx] !== undefined ? sharedStrings[ssIdx] : "";
          } else if (cellType === "b") {
            val = rawV === "1" ? "TRUE" : "FALSE";
          } else if (cellType === "str" || cellType === "e") {
            val = rawV;
          } else if (rawV) {
            const num = Number(rawV);
            if (Number.isFinite(num) && Number.isFinite(styleIdx) && dateStyleIndices.has(styleIdx)) {
              val = formatExcelSerialDate(num);
            } else {
              val = rawV;
            }
          }
        }

        while (rowValues.length < colIdx) rowValues.push("");
        rowValues[colIdx] = val.trim();
        if (colIdx + 1 > maxColFound) maxColFound = colIdx + 1;
      }

      if (rowValues.some((v) => v.length > 0)) {
        allRows.push(rowValues);
      }
    }

    totalRows += rowEls.length;
    const sheetHeader = `Sheet ${sIdx + 1}: ${sheet.name} (${allRows.length} rows x ${maxColFound} cols)`;
    outline.push(sheetHeader);

    let sheetBody = "";
    if (allRows.length === 0) {
      sheetBody = "[Empty sheet]";
    } else if (allRows.length <= MAX_XLSX_PREVIEW_HEAD_ROWS + MAX_XLSX_PREVIEW_TAIL_ROWS + 5) {
      sheetBody = formatMarkdownTable(allRows, Math.min(maxColFound, MAX_XLSX_COLS));
    } else {
      const header = allRows[0];
      const headPart = formatMarkdownTable(allRows.slice(0, MAX_XLSX_PREVIEW_HEAD_ROWS + 1), Math.min(maxColFound, MAX_XLSX_COLS));
      const tailRows = allRows.slice(-MAX_XLSX_PREVIEW_TAIL_ROWS);
      const tailPart = formatMarkdownTable([header, ...tailRows], Math.min(maxColFound, MAX_XLSX_COLS));
      const omitted = allRows.length - (MAX_XLSX_PREVIEW_HEAD_ROWS + 1 + MAX_XLSX_PREVIEW_TAIL_ROWS);
      const stats = summarizeNumericColumns(header, allRows.slice(1));
      sheetBody = [
        headPart,
        `\n[... ${omitted} middle rows omitted (total ${allRows.length} non-empty rows) ...]\n`,
        `**Last ${tailRows.length} rows:**\n${tailPart}`,
        ...(stats ? [`\n${stats}`] : []),
      ].join("\n");
    }

    sections.push({
      label: `Sheet ${sIdx + 1}`,
      title: sheet.name,
      index: sIdx + 1,
      content: sanitizeExtractedFileText(sheetBody),
    });
  }

  const fullMarkdown = sections
    .map((s) => `## Sheet: ${s.title || s.label}\n${s.content}`)
    .join("\n\n");

  return {
    fileName,
    format: "xlsx",
    formatLabel: "Excel Workbook (.xlsx)",
    previewContent: fullMarkdown || "[No extractable cell data found in spreadsheet]",
    aiText: fullMarkdown,
    sections,
    outline,
    metadata: {
      ...coreMeta,
      sheetCount: sheetTargets.length,
      totalRows,
      wordCount: countWords(fullMarkdown),
      charCount: fullMarkdown.length,
    },
  };
}

// ============================================================================
// 4. OpenDocument (.odp / .odt / .ods) Native Extractor
// ============================================================================

async function extractOpenDocumentFromZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  format: "odp" | "odt" | "ods",
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const contentXml = await readZipTextCapped(zip, caseMap, "content.xml", budget, 6_000_000);
  const metaXml = await readZipTextCapped(zip, caseMap, "meta.xml", budget, 150_000);
  const meta: Record<string, string> = {};
  if (metaXml) {
    const mDoc = parseXmlDocument(metaXml);
    if (mDoc) {
      const title = getFirstByLocalName(mDoc, "title")?.textContent?.trim();
      const creator = getFirstByLocalName(mDoc, "creator")?.textContent?.trim();
      if (title) meta.title = title.slice(0, 160);
      if (creator) meta.author = creator.slice(0, 120);
    }
  }

  const formatLabels: Record<"odp" | "odt" | "ods", string> = {
    odp: "OpenDocument Presentation (.odp)",
    odt: "OpenDocument Text (.odt)",
    ods: "OpenDocument Spreadsheet (.ods)",
  };

  if (!contentXml) {
    return {
      fileName,
      format,
      formatLabel: formatLabels[format],
      previewContent: "[Could not read content.xml from OpenDocument archive]",
      aiText: "",
      sections: [],
      outline: [],
      metadata: { ...meta },
    };
  }

  const doc = parseXmlDocument(contentXml);
  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];

  if (!doc) {
    const fallback = sanitizeExtractedFileText(contentXml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    return {
      fileName,
      format,
      formatLabel: formatLabels[format],
      previewContent: fallback,
      aiText: fallback,
      sections: [{ label: "Document", index: 1, content: fallback }],
      outline: ["Document"],
      metadata: { ...meta, wordCount: countWords(fallback), charCount: fallback.length },
    };
  }

  if (format === "odp") {
    const pages = getElementsByLocalName(doc, "page");
    pages.slice(0, MAX_PPTX_SLIDES).forEach((page, i) => {
      const slideNum = i + 1;
      const slideName = getAttrByLocalName(page, "name");
      const lines: string[] = [];
      for (const el of getElementsByLocalName(page, "p")) {
        const t = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (t) lines.push(t);
      }
      const title = lines[0]?.slice(0, 90) || slideName || undefined;
      const content = sanitizeExtractedFileText(lines.join("\n"));
      sections.push({
        label: `Slide ${slideNum}`,
        title,
        index: slideNum,
        content: content || "[Empty slide]",
      });
      outline.push(title ? `Slide ${slideNum}: ${title}` : `Slide ${slideNum}`);
    });
  } else if (format === "ods") {
    const tables = getElementsByLocalName(doc, "table");
    tables.slice(0, MAX_XLSX_SHEETS).forEach((tbl, i) => {
      const sheetName = getAttrByLocalName(tbl, "name") || `Sheet ${i + 1}`;
      const rows: string[][] = [];
      for (const tr of getDirectChildrenByLocalName(tbl, "table-row").slice(0, 500)) {
        const rowVals: string[] = [];
        for (const tc of getDirectChildrenByLocalName(tr, "table-cell")) {
          const repeat = Math.min(
            Number.parseInt(getAttrByLocalName(tc, "number-columns-repeated") || "1", 10) || 1,
            20
          );
          const cellText = (tc.textContent || "").replace(/\s+/g, " ").trim();
          for (let r = 0; r < repeat && rowVals.length < MAX_XLSX_COLS; r += 1) {
            rowVals.push(cellText);
          }
        }
        if (rowVals.some((v) => v.length > 0)) rows.push(rowVals);
      }
      const md = formatMarkdownTable(rows);
      sections.push({
        label: `Sheet ${i + 1}`,
        title: sheetName,
        index: i + 1,
        content: sanitizeExtractedFileText(md || "[Empty sheet]"),
      });
      outline.push(`Sheet ${i + 1}: ${sheetName}`);
    });
  } else {
    // ODT
    const body = getFirstByLocalName(doc, "text") || doc.documentElement;
    const lines: string[] = [];
    for (let i = 0; i < body.children.length; i += 1) {
      const child = body.children[i];
      const name = child.localName || child.tagName.split(":").pop();
      if (name === "h") {
        const lvl = Math.min(6, Math.max(1, Number.parseInt(getAttrByLocalName(child, "outline-level") || "1", 10) || 1));
        const t = (child.textContent || "").replace(/\s+/g, " ").trim();
        if (t) lines.push(`${"#".repeat(lvl)} ${t}`);
      } else if (name === "p") {
        const t = (child.textContent || "").replace(/\s+/g, " ").trim();
        if (t) lines.push(t);
      } else if (name === "list") {
        for (const li of getElementsByLocalName(child, "list-item")) {
          const t = (li.textContent || "").replace(/\s+/g, " ").trim();
          if (t) lines.push(`- ${t}`);
        }
      } else if (name === "table") {
        const rows: string[][] = [];
        for (const tr of getDirectChildrenByLocalName(child, "table-row")) {
          const rowVals = getDirectChildrenByLocalName(tr, "table-cell").map((tc) =>
            (tc.textContent || "").replace(/\s+/g, " ").trim()
          );
          if (rowVals.some(Boolean)) rows.push(rowVals);
        }
        const md = formatMarkdownTable(rows);
        if (md) lines.push(md);
      }
    }
    const text = sanitizeExtractedFileText(normalizeParagraphWhitespace(lines.join("\n\n")));
    const split = splitLongTextIntoSections(text, "Section", 3000);
    sections.push(...split);
    outline.push(...split.map((s) => (s.title ? `${s.label}: ${s.title}` : s.label)));
  }

  const fullText = sections
    .map((s) => (format === "odp" || format === "ods" ? `## ${s.title ? `${s.label}: ${s.title}` : s.label}\n${s.content}` : s.content))
    .join("\n\n");

  return {
    fileName,
    format,
    formatLabel: formatLabels[format],
    previewContent: fullText,
    aiText: fullText,
    sections,
    outline,
    metadata: {
      ...meta,
      sectionCount: sections.length,
      wordCount: countWords(fullText),
      charCount: fullText.length,
    },
  };
}

// ============================================================================
// 5. EPUB (.epub) Native Extractor
// ============================================================================

function htmlToCleanMarkdownText(html: string): string {
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const formatted = withoutNoise
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<h[4-6]\b[^>]*>([\s\S]*?)<\/h[4-6]>/gi, "\n#### $1\n")
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|blockquote|tr)>/gi, "\n\n")
    .replace(/<\/(?:td|th)>/gi, " | ")
    .replace(/<[^>]+>/g, "");

  return sanitizeExtractedFileText(normalizeParagraphWhitespace(decodeBasicXmlEntities(formatted)));
}

async function extractEpubFromZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const containerXml = await readZipTextCapped(zip, caseMap, "META-INF/container.xml", budget, 100_000);
  let opfPath = "";
  if (containerXml) {
    const cDoc = parseXmlDocument(containerXml);
    const rootfile = cDoc ? getFirstByLocalName(cDoc, "rootfile") : null;
    opfPath = rootfile ? getAttrByLocalName(rootfile, "full-path") : "";
  }

  const chapterPaths: string[] = [];
  const meta: Record<string, string> = {};

  if (opfPath) {
    const opfXml = await readZipTextCapped(zip, caseMap, opfPath, budget, 500_000);
    const opfDoc = opfXml ? parseXmlDocument(opfXml) : null;
    if (opfDoc) {
      const title = getFirstByLocalName(opfDoc, "title")?.textContent?.trim();
      const author = getFirstByLocalName(opfDoc, "creator")?.textContent?.trim();
      if (title) meta.title = title.slice(0, 160);
      if (author) meta.author = author.slice(0, 120);

      const manifest = new Map<string, string>();
      for (const item of getElementsByLocalName(opfDoc, "item")) {
        const id = getAttrByLocalName(item, "id");
        const href = getAttrByLocalName(item, "href");
        if (id && href) {
          manifest.set(id, resolveZipRelativePath(opfPath, href));
        }
      }
      for (const itemref of getElementsByLocalName(opfDoc, "itemref")) {
        const idref = getAttrByLocalName(itemref, "idref");
        const resolved = idref ? manifest.get(idref) : undefined;
        if (resolved) chapterPaths.push(resolved);
      }
    }
  }

  if (chapterPaths.length === 0) {
    const fallback = Object.keys(zip.files)
      .filter((k) => !zip.files[k].dir && /\.(?:x?html?|htm)$/i.test(k))
      .sort();
    chapterPaths.push(...fallback);
  }

  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  for (let i = 0; i < Math.min(chapterPaths.length, 100); i += 1) {
    const html = await readZipTextCapped(zip, caseMap, chapterPaths[i], budget, 400_000);
    if (!html) continue;
    const text = htmlToCleanMarkdownText(html);
    if (!text) continue;
    const firstHeading = text.split("\n")[0].replace(/^#+\s*/, "").slice(0, 90);
    const chapterNum = sections.length + 1;
    sections.push({
      label: `Chapter ${chapterNum}`,
      title: firstHeading || undefined,
      index: chapterNum,
      content: text,
    });
    outline.push(firstHeading ? `Chapter ${chapterNum}: ${firstHeading}` : `Chapter ${chapterNum}`);
  }

  const fullText = sections.map((s) => `## ${s.title ? `${s.label}: ${s.title}` : s.label}\n${s.content}`).join("\n\n");
  return {
    fileName,
    format: "epub",
    formatLabel: "EPUB E-Book (.epub)",
    previewContent: fullText || "[No readable chapters found in EPUB]",
    aiText: fullText,
    sections,
    outline,
    metadata: {
      ...meta,
      chapterCount: sections.length,
      wordCount: countWords(fullText),
      charCount: fullText.length,
    },
  };
}

// ============================================================================
// 6. PDF (.pdf) Deep Extractor (PDF.js with Thai/CJK CMap + Scanned Visual Fallback)
// ============================================================================

function reconstructPdfPageText(items: PdfJsTextItem[]): string {
  const positioned: Array<{ str: string; x: number; y: number; width: number; height: number; hasEOL: boolean }> = [];
  for (const item of items) {
    if (typeof item?.str !== "string") continue;
    const t = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform : null;
    const x = t ? t[4] : 0;
    const y = t ? t[5] : 0;
    const height = typeof item.height === "number" && item.height > 0 ? item.height : t ? Math.abs(t[3]) || 10 : 10;
    const width = typeof item.width === "number" && item.width >= 0 ? item.width : 0;
    positioned.push({
      str: item.str,
      x,
      y,
      width,
      height,
      hasEOL: Boolean(item.hasEOL),
    });
  }

  if (positioned.length === 0) return "";

  const lines: Array<{ y: number; avgH: number; items: typeof positioned }> = [];
  for (const item of positioned) {
    if (!item.str && !item.hasEOL) continue;
    const tolerance = Math.max(2.5, item.height * 0.42);
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine.y - item.y) <= tolerance) {
      lastLine.items.push(item);
      lastLine.avgH = (lastLine.avgH + item.height) / 2;
    } else {
      lines.push({ y: item.y, avgH: item.height, items: [item] });
    }
  }

  const outLines: string[] = [];
  let prevY: number | null = null;
  let prevH = 12;

  for (const line of lines) {
    // Sort items within the same baseline left-to-right only if significantly out of order
    const sorted = [...line.items].sort((a, b) => a.x - b.x);
    let lineText = "";
    let prevRightX: number | null = null;

    for (const seg of sorted) {
      const piece = seg.str;
      if (!piece) continue;
      if (prevRightX !== null && lineText.length > 0) {
        const gap = seg.x - prevRightX;
        const lastChar = lineText[lineText.length - 1];
        const firstChar = piece[0];
        const alreadySpaced = /\s/.test(lastChar) || /\s/.test(firstChar);
        if (!alreadySpaced) {
          const isThaiPair =
            /[\u0E00-\u0E7F]/.test(lastChar) && /[\u0E00-\u0E7F]/.test(firstChar);
          if (gap > Math.max(18, line.avgH * 1.8)) {
            lineText += "  |  ";
          } else if (gap > (isThaiPair ? Math.max(3.5, line.avgH * 0.32) : Math.max(1.5, line.avgH * 0.16))) {
            lineText += " ";
          }
        }
      }
      lineText += piece;
      prevRightX = seg.x + seg.width;
    }

    const cleanedLine = lineText.trim();
    if (!cleanedLine) continue;

    if (prevY !== null) {
      const verticalGap = Math.abs(prevY - line.y);
      if (verticalGap > Math.max(18, prevH * 1.85)) {
        outLines.push("");
      }
    }
    outLines.push(cleanedLine);
    prevY = line.y;
    prevH = line.avgH || 12;
  }

  return sanitizeExtractedFileText(normalizeParagraphWhitespace(outLines.join("\n")));
}

function flattenPdfOutline(items: PdfJsOutlineItem[] | null | undefined, depth = 0, out: string[] = []): string[] {
  if (!Array.isArray(items) || out.length >= 60) return out;
  for (const item of items) {
    if (out.length >= 60) break;
    const title = (item?.title || "").replace(/\s+/g, " ").trim();
    if (title) {
      out.push(`${"  ".repeat(Math.min(depth, 3))}${title.slice(0, 100)}`);
    }
    if (Array.isArray(item?.items) && item.items.length > 0) {
      flattenPdfOutline(item.items, depth + 1, out);
    }
  }
  return out;
}

async function renderPdfPageToJpegDataUrl(
  pdfDoc: PdfJsDocumentProxy,
  pageNumber: number,
  maxDimension = 1024
): Promise<string | null> {
  if (typeof document === "undefined") return null;
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, maxDimension / Math.max(baseViewport.width || 1, baseViewport.height || 1));
    const viewport = page.getViewport({ scale: Math.max(0.5, scale) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const task = page.render({ canvasContext: ctx, viewport });
    await task.promise;
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    return dataUrl.startsWith("data:image/") ? dataUrl : null;
  } catch {
    return null;
  }
}

async function extractPdfFromBytes(bytes: Uint8Array, fileName: string): Promise<ExtractedFileResult> {
  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  const meta: Record<string, string | number | boolean> = {};
  const warnings: string[] = [];
  const supplementaryImages: ExtractedVisualAttachment[] = [];

  let totalPages = 0;
  let totalExtractedChars = 0;
  let pdfJsLoaded = false;

  const pdfjs = await loadPdfJsModule();
  if (pdfjs) {
    let pdfDoc: PdfJsDocumentProxy | null = null;
    try {
      const { cMapUrl, standardFontDataUrl } = getPdfJsAssetConfig();
      const loadingTask = pdfjs.getDocument({
        data: bytes.slice(),
        cMapUrl,
        cMapPacked: true,
        standardFontDataUrl,
        verbosity: pdfjs.VerbosityLevel?.ERRORS ?? 0,
      });
      pdfDoc = await loadingTask.promise;
      pdfJsLoaded = true;
      totalPages = pdfDoc.numPages || 0;

      // Document metadata & outline
      try {
        const md = await pdfDoc.getMetadata?.();
        const info = md?.info;
        if (info) {
          if (typeof info.Title === "string" && info.Title.trim()) meta.title = info.Title.trim().slice(0, 160);
          if (typeof info.Author === "string" && info.Author.trim()) meta.author = info.Author.trim().slice(0, 120);
          if (typeof info.Subject === "string" && info.Subject.trim()) meta.subject = info.Subject.trim().slice(0, 160);
        }
      } catch {
        /* ignore metadata failures */
      }

      try {
        const rawOutline = await pdfDoc.getOutline?.();
        const flatOutline = flattenPdfOutline(rawOutline);
        if (flatOutline.length > 0) {
          outline.push(...flatOutline);
        }
      } catch {
        /* ignore outline failures */
      }

      const pagesToRead: number[] = [];
      if (totalPages <= MAX_PDF_PAGES) {
        for (let p = 1; p <= totalPages; p += 1) pagesToRead.push(p);
      } else {
        const step = (totalPages - 1) / (MAX_PDF_PAGES - 1);
        const picked = new Set<number>();
        for (let i = 0; i < MAX_PDF_PAGES; i += 1) {
          picked.add(Math.min(totalPages, Math.max(1, Math.round(1 + i * step))));
        }
        pagesToRead.push(...Array.from(picked).sort((a, b) => a - b));
        warnings.push(`PDF has ${totalPages} pages; extracted ${pagesToRead.length} sampled pages.`);
      }

      for (let idx = 0; idx < pagesToRead.length; idx += 1) {
        if (idx > 0 && idx % 10 === 0) await yieldToMainThread();
        const pageNum = pagesToRead[idx];
        try {
          const page = await pdfDoc.getPage(pageNum);
          const textContent = await page.getTextContent?.();
          const pageText = textContent ? reconstructPdfPageText(textContent.items) : "";
          totalExtractedChars += pageText.length;
          const firstLine = pageText.split("\n")[0]?.slice(0, 85);
          sections.push({
            label: `Page ${pageNum}`,
            title: firstLine || undefined,
            index: pageNum,
            content: pageText || "[Scanned or image-only page]",
          });
        } catch {
          sections.push({
            label: `Page ${pageNum}`,
            index: pageNum,
            content: "[Could not extract text from this page]",
          });
        }
      }

      // If scanned / image-only PDF (< 35 chars/page average), render up to 4 representative pages for Vision fallback
      const avgChars = pagesToRead.length > 0 ? totalExtractedChars / pagesToRead.length : 0;
      if (avgChars < 35 && totalPages > 0) {
        const samplePages =
          totalPages <= MAX_SUPPLEMENTARY_IMAGES
            ? Array.from({ length: totalPages }, (_, i) => i + 1)
            : Array.from(
                new Set([
                  1,
                  Math.max(2, Math.round(totalPages * 0.33)),
                  Math.max(2, Math.round(totalPages * 0.66)),
                  totalPages,
                ])
              ).slice(0, MAX_SUPPLEMENTARY_IMAGES);

        for (const pNum of samplePages) {
          const dataUrl = await renderPdfPageToJpegDataUrl(pdfDoc, pNum, 1024);
          if (dataUrl) {
            supplementaryImages.push({
              name: `${fileName} (Page ${pNum})`,
              dataUrl,
              mimeType: "image/jpeg",
              sourceHint: `Page ${pNum}`,
            });
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || "");
      if (/password/i.test(msg)) {
        warnings.push("PDF appears to be password-protected and cannot be decrypted automatically.");
      } else {
        warnings.push("PDF text parser could not decode all streams directly.");
      }
    } finally {
      try {
        await pdfDoc?.destroy?.();
      } catch {
        /* ignore */
      }
    }
  }

  const avgCharsPerPage = sections.length > 0 ? totalExtractedChars / sections.length : 0;
  const isScannedOrImageHeavy = !pdfJsLoaded || (sections.length > 0 && avgCharsPerPage < 35);

  // Attach native PDF binary payload ONLY when scanned/unparsed AND within 12MB so Gemini can visually read all pages natively!
  let nativeBinary: NativeBinaryAttachment | undefined;
  if (isScannedOrImageHeavy && bytes.length > 0 && bytes.length <= MAX_NATIVE_PDF_BYTES) {
    try {
      nativeBinary = {
        name: fileName,
        mimeType: "application/pdf",
        data: uint8ArrayToBase64(bytes),
        byteLength: bytes.length,
      };
    } catch {
      /* ignore base64 encoding errors */
    }
  }

  if (isScannedOrImageHeavy) {
    warnings.push(
      nativeBinary
        ? "PDF has minimal embedded text (likely scanned/image-based); attached native PDF/page visuals for multimodal reading."
        : "PDF has minimal embedded text (likely scanned/image-based)."
    );
  }

  const fullText = sections
    .map((s) => `## ${s.label}\n${s.content}`)
    .join("\n\n");

  const finalOutline =
    outline.length > 0
      ? outline
      : sections.map((s) => (s.title ? `${s.label}: ${s.title}` : s.label));

  return {
    fileName,
    format: "pdf",
    formatLabel: "PDF Document (.pdf)",
    previewContent:
      fullText ||
      "[PDF attached — scanned or visual PDF with no embedded text layer]",
    aiText: fullText,
    sections,
    outline: finalOutline,
    metadata: {
      ...meta,
      pageCount: totalPages,
      extractedPages: sections.length,
      wordCount: countWords(fullText),
      charCount: fullText.length,
      isScannedOrImageHeavy,
    },
    ...(supplementaryImages.length > 0 ? { supplementaryImages } : {}),
    ...(nativeBinary ? { nativeBinary } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

// ============================================================================
// 7. Legacy Office Binary (.ppt / .doc / .xls), RTF (.rtf), CSV/TSV, Canvas, ZIP
// ============================================================================

/**
 * Extracts readable slide text from legacy PowerPoint 97-2003 (.ppt) OLE2 binary files
 * by scanning for PPT Record Headers: TextCharsAtom (0x0FA0, UTF-16LE) and TextBytesAtom (0x0FA8, single-byte).
 */
function extractLegacyPptText(bytes: Uint8Array, fileName: string): ExtractedFileResult {
  const blocks: string[] = [];
  const seen = new Set<string>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Scan for PPT record header: [verAndInst: u16][recType: u16][recLen: u32]
  // TextCharsAtom: recType === 0x0FA0, verAndInst === 0x0000
  // TextBytesAtom: recType === 0x0FA8, verAndInst === 0x0000
  for (let i = 0; i + 8 <= bytes.length; i += 1) {
    const recType = view.getUint16(i + 2, true);
    if (recType !== 0x0fa0 && recType !== 0x0fa8) continue;
    const verAndInst = view.getUint16(i, true);
    if ((verAndInst & 0x000f) !== 0x0000) continue; // atoms have recVer === 0
    const recLen = view.getUint32(i + 4, true);
    if (recLen < 2 || recLen > 200_000 || i + 8 + recLen > bytes.length) continue;

    if (recType === 0x0fa0) {
      if (recLen % 2 !== 0) continue;
      try {
        const slice = bytes.subarray(i + 8, i + 8 + recLen);
        const decoded = new TextDecoder("utf-16le").decode(slice).replace(/\r/g, "\n").trim();
        const cleaned = sanitizeExtractedFileText(decoded);
        if (cleaned.length >= 2 && isReadableTextRun(cleaned) && !seen.has(cleaned)) {
          seen.add(cleaned);
          blocks.push(cleaned);
        }
        i += 7 + recLen;
      } catch {
        /* continue scanning */
      }
    } else if (recType === 0x0fa8) {
      const slice = bytes.subarray(i + 8, i + 8 + recLen);
      const { text } = decodeTextBytesSmart(slice);
      const cleaned = sanitizeExtractedFileText(text.replace(/\r/g, "\n").trim());
      if (cleaned.length >= 2 && isReadableTextRun(cleaned) && !seen.has(cleaned)) {
        seen.add(cleaned);
        blocks.push(cleaned);
      }
      i += 7 + recLen;
    }
  }

  const combined = normalizeParagraphWhitespace(blocks.join("\n\n"));
  const sections = splitLongTextIntoSections(combined, "Section", 3000);
  const warnings = [
    combined
      ? "Extracted text from legacy PowerPoint 97-2003 (.ppt) binary format. Slide boundaries or charts may be approximate; converting to .pptx gives full fidelity."
      : "Legacy PowerPoint 97-2003 (.ppt) file appears encrypted or contains no extractable text. Please re-save as .pptx or .pdf.",
  ];

  return {
    fileName,
    format: "ppt",
    formatLabel: "Legacy PowerPoint (.ppt)",
    previewContent: combined || warnings[0],
    aiText: combined,
    sections,
    outline: sections.map((s) => s.label),
    metadata: {
      wordCount: countWords(combined),
      charCount: combined.length,
      legacyBinaryFormat: true,
    },
    warnings,
  };
}

function isReadableTextRun(text: string): boolean {
  if (!text || text.length < 2) return false;
  let printable = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (
      c === 0x09 ||
      c === 0x0a ||
      (c >= 0x20 && c <= 0x7e) ||
      (c >= 0x0e00 && c <= 0x0e7f) || // Thai
      (c >= 0x00c0 && c <= 0x024f) || // Latin extended
      (c >= 0x4e00 && c <= 0x9fff) || // CJK
      (c >= 0x3040 && c <= 0x30ff) || // Japanese
      (c >= 0xac00 && c <= 0xd7af) // Korean
    ) {
      printable += 1;
    }
  }
  return printable / text.length >= 0.85;
}

/**
 * Best-effort clean text extractor for legacy OLE2 .doc / .xls binary files (filters out binary metadata noise).
 */
function extractLegacyOleText(bytes: Uint8Array, fileName: string, format: "doc" | "xls"): ExtractedFileResult {
  const runs: string[] = [];
  const seen = new Set<string>();

  // Extract UTF-16LE readable runs (Word 97-2003 & Excel BIFF8 store Unicode text as UTF-16LE)
  let current = "";
  const flush = () => {
    const clean = sanitizeExtractedFileText(current.replace(/\r/g, "\n")).trim();
    if (
      clean.length >= 8 &&
      /[A-Za-z\u0E00-\u0E7F]{3,}/.test(clean) &&
      !/^(?:Root Entry|WordDocument|1Table|0Table|SummaryInformation|DocumentSummaryInformation|CompObj|MsoDataStore|Workbook|Microsoft)/i.test(clean) &&
      !seen.has(clean)
    ) {
      seen.add(clean);
      runs.push(clean);
    }
    current = "";
  };

  const maxScan = Math.min(bytes.length - 1, 2_500_000);
  for (let i = 0; i < maxScan; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (
      code === 0x000a ||
      code === 0x000d ||
      code === 0x0009 ||
      (code >= 0x0020 && code <= 0x007e) ||
      (code >= 0x0e01 && code <= 0x0e5b) ||
      (code >= 0x4e00 && code <= 0x9fff)
    ) {
      current += String.fromCharCode(code);
      if (current.length > 10_000) flush();
    } else {
      if (current.length >= 8) flush();
      else current = "";
    }
  }
  flush();

  const combined = normalizeParagraphWhitespace(runs.join("\n\n"));
  const label = format === "doc" ? "Legacy Word Document (.doc)" : "Legacy Excel Workbook (.xls)";
  const warning = combined
    ? `Extracted text from legacy ${label}. Formatting/tables may be partial; saving as .${format}x yields complete accuracy.`
    : `Could not extract readable text from legacy ${label} (may be encrypted or binary-only). Please convert to .${format}x or .pdf.`;

  const sections = splitLongTextIntoSections(combined, "Section", 3000);
  return {
    fileName,
    format,
    formatLabel: label,
    previewContent: combined || warning,
    aiText: combined,
    sections,
    outline: sections.map((s) => s.label),
    metadata: {
      wordCount: countWords(combined),
      charCount: combined.length,
      legacyBinaryFormat: true,
    },
    warnings: [warning],
  };
}

/**
 * Clean RTF (.rtf) extractor supporting Unicode (\uN) and codepage hex escapes (\'xx including Thai ansicpg874).
 */
export function extractRtfText(rawRtf: string): string {
  const cpgMatch = rawRtf.match(/\\ansicpg(\d+)/i);
  const codepage = cpgMatch ? Number.parseInt(cpgMatch[1], 10) : 1252;
  const encoding = codepage === 874 ? "windows-874" : "windows-1252";
  let hexDecoder: TextDecoder | null = null;
  try {
    hexDecoder = new TextDecoder(encoding);
  } catch {
    hexDecoder = new TextDecoder("utf-8");
  }

  const SKIP_GROUPS = new Set([
    "fonttbl", "colortbl", "stylesheet", "info", "pict", "object",
    "header", "footer", "headerl", "headerr", "footerl", "footerr",
    "listtable", "listoverridetable", "revtbl", "generator", "themedata", "colorschememapping",
  ]);

  let out = "";
  let i = 0;
  let skipDepth = 0;
  let ucSkipCount = 1;
  const depthStack: Array<{ skip: boolean; uc: number }> = [];

  while (i < rawRtf.length) {
    const ch = rawRtf[i];
    if (ch === "{") {
      const parentSkip = depthStack.length > 0 ? depthStack[depthStack.length - 1].skip : false;
      const parentUc = depthStack.length > 0 ? depthStack[depthStack.length - 1].uc : ucSkipCount;
      // Peek ahead for ignorable destination \* or skipped group keyword
      const ahead = rawRtf.slice(i + 1, i + 40);
      const isIgnorable = ahead.startsWith("\\*");
      const kwMatch = ahead.match(/^\\([a-zA-Z]+)/);
      const isSkippedKw = Boolean(kwMatch && SKIP_GROUPS.has(kwMatch[1].toLowerCase()));
      const nextSkip = parentSkip || isIgnorable || isSkippedKw;
      if (nextSkip) skipDepth += 1;
      depthStack.push({ skip: nextSkip, uc: parentUc });
      i += 1;
      continue;
    }
    if (ch === "}") {
      const popped = depthStack.pop();
      if (popped?.skip) skipDepth = Math.max(0, skipDepth - 1);
      ucSkipCount = depthStack.length > 0 ? depthStack[depthStack.length - 1].uc : 1;
      i += 1;
      continue;
    }
    if (skipDepth > 0) {
      i += 1;
      continue;
    }

    if (ch === "\\") {
      const next = rawRtf[i + 1];
      if (!next) break;
      if (next === "\\" || next === "{" || next === "}") {
        out += next;
        i += 2;
        continue;
      }
      if (next === "~") {
        out += " ";
        i += 2;
        continue;
      }
      if (next === "\n" || next === "\r") {
        out += "\n";
        i += 2;
        continue;
      }
      if (next === "'") {
        // Collect consecutive \'xx hex bytes so multibyte encodings decode properly
        const hexBytes: number[] = [];
        while (rawRtf[i] === "\\" && rawRtf[i + 1] === "'" && i + 3 < rawRtf.length) {
          const byteVal = Number.parseInt(rawRtf.slice(i + 2, i + 4), 16);
          if (!Number.isFinite(byteVal)) break;
          hexBytes.push(byteVal);
          i += 4;
        }
        if (hexBytes.length > 0) {
          out += hexDecoder.decode(new Uint8Array(hexBytes));
        } else {
          i += 2;
        }
        continue;
      }

      // Control word
      const ctrlMatch = rawRtf.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)? ?/);
      if (ctrlMatch) {
        const word = ctrlMatch[1].toLowerCase();
        const param = ctrlMatch[2] !== undefined ? Number.parseInt(ctrlMatch[2], 10) : undefined;
        i += 1 + ctrlMatch[0].length;
        if (word === "par" || word === "line") {
          out += "\n";
        } else if (word === "tab") {
          out += "\t";
        } else if (word === "uc" && param !== undefined && Number.isFinite(param)) {
          ucSkipCount = Math.max(0, param);
          if (depthStack.length > 0) depthStack[depthStack.length - 1].uc = ucSkipCount;
        } else if (word === "u" && param !== undefined && Number.isFinite(param)) {
          const cp = param < 0 ? param + 65536 : param;
          out += String.fromCharCode(cp);
          // Skip fallback characters after \uN
          for (let s = 0; s < ucSkipCount && i < rawRtf.length; s += 1) {
            if (rawRtf[i] === "\\" && rawRtf[i + 1] === "'" && i + 3 < rawRtf.length) {
              i += 4;
            } else if (rawRtf[i] !== "{" && rawRtf[i] !== "}") {
              i += 1;
            }
          }
        }
        continue;
      }
      i += 2;
      continue;
    }

    if (ch !== "\r" && ch !== "\n") {
      out += ch;
    }
    i += 1;
  }

  return sanitizeExtractedFileText(normalizeParagraphWhitespace(out));
}

/**
 * RFC-4180 compliant CSV/TSV parser supporting quoted newlines and escaped double-quotes.
 */
export function parseDelimitedText(text: string, delimiter: "," | "\t" = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
      if (rows.length >= MAX_XLSX_ROWS_PER_SHEET) break;
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function buildCsvOrTsvResult(rawText: string, fileName: string, format: "csv" | "tsv", encoding: string): ExtractedFileResult {
  const delimiter = format === "tsv" ? "\t" : ",";
  const rows = parseDelimitedText(rawText, delimiter);
  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);

  let aiMarkdown = "";
  if (rows.length === 0) {
    aiMarkdown = rawText;
  } else if (rows.length <= MAX_XLSX_PREVIEW_HEAD_ROWS + MAX_XLSX_PREVIEW_TAIL_ROWS + 5) {
    aiMarkdown = formatMarkdownTable(rows);
  } else {
    const header = rows[0];
    const headTable = formatMarkdownTable(rows.slice(0, MAX_XLSX_PREVIEW_HEAD_ROWS + 1));
    const tailRows = rows.slice(-MAX_XLSX_PREVIEW_TAIL_ROWS);
    const tailTable = formatMarkdownTable([header, ...tailRows]);
    const omitted = rows.length - (MAX_XLSX_PREVIEW_HEAD_ROWS + 1 + MAX_XLSX_PREVIEW_TAIL_ROWS);
    const stats = summarizeNumericColumns(header, rows.slice(1));
    aiMarkdown = [
      headTable,
      `\n[... ${omitted} middle rows omitted (total ${rows.length} rows) ...]\n`,
      `**Last ${tailRows.length} rows:**\n${tailTable}`,
      ...(stats ? [`\n${stats}`] : []),
    ].join("\n");
  }

  const cleanAi = sanitizeExtractedFileText(aiMarkdown);
  return {
    fileName,
    format,
    formatLabel: format === "tsv" ? "TSV Table (.tsv)" : "CSV Table (.csv)",
    previewContent: rawText,
    aiText: cleanAi,
    sections: [{ label: "Table", index: 1, content: cleanAi }],
    outline: [`Table (${rows.length} rows x ${colCount} cols)`],
    metadata: {
      rowCount: rows.length,
      columnCount: colCount,
      encoding,
      wordCount: countWords(cleanAi),
      charCount: cleanAi.length,
    },
  };
}

function buildCanvasResult(rawText: string, fileName: string): ExtractedFileResult {
  const { doc } = parseCanvasDocument(rawText);
  const nodeLabels = new Map<string, string>();
  const groups: string[] = [];
  const items: string[] = [];

  for (const node of doc.nodes.slice(0, 120)) {
    if (node.type === "group") {
      const label = (node.label || "Group").trim();
      nodeLabels.set(node.id, label);
      groups.push(label);
    } else if (node.type === "text") {
      const text = (node.text || "").trim();
      if (text) {
        nodeLabels.set(node.id, text.slice(0, 60));
        items.push(`- [${node.shape || "card"}] ${text}`);
      }
    } else if (node.type === "file") {
      const f = (node.file || "").trim();
      if (f) {
        nodeLabels.set(node.id, f);
        items.push(`- [file] ${f}`);
      }
    } else if (node.type === "link") {
      const label = (node.title || node.url || "").trim();
      if (label) {
        nodeLabels.set(node.id, label);
        items.push(`- [link] ${label}`);
      }
    }
  }

  const edges: string[] = [];
  for (const edge of doc.edges.slice(0, 100)) {
    const from = nodeLabels.get(edge.fromNode) || edge.fromNode;
    const to = nodeLabels.get(edge.toNode) || edge.toNode;
    const edgeLabel = edge.label ? ` (${edge.label.trim()})` : "";
    edges.push(`- ${from} -> ${to}${edgeLabel}`);
  }

  const summary = sanitizeExtractedFileText(
    [
      `Canvas Board: ${doc.nodes.length} nodes, ${doc.edges.length} connections`,
      ...(groups.length > 0 ? [`Groups: ${groups.join(", ")}`] : []),
      ...(items.length > 0 ? ["\nNodes:", ...items] : ["\nNodes: (empty board)"]),
      ...(edges.length > 0 ? ["\nConnections:", ...edges] : []),
    ].join("\n")
  );

  return {
    fileName,
    format: "canvas",
    formatLabel: "Luno Infinite Canvas (.canvas)",
    previewContent: rawText,
    aiText: summary,
    sections: [{ label: "Canvas Board", index: 1, content: summary }],
    outline: groups.length > 0 ? groups : [`Canvas (${doc.nodes.length} nodes, ${doc.edges.length} edges)`],
    metadata: {
      nodeCount: doc.nodes.length,
      edgeCount: doc.edges.length,
      wordCount: countWords(summary),
      charCount: summary.length,
    },
  };
}

async function extractGenericZip(
  zip: JSZip,
  caseMap: Map<string, string>,
  fileName: string,
  budget: ZipReadBudget
): Promise<ExtractedFileResult> {
  const entries = Object.values(zip.files).filter((f) => !f.dir);
  const manifestLines = entries
    .slice(0, MAX_ZIP_PREVIEW_FILES)
    .map((e) => `- ${e.name}`);
  if (entries.length > MAX_ZIP_PREVIEW_FILES) {
    manifestLines.push(`- ... and ${entries.length - MAX_ZIP_PREVIEW_FILES} more file(s)`);
  }

  const sections: ExtractedDocumentSection[] = [
    {
      label: "Archive Contents",
      title: `${entries.length} files`,
      index: 1,
      content: sanitizeExtractedFileText(manifestLines.join("\n")),
    },
  ];

  // Safely preview up to 6 small readable text/code files inside the ZIP
  let extractedCount = 0;
  for (const entry of entries) {
    if (extractedCount >= MAX_ZIP_EXTRACTED_TEXT_ENTRIES) break;
    const ext = getFileExtension(entry.name);
    if (!["md", "txt", "json", "csv", "ts", "tsx", "js", "py", "html", "xml", "yml", "yaml"].includes(ext)) {
      continue;
    }
    const text = await readZipTextCapped(zip, caseMap, entry.name, budget, MAX_ZIP_EXTRACTED_CHARS_PER_ENTRY);
    if (!text || text.includes("\u0000")) continue;
    extractedCount += 1;
    sections.push({
      label: `Entry ${extractedCount}`,
      title: entry.name,
      index: extractedCount + 1,
      content: sanitizeExtractedFileText(text),
    });
  }

  const fullText = sections
    .map((s) => `## ${s.title ? `${s.label}: ${s.title}` : s.label}\n${s.content}`)
    .join("\n\n");

  return {
    fileName,
    format: "zip",
    formatLabel: "ZIP Archive (.zip)",
    previewContent: fullText,
    aiText: fullText,
    sections,
    outline: sections.map((s) => (s.title ? `${s.label}: ${s.title}` : s.label)),
    metadata: {
      entryCount: entries.length,
      previewedTextEntries: extractedCount,
      wordCount: countWords(fullText),
      charCount: fullText.length,
    },
  };
}

// ============================================================================
// 8. Text / Markdown / Code Section Splitter
// ============================================================================

function splitMarkdownIntoSections(text: string): { sections: ExtractedDocumentSection[]; outline: string[] } {
  const lines = text.split("\n");
  const sections: ExtractedDocumentSection[] = [];
  const outline: string[] = [];
  let currentTitle = "Introduction";
  let currentLines: string[] = [];
  let secIdx = 1;

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (!body) return;
    sections.push({
      label: `Section ${secIdx}`,
      title: currentTitle,
      index: secIdx,
      content: body,
    });
    outline.push(`Section ${secIdx}: ${currentTitle}`);
    secIdx += 1;
    currentLines = [];
  };

  for (const line of lines) {
    const hMatch = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/);
    if (hMatch && hMatch[2]) {
      if (currentLines.length > 0) flush();
      currentTitle = hMatch[2].trim().slice(0, 90);
      currentLines.push(line);
    } else {
      currentLines.push(line);
    }
  }
  flush();

  if (sections.length <= 1 && text.length > 4000) {
    const split = splitLongTextIntoSections(text, "Part", 3000);
    return { sections: split, outline: split.map((s) => s.label) };
  }
  return { sections, outline };
}

function splitLongTextIntoSections(
  text: string,
  prefix = "Part",
  targetChunkChars = 3000
): ExtractedDocumentSection[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= targetChunkChars * 1.25) {
    return [{ label: `${prefix} 1`, index: 1, content: clean }];
  }

  const sections: ExtractedDocumentSection[] = [];
  let start = 0;
  let idx = 1;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + targetChunkChars);
    if (end < clean.length) {
      const paraBreak = clean.lastIndexOf("\n\n", end);
      const lineBreak = clean.lastIndexOf("\n", end);
      if (paraBreak > start + targetChunkChars * 0.5) {
        end = paraBreak;
      } else if (lineBreak > start + targetChunkChars * 0.5) {
        end = lineBreak;
      }
    }
    const slice = clean.slice(start, end).trim();
    if (slice) {
      const firstLine = slice.split("\n")[0].replace(/^#+\s*/, "").slice(0, 75);
      sections.push({
        label: `${prefix} ${idx}`,
        title: firstLine || undefined,
        index: idx,
        content: slice,
      });
      idx += 1;
    }
    start = end;
    while (start < clean.length && (clean[start] === "\n" || clean[start] === " ")) {
      start += 1;
    }
  }
  return sections;
}

/**
 * Extracts structured sections & metadata from an already-decoded text string
 * (such as workspace Markdown, Canvas, Code, CSV, HTML, JSON, or Plain Text notes).
 */
export function extractTextContentForAi(rawText: string, fileName: string, encoding = "utf-8"): ExtractedFileResult {
  const ext = getFileExtension(fileName);
  const safeText = typeof rawText === "string" ? rawText : "";

  if (ext === "canvas") {
    return buildCanvasResult(safeText, fileName);
  }
  if (ext === "csv" || ext === "tsv") {
    return buildCsvOrTsvResult(safeText, fileName, ext, encoding);
  }
  if (ext === "rtf" || safeText.trimStart().startsWith("{\\rtf")) {
    const plain = extractRtfText(safeText);
    const sections = splitLongTextIntoSections(plain, "Part", 3000);
    return {
      fileName,
      format: "rtf",
      formatLabel: "Rich Text Document (.rtf)",
      previewContent: plain,
      aiText: plain,
      sections,
      outline: sections.map((s) => (s.title ? `${s.label}: ${s.title}` : s.label)),
      metadata: { wordCount: countWords(plain), charCount: plain.length },
    };
  }

  const sanitizedForAi = sanitizeExtractedFileText(safeText);

  if (ext === "md" || ext === "markdown") {
    const { sections, outline } = splitMarkdownIntoSections(sanitizedForAi);
    return {
      fileName,
      format: "markdown",
      formatLabel: "Markdown Document (.md)",
      previewContent: safeText,
      aiText: sanitizedForAi,
      sections,
      outline,
      metadata: { encoding, wordCount: countWords(sanitizedForAi), charCount: sanitizedForAi.length },
    };
  }

  if (ext === "json") {
    let aiJson = sanitizedForAi;
    // Pretty-print compact single-line JSON for cleaner AI reading if moderate size
    if (sanitizedForAi.length <= 120_000 && !sanitizedForAi.includes("\n")) {
      try {
        aiJson = JSON.stringify(JSON.parse(sanitizedForAi), null, 2);
      } catch {
        /* keep original */
      }
    }
    const sections = splitLongTextIntoSections(aiJson, "Part", 3000);
    return {
      fileName,
      format: "json",
      formatLabel: "JSON File (.json)",
      previewContent: safeText,
      aiText: aiJson,
      sections,
      outline: sections.map((s) => s.label),
      metadata: { encoding, wordCount: countWords(aiJson), charCount: aiJson.length },
    };
  }

  if (ext === "html" || ext === "htm") {
    const sections = splitLongTextIntoSections(sanitizedForAi, "Part", 3500);
    return {
      fileName,
      format: "html",
      formatLabel: "HTML File (.html)",
      previewContent: safeText,
      aiText: sanitizedForAi,
      sections,
      outline: sections.map((s) => s.label),
      metadata: { encoding, wordCount: countWords(sanitizedForAi), charCount: sanitizedForAi.length },
    };
  }

  if (ext === "xml" || ext === "svg") {
    const sections = splitLongTextIntoSections(sanitizedForAi, "Part", 3500);
    return {
      fileName,
      format: "xml",
      formatLabel: `${ext.toUpperCase()} File (.${ext})`,
      previewContent: safeText,
      aiText: sanitizedForAi,
      sections,
      outline: sections.map((s) => s.label),
      metadata: { encoding, wordCount: countWords(sanitizedForAi), charCount: sanitizedForAi.length },
    };
  }

  if (CODE_EXTENSIONS.has(ext)) {
    const sections = splitLongTextIntoSections(sanitizedForAi, "Part", 3500);
    return {
      fileName,
      format: "code",
      formatLabel: `Source Code (.${ext})`,
      previewContent: safeText,
      aiText: sanitizedForAi,
      sections,
      outline: sections.map((s) => s.label),
      metadata: { encoding, language: ext, wordCount: countWords(sanitizedForAi), charCount: sanitizedForAi.length },
    };
  }

  const sections = splitLongTextIntoSections(sanitizedForAi, "Part", 3000);
  return {
    fileName,
    format: "text",
    formatLabel: ext ? `Text File (.${ext})` : "Text File",
    previewContent: safeText,
    aiText: sanitizedForAi,
    sections,
    outline: sections.map((s) => (s.title ? `${s.label}: ${s.title}` : s.label)),
    metadata: { encoding, wordCount: countWords(sanitizedForAi), charCount: sanitizedForAi.length },
  };
}

// ============================================================================
// 9. Universal Binary Buffer & File Entrypoints
// ============================================================================

function toUint8Array(data: ArrayBuffer | Uint8Array): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

/**
 * Universal extractor operating on raw file bytes (`ArrayBuffer | Uint8Array`) + `fileName`.
 * Used for both uploaded `<input type="file">` files and Electron/WebFS workspace binary files.
 */
export async function extractFileBufferForAi(
  data: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ExtractedFileResult> {
  const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const bytes = toUint8Array(data);
  const ext = getFileExtension(fileName);

  const finalize = (res: ExtractedFileResult): ExtractedFileResult => {
    const endedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      ...res,
      extractionMs: Math.max(0, Math.round(endedAt - startedAt)),
    };
  };

  if (bytes.length === 0) {
    return finalize(extractTextContentForAi("", fileName));
  }

  // 1. PDF (requires actual %PDF- magic header; otherwise falls back cleanly to text)
  if (isPdfMagic(bytes)) {
    return finalize(await extractPdfFromBytes(bytes, fileName));
  }

  // 2. ZIP-based container formats: PPTX, DOCX, XLSX, ODP, ODT, ODS, EPUB, generic ZIP
  if (isZipMagic(bytes)) {
    try {
      const zip = await JSZip.loadAsync(bytes);
      const caseMap = buildZipCaseMap(zip);
      const budget: ZipReadBudget = { remainingChars: MAX_TOTAL_UNCOMPRESSED_CHARS };

      const hasPpt = Boolean(
        getZipEntry(zip, caseMap, "ppt/presentation.xml") ||
          Object.keys(zip.files).some((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(normalizeZipPath(k)))
      );
      const hasWord = Boolean(getZipEntry(zip, caseMap, "word/document.xml"));
      const hasExcel = Boolean(
        getZipEntry(zip, caseMap, "xl/workbook.xml") ||
          Object.keys(zip.files).some((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(normalizeZipPath(k)))
      );
      const hasOdfContent = Boolean(getZipEntry(zip, caseMap, "content.xml"));
      const hasEpubContainer = Boolean(getZipEntry(zip, caseMap, "META-INF/container.xml"));

      if (hasPpt || ext === "pptx" || ext === "ppsx" || ext === "potx") {
        if (hasPpt) return finalize(await extractPptxFromZip(zip, caseMap, fileName, budget));
      }
      if (hasWord || ext === "docx" || ext === "dotx" || ext === "docm") {
        if (hasWord) return finalize(await extractDocxFromZip(zip, caseMap, fileName, budget));
      }
      if (hasExcel || ext === "xlsx" || ext === "xlsm" || ext === "xltx") {
        if (hasExcel) return finalize(await extractXlsxFromZip(zip, caseMap, fileName, budget));
      }
      if (hasOdfContent && (ext === "odp" || ext === "odt" || ext === "ods")) {
        return finalize(await extractOpenDocumentFromZip(zip, caseMap, fileName, ext, budget));
      }
      if (hasOdfContent) {
        const mimeEntry = await readZipTextCapped(zip, caseMap, "mimetype", budget, 200);
        const mimeLower = (mimeEntry || "").toLowerCase();
        if (mimeLower.includes("presentation")) {
          return finalize(await extractOpenDocumentFromZip(zip, caseMap, fileName, "odp", budget));
        }
        if (mimeLower.includes("spreadsheet")) {
          return finalize(await extractOpenDocumentFromZip(zip, caseMap, fileName, "ods", budget));
        }
        return finalize(await extractOpenDocumentFromZip(zip, caseMap, fileName, "odt", budget));
      }
      if (hasEpubContainer || ext === "epub") {
        return finalize(await extractEpubFromZip(zip, caseMap, fileName, budget));
      }
      return finalize(await extractGenericZip(zip, caseMap, fileName, budget));
    } catch {
      const warning =
        "This ZIP/Office file appears corrupted or password-protected and could not be extracted.";
      return finalize({
        fileName,
        format: ext === "pptx" ? "pptx" : ext === "docx" ? "docx" : ext === "xlsx" ? "xlsx" : "binary",
        formatLabel: ext ? `Protected or Corrupted File (.${ext})` : "Archive File",
        previewContent: `[${warning}]`,
        aiText: "",
        sections: [],
        outline: [],
        metadata: { byteLength: bytes.length, unreadable: true },
        warnings: [warning],
      });
    }
  }

  // 3. Legacy OLE2 Office binaries (.ppt, .doc, .xls) or encrypted OOXML (which uses OLE2 wrapper!)
  if (isOle2Magic(bytes)) {
    if (ext === "pptx" || ext === "docx" || ext === "xlsx") {
      const warning =
        "This Office file appears to be password-protected / encrypted, so its contents cannot be extracted directly.";
      return finalize({
        fileName,
        format: ext,
        formatLabel: `Encrypted Office Document (.${ext})`,
        previewContent: `[${warning}]`,
        aiText: "",
        sections: [],
        outline: [],
        metadata: { byteLength: bytes.length, encrypted: true },
        warnings: [warning],
      });
    }
    if (ext === "ppt" || ext === "pps") {
      return finalize(extractLegacyPptText(bytes, fileName));
    }
    if (ext === "xls") {
      return finalize(extractLegacyOleText(bytes, fileName, "xls"));
    }
    return finalize(extractLegacyOleText(bytes, fileName, "doc"));
  }

  // 4. Binary-garbage firewall: never dump raw binary files into AI prompts
  if (KNOWN_BINARY_NON_DOC_EXTENSIONS.has(ext) || isLikelyBinaryBytes(bytes)) {
    const sizeKb = Math.max(1, Math.round(bytes.length / 1024));
    const warning = `Binary file "${fileName}" (${sizeKb} KB) does not contain directly readable text.`;
    return finalize({
      fileName,
      format: "binary",
      formatLabel: ext ? `Binary File (.${ext})` : "Binary File",
      previewContent: `[${warning}]`,
      aiText: "",
      sections: [],
      outline: [],
      metadata: { byteLength: bytes.length, binaryUnsupported: true },
      warnings: [warning],
    });
  }

  // 5. Smart text / code / markdown / CSV / JSON / RTF decoding
  const { text, encoding } = decodeTextBytesSmart(bytes);
  return finalize(extractTextContentForAi(text, fileName, encoding));
}

async function readBrowserFileToBytes(file: File): Promise<Uint8Array | null> {
  if (typeof file.arrayBuffer === "function") {
    try {
      const ab = await file.arrayBuffer();
      return new Uint8Array(ab);
    } catch {
      /* fall through to FileReader */
    }
  }
  if (typeof FileReader !== "undefined") {
    const viaBuffer = await new Promise<Uint8Array | null>((resolve) => {
      try {
        const reader = new FileReader();
        if (typeof reader.readAsArrayBuffer !== "function") {
          resolve(null);
          return;
        }
        reader.onload = (ev) => {
          const res = ev.target?.result;
          if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
          else resolve(null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsArrayBuffer(file);
      } catch {
        resolve(null);
      }
    });
    if (viaBuffer) return viaBuffer;
  }
  return null;
}

async function readBrowserFileAsTextFallback(file: File): Promise<string> {
  if (typeof file.text === "function") {
    try {
      return await file.text();
    } catch {
      /* fall through */
    }
  }
  if (typeof FileReader !== "undefined") {
    return new Promise<string>((resolve) => {
      try {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(typeof ev.target?.result === "string" ? ev.target.result : "");
        reader.onerror = () => resolve("");
        reader.readAsText(file);
      } catch {
        resolve("");
      }
    });
  }
  return "";
}

/**
 * Extracts structured text, outline, metadata, and optional visual fallback from a browser `File`.
 * Works seamlessly across real browsers, Electron renderer, and Vitest/jsdom mocks.
 */
export async function extractFileForAi(file: File): Promise<ExtractedFileResult> {
  const bytes = await readBrowserFileToBytes(file);
  if (bytes) {
    return extractFileBufferForAi(bytes, file.name);
  }
  const fallbackText = await readBrowserFileAsTextFallback(file);
  return extractTextContentForAi(fallbackText, file.name);
}

// ============================================================================
// 10. Intelligent Prompt-Aware & Provider-Aware Context Packing
// ============================================================================

const GLOBAL_OVERVIEW_PROMPT_RE =
  /\b(summar(?:ize|y|ise)|overview|tl;?dr|main\s+(?:points?|ideas?|topics?)|key\s+takeaways?|outline|all\s+(?:slides?|pages?|sections?)|whole\s+(?:file|doc|document|deck|presentation)|everything|analy(?:ze|se)|review|explain\s+(?:this|the)\s+(?:file|deck|presentation|pdf|doc|document))\b|สรุป|ภาพรวม|ประเด็นสำคัญ|ใจความสำคัญ|ทั้งหมด|ทั้งไฟล์|วิเคราะห์|อธิบาย(?:ไฟล์|เอกสาร|สไลด์)|ช่วยอ่าน|อ่านไฟล์/i;

/**
 * Extracts explicit 1-based slide / page / sheet / chapter numbers mentioned in a Thai or English prompt
 * (e.g. "สไลด์ 5", "สไลด์ที่ 10-12", "slide 3, 7", "หน้า 14", "page 2-4").
 */
export function extractReferencedSectionNumbers(prompt: string): Set<number> {
  const targets = new Set<number>();
  if (!prompt) return targets;

  const patterns = [
    /(?:สไลด์(?:ที่)?|slides?|หน้า(?:ที่)?|pages?|p\.|ชีท(?:ที่)?|sheets?|บท(?:ที่)?|chapters?|ส่วน(?:ที่)?|sections?)\s*#?\s*(\d{1,3})(?:\s*(?:-|–|ถึง|to)\s*(\d{1,3}))?/gi,
  ];

  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(prompt)) !== null) {
      const start = Number.parseInt(match[1], 10);
      const end = match[2] ? Number.parseInt(match[2], 10) : start;
      if (!Number.isFinite(start) || start <= 0) continue;
      const hi = Math.min(Math.max(start, Number.isFinite(end) ? end : start), start + 15);
      for (let n = start; n <= hi; n += 1) {
        targets.add(n);
      }
    }
  }
  return targets;
}

function buildFileHeaderLines(doc: ExtractedFileResult, fileIndex: number, totalFiles: number): string[] {
  const metaPairs: string[] = [doc.formatLabel];
  if (typeof doc.metadata.slideCount === "number") {
    metaPairs.push(`${doc.metadata.slideCount} slides`);
  }
  if (typeof doc.metadata.pageCount === "number" && doc.metadata.pageCount > 0) {
    metaPairs.push(`${doc.metadata.pageCount} pages`);
  }
  if (typeof doc.metadata.sheetCount === "number") {
    metaPairs.push(`${doc.metadata.sheetCount} sheets`);
  }
  if (typeof doc.metadata.rowCount === "number") {
    metaPairs.push(`${doc.metadata.rowCount} rows`);
  }
  if (typeof doc.metadata.wordCount === "number" && doc.metadata.wordCount > 0) {
    metaPairs.push(`~${doc.metadata.wordCount.toLocaleString("en-US")} words`);
  }
  if (typeof doc.metadata.tableCount === "number" && doc.metadata.tableCount > 0) {
    metaPairs.push(`${doc.metadata.tableCount} table(s)`);
  }
  if (typeof doc.metadata.chartCount === "number" && doc.metadata.chartCount > 0) {
    metaPairs.push(`${doc.metadata.chartCount} chart(s)`);
  }
  if (typeof doc.metadata.notesCount === "number" && doc.metadata.notesCount > 0) {
    metaPairs.push(`${doc.metadata.notesCount} speaker note(s)`);
  }
  if (typeof doc.metadata.title === "string" && doc.metadata.title) {
    metaPairs.push(`Title: "${doc.metadata.title}"`);
  }
  if (typeof doc.metadata.author === "string" && doc.metadata.author) {
    metaPairs.push(`Author: ${doc.metadata.author}`);
  }

  const lines = [
    `=== Attached File ${fileIndex}/${totalFiles}: ${doc.fileName} ===`,
    `[Metadata: ${metaPairs.join(" | ")}]`,
  ];

  if (doc.warnings && doc.warnings.length > 0) {
    lines.push(`[Note: ${doc.warnings.join(" ")}]`);
  }

  return lines;
}

function formatSingleSectionForAi(sec: ExtractedDocumentSection, format: ExtractedFileFormat): string {
  if (format === "pptx" || format === "odp" || format === "pdf" || format === "xlsx" || format === "ods" || format === "epub") {
    const heading = sec.title && !sec.content.startsWith(`## ${sec.label}`)
      ? `## ${sec.label}: ${sec.title}`
      : `## ${sec.label}`;
    return `${heading}\n${sec.content}`;
  }
  return sec.content;
}

function formatSingleFileWithinBudget(
  doc: ExtractedFileResult,
  fileIndex: number,
  totalFiles: number,
  prompt: string,
  budgetChars: number
): string {
  const headerLines = buildFileHeaderLines(doc, fileIndex, totalFiles);
  const headerBlock = headerLines.join("\n");

  if (!doc.aiText && doc.sections.length === 0) {
    return `${headerBlock}\n[No extractable text available for this file.]`;
  }

  // Fast zero-loss path: full document fits comfortably inside budget!
  const fullBody = doc.aiText || doc.sections.map((s) => formatSingleSectionForAi(s, doc.format)).join("\n\n");
  const outlineLine =
    doc.outline.length >= 4 && doc.outline.length <= 60 && (doc.format === "pptx" || doc.format === "pdf" || doc.format === "xlsx" || doc.format === "docx")
      ? `[Outline: ${doc.outline.slice(0, 45).join(" | ")}${doc.outline.length > 45 ? ` | ... (+${doc.outline.length - 45} more)` : ""}]`
      : "";

  const fullAttempt = [headerBlock, ...(outlineLine ? [outlineLine] : []), "---", fullBody].join("\n");
  if (fullAttempt.length <= budgetChars) {
    return fullAttempt;
  }

  // Smart budget-packing path for very large documents or compact local Ollama context!
  const maxOutlineChars = Math.min(Math.floor(budgetChars * 0.24), 3000);
  let packedOutline = "";
  if (doc.outline.length > 0) {
    const outlinePieces: string[] = [];
    let used = 0;
    for (const item of doc.outline) {
      const nextLen = item.length + 3;
      if (used + nextLen > maxOutlineChars) {
        outlinePieces.push(`... (+${doc.outline.length - outlinePieces.length} more)`);
        break;
      }
      outlinePieces.push(item);
      used += nextLen;
    }
    packedOutline = `[Complete Outline (${doc.outline.length} items): ${outlinePieces.join(" | ")}]`;
  }

  const overhead = headerBlock.length + (packedOutline ? packedOutline.length + 1 : 0) + 520;
  const bodyBudget = Math.max(400, budgetChars - overhead);

  const sections =
    doc.sections.length > 0
      ? doc.sections
      : splitLongTextIntoSections(fullBody, "Part", Math.max(800, Math.floor(bodyBudget / 4)));

  if (sections.length <= 1) {
    const single = sections[0]?.content || fullBody;
    const headLen = Math.floor(bodyBudget * 0.72);
    const tailLen = Math.max(200, bodyBudget - headLen - 90);
    const condensed =
      single.length <= bodyBudget
        ? single
        : `${single.slice(0, headLen).trimEnd()}\n\n[... ${single.length - headLen - tailLen} characters omitted to fit model context ...]\n\n${single.slice(-tailLen).trimStart()}`;
    return [headerBlock, ...(packedOutline ? [packedOutline] : []), "---", condensed].join("\n");
  }

  // Score every section for relevance to the user's prompt + structural coverage
  const referencedNums = extractReferencedSectionNumbers(prompt);
  const queryTokens = Array.from(new Set(tokenizeHybridSearchText(prompt || "")));
  const isOverviewQuery = GLOBAL_OVERVIEW_PROMPT_RE.test(prompt || "") || queryTokens.length === 0;
  const lowerPrompt = (prompt || "").toLowerCase();

  const scored = sections.map((sec, idx) => {
    let score = 0;
    const secNum = sec.index ?? idx + 1;

    // 1. Explicit section number reference (highest priority!)
    if (referencedNums.has(secNum)) {
      score += 1000;
    }

    // 2. Direct title/sheet-name mention in prompt
    const lowerTitle = (sec.title || "").toLowerCase();
    if (lowerTitle.length >= 2 && lowerPrompt.includes(lowerTitle)) {
      score += 400;
    }

    // 3. Hybrid Thai+English lexical overlap
    if (queryTokens.length > 0) {
      const hay = `${sec.label} ${sec.title || ""} ${sec.content}`.toLowerCase();
      let matched = 0;
      for (const tok of queryTokens) {
        if (tok.length >= 2 && hay.includes(tok)) {
          matched += 1;
        }
      }
      score += matched * 28;
    }

    // 4. Structural anchors (always value intro + conclusion + information density)
    if (idx === 0) score += isOverviewQuery ? 120 : 25;
    if (idx === sections.length - 1) score += isOverviewQuery ? 110 : 20;
    if (idx === 1 && isOverviewQuery) score += 60;

    // Evenly distributed anchor boost for broad summary prompts so middle slides/pages are represented
    if (isOverviewQuery && sections.length > 4) {
      const stride = Math.max(2, Math.floor(sections.length / 8));
      if (idx % stride === 0) score += 45;
    }

    // Slight tie-breaker toward richer non-empty sections
    score += Math.min(18, Math.floor(sec.content.length / 180));

    return { idx, sec, score };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);

  const selectedIndices = new Set<number>();
  const renderedByIndex = new Map<number, string>();
  let usedChars = 0;
  const maxPerSection = Math.max(500, Math.floor(bodyBudget * 0.42));

  for (const item of scored) {
    const formatted = formatSingleSectionForAi(item.sec, doc.format);
    const bounded =
      formatted.length > maxPerSection && selectedIndices.size > 0
        ? `${formatted.slice(0, maxPerSection).trimEnd()}\n[... section condensed ...]`
        : formatted.length > bodyBudget
          ? `${formatted.slice(0, bodyBudget).trimEnd()}\n[... section condensed ...]`
          : formatted;

    if (usedChars + bounded.length + 12 > bodyBudget) {
      if (selectedIndices.size === 0) {
        selectedIndices.add(item.idx);
        renderedByIndex.set(item.idx, bounded.slice(0, bodyBudget));
        usedChars = bodyBudget;
      }
      continue;
    }

    selectedIndices.add(item.idx);
    renderedByIndex.set(item.idx, bounded);
    usedChars += bounded.length + 12;
  }

  // Re-assemble in original ascending document order with clear omission markers
  const sortedSelected = Array.from(selectedIndices).sort((a, b) => a - b);
  const assembledParts: string[] = [];
  let prevIdx = -1;
  for (const idx of sortedSelected) {
    if (idx > prevIdx + 1) {
      const omittedStart = sections[prevIdx + 1]?.label || `#${prevIdx + 2}`;
      const omittedEnd = sections[idx - 1]?.label || `#${idx}`;
      const rangeText = omittedStart === omittedEnd ? omittedStart : `${omittedStart}–${omittedEnd}`;
      assembledParts.push(`[... ${rangeText} omitted to fit context window; see Outline above ...]`);
    }
    const piece = renderedByIndex.get(idx);
    if (piece) assembledParts.push(piece);
    prevIdx = idx;
  }
  if (prevIdx < sections.length - 1) {
    const omittedStart = sections[prevIdx + 1]?.label || `#${prevIdx + 2}`;
    const omittedEnd = sections[sections.length - 1]?.label || `#${sections.length}`;
    const rangeText = omittedStart === omittedEnd ? omittedStart : `${omittedStart}–${omittedEnd}`;
    assembledParts.push(`[... ${rangeText} omitted to fit context window; see Outline above ...]`);
  }

  const assembled = [
    headerBlock,
    ...(packedOutline ? [packedOutline] : []),
    `[Context Coverage: Showing ${sortedSelected.length}/${sections.length} prioritized sections]`,
    "---",
    assembledParts.join("\n\n"),
  ].join("\n");

  return assembled.length > budgetChars
    ? `${assembled.slice(0, Math.max(200, budgetChars - 40)).trimEnd()}\n[... condensed to fit context ...]`
    : assembled;
}

/**
 * Builds a clean, structured, provider-budgeted, prompt-aware attachment context string
 * across one or more extracted documents for Gemini or Ollama.
 */
export function buildSmartAttachedFilesContext(
  docs: ExtractedFileResult[],
  userPrompt: string,
  options: SmartAttachmentContextOptions
): string | undefined {
  if (!Array.isArray(docs) || docs.length === 0) return undefined;

  const totalBudget =
    options.maxTotalChars ??
    (options.provider === "ollama"
      ? options.isFollowUpReference
        ? OLLAMA_FOLLOWUP_ATTACHMENTS_CHAR_BUDGET
        : OLLAMA_ATTACHMENTS_CHAR_BUDGET
      : options.isFollowUpReference
        ? GEMINI_FOLLOWUP_ATTACHMENTS_CHAR_BUDGET
        : GEMINI_ATTACHMENTS_CHAR_BUDGET);

  // Allocate budget fairly: small files take only what they need, leaving extra budget for larger documents
  const perFileBudgets = new Array<number>(docs.length).fill(Math.floor(totalBudget / docs.length));
  if (docs.length > 1) {
    let remaining = totalBudget;
    const rawSizes = docs.map((d) => (d.aiText || "").length + 400);
    const smallDone = new Array<boolean>(docs.length).fill(false);
    const fairShare = Math.floor(totalBudget / docs.length);
    let largeCount = 0;

    for (let i = 0; i < docs.length; i += 1) {
      if (rawSizes[i] <= fairShare) {
        perFileBudgets[i] = rawSizes[i];
        remaining -= rawSizes[i];
        smallDone[i] = true;
      } else {
        largeCount += 1;
      }
    }
    if (largeCount > 0) {
      const largeShare = Math.max(1200, Math.floor(remaining / largeCount));
      for (let i = 0; i < docs.length; i += 1) {
        if (!smallDone[i]) perFileBudgets[i] = largeShare;
      }
    }
  }

  const blocks = docs.map((doc, idx) =>
    formatSingleFileWithinBudget(doc, idx + 1, docs.length, userPrompt, perFileBudgets[idx])
  );

  const prefix = options.isFollowUpReference
    ? "[Previously attached file(s) from earlier in this conversation — provided for follow-up reference]\n\n"
    : "";

  return `${prefix}${blocks.join("\n\n")}`;
}

/**
 * Checks whether a follow-up message in a session with earlier attached files likely refers
 * back to those files (e.g., asking about a specific slide, page, summary, quiz, translation, etc.).
 */
const FOLLOWUP_ATTACHMENT_CUE_RE =
  /\b(file|document|doc|pdf|ppt|pptx|slide|slides|deck|presentation|sheet|excel|table|chart|page|pages|chapter|section|attached|attachment|above|earlier|previous|it|this|that|summarize|explain|elaborate|translate|quiz|questions?|extract|list|compare|details?|more\s+about|what\s+does|according\s+to)\b|ไฟล์|เอกสาร|สไลด์|หน้า(?:ที่)?|ชีท|ตาราง|กราฟ|แผนภูมิ|บท(?:ที่)?|หัวข้อ|เมื่อกี้|ก่อนหน้า|ข้างบน|ที่แนบ|ที่ส่ง|ที่อัพ|ที่อัป|สรุป|อธิบาย|ขยายความ|แปล|ออกข้อสอบ|คำถาม|เจาะลึก|รายละเอียด|เพิ่มเติม|ข้อไหน|ตรงไหน|เนื้อหา/i;

export function shouldCarryForwardSessionAttachments(
  prompt: string,
  turnsSinceAttachment: number
): boolean {
  if (turnsSinceAttachment <= 0) return false;
  if (turnsSinceAttachment <= 2) return true;
  if (turnsSinceAttachment <= 6) {
    return FOLLOWUP_ATTACHMENT_CUE_RE.test(prompt || "");
  }
  return extractReferencedSectionNumbers(prompt || "").size > 0 || /(?:ไฟล์|เอกสาร|สไลด์|ที่แนบ|attached|file|slide|page|pdf|pptx)/i.test(prompt || "");
}
