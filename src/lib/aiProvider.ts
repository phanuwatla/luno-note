import {
  type AiActionContentFormat,
  type AiActionType,
  type AiChatRuntimeContext,
  type AiGenerationStatusEvent,
  type CitedNoteRef,
  type GeminiActionResult,
  type GeminiChatMessage,
  type GeminiImageGenerationResult,
  type ImageAspectRatio,
  type ReferenceImageInput,
  GeminiFreeTierImageError,
  GeminiPaidVideoRequiredError,
  generateImageWithGemini,
  generateVideoWithGemini,
  isGeminiFallbackEligibleError,
  runGeminiAction,
  runGeminiChatHistory,
  runGeminiRawUtilityPrompt,
  runGeminiTitleGeneration,
} from "@/lib/geminiApi";
import { generateImageWithPollinations } from "@/lib/pollinationsImageApi";
import {
  generateVideoWithPollinations,
  PollinationsVideoPaidRequiredError,
  type GeneratedVideoItem,
  type VideoAspectRatio,
  type VideoDurationSeconds,
  type VideoGenerationResult,
} from "@/lib/pollinationsVideoApi";
export type {
  AiActionContentFormat,
  CitedNoteRef,
  GeneratedVideoItem,
  ReferenceImageInput,
  VideoAspectRatio,
  VideoDurationSeconds,
  VideoGenerationResult,
};
import {
  DEFAULT_OLLAMA_BASE_URL,
  fetchOllamaModels,
  isAbortError,
  isEmbeddingOnlyModel,
  normalizeOllamaBaseUrl,
  runOllamaAction,
  runOllamaChatHistory,
  runOllamaRawUtilityPrompt,
  runOllamaTitleGeneration,
  type OllamaStreamOptions,
} from "@/lib/ollamaApi";
import type { AppLanguage } from "@/translation/translate";

export type AiProviderId = "gemini" | "ollama";
export type AiChatStreamOptions = OllamaStreamOptions;

export interface AiProviderConfig {
  aiProvider?: AiProviderId;
  autoFallbackToOllama?: boolean;
  autoFallbackImageToPollinations?: boolean;
  geminiApiKey?: string;
  pollinationsApiKey?: string;
  aiModel?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
}

export interface AiImageGenerationResult extends GeminiImageGenerationResult {
  fallbackFrom?: "gemini" | "ollama";
  fallbackReason?: "free_tier" | "no_gemini_key" | "ollama_provider";
  pollinationsEndpointUsed?: "gen" | "free" | "gen_edit";
  referenceImagesOmitted?: boolean;
  wasImageEdit?: boolean;
  imageTitle?: string;
  imagePromptUsed?: string;
}

export interface AiVideoGenerationResult extends VideoGenerationResult {
  fallbackFrom?: "gemini" | "ollama";
  fallbackReason?: "paid_required" | "no_gemini_key";
  videoTitle?: string;
  videoPromptUsed?: string;
}

export class VideoPaidKeyRequiredError extends Error {
  readonly code = "PAID_VIDEO_REQUIRED" as const;
  readonly triedPollinations: boolean;

  constructor(lang: AppLanguage = "th", options?: { triedPollinations?: boolean }) {
    super(
      lang === "en"
        ? "Video generation requires a Paid Gemini API key (Google Veo) or a Paid Pollinations API key with Pollen balance."
        : "การสร้างวิดีโอต้องใช้ Gemini API Key แบบชำระเงิน (Google Veo) หรือ Pollinations API Key ที่เติม Pollen แล้ว"
    );
    this.name = "VideoPaidKeyRequiredError";
    this.triedPollinations = Boolean(options?.triedPollinations);
  }
}
export interface ImageGenerationHistoryItem {
  role: "user" | "assistant" | "model";
  content: string;
  isImageGeneration?: boolean;
  imageTitle?: string;
  imagePromptUsed?: string;
}

export interface PreparedImagePlan {
  mode: "generate" | "edit";
  imagePrompt: string;
  editPrompt?: string;
  imageTitle: string;
  usedAiPlanner: boolean;
}

/**
 * Checks whether the currently active AI provider has the minimum configuration
 * required to perform text / chat actions.
 */
export function isAiProviderConfigured(config: AiProviderConfig): boolean {
  if (config.aiProvider === "ollama") {
    return Boolean(normalizeOllamaBaseUrl(config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL));
  }
  return Boolean(config.geminiApiKey && config.geminiApiKey.trim());
}

/**
 * Resolves a ready Ollama model when Gemini fails with an eligible fallback error
 * (quota exhausted, offline/network drop, or transient Gemini 5xx server failure).
 * Never switches if `autoFallbackToOllama` is disabled or no chat model is ready.
 */
async function resolveReadyOllamaFallbackModel(
  config: AiProviderConfig,
  originalError: unknown
): Promise<{ baseUrl: string; model: string; reason: "quota" | "offline" | "server" } | null> {
  if (config.autoFallbackToOllama === false) {
    return null;
  }

  const eligibility = isGeminiFallbackEligibleError(originalError);
  if (!eligibility.eligible || !eligibility.reason) {
    return null;
  }

  const baseUrl = normalizeOllamaBaseUrl(config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL);
  if (!baseUrl) {
    return null;
  }

  try {
    const status = await fetchOllamaModels(baseUrl, 1800);
    if (!status.connected) {
      return null;
    }
    const chatModels = status.models.filter((m) => !isEmbeddingOnlyModel(m.id));
    if (chatModels.length === 0) {
      return null;
    }

    const configured = (config.ollamaModel || "").trim();
    const hasConfiguredModel = configured && configured !== "auto" && chatModels.some((m) => m.id === configured);
    return {
      baseUrl,
      model: hasConfiguredModel ? configured : "auto",
      reason: eligibility.reason,
    };
  } catch {
    return null;
  }
}

async function runWithOllamaFallback(
  config: AiProviderConfig,
  originalError: unknown,
  signal: AbortSignal | undefined,
  runOllama: (baseUrl: string, targetModel: string) => Promise<GeminiActionResult>
): Promise<GeminiActionResult> {
  if (signal?.aborted || isAbortError(originalError)) {
    throw originalError;
  }

  const fallbackTarget = await resolveReadyOllamaFallbackModel(config, originalError);
  if (!fallbackTarget) {
    throw originalError;
  }

  const res = await runOllama(fallbackTarget.baseUrl, fallbackTarget.model);
  return {
    ...res,
    fallbackFrom: "gemini",
    fallbackReason: fallbackTarget.reason,
  };
}

