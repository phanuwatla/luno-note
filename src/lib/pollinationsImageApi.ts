import type {
  GeneratedImageItem,
  GeminiImageGenerationResult,
  ImageAspectRatio,
  ReferenceImageInput,
} from "@/lib/geminiApi";
import type { AppLanguage } from "@/translation/translate";

export const POLLINATIONS_GEN_BASE_URL = "https://gen.pollinations.ai";
export const POLLINATIONS_FREE_IMAGE_BASE_URL = "https://image.pollinations.ai";
export const POLLINATIONS_KEYS_URL = "https://enter.pollinations.ai/keys";

/**
 * Official healthy non-paid-only text-to-image models available on gen.pollinations.ai
 * when authenticated with a Pollinations API key (free daily Pollen tier supported).
 */
export const POLLINATIONS_GEN_IMAGE_MODELS = [
  "zimage",
  "flux",
  "flux-klein",
] as const;

/**
 * Official healthy non-paid-only image-editing models on gen.pollinations.ai
 * supporting `POST /v1/images/edits` with base64 data URI source images.
 */
export const POLLINATIONS_GEN_EDIT_MODELS = [
  "black-forest-labs/flux.2-klein-4b",
  "microsoft/mai-image-2.7-flash",
  "black-forest-labs/flux.1-kontext-pro",
] as const;

export const POLLINATIONS_IMAGE_DIMENSIONS: Record<
  ImageAspectRatio,
  { width: number; height: number }
> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1024, height: 576 },
  "9:16": { width: 576, height: 1024 },
  "4:3": { width: 1024, height: 768 },
  "3:4": { width: 768, height: 1024 },
};

const MAX_ENCODED_PROMPT_LENGTH = 1200;
const REQUEST_TIMEOUT_MS = 65_000;

export interface PollinationsImageGenerationResult extends GeminiImageGenerationResult {
  endpointUsed: "gen" | "free" | "gen_edit";
}

