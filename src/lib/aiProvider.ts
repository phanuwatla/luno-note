import {
  type AiActionContentFormat,
  type AiActionType,
  type AiChatRuntimeContext,
  type CitedNoteRef,
  type GeminiActionResult,
  type GeminiChatMessage,
  type ReferenceImageInput,
  isGeminiFallbackEligibleError,
  runGeminiAction,
  runGeminiChatHistory,
  runGeminiTitleGeneration,
} from "@/lib/geminiApi";
export type { AiActionContentFormat, CitedNoteRef, ReferenceImageInput };
import {
  DEFAULT_OLLAMA_BASE_URL,
  fetchOllamaModels,
  isAbortError,
  isEmbeddingOnlyModel,
  normalizeOllamaBaseUrl,
  runOllamaAction,
  runOllamaChatHistory,
  runOllamaTitleGeneration,
  type OllamaStreamOptions,
} from "@/lib/ollamaApi";
import type { AppLanguage } from "@/translation/translate";

export type AiProviderId = "gemini" | "ollama";
export type AiChatStreamOptions = OllamaStreamOptions;

export interface AiProviderConfig {
  aiProvider?: AiProviderId;
  autoFallbackToOllama?: boolean;
  geminiApiKey?: string;
  aiModel?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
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