/**
 * Unified inline editor AI action runner (routes to Gemini or Ollama, with
 * automatic temporary fallback to local Ollama on quota/offline/server errors).
 */
export async function executeAiAction(
  config: AiProviderConfig,
  action: AiActionType,
  text: string,
  lang: AppLanguage = "th",
  contentFormat: AiActionContentFormat = "markdown"
): Promise<GeminiActionResult> {
  if (config.aiProvider === "ollama") {
    return runOllamaAction(
      config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
      action,
      text,
      lang,
      config.ollamaModel || "auto",
      contentFormat
    );
  }
  try {
    return await runGeminiAction(
      config.geminiApiKey || "",
      action,
      text,
      lang,
      config.aiModel || "auto",
      contentFormat
    );
  } catch (geminiErr) {
    return runWithOllamaFallback(config, geminiErr, undefined, (baseUrl, targetModel) =>
      runOllamaAction(baseUrl, action, text, lang, targetModel, contentFormat)
    );
  }
}

/**
 * Unified multi-turn Luno AI chat runner (routes to Gemini or Ollama, with
 * automatic temporary fallback to local Ollama on quota/offline/server errors).
 */
export async function executeAiChatHistory(
  config: AiProviderConfig,
  history: GeminiChatMessage[],
  newPrompt: string,
  attachedFilesContext?: string,
  selectedStyle: "smart" | "fast" | "creative" = "smart",
  lang: AppLanguage = "th",
  streamOptions?: AiChatStreamOptions,
  runtimeContext?: AiChatRuntimeContext
): Promise<GeminiActionResult> {
  if (config.aiProvider === "ollama") {
    return runOllamaChatHistory(
      config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
      history,
      newPrompt,
      attachedFilesContext,
      selectedStyle,
      lang,
      config.ollamaModel || "auto",
      streamOptions,
      runtimeContext
    );
  }
  try {
    const res = await runGeminiChatHistory(
      config.geminiApiKey || "",
      history,
      newPrompt,
      attachedFilesContext,
      selectedStyle,
      lang,
      config.aiModel || "auto",
      streamOptions?.signal,
      runtimeContext,
      streamOptions?.onToken,
      streamOptions?.onStatus
    );
    if (streamOptions?.signal?.aborted) {
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    return res;
  } catch (geminiErr) {
    return runWithOllamaFallback(config, geminiErr, streamOptions?.signal, (baseUrl, targetModel) => {
      streamOptions?.onStatus?.({ stage: "fallback_ollama" });
      return runOllamaChatHistory(
        baseUrl,
        history,
        newPrompt,
        attachedFilesContext,
        selectedStyle,
        lang,
        targetModel,
        streamOptions,
        runtimeContext
      );
    });
  }
}

const intlWithSegmenter =
  typeof Intl !== "undefined"
    ? (Intl as typeof Intl & {
        Segmenter?: new (
          locale?: string,
          options?: { granularity?: string }
        ) => { segment: (input: string) => Iterable<{ segment: string }> };
      })
    : undefined;

const thaiWordSegmenter =
  intlWithSegmenter && typeof intlWithSegmenter.Segmenter === "function"
    ? new intlWithSegmenter.Segmenter("th", { granularity: "word" })
    : null;

/**
 * Truncates text to at most `maxChars` without cutting inside a word (Thai or Latin).
 */
export function truncateAtWordBoundary(text: string, maxChars: number): string {
  const normalized = (text || "").replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length <= maxChars) return normalized;

  if (thaiWordSegmenter) {
    let result = "";
    for (const { segment } of thaiWordSegmenter.segment(normalized)) {
      if (result.length + segment.length > maxChars) break;
      result += segment;
    }
    const trimmed = result.trim();
    if (trimmed) return trimmed;
  }

  const sliced = normalized.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > Math.floor(maxChars * 0.5)) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
}

/**
 * Formats a fallback chat title from the user's first question without cutting mid-word.
 */
