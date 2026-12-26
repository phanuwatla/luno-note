import type {
  ReferenceImageInput,
} from "@/lib/geminiApi";
import { encodePollinationsPromptSegment, POLLINATIONS_GEN_BASE_URL } from "@/lib/pollinationsImageApi";
import type { AppLanguage } from "@/translation/translate";

export type VideoAspectRatio = "16:9" | "9:16" | "1:1";
export type VideoDurationSeconds = 4 | 5 | 8;

export interface GeneratedVideoItem {
  id: string;
  dataUrl?: string;
  mimeType: string;
  title?: string;
  promptUsed?: string;
  aspectRatio?: VideoAspectRatio;
  durationSeconds?: VideoDurationSeconds;
}

export interface VideoGenerationResult {
  videos: GeneratedVideoItem[];
  text?: string;
  modelUsed: string;
}

/**
 * Verified healthy paid video models on gen.pollinations.ai (ordered by cost-effectiveness).
 * All video models on Pollinations are marked `paid_only: true` and require purchased Pollen balance.
 */
export const POLLINATIONS_PAID_VIDEO_MODELS = [
  "alibaba/wan-2.2-fast",
  "prunaai/p-video",
  "bytedance/seedance-1-pro-fast",
  "alibaba/happywan",
] as const;

const VIDEO_REQUEST_TIMEOUT_MS = 180_000;

export class PollinationsVideoPaidRequiredError extends Error {
  readonly code = "PAID_VIDEO_REQUIRED" as const;

  constructor(lang: AppLanguage = "th") {
    super(
      lang === "en"
        ? "Video generation on Pollinations requires a Paid Pollinations API key with purchased Pollen balance."
        : "การสร้างวิดีโอบน Pollinations ต้องใช้ Paid Pollinations API Key ที่มียอด Pollen แบบเติมเงิน"
    );
    this.name = "PollinationsVideoPaidRequiredError";
  }
}

export class PollinationsVideoError extends Error {
  readonly status?: number;
  readonly code?: "UNAUTHORIZED" | "PAID_REQUIRED" | "RATE_LIMIT" | "NETWORK" | "INVALID_RESPONSE";

  constructor(
    message: string,
    options?: {
      status?: number;
      code?: "UNAUTHORIZED" | "PAID_REQUIRED" | "RATE_LIMIT" | "NETWORK" | "INVALID_RESPONSE";
    }
  ) {
    super(message);
    this.name = "PollinationsVideoError";
    this.status = options?.status;
    this.code = options?.code;
  }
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

function buildPollinationsVideoModelId(rawHeaderModel: string | null, fallbackModel: string): string {
  const clean = (rawHeaderModel || "").trim() || fallbackModel;
  return clean.toLowerCase().startsWith("pollinations/") ? clean : `pollinations/${clean}`;
}

async function fetchPollinationsVideoOnce(
  url: string,
  options: {
    apiKey: string;
    promptText: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: VideoDurationSeconds;
    fallbackModel: string;
    lang: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<VideoGenerationResult> {
  const { apiKey, promptText, aspectRatio, durationSeconds, fallbackModel, lang, signal } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), VIDEO_REQUEST_TIMEOUT_MS);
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
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const contentType = response.headers?.get?.("content-type") || "";
      let errorCode = "";
      let errorMessage = `HTTP ${response.status} ${response.statusText || ""}`.trim();

      if (contentType.includes("application/json")) {
        const json = await response.json().catch(() => null);
        if (json && typeof json === "object") {
          const errObj = json as {
            error?: string | { code?: string; message?: string };
            message?: string;
          };
          if (typeof errObj.error === "string") {
            errorMessage = errObj.error || errorMessage;
          } else {
            errorCode = String(errObj.error?.code || "");
            errorMessage = String(errObj.error?.message || errObj.message || errorMessage);
          }
        }
      } else {
        const rawText = await response.text().catch(() => "");
        if (rawText.trim()) {
          errorMessage = rawText.trim().slice(0, 240);
        }
      }

      const paidErrorCodes = new Set([
        "PAYMENT_REQUIRED",
        "PAID_ONLY",
        "KEY_BUDGET_EXHAUSTED",
        "INSUFFICIENT_BALANCE",
        "QUEST_POLLEN_RESTRICTED",
        "QUEST_POLLEN_ONLY",
        "FORBIDDEN",
      ]);

      // All Pollinations video models are `paid_only: true`:
      // - 402 indicates unpaid / exhausted Pollen balance or budget
      // - 403 FORBIDDEN indicates the API key lacks paid video model permission
      if (
        response.status === 402 ||
        response.status === 403 ||
        paidErrorCodes.has(errorCode.toUpperCase()) ||
        /paid.?only|insufficient|pollen|payment.?required|requires?\s+paid|budget|balance|required\s+permissions|not\s+allowed\s+for\s+this\s+model/i.test(
          errorMessage
        )
      ) {
        throw new PollinationsVideoPaidRequiredError(lang);
      }

      if (response.status === 401 || errorCode === "UNAUTHORIZED") {
        throw new PollinationsVideoError(
          lang === "en"
            ? "Invalid or unauthorized Pollinations API key. Check your Paid Pollinations key in AI Settings."
            : "Pollinations API Key ไม่ถูกต้องหรือไม่ได้รับอนุญาต กรุณาตรวจสอบคีย์ในหน้าตั้งค่า AI",
          { status: response.status, code: "UNAUTHORIZED" }
        );
      }

      if (response.status === 429) {
        throw new PollinationsVideoError(
          lang === "en"
            ? "Pollinations video rate limit reached. Please wait a moment and try again."
            : "ถึงขีดจำกัดการใช้งานชั่วคราวของ Pollinations Video กรุณารอสักครู่แล้วลองใหม่",
          { status: response.status, code: "RATE_LIMIT" }
        );
      }

      throw new PollinationsVideoError(
        lang === "en"
          ? `Pollinations video generation failed (${response.status}): ${errorMessage}`
          : `ไม่สามารถสร้างวิดีโอด้วย Pollinations ได้ (${response.status}): ${errorMessage}`,
        { status: response.status, code: "NETWORK" }
      );
    }