export class PollinationsImageError extends Error {
  readonly status?: number;
  readonly code?: "UNAUTHORIZED" | "RATE_LIMIT" | "NETWORK" | "INVALID_RESPONSE";
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options?: {
      status?: number;
      code?: "UNAUTHORIZED" | "RATE_LIMIT" | "NETWORK" | "INVALID_RESPONSE";
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = "PollinationsImageError";
    this.status = options?.status;
    this.code = options?.code;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

/**
 * Resolves pixel dimensions (multiples of 64) for a requested Luno Note aspect ratio.
 */
export function resolvePollinationsDimensions(
  aspectRatio: ImageAspectRatio = "1:1"
): { width: number; height: number } {
  return POLLINATIONS_IMAGE_DIMENSIONS[aspectRatio] || POLLINATIONS_IMAGE_DIMENSIONS["1:1"];
}

/**
 * Clamps a prompt so its percent-encoded URL segment stays within safe HTTP path limits,
 * especially important for Thai/Unicode prompts where each character encodes to 9 bytes.
 */
export function encodePollinationsPromptSegment(rawPrompt: string): string {
  const normalized = (rawPrompt || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const fullEncoded = encodeURIComponent(normalized);
  if (fullEncoded.length <= MAX_ENCODED_PROMPT_LENGTH) {
    return fullEncoded;
  }

  let acc = "";
  let encodedLen = 0;
  for (const ch of normalized) {
    const chEncoded = encodeURIComponent(ch);
    if (encodedLen + chEncoded.length > MAX_ENCODED_PROMPT_LENGTH) {
      break;
    }
    acc += ch;
    encodedLen += chEncoded.length;
  }

  const trimmed = acc.trim();
  return encodeURIComponent(trimmed || normalized.slice(0, 80));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function parseRetryAfterSeconds(
  retryAfterHeader: string | null,
  bodyMessage: string
): number | undefined {
  if (retryAfterHeader) {
    const numeric = Number.parseInt(retryAfterHeader.trim(), 10);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }
  const match = bodyMessage.match(/retry\s+after\s+(\d+)\s*s/i);
  if (match && match[1]) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

function buildPollinationsModelId(rawHeaderModel: string | null, fallbackModel: string): string {
  const clean = (rawHeaderModel || "").trim() || fallbackModel;
  return clean.toLowerCase().startsWith("pollinations/") ? clean : `pollinations/${clean}`;
}

async function fetchPollinationsImageOnce(
  url: string,
  options: {
    apiKey?: string;
    promptText: string;
    aspectRatio: ImageAspectRatio;
    fallbackModel: string;
    endpointUsed: "gen" | "free";
    lang: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<PollinationsImageGenerationResult> {
  const { apiKey, promptText, aspectRatio, fallbackModel, endpointUsed, lang, signal } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const handleExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    signal.addEventListener("abort", handleExternalAbort, { once: true });
  }

  try {
    const headers: Record<string, string> = {};
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const response = await fetch(url, {
      method: "GET",
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      signal: controller.signal,
    });

    if (!response.ok) {
      const contentType = response.headers?.get?.("content-type") || "";
      let errorCode = "";
      let errorMessage = `HTTP ${response.status} ${response.statusText || ""}`.trim();

      if (contentType.includes("application/json")) {
        const json = await response.json().catch(() => null);
        if (json && typeof json === "object") {
          const errObj = (json as { error?: { code?: string; message?: string }; message?: string });
          errorCode = String(errObj.error?.code || "");
          errorMessage = String(errObj.error?.message || errObj.message || errorMessage);
        }
      } else {
        const rawText = await response.text().catch(() => "");
        if (rawText.trim()) {
          errorMessage = rawText.trim().slice(0, 240);
        }
      }

      if (response.status === 401 || response.status === 403 || errorCode === "UNAUTHORIZED") {
        throw new PollinationsImageError(
          lang === "en"
            ? "Invalid or unauthorized Pollinations API key. Check your key at enter.pollinations.ai or clear it in AI Settings to use free mode."
            : "Pollinations API Key ไม่ถูกต้องหรือไม่ได้รับอนุญาต กรุณาตรวจสอบคีย์ที่ enter.pollinations.ai หรือเว้นว่างไว้ในหน้าตั้งค่า AI เพื่อใช้โหมดฟรี",
          { status: response.status, code: "UNAUTHORIZED" }
        );
      }

      if (response.status === 402 || response.status === 429 || errorCode === "FREE_LIMIT") {
        const retryAfter = parseRetryAfterSeconds(
          response.headers?.get?.("retry-after") || null,
          errorMessage
        );
        if (endpointUsed === "free") {
          const waitHintEn = retryAfter ? ` Please wait about ${retryAfter}s` : " Please wait a moment";
          const waitHintTh = retryAfter ? ` กรุณารอประมาณ ${retryAfter} วินาที` : " กรุณารอสักครู่";
          throw new PollinationsImageError(
            lang === "en"
              ? `Pollinations free mode limit reached (1 image per 45s).${waitHintEn}, or add a free Pollinations API key in AI Settings to use gen.pollinations.ai.`
              : `ถึงขีดจำกัดชั่วคราวของ Pollinations โหมดฟรี (สร้างได้ 1 ภาพทุก 45 วินาที)${waitHintTh} หรือใส่ Pollinations API Key ในหน้าตั้งค่า AI เพื่อใช้ gen.pollinations.ai`,
            { status: response.status, code: "RATE_LIMIT", retryAfterSeconds: retryAfter }
          );
        }
        throw new PollinationsImageError(
          lang === "en"
            ? "Pollinations API balance or rate limit reached. Please try again later or check your account at enter.pollinations.ai."
            : "ถึงขีดจำกัดการใช้งานหรือโควตา Pollen ของ Pollinations API แล้ว กรุณาลองใหม่ภายหลังหรือตรวจสอบบัญชีที่ enter.pollinations.ai",
          { status: response.status, code: "RATE_LIMIT", retryAfterSeconds: retryAfter }
        );
      }

      throw new PollinationsImageError(
        lang === "en"
          ? `Pollinations image generation failed (${response.status}): ${errorMessage}`
          : `ไม่สามารถสร้างภาพด้วย Pollinations ได้ (${response.status}): ${errorMessage}`,
        { status: response.status, code: "NETWORK" }
      );
    }

    const rawMime = (response.headers?.get?.("content-type") || "image/jpeg")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!rawMime.startsWith("image/")) {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations did not return a valid image response. Please try again."
          : "Pollinations ไม่ได้ส่งคืนข้อมูลรูปภาพที่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
        { status: response.status, code: "INVALID_RESPONSE" }
      );
    }

    const buffer =
      typeof response.arrayBuffer === "function"
        ? await response.arrayBuffer()
        : typeof response.blob === "function"
          ? await (await response.blob()).arrayBuffer()
          : new ArrayBuffer(0);

    if (!buffer || buffer.byteLength === 0) {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations returned an empty image. Please try again."
          : "Pollinations ส่งคืนไฟล์ภาพว่างเปล่า กรุณาลองใหม่อีกครั้ง",
        { status: response.status, code: "INVALID_RESPONSE" }
      );
    }

    const b64 = arrayBufferToBase64(buffer);
    const modelHeader = response.headers?.get?.("x-model-used") || null;
    const modelUsed = buildPollinationsModelId(modelHeader, fallbackModel);

    const image: GeneratedImageItem = {
      id: `luno-ai-img-${Date.now()}-0-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl: `data:${rawMime};base64,${b64}`,
      mimeType: rawMime,
      alt: promptText,
      aspectRatio,
    };

    return {
      images: [image],
      modelUsed,
      endpointUsed,
    };
  } catch (err) {
    if (err instanceof PollinationsImageError) {
      throw err;
    }
    if (signal?.aborted) {
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations image generation timed out. Please try again."
          : "การสร้างภาพด้วย Pollinations ใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง",
        { code: "NETWORK" }
      );
    }
    throw new PollinationsImageError(
      lang === "en"
        ? `Could not connect to Pollinations image service: ${err instanceof Error ? err.message : String(err)}`
        : `ไม่สามารถเชื่อมต่อบริการสร้างภาพ Pollinations ได้: ${err instanceof Error ? err.message : String(err)}`,
      { code: "NETWORK" }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", handleExternalAbort);
    }
  }
}

async function editPollinationsImageOnce(
  options: {
    apiKey: string;
    model: string;
    promptText: string;
    referenceImages: ReferenceImageInput[];
    aspectRatio: ImageAspectRatio;
    width: number;
    height: number;
    seed: number;
    lang: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<PollinationsImageGenerationResult> {
  const {
    apiKey,
    model,
    promptText,
    referenceImages,
    aspectRatio,
    width,
    height,
    seed,
    lang,
    signal,
  } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const handleExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    signal.addEventListener("abort", handleExternalAbort, { once: true });
  }

  try {
    const validSources = referenceImages
      .filter((ref) => typeof ref?.dataUrl === "string" && ref.dataUrl.trim().startsWith("data:image/"))
      .slice(0, 4)
      .map((ref) => ({ image_url: ref.dataUrl.trim() }));

    if (validSources.length === 0) {
      throw new PollinationsImageError(
        lang === "en"
          ? "No valid reference image was provided for editing."
          : "ไม่พบภาพต้นฉบับที่ถูกต้องสำหรับการแก้ไข",
        { code: "INVALID_RESPONSE" }
      );
    }

    const response = await fetch(`${POLLINATIONS_GEN_BASE_URL}/v1/images/edits`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        prompt: promptText,
        image: validSources,
        size: `${width}x${height}`,
        response_format: "b64_json",
        seed,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const contentType = response.headers?.get?.("content-type") || "";
      let errorCode = "";
      let errorMessage = `HTTP ${response.status} ${response.statusText || ""}`.trim();

      if (contentType.includes("application/json")) {
        const json = await response.json().catch(() => null);
        if (json && typeof json === "object") {
          const errObj = json as { error?: { code?: string; message?: string }; message?: string };
          errorCode = String(errObj.error?.code || "");
          errorMessage = String(errObj.error?.message || errObj.message || errorMessage);
        }
      } else {
        const rawText = await response.text().catch(() => "");
        if (rawText.trim()) {
          errorMessage = rawText.trim().slice(0, 240);
        }
      }

      if (response.status === 401 || response.status === 403 || errorCode === "UNAUTHORIZED") {
        throw new PollinationsImageError(
          lang === "en"
            ? "Invalid or unauthorized Pollinations API key. Check your key at enter.pollinations.ai or clear it in AI Settings to use free mode."
            : "Pollinations API Key ไม่ถูกต้องหรือไม่ได้รับอนุญาต กรุณาตรวจสอบคีย์ที่ enter.pollinations.ai หรือเว้นว่างไว้ในหน้าตั้งค่า AI เพื่อใช้โหมดฟรี",
          { status: response.status, code: "UNAUTHORIZED" }
        );
      }

      if (response.status === 402 || response.status === 429 || errorCode === "FREE_LIMIT") {
        const retryAfter = parseRetryAfterSeconds(
          response.headers?.get?.("retry-after") || null,
          errorMessage
        );
        throw new PollinationsImageError(
          lang === "en"
            ? "Pollinations API balance or rate limit reached. Please try again later or check your account at enter.pollinations.ai."
            : "ถึงขีดจำกัดการใช้งานหรือโควตา Pollen ของ Pollinations API แล้ว กรุณาลองใหม่ภายหลังหรือตรวจสอบบัญชีที่ enter.pollinations.ai",
          { status: response.status, code: "RATE_LIMIT", retryAfterSeconds: retryAfter }
        );
      }

      throw new PollinationsImageError(
        lang === "en"
          ? `Pollinations image editing failed (${response.status}): ${errorMessage}`
          : `ไม่สามารถแก้ไขภาพด้วย Pollinations ได้ (${response.status}): ${errorMessage}`,
        { status: response.status, code: "NETWORK" }
      );
    }

    const payload = (await response.json().catch(() => null)) as {
      data?: Array<{ b64_json?: string; url?: string; media_type?: string }>;
    } | null;
    const first = Array.isArray(payload?.data) ? payload!.data[0] : null;
    if (!first) {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations did not return an edited image. Please try again."
          : "Pollinations ไม่ได้ส่งคืนภาพที่แก้ไข กรุณาลองใหม่อีกครั้ง",
        { status: response.status, code: "INVALID_RESPONSE" }
      );
    }

    let dataUrl = "";
    let mimeType = (first.media_type || "image/jpeg").split(";")[0].trim().toLowerCase();
    if (!mimeType.startsWith("image/")) {
      mimeType = "image/jpeg";
    }

    if (typeof first.b64_json === "string" && first.b64_json.trim()) {
      const cleanB64 = first.b64_json.trim();
      dataUrl = cleanB64.startsWith("data:image/") ? cleanB64 : `data:${mimeType};base64,${cleanB64}`;
    } else if (typeof first.url === "string" && /^https?:\/\//i.test(first.url.trim())) {
      const dl = await fetch(first.url.trim(), { signal: controller.signal });
      if (!dl.ok) {
        throw new PollinationsImageError(
          lang === "en"
            ? `Failed to fetch edited image (${dl.status}).`
            : `ไม่สามารถดาวน์โหลดภาพที่แก้ไขได้ (${dl.status})`,
          { status: dl.status, code: "NETWORK" }
        );
      }
      const dlMime = (dl.headers?.get?.("content-type") || mimeType).split(";")[0].trim().toLowerCase();
      if (dlMime.startsWith("image/")) {
        mimeType = dlMime;
      }
      const buf =
        typeof dl.arrayBuffer === "function"
          ? await dl.arrayBuffer()
          : typeof dl.blob === "function"
            ? await (await dl.blob()).arrayBuffer()
            : new ArrayBuffer(0);
      if (!buf || buf.byteLength === 0) {
        throw new PollinationsImageError(
          lang === "en"
            ? "Pollinations returned an empty edited image."
            : "Pollinations ส่งคืนไฟล์ภาพที่แก้ไขว่างเปล่า",
          { code: "INVALID_RESPONSE" }
        );
      }
      dataUrl = `data:${mimeType};base64,${arrayBufferToBase64(buf)}`;
    } else {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations did not include image data in its edit response."
          : "Pollinations ไม่ได้แนบข้อมูลรูปภาพกลับมาจากการแก้ไข",
        { code: "INVALID_RESPONSE" }
      );
    }

    const modelHeader = response.headers?.get?.("x-model-used") || null;
    const modelUsed = buildPollinationsModelId(modelHeader, model);

    const image: GeneratedImageItem = {
      id: `luno-ai-img-${Date.now()}-0-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl,
      mimeType,
      alt: promptText,
      aspectRatio,
    };

    return {
      images: [image],
      modelUsed,
      endpointUsed: "gen_edit",
    };
  } catch (err) {
    if (err instanceof PollinationsImageError) {
      throw err;
    }
    if (signal?.aborted) {
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new PollinationsImageError(
        lang === "en"
          ? "Pollinations image editing timed out. Please try again."
          : "การแก้ไขภาพด้วย Pollinations ใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง",
        { code: "NETWORK" }
      );
    }
    throw new PollinationsImageError(
      lang === "en"
        ? `Could not connect to Pollinations image editing service: ${err instanceof Error ? err.message : String(err)}`
        : `ไม่สามารถเชื่อมต่อบริการแก้ไขภาพ Pollinations ได้: ${err instanceof Error ? err.message : String(err)}`,
      { code: "NETWORK" }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", handleExternalAbort);
    }
  }
}

/**
 * Generates or edits an image via Pollinations AI:
 * - When `apiKey` AND valid `referenceImages` are provided, edits directly from the source
 *   image(s) via `POST https://gen.pollinations.ai/v1/images/edits` (flux.2-klein-4b,
 *   mai-image-2.7-flash, flux.1-kontext-pro), falling back to T2I with `fallbackT2iPrompt`
 *   only if edit endpoints fail with transient errors.
 * - Uses `https://gen.pollinations.ai/image/{prompt}` with `Authorization: Bearer <key>`
 *   for text-to-image when an API key is provided (zimage, flux, flux-klein).
 * - Uses Pollinations' keyless free endpoint `https://image.pollinations.ai/prompt/{prompt}`
 *   when no Pollinations API key is configured (zero setup, 1 image per 45s network limit).
 */
export async function generateImageWithPollinations(
  promptText: string,
  options?: {
    aspectRatio?: ImageAspectRatio;
    apiKey?: string;
    model?: string;
    referenceImages?: ReferenceImageInput[];
    fallbackT2iPrompt?: string;
    lang?: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<PollinationsImageGenerationResult> {
  const trimmedPrompt = (promptText || "").trim();
  const lang: AppLanguage = options?.lang || "th";
  const aspectRatio: ImageAspectRatio = options?.aspectRatio || "1:1";

  if (!trimmedPrompt) {
    throw new PollinationsImageError(
      lang === "en"
        ? "Please enter a prompt describing the image you want to generate."
        : "กรุณาระบุคำอธิบายภาพที่ต้องการให้สร้าง"
    );
  }

  const { width, height } = resolvePollinationsDimensions(aspectRatio);
  const seed = Math.floor(Math.random() * 2_147_483_647) + 1;
  const trimmedKey = (options?.apiKey || "").trim();
  const validRefs = (options?.referenceImages || []).filter(
    (ref) => typeof ref?.dataUrl === "string" && ref.dataUrl.trim().startsWith("data:image/")
  );

  if (trimmedKey && validRefs.length > 0) {
    const editModels = [...POLLINATIONS_GEN_EDIT_MODELS];
    for (let i = 0; i < editModels.length; i++) {
      const editModel = editModels[i];
      try {
        return await editPollinationsImageOnce({
          apiKey: trimmedKey,
          model: editModel,
          promptText: trimmedPrompt,
          referenceImages: validRefs,
          aspectRatio,
          width,
          height,
          seed,
          lang,
          signal: options?.signal,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          throw err;
        }
        if (
          err instanceof PollinationsImageError &&
          (err.code === "UNAUTHORIZED" || err.code === "RATE_LIMIT")
        ) {
          throw err;
        }
        // Try next edit model, then fall through to T2I fallback below
      }
    }
  }

  const t2iPrompt = (options?.fallbackT2iPrompt || trimmedPrompt).trim();
  const encodedPrompt = encodePollinationsPromptSegment(t2iPrompt);

  if (trimmedKey) {
    const modelsToTry = options?.model?.trim()
      ? [options.model.trim(), ...POLLINATIONS_GEN_IMAGE_MODELS.filter((m) => m !== options.model?.trim())]
      : [...POLLINATIONS_GEN_IMAGE_MODELS];

    let lastError: Error | null = null;
    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      const params = new URLSearchParams({
        model,
        width: String(width),
        height: String(height),
        seed: String(seed),
        nologo: "true",
      });
      const url = `${POLLINATIONS_GEN_BASE_URL}/image/${encodedPrompt}?${params.toString()}`;
      try {
        return await fetchPollinationsImageOnce(url, {
          apiKey: trimmedKey,
          promptText: t2iPrompt,
          aspectRatio,
          fallbackModel: model,
          endpointUsed: "gen",
          lang,
          signal: options?.signal,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          throw err;
        }
        if (
          err instanceof PollinationsImageError &&
          (err.code === "UNAUTHORIZED" || err.code === "RATE_LIMIT")
        ) {
          throw err;
        }
        lastError = err instanceof Error ? err : new Error(String(err));
        if (i < modelsToTry.length - 1) {
          continue;
        }
      }
    }

    throw lastError || new PollinationsImageError(
      lang === "en"
        ? "Failed to generate image with Pollinations."
        : "ไม่สามารถสร้างภาพด้วย Pollinations ได้"
    );
  }

  const freeParams = new URLSearchParams({
    width: String(width),
    height: String(height),
    seed: String(seed),
    nologo: "true",
  });
  const freeUrl = `${POLLINATIONS_FREE_IMAGE_BASE_URL}/prompt/${encodedPrompt}?${freeParams.toString()}`;
  return fetchPollinationsImageOnce(freeUrl, {
    promptText: t2iPrompt,
    aspectRatio,
    fallbackModel: "sana",
    endpointUsed: "free",
    lang,
    signal: options?.signal,
  });
}