export function formatFallbackChatTitle(firstUserPrompt?: string | null): string {
  const normalized = (firstUserPrompt || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "Luno AI Chat";
  return truncateAtWordBoundary(normalized, 120) || "Luno AI Chat";
}

/**
 * Builds a concise prompt asking the AI provider for a short chat title.
 */
export function buildChatTitlePrompt(
  firstUserPrompt: string,
  assistantReply?: string,
  lang: AppLanguage = "th",
  existingTitles?: string[]
): string {
  const userSnippet = (firstUserPrompt || "").replace(/\s+/g, " ").trim().slice(0, 400);
  const assistantSnippet = (assistantReply || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const targetLanguageLabel = lang === "en" ? "English" : "Thai (ภาษาไทย)";
  const examples =
    lang === "en"
      ? 'Good examples: "University Horror Story Draft", "Weekly Study Plan Guide", "Fix React Hook Infinite Loop". Bad examples: "Novel", "Question", "Help".'
      : 'ตัวอย่างชื่อที่ดี: "นิยายสยองขวัญในรั้วมหาลัย", "วางแผนอ่านหนังสือสอบ", "แก้บั๊กการเชื่อมต่อ API" | ตัวอย่างที่ไม่ดี (ห้วนเกินไป ห้ามใช้): "นิยาย", "คำถาม", "ช่วยด้วย"';

  const uniqueExistingTitles = Array.from(
    new Set(
      (existingTitles || [])
        .map((title) => (title || "").replace(/\s+/g, " ").trim())
        .filter((title) => Boolean(title) && title !== "Luno AI Chat")
    )
  ).slice(0, 25);

  const lines = [
    "Generate a clear, descriptive, natural chat title (3 to 7 words, around 15 to 45 characters) that captures the specific topic, genre, or goal of the conversation.",
    "Rules:",
    `- Write the title strictly in ${targetLanguageLabel} (the selected application language), even if the conversation uses another language.`,
    "- Be specific and informative — NEVER use a single generic word or overly blunt label.",
    `- ${examples}`,
  ];

  if (uniqueExistingTitles.length > 0) {
    lines.push(
      `- Do NOT reuse or duplicate any of these existing chat titles; choose a distinct phrasing or specific angle: ${uniqueExistingTitles
        .map((title) => `"${title}"`)
        .join(", ")}`
    );
  }

  lines.push(
    "- Output ONLY the title text itself.",
    "- Do NOT include quotes, markdown formatting, headings, emojis, prefixes like 'Title:', or trailing punctuation.",
    assistantSnippet
      ? `User message: ${userSnippet}\nAssistant reply summary: ${assistantSnippet}`
      : `User message: ${userSnippet}`
  );

  return lines.join("\n");
}

/**
 * Ensures a chat title does not duplicate any existing chat title (case/whitespace-insensitive).
 */
export function ensureUniqueChatTitle(
  candidateTitle: string,
  existingTitles?: string[]
): string {
  const base = (candidateTitle || "").replace(/\s+/g, " ").trim() || "Luno AI Chat";
  const normalizedExisting = new Set(
    (existingTitles || [])
      .map((title) => (title || "").replace(/\s+/g, " ").trim().toLowerCase())
      .filter(Boolean)
  );

  if (!normalizedExisting.has(base.toLowerCase())) {
    return base;
  }

  let suffixIndex = 2;
  while (suffixIndex < 1000) {
    const suffix = ` (${suffixIndex})`;
    const maxBaseLen = Math.max(10, 55 - suffix.length);
    const trimmedBase = base.length > maxBaseLen ? base.slice(0, maxBaseLen).trim() : base;
    const nextCandidate = `${trimmedBase}${suffix}`;
    if (!normalizedExisting.has(nextCandidate.toLowerCase())) {
      return nextCandidate;
    }
    suffixIndex += 1;
  }

  return `${base} (${Date.now()})`;
}

/**
 * Cleans and normalizes an AI-generated chat title, falling back safely if empty or overly terse.
 */
export function sanitizeGeneratedChatTitle(rawTitle: string, fallbackTitle: string): string {
  if (!rawTitle || typeof rawTitle !== "string") return fallbackTitle;
  const firstLine =
    rawTitle
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => Boolean(line)) || "";

  let cleaned = firstLine
    .replace(/^(?:title|chat title|topic|subject|ชื่อแชต|ชื่อเรื่อง|หัวข้อ)\s*[:：-]\s*/i, "")
    .replace(/^#+\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "")
    .replace(/[.。!?！？]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return fallbackTitle;
  if (cleaned.length < 7 && fallbackTitle.trim().length >= 12) {
    return fallbackTitle;
  }
  if (cleaned.length > 60) {
    cleaned = truncateAtWordBoundary(cleaned, 60);
  }
  return cleaned || fallbackTitle;
}

/**
 * Generates a concise AI chat title for a conversation (Gemini or Ollama with fallback).
 */
export async function generateAiChatTitle(
  config: AiProviderConfig,
  firstUserPrompt: string,
  assistantReply?: string,
  lang: AppLanguage = "th",
  signal?: AbortSignal,
  existingTitles?: string[]
): Promise<string> {
  const fallback = formatFallbackChatTitle(firstUserPrompt);
  if (!firstUserPrompt?.trim()) return ensureUniqueChatTitle(fallback, existingTitles);

  const titlePrompt = buildChatTitlePrompt(firstUserPrompt, assistantReply, lang, existingTitles);
  const generateWithOllama = (baseUrl: string, targetModel: string) =>
    runOllamaTitleGeneration(baseUrl, titlePrompt, lang, targetModel, signal);

  let rawResult: GeminiActionResult;
  if (config.aiProvider === "ollama") {
    rawResult = await generateWithOllama(
      config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
      config.ollamaModel || "auto"
    );
  } else {
    try {
      rawResult = await runGeminiTitleGeneration(
        config.geminiApiKey || "",
        titlePrompt,
        lang,
        config.aiModel || "auto",
        signal
      );
    } catch (geminiErr) {
      rawResult = await runWithOllamaFallback(config, geminiErr, signal, generateWithOllama);
    }
  }

  const sanitized = sanitizeGeneratedChatTitle(rawResult.result, fallback);
  return ensureUniqueChatTitle(sanitized, existingTitles);
}

const IMAGE_COMMAND_PREFIX_TH_RE =
  /^(?:ช่วย)?(?:สร้างภาพ|สร้างรูปภาพ|สร้างรูป|วาดภาพ|วาดรูป|เจนภาพ|เจนรูป|ขอภาพ|ขอรูปภาพ|ขอรูป)\s*/i;
const IMAGE_COMMAND_PREFIX_EN_RE =
  /^(?:please\s+)?(?:generate|create|make|draw|paint|render)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|illustration|drawing)\s+(?:of\s+)?/i;

/**
 * Removes conversational image-command wrappers ("สร้างภาพ", "Generate an image of")
 * so fallback titles stay clean and descriptive without altering plain descriptions.
 */
export function stripImageCommandPrefix(rawPrompt: string): string {
  const normalized = (rawPrompt || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  const stripped = normalized
    .replace(IMAGE_COMMAND_PREFIX_TH_RE, "")
    .replace(IMAGE_COMMAND_PREFIX_EN_RE, "")
    .trim();
  return stripped || normalized;
}

/**
 * Cleans an AI-generated image title (stripping quotes, labels, extensions, and command prefixes)
 * with a clean fallback derived from the prompt.
 */
export function sanitizeGeneratedImageTitle(rawTitle: string, fallbackPrompt: string): string {
  const cleanFallback = truncateAtWordBoundary(
    stripImageCommandPrefix(fallbackPrompt) || (fallbackPrompt || "").trim() || "AI Image",
    50
  );
  if (!rawTitle || typeof rawTitle !== "string") {
    return cleanFallback;
  }

  const firstLine =
    rawTitle
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => Boolean(line)) || "";

  let cleaned = firstLine
    .replace(/^(?:image\s*title|title|name|caption|ชื่อภาพ|ชื่อรูปภาพ|ชื่อรูป)\s*[:：-]\s*/i, "")
    .replace(/^#+\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "")
    .replace(/\.(?:png|jpe?g|webp|gif)$/i, "")
    .replace(/[.。!?！？]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const withoutCmd = stripImageCommandPrefix(cleaned);
  if (withoutCmd.length >= 2) {
    cleaned = withoutCmd;
  }

  if (!cleaned || cleaned.length < 2) {
    return cleanFallback;
  }
  if (cleaned.length > 50) {
    cleaned = truncateAtWordBoundary(cleaned, 50);
  }
  return cleaned || cleanFallback;
}

function findLatestImageContextInHistory(
  history: ImageGenerationHistoryItem[]
): { visualPrompt?: string; title?: string } | null {
  if (!Array.isArray(history) || history.length === 0) return null;
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (!item) continue;
    const promptUsed = (item.imagePromptUsed || "").trim();
    const title = (item.imageTitle || "").trim();
    if (promptUsed || title) {
      return { visualPrompt: promptUsed || undefined, title: title || undefined };
    }
    if (item.role === "user" && item.isImageGeneration && item.content?.trim()) {
      return {
        visualPrompt: stripImageCommandPrefix(item.content) || item.content.trim(),
        title: stripImageCommandPrefix(item.content) || item.content.trim(),
      };
    }
  }
  return null;
}

/**
 * Heuristically determines whether a new image prompt is a refinement or style modification
 * of a previous image in the same conversation (used as a deterministic safety net if the
 * text LLM planner is unavailable).
 */
export function isFollowUpImageRefinement(
  promptText: string,
  history: ImageGenerationHistoryItem[]
): boolean {
  const prev = findLatestImageContextInHistory(history);
  if (!prev) return false;

  const trimmed = (promptText || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return false;

  // Explicit new creation command with a new subject (e.g. "สร้างภาพภูเขาไฟฟูจิ", "draw a spaceship")
  const hasExplicitNewCreationCmd =
    IMAGE_COMMAND_PREFIX_TH_RE.test(trimmed) || IMAGE_COMMAND_PREFIX_EN_RE.test(trimmed);
  const refersToPrevious =
    /(?:เดิม|อันเดิม|ภาพเดิม|รูปเดิม|อันนี้|ภาพนี้|รูปนี้|จากเดิม|this|same|previous|it\b)/i.test(
      trimmed
    );
  if (hasExplicitNewCreationCmd && !refersToPrevious) {
    return false;
  }

  const thRefinementRe =
    /^(?:ขอ|เอา|ปรับ|เปลี่ยน|เพิ่ม|ลด|ใส่|ลบ|ทำให้|แก้|เน้น|ลอง|แบบ|สไตล์|ให้|อยากได้|สมจริง|เหมือนจริง|การ์ตูน|อนิเมะ|สีน้ำ|สีน้ำมัน|3d|มืด|สว่าง|ชัด|โคลสอัพ|มุมกว้าง|แนวตั้ง|แนวนอน)/i;
  const enRefinementRe =
    /^(?:make\s+it|more\s+|less\s+|change\s+|switch\s+|add\s+|remove\s+|replace\s+|keep\s+|turn\s+it|convert\s+|in\s+.+\s+style|realistic|photorealistic|hyperrealistic|cinematic|anime|cartoon|watercolor|oil\s+painting|darker|brighter|warmer|cooler|closer|wider|with\s+|without\s+)/i;

  if (thRefinementRe.test(trimmed) || enRefinementRe.test(trimmed) || refersToPrevious) {
    return true;
  }

  // Short modifier phrase right after a generated image
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount <= 3 && trimmed.length <= 20;
}

/**
 * Deterministic fallback merger: preserves the previous image subject when the user sends
 * a refinement like "ขอสมจริง" or "make it realistic" even when no text AI is available.
 */
export function mergeImagePromptWithHistoryFallback(
  currentPrompt: string,
  history: ImageGenerationHistoryItem[]
): string {
  const trimmed = (currentPrompt || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "";

  const prev = findLatestImageContextInHistory(history);
  if (!prev?.visualPrompt || !isFollowUpImageRefinement(trimmed, history)) {
    return trimmed;
  }

  if (trimmed.toLowerCase().includes(prev.visualPrompt.toLowerCase())) {
    return trimmed;
  }
  return `${prev.visualPrompt}, ${trimmed}`;
}

const NEGATIVE_STROKE_EN_RE =
  /\b(?:no|without|zero|remove|removing|without\s+any)\s+(?:black\s+|dark\s+|thick\s+|thin\s+|visible\s+)?(?:line\s+)?(?:strokes?|outlines?|line\s*art|borders?|contours?)(?:\s+lines?)?\b/gi;
const NEGATIVE_STROKE_TH_RE =
  /(?:ไม่เอา|ไม่มี|ไร้|ลบ|เอาออก(?:ซึ่ง)?)\s*(?:เส้นขอบ|เส้นตัดขอบ|เส้นสโตรก|เส้นดำ|เส้นรอบรูป|สโตรก)/gi;
const LINELESS_POSITIVE_PHRASE =
  "lineless flat vector illustration, solid color-block shapes, crisp borderless color edges, pure flat color fills";

/**
 * Translates negative visual style phrases ("no stroke", "no outline", "remove line stroke",
 * "ไม่เอาเส้นขอบ") into positive artistic phrasing so diffusion/DiT models without negative
 * prompt inputs do not suffer from the "pink elephant" effect and draw thick black outlines.
 */
export function sanitizePositiveVisualPrompt(rawPrompt: string): string {
  const normalized = (rawPrompt || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const hadNegativeStroke =
    NEGATIVE_STROKE_EN_RE.test(normalized) || NEGATIVE_STROKE_TH_RE.test(normalized);
  NEGATIVE_STROKE_EN_RE.lastIndex = 0;
  NEGATIVE_STROKE_TH_RE.lastIndex = 0;

  if (!hadNegativeStroke) {
    return normalized;
  }

  let cleaned = normalized
    .replace(NEGATIVE_STROKE_EN_RE, "")
    .replace(NEGATIVE_STROKE_TH_RE, "")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const alreadyDescribesLineless = /\blineless\b|\bborderless\b|\bsolid color-block\b/i.test(cleaned);
  if (!alreadyDescribesLineless) {
    cleaned = cleaned ? `${cleaned}, ${LINELESS_POSITIVE_PHRASE}` : LINELESS_POSITIVE_PHRASE;
  }
  return cleaned;
}

/**
 * Parses a JSON `{ mode, imagePrompt, editPrompt, imageTitle }` response from the AI image planner.
 * Returns null if the output is malformed or not a valid JSON object.
 */
export function parsePreparedImagePlanJson(
  rawText: string
): {
  mode?: "generate" | "edit";
  imagePrompt: string;
  editPrompt?: string;
  imageTitle: string;
} | null {
  if (!rawText || typeof rawText !== "string") return null;
  let cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (!cleaned) return null;

  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    cleaned = fenced[1].trim();
  }

  const startIdx = cleaned.indexOf("{");
  const endIdx = cleaned.lastIndexOf("}");
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return null;
  }

  try {
    const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const rawPrompt = typeof parsed.imagePrompt === "string" ? parsed.imagePrompt.replace(/\s+/g, " ").trim() : "";
    const rawEditPrompt =
      typeof parsed.editPrompt === "string" ? parsed.editPrompt.replace(/\s+/g, " ").trim() : "";
    const rawTitle = typeof parsed.imageTitle === "string" ? parsed.imageTitle.replace(/\s+/g, " ").trim() : "";
    const rawMode = typeof parsed.mode === "string" ? parsed.mode.trim().toLowerCase() : "";
    const mode: "generate" | "edit" | undefined =
      rawMode === "edit" ? "edit" : rawMode === "generate" ? "generate" : undefined;

    if (rawPrompt.length < 3 && rawEditPrompt.length < 3) return null;
    return {
      mode,
      imagePrompt: rawPrompt || rawEditPrompt,
      ...(rawEditPrompt.length >= 3 ? { editPrompt: rawEditPrompt } : {}),
      imageTitle: rawTitle,
    };
  } catch {
    return null;
  }
}

/**
 * Builds a concise planning prompt that asks the active text AI (with Vision when a prior/reference
 * image is attached) to:
 * 1. Decide whether to edit the existing image (`mode: "edit"`) or generate fresh (`mode: "generate"`).
 * 2. Produce a pure-positive English `imagePrompt` (avoiding pink-elephant negative nouns like
 *    "no stroke" / "no outline") + a targeted `editPrompt` when editing pixels directly.
 * 3. Generate a short, natural localized `imageTitle` (never copying raw command text).
 */
export function buildImagePromptAndTitlePlannerPrompt(
  currentPrompt: string,
  history: ImageGenerationHistoryItem[],
  lang: AppLanguage = "th",
  options?: { hasSourceImage?: boolean; hasUserReferenceImages?: boolean }
): string {
  const targetLanguageLabel = lang === "en" ? "English" : "Thai (ภาษาไทย)";
  const titleExamples =
    lang === "en"
      ? 'Good titles: "Cute Orange Tabby Cat", "Flat Cat in Living Room", "Realistic Cat Portrait". Bad titles: "Generate a cat", "Change background", "Remove line stroke".'
      : 'ตัวอย่างชื่อภาพที่ดี: "แมวส้มลายสลิดสไตล์แบน", "แมวส้มในห้องนั่งเล่น", "ภาพถ่ายแมวสมจริง" | ตัวอย่างที่ไม่ดี (ห้ามใช้): "สร้างภาพแมว", "ขอสมจริง", "ลบเส้นขอบ"';

  const recentTurns = (history || [])
    .slice(-6)
    .map((item) => {
      const roleLabel = item.role === "user" ? "User" : "Assistant";
      const parts: string[] = [];
      if (item.content?.trim()) {
        parts.push(item.content.replace(/\s+/g, " ").trim().slice(0, 260));
      }
      if (item.imageTitle || item.imagePromptUsed) {
        const meta: string[] = [];
        if (item.imageTitle) meta.push(`title="${item.imageTitle.slice(0, 80)}"`);
        if (item.imagePromptUsed) meta.push(`visualPrompt="${item.imagePromptUsed.slice(0, 320)}"`);
        parts.push(`[Generated image: ${meta.join(", ")}]`);
      }
      if (parts.length === 0) return null;
      return `${roleLabel}: ${parts.join(" ")}`;
    })
    .filter((line): line is string => Boolean(line));

  const lines = [
    "You are an expert AI image prompt & editing planner inside a note-taking app.",
    'Given the conversation history, any attached source image, and the user\'s latest request, output ONLY a single valid JSON object: {"mode":"generate"|"edit","imagePrompt":"...","editPrompt":"...","imageTitle":"..."}.',
    "",
    'Rules for "mode":',
    options?.hasUserReferenceImages
      ? '- The user explicitly attached reference image(s), so set "mode" to "edit".'
      : options?.hasSourceImage
        ? '- A previous generated image from this conversation is attached. Set "mode" to "edit" whenever the user is modifying, fixing, restyling, changing the background/colors/lighting, or adding/removing elements from that image (e.g. "Change background to living room", "remove line stroke", "ขอสมจริง"). Set "mode" to "generate" ONLY when the user clearly asks for a completely unrelated new subject.'
        : '- No source image is attached, so set "mode" to "generate".',
    "",
    'Rules for "imagePrompt" (pure-positive, self-contained English description for T2I & visual memory):',
    "- ALWAYS write in vivid, descriptive English.",
    options?.hasSourceImage
      ? "- VISUAL GROUNDING: Inspect the attached image carefully and lock in exact concrete details (e.g. orange-and-white fur markings, forehead stripes, sitting pose, expression, pastel color palette) unless the user asked to change them."
      : "- Strip command words (like \"สร้างภาพ\", \"ช่วยวาด\", \"generate an image of\", \"draw\").",
    "- PRESERVE PRIOR STYLE CONSTRAINTS: Keep all style constraints from earlier turns (such as 2D flat lineless vector illustration) unless the user explicitly switches style (like asking for photorealistic).",
    '- ANTI-PINK-ELEPHANT RULE (CRITICAL): Modern diffusion/DiT models have NO negative prompt and often DRAW nouns written after "no", "without", or "remove". NEVER write phrases like "no stroke", "no line", "no outline", "no black borders", "without outlines", or "remove line stroke" in "imagePrompt". Instead, translate every negative constraint into strong POSITIVE visual terms:',
    '  * "no stroke" / "no stroke line" / "no outline" / "remove line stroke" / "ไม่เอาเส้นขอบ" -> "lineless flat vector illustration, pure solid color-block shapes, crisp borderless color edges, modern geometric flat paper-cut art with shapes defined solely by color contrast"',
    '  * "no blur" -> "tack-sharp focus, crisp clean detail"',
    '  * "no background" -> "isolated on a clean solid plain backdrop"',
    "- Unless the user explicitly asks for visible words, signs, or lettering, keep the composition purely visual (clean full-bleed artwork, uncluttered composition) with zero non-English text.",
    "",
    'Rules for "editPrompt" (English pixel-editing instruction, used when mode is "edit"):',
    '- When mode is "edit", write a direct edit instruction for an image-editing model receiving the source image. Explicitly state BOTH what to change AND what to keep identical from the source image (exact character colors/markings, pose, expression, and lineless flat style).',
    '- If the user asks to remove strokes/outlines (e.g. "remove line stroke"), instruct the edit model concretely: convert the subject into pure lineless flat vector art by smoothly filling over every dark outer contour with matching solid flat colors so shapes meet with crisp borderless edges, while preserving the exact same character colors, markings, pose, and background.',
    '- When mode is "generate", set "editPrompt" to "".',
    "",
    'Rules for "imageTitle" (display caption and filename):',
    `- Write "imageTitle" strictly in ${targetLanguageLabel}.`,
    "- Concise, natural, descriptive title (2 to 6 words, 6 to 40 characters) describing the FINAL image.",
    "- NEVER copy command phrases or edit instructions verbatim.",
    `- ${titleExamples}`,
    "- No quotes, no emojis, no file extension, no trailing punctuation.",
    "",
    "Output ONLY raw JSON (no markdown commentary before or after).",
  ];

  if (recentTurns.length > 0) {
    lines.push("", "Recent conversation history:", ...recentTurns);
  }
  lines.push("", `Latest user image request: ${currentPrompt.trim()}`);
  return lines.join("\n");
}

/**
 * Plans a context-aware English image prompt, optional direct pixel-edit prompt, and concise
 * localized image title using the active text AI (with Gemini Vision inspecting the prior/reference
 * image when available), falling back deterministically if unavailable.
 */
export async function prepareAiImagePromptAndTitle(
  config: AiProviderConfig,
  promptText: string,
  options?: {
    history?: ImageGenerationHistoryItem[];
    sourceImages?: ReferenceImageInput[];
    hasUserReferenceImages?: boolean;
    lang?: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<PreparedImagePlan> {
  const trimmedPrompt = (promptText || "").replace(/\s+/g, " ").trim();
  const history = options?.history || [];
  const sourceImages = (options?.sourceImages || []).filter(
    (img) => typeof img?.dataUrl === "string" && img.dataUrl.trim().startsWith("data:image/")
  );
  const hasSourceImage = sourceImages.length > 0;
  const hasUserReferenceImages = Boolean(options?.hasUserReferenceImages);
  const lang: AppLanguage = options?.lang || "th";

  const isRefinementFallback =
    hasUserReferenceImages || (hasSourceImage && isFollowUpImageRefinement(trimmedPrompt, history));
  const fallbackMode: "generate" | "edit" = isRefinementFallback ? "edit" : "generate";
  const mergedFallbackPrompt = mergeImagePromptWithHistoryFallback(trimmedPrompt, history);
  const fallbackPrompt = sanitizePositiveVisualPrompt(mergedFallbackPrompt);
  const prevContext = findLatestImageContextInHistory(history);
  const fallbackTitleSeed =
    isFollowUpImageRefinement(trimmedPrompt, history) && prevContext?.title
      ? `${prevContext.title} ${stripImageCommandPrefix(trimmedPrompt).replace(/^(?:ขอ|เอา|แบบ|make it|remove|change)\s*/i, "").trim()}`.trim()
      : trimmedPrompt;
  const fallbackTitle = sanitizeGeneratedImageTitle("", fallbackTitleSeed);
  const fallbackEditPrompt =
    fallbackMode === "edit"
      ? sanitizePositiveVisualPrompt(
          prevContext?.visualPrompt
            ? `Edit the provided image while preserving the main subject (${prevContext.visualPrompt}): ${trimmedPrompt}`
            : trimmedPrompt
        )
      : undefined;

  if (!trimmedPrompt || !isAiProviderConfigured(config)) {
    return {
      mode: fallbackMode,
      imagePrompt: fallbackPrompt,
      ...(fallbackEditPrompt ? { editPrompt: fallbackEditPrompt } : {}),
      imageTitle: fallbackTitle,
      usedAiPlanner: false,
    };
  }

  const plannerPrompt = buildImagePromptAndTitlePlannerPrompt(trimmedPrompt, history, lang, {
    hasSourceImage,
    hasUserReferenceImages,
  });
  const timeoutMs = config.aiProvider === "ollama" ? 25_000 : 15_000;
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);
  const forwardAbort = () => timeoutController.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    options.signal.addEventListener("abort", forwardAbort, { once: true });
  }

  try {
    const runOllamaPlanner = (baseUrl: string, targetModel: string) =>
      runOllamaRawUtilityPrompt(baseUrl, plannerPrompt, lang, targetModel, timeoutController.signal);

    let rawResult: GeminiActionResult;
    if (config.aiProvider === "ollama") {
      rawResult = await runOllamaPlanner(
        config.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL,
        config.ollamaModel || "auto"
      );
    } else {
      try {
        rawResult = await runGeminiRawUtilityPrompt(
          config.geminiApiKey || "",
          plannerPrompt,
          lang,
          config.aiModel || "auto",
          timeoutController.signal,
          hasSourceImage ? sourceImages : undefined
        );
      } catch (geminiErr) {
        if (options?.signal?.aborted) {
          throw geminiErr;
        }
        rawResult = await runWithOllamaFallback(
          config,
          geminiErr,
          timeoutController.signal,
          runOllamaPlanner
        );
      }
    }

    const parsed = parsePreparedImagePlanJson(rawResult.result);
    if (parsed) {
      const resolvedMode: "generate" | "edit" = hasUserReferenceImages
        ? "edit"
        : hasSourceImage
          ? parsed.mode || fallbackMode
          : "generate";
      const safePositivePrompt = sanitizePositiveVisualPrompt(parsed.imagePrompt);
      const safeEditPrompt =
        resolvedMode === "edit"
          ? parsed.editPrompt?.trim() || safePositivePrompt
          : undefined;
      return {
        mode: resolvedMode,
        imagePrompt: safePositivePrompt,
        ...(safeEditPrompt ? { editPrompt: safeEditPrompt } : {}),
        imageTitle: sanitizeGeneratedImageTitle(parsed.imageTitle, fallbackTitleSeed),
        usedAiPlanner: true,
      };
    }
  } catch (err) {
    if (options?.signal?.aborted) {
      throw err;
    }
    // Planner is best-effort: silently fall back to deterministic context merger & title cleaner
  } finally {
    clearTimeout(timeoutId);
    if (options?.signal) {
      options.signal.removeEventListener("abort", forwardAbort);
    }
  }

  return {
    mode: fallbackMode,
    imagePrompt: fallbackPrompt,
    ...(fallbackEditPrompt ? { editPrompt: fallbackEditPrompt } : {}),
    imageTitle: fallbackTitle,
    usedAiPlanner: false,
  };
}

/**
 * Unified image generation & editing runner:
 * - Plans a multi-turn context-aware visual prompt (with Vision grounding when a prior/reference
 *   image is available), decides edit vs fresh generate mode, and creates a localized image title.
 * - Edits directly from source image pixels via Gemini Image (`inlineData`) or Pollinations
 *   `POST /v1/images/edits` (`flux.2-klein-4b`, `mai-image-2.7-flash`, `flux.1-kontext-pro`).
 * - Falls back automatically to Pollinations when the active API plan does not include image
 *   generation (Gemini Free Tier / Ollama / no Gemini key) and fallback is enabled.
 */
export async function executeAiImageGeneration(
  config: AiProviderConfig,
  promptText: string,
  options?: {
    aspectRatio?: ImageAspectRatio;
    referenceImages?: ReferenceImageInput[];
    previousGeneratedImage?: ReferenceImageInput | null;
    history?: ImageGenerationHistoryItem[];
    lang?: AppLanguage;
    signal?: AbortSignal;
    onStatus?: (event: AiGenerationStatusEvent) => void;
    forcePollinations?: boolean;
    skipPromptPlanning?: boolean;
  }
): Promise<AiImageGenerationResult> {
  const lang: AppLanguage = options?.lang || "th";
  const aspectRatio: ImageAspectRatio = options?.aspectRatio || "1:1";
  const userReferenceImages = (options?.referenceImages || []).filter(
    (ref) => typeof ref?.dataUrl === "string" && ref.dataUrl.trim().startsWith("data:image/")
  );
  const previousImage =
    options?.previousGeneratedImage?.dataUrl?.trim().startsWith("data:image/")
      ? options.previousGeneratedImage
      : null;
  const plannerSourceImages: ReferenceImageInput[] =
    userReferenceImages.length > 0
      ? userReferenceImages
      : previousImage
        ? [previousImage]
        : [];
  const history = options?.history || [];
  const allowPollinationsFallback = config.autoFallbackImageToPollinations !== false;
  const geminiKey = (config.geminiApiKey || "").trim();

  let plan: PreparedImagePlan;
  if (options?.skipPromptPlanning) {
    const fallbackMode: "generate" | "edit" =
      userReferenceImages.length > 0 ||
      (Boolean(previousImage) && isFollowUpImageRefinement(promptText, history))
        ? "edit"
        : "generate";
    const fallbackPrompt = sanitizePositiveVisualPrompt(
      mergeImagePromptWithHistoryFallback(promptText, history)
    );
    plan = {
      mode: fallbackMode,
      imagePrompt: fallbackPrompt,
      ...(fallbackMode === "edit" ? { editPrompt: fallbackPrompt } : {}),
      imageTitle: sanitizeGeneratedImageTitle("", promptText),
      usedAiPlanner: false,
    };
  } else {
    if (isAiProviderConfigured(config)) {
      options?.onStatus?.({ stage: "preparing_image_prompt" });
    }
    plan = await prepareAiImagePromptAndTitle(config, promptText, {
      history,
      sourceImages: plannerSourceImages,
      hasUserReferenceImages: userReferenceImages.length > 0,
      lang,
      signal: options?.signal,
    });
  }

  const resolvedPrompt = plan.imagePrompt || promptText.trim();
  const resolvedEditPrompt = plan.editPrompt || resolvedPrompt;
  const resolvedTitle = plan.imageTitle || promptText.trim();
  const editSourceImages: ReferenceImageInput[] =
    userReferenceImages.length > 0
      ? userReferenceImages
      : plan.mode === "edit" && previousImage
        ? [previousImage]
        : [];
  const isEditFlow = editSourceImages.length > 0;

  const applyPlanMetadata = <T extends GeminiImageGenerationResult>(
    res: T,
    wasImageEdit: boolean
  ): T & { imageTitle: string; imagePromptUsed: string; wasImageEdit: boolean } => ({
    ...res,
    images: res.images.map((img) => ({
      ...img,
      alt: resolvedTitle,
      promptUsed: resolvedPrompt,
    })),
    imageTitle: resolvedTitle,
    imagePromptUsed: resolvedPrompt,
    wasImageEdit,
  });

  const runPollinationsFallback = async (
    fallbackFrom: "gemini" | "ollama",
    fallbackReason: "free_tier" | "no_gemini_key" | "ollama_provider"
  ): Promise<AiImageGenerationResult> => {
    const hasPollinationsKey = Boolean((config.pollinationsApiKey || "").trim());
    const willEditWithPollinations = hasPollinationsKey && isEditFlow;
    options?.onStatus?.({
      stage: willEditWithPollinations ? "editing_image" : "fallback_pollinations",
    });

    const res = await generateImageWithPollinations(
      willEditWithPollinations ? resolvedEditPrompt : resolvedPrompt,
      {
        aspectRatio,
        apiKey: config.pollinationsApiKey,
        referenceImages: willEditWithPollinations ? editSourceImages : undefined,
        fallbackT2iPrompt: resolvedPrompt,
        lang,
        signal: options?.signal,
      }
    );
    const didEdit = res.endpointUsed === "gen_edit";
    return applyPlanMetadata(
      {
        images: res.images,
        text: res.text,
        modelUsed: res.modelUsed,
        fallbackFrom,
        fallbackReason,
        pollinationsEndpointUsed: res.endpointUsed,
        referenceImagesOmitted: userReferenceImages.length > 0 && !didEdit,
      },
      didEdit
    );
  };

  if (options?.forcePollinations) {
    return runPollinationsFallback(
      config.aiProvider === "ollama" ? "ollama" : "gemini",
      geminiKey ? "free_tier" : config.aiProvider === "ollama" ? "ollama_provider" : "no_gemini_key"
    );
  }

  if (!geminiKey) {
    if (allowPollinationsFallback) {
      const from = config.aiProvider === "ollama" ? "ollama" : "gemini";
      const reason = config.aiProvider === "ollama" ? "ollama_provider" : "no_gemini_key";
      return runPollinationsFallback(from, reason);
    }
    const res = await generateImageWithGemini("", isEditFlow ? resolvedEditPrompt : resolvedPrompt, {
      aspectRatio,
      referenceImages: editSourceImages,
      lang,
    });
    return applyPlanMetadata(res, isEditFlow);
  }

  try {
    options?.onStatus?.({ stage: isEditFlow ? "editing_image" : "generating_image" });
    const res = await generateImageWithGemini(
      geminiKey,
      isEditFlow ? resolvedEditPrompt : resolvedPrompt,
      {
        aspectRatio,
        referenceImages: editSourceImages,
        lang,
      }
    );
    return applyPlanMetadata(res, isEditFlow);
  } catch (err) {
    if (err instanceof GeminiFreeTierImageError && allowPollinationsFallback) {
      return runPollinationsFallback("gemini", "free_tier");
    }
    throw err;
  }
}

/**
 * Unified Paid-Key video generation runner:
 * - Plans a concise English cinematic prompt & localized video title using prior context.
 * - Uses Paid Gemini Veo first when a Gemini API key is configured.
 * - Automatically falls back to Paid Pollinations (`gen.pollinations.ai/video` with Wan 2.2,
 *   P-Video, Seedance 1.0 Pro, HappyWan) when Gemini Veo is not included in the user's plan
 *   and a Pollinations API key is configured.
 * - Throws `VideoPaidKeyRequiredError` cleanly when neither provider has a paid video key.
 */
export async function executeAiVideoGeneration(
  config: AiProviderConfig,
  promptText: string,
  options?: {
    aspectRatio?: VideoAspectRatio;
    durationSeconds?: VideoDurationSeconds;
    referenceImages?: ReferenceImageInput[];
    history?: ImageGenerationHistoryItem[];
    lang?: AppLanguage;
    signal?: AbortSignal;
    onStatus?: (event: AiGenerationStatusEvent) => void;
    forcePollinations?: boolean;
  }
): Promise<AiVideoGenerationResult> {
  const lang: AppLanguage = options?.lang || "th";
  const aspectRatio: VideoAspectRatio = options?.aspectRatio || "16:9";
  const durationSeconds: VideoDurationSeconds = options?.durationSeconds || 5;
  const referenceImages = (options?.referenceImages || []).filter(
    (ref) => typeof ref?.dataUrl === "string" && ref.dataUrl.trim().startsWith("data:image/")
  );
  const history = options?.history || [];
  const geminiKey = (config.geminiApiKey || "").trim();
  const pollinationsKey = (config.pollinationsApiKey || "").trim();
  const allowPollinationsFallback = config.autoFallbackImageToPollinations !== false;

  if (!geminiKey && !pollinationsKey) {
    throw new VideoPaidKeyRequiredError(lang, { triedPollinations: true });
  }

  if (isAiProviderConfigured(config)) {
    options?.onStatus?.({ stage: "preparing_video_prompt" });
  }
  const plan = await prepareAiImagePromptAndTitle(config, promptText, {
    history,
    sourceImages: referenceImages,
    hasUserReferenceImages: referenceImages.length > 0,
    lang,
    signal: options?.signal,
  });

  const resolvedPrompt =
    (referenceImages.length > 0 ? plan.editPrompt : undefined) || plan.imagePrompt || promptText.trim();
  const resolvedTitle = plan.imageTitle || stripImageCommandPrefix(promptText) || promptText.trim();

  const applyVideoMeta = <T extends VideoGenerationResult>(
    res: T
  ): T & { videoTitle: string; videoPromptUsed: string } => ({
    ...res,
    videos: res.videos.map((vid) => ({
      ...vid,
      title: resolvedTitle,
      promptUsed: resolvedPrompt,
      aspectRatio,
      durationSeconds,
    })),
    videoTitle: resolvedTitle,
    videoPromptUsed: resolvedPrompt,
  });

  const runPollinationsVideo = async (
    fallbackFrom: "gemini" | "ollama",
    fallbackReason: "paid_required" | "no_gemini_key"
  ): Promise<AiVideoGenerationResult> => {
    if (!pollinationsKey) {
      throw new VideoPaidKeyRequiredError(lang, { triedPollinations: true });
    }
    options?.onStatus?.({ stage: "fallback_pollinations_video" });
    try {
      const res = await generateVideoWithPollinations(resolvedPrompt, {
        apiKey: pollinationsKey,
        aspectRatio,
        durationSeconds,
        referenceImages,
        lang,
        signal: options?.signal,
      });
      return applyVideoMeta({
        ...res,
        fallbackFrom,
        fallbackReason,
      });
    } catch (err) {
      if (err instanceof PollinationsVideoPaidRequiredError) {
        throw new VideoPaidKeyRequiredError(lang, { triedPollinations: true });
      }
      throw err;
    }
  };

  if (options?.forcePollinations || !geminiKey) {
    return runPollinationsVideo(
      config.aiProvider === "ollama" ? "ollama" : "gemini",
      geminiKey ? "paid_required" : "no_gemini_key"
    );
  }

  try {
    options?.onStatus?.({ stage: "generating_video" });
    const res = await generateVideoWithGemini(geminiKey, resolvedPrompt, {
      aspectRatio,
      durationSeconds,
      referenceImages,
      lang,
      signal: options?.signal,
    });
    return applyVideoMeta(res);
  } catch (err) {
    if (err instanceof GeminiPaidVideoRequiredError) {
      if (pollinationsKey && allowPollinationsFallback) {
        return runPollinationsVideo("gemini", "paid_required");
      }
      throw new VideoPaidKeyRequiredError(lang, {
        triedPollinations: !pollinationsKey,
      });
    }
    throw err;
  }
}