    const rawMime = (response.headers?.get?.("content-type") || "video/mp4")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!rawMime.startsWith("video/")) {
      throw new PollinationsVideoError(
        lang === "en"
          ? "Pollinations did not return a valid video response. Please try again."
          : "Pollinations ไม่ได้ส่งคืนไฟล์วิดีโอที่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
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
      throw new PollinationsVideoError(
        lang === "en"
          ? "Pollinations returned an empty video. Please try again."
          : "Pollinations ส่งคืนไฟล์วิดีโอว่างเปล่า กรุณาลองใหม่อีกครั้ง",
        { status: response.status, code: "INVALID_RESPONSE" }
      );
    }

    const b64 = arrayBufferToBase64(buffer);
    const modelHeader = response.headers?.get?.("x-model-used") || null;
    const modelUsed = buildPollinationsVideoModelId(modelHeader, fallbackModel);

    const video: GeneratedVideoItem = {
      id: `luno-ai-vid-${Date.now()}-0-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl: `data:${rawMime};base64,${b64}`,
      mimeType: rawMime,
      title: promptText,
      promptUsed: promptText,
      aspectRatio,
      durationSeconds,
    };

    return {
      videos: [video],
      modelUsed,
    };
  } catch (err) {
    if (err instanceof PollinationsVideoPaidRequiredError || err instanceof PollinationsVideoError) {
      throw err;
    }
    if (signal?.aborted) {
      const abortErr = new Error("ABORTED");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new PollinationsVideoError(
        lang === "en"
          ? "Pollinations video generation timed out. Please try again."
          : "การสร้างวิดีโอด้วย Pollinations ใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง",
        { code: "NETWORK" }
      );
    }
    throw new PollinationsVideoError(
      lang === "en"
        ? `Could not connect to Pollinations video service: ${err instanceof Error ? err.message : String(err)}`
        : `ไม่สามารถเชื่อมต่อบริการสร้างวิดีโอ Pollinations ได้: ${err instanceof Error ? err.message : String(err)}`,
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
 * Generates a video via `https://gen.pollinations.ai/video/{prompt}` using a Paid Pollinations API key.
 * All Pollinations video models require paid Pollen balance; free/unfunded accounts fail fast with
 * `PollinationsVideoPaidRequiredError`.
 */
export async function generateVideoWithPollinations(
  promptText: string,
  options?: {
    apiKey?: string;
    aspectRatio?: VideoAspectRatio;
    durationSeconds?: VideoDurationSeconds;
    model?: string;
    referenceImages?: ReferenceImageInput[];
    lang?: AppLanguage;
    signal?: AbortSignal;
  }
): Promise<VideoGenerationResult> {
  const trimmedPrompt = (promptText || "").trim();
  const lang: AppLanguage = options?.lang || "th";
  const aspectRatio: VideoAspectRatio = options?.aspectRatio || "16:9";
  const durationSeconds: VideoDurationSeconds = options?.durationSeconds || 5;
  const trimmedKey = (options?.apiKey || "").trim();

  if (!trimmedKey) {
    throw new PollinationsVideoPaidRequiredError(lang);
  }

  if (!trimmedPrompt) {
    throw new PollinationsVideoError(
      lang === "en"
        ? "Please enter a prompt describing the video you want to generate."
        : "กรุณาระบุคำอธิบายวิดีโอที่ต้องการให้สร้าง"
    );
  }

  const encodedPrompt = encodePollinationsPromptSegment(trimmedPrompt);
  const seed = Math.floor(Math.random() * 2_147_483_647) + 1;
  const modelsToTry = options?.model?.trim()
    ? [options.model.trim(), ...POLLINATIONS_PAID_VIDEO_MODELS.filter((m) => m !== options.model?.trim())]
    : [...POLLINATIONS_PAID_VIDEO_MODELS];

  // Optional public HTTP(S) reference image URL if ever passed (Pollinations GET /video takes URL)
  const publicRefUrl = (options?.referenceImages || [])
    .map((ref) => (ref?.dataUrl || "").trim())
    .find((u) => /^https?:\/\//i.test(u));

  let lastError: Error | null = null;
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const params = new URLSearchParams({
      model,
      aspectRatio,
      duration: String(durationSeconds),
      seed: String(seed),
    });
    if (publicRefUrl) {
      params.set("image", publicRefUrl);
    }

    const url = `${POLLINATIONS_GEN_BASE_URL}/video/${encodedPrompt}?${params.toString()}`;
    try {
      return await fetchPollinationsVideoOnce(url, {
        apiKey: trimmedKey,
        promptText: trimmedPrompt,
        aspectRatio,
        durationSeconds,
        fallbackModel: model,
        lang,
        signal: options?.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
      if (
        err instanceof PollinationsVideoPaidRequiredError ||
        (err instanceof PollinationsVideoError &&
          (err.code === "UNAUTHORIZED" || err.code === "RATE_LIMIT"))
      ) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i < modelsToTry.length - 1) {
        continue;
      }
    }
  }

  throw (
    lastError ||
    new PollinationsVideoError(
      lang === "en"
        ? "Failed to generate video with Pollinations."
        : "ไม่สามารถสร้างวิดีโอด้วย Pollinations ได้"
    )
  );
}
