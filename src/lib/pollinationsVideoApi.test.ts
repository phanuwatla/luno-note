import { describe, it, expect, vi, afterEach } from "vitest";
import {
  generateVideoWithPollinations,
  PollinationsVideoPaidRequiredError,
} from "@/lib/pollinationsVideoApi";
import {
  formatModelName,
  GeminiPaidVideoRequiredError,
  generateVideoWithGemini,
} from "@/lib/geminiApi";
import {
  executeAiVideoGeneration,
  VideoPaidKeyRequiredError,
} from "@/lib/aiProvider";

const TINY_MP4_BYTES = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);

function createMockVideoResponse(options?: {
  mime?: string;
  modelHeader?: string;
  bytes?: Uint8Array;
}) {
  const bytes = options?.bytes || TINY_MP4_BYTES;
  const headers = new Headers({
    "content-type": options?.mime || "video/mp4",
    ...(options?.modelHeader ? { "x-model-used": options.modelHeader } : {}),
  });
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("pollinationsVideoApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws PollinationsVideoPaidRequiredError when no API key is provided", async () => {
    await expect(
      generateVideoWithPollinations("Ocean waves at golden hour", { lang: "en" })
    ).rejects.toBeInstanceOf(PollinationsVideoPaidRequiredError);
  });

  it("sends Authorization Bearer header (never ?key=) and passes aspectRatio & duration", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      createMockVideoResponse({ modelHeader: "alibaba/wan-2.2-fast" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateVideoWithPollinations("Golden sunset waves", {
      apiKey: "sk_paid_pollen_key",
      aspectRatio: "16:9",
      durationSeconds: 5,
      lang: "en",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain("https://gen.pollinations.ai/video/");
    expect(calledUrl).toContain("model=alibaba%2Fwan-2.2-fast");
    expect(calledUrl).toContain("aspectRatio=16%3A9");
    expect(calledUrl).toContain("duration=5");
    expect(calledUrl).not.toContain("sk_paid_pollen_key");
    expect((init?.headers as Record<string, string>)?.Authorization).toBe(
      "Bearer sk_paid_pollen_key"
    );

    expect(res.modelUsed).toBe("pollinations/alibaba/wan-2.2-fast");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (Wan 2.2)");
    expect(res.videos).toHaveLength(1);
    expect(res.videos[0].dataUrl).toMatch(/^data:video\/mp4;base64,/);
  });

  it("fails fast with PollinationsVideoPaidRequiredError on 402 paid_only response", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: false,
      status: 402,
      statusText: "Payment Required",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: {
          code: "PAYMENT_REQUIRED",
          message: "Model is paid_only and requires purchased Pollen balance.",
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateVideoWithPollinations("City rain timelapse", {
        apiKey: "sk_free_key",
        lang: "th",
      })
    ).rejects.toBeInstanceOf(PollinationsVideoPaidRequiredError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries across healthy paid video models (wan-2.2-fast -> p-video) on transient 503", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: "Service Unavailable",
        headers: new Headers({ "content-type": "text/plain" }),
        text: async () => "Busy",
      })
      .mockResolvedValueOnce(createMockVideoResponse({ modelHeader: "prunaai/p-video" }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateVideoWithPollinations("Autumn forest stream", {
      apiKey: "sk_paid_key",
      lang: "en",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain("wan-2.2-fast");
    expect(String(fetchMock.mock.calls[1][0])).toContain("p-video");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (P-Video)");
  });

  it("formats Veo and Pollinations video model display names cleanly", () => {
    expect(formatModelName("veo-3.0-fast-generate-001")).toBe("Veo 3.0 Fast");
    expect(formatModelName("veo-3.1-generate-001")).toBe("Veo 3.1");
    expect(formatModelName("veo-2.0-generate-001")).toBe("Veo 2.0");
    expect(formatModelName("pollinations/alibaba/wan-2.2-fast")).toBe("Pollinations (Wan 2.2)");
    expect(formatModelName("pollinations/bytedance/seedance-1-pro-fast")).toBe(
      "Pollinations (Seedance 1.0 Pro)"
    );
    expect(formatModelName("pollinations/alibaba/happywan")).toBe("Pollinations (HappyWan)");
  });
});

describe("generateVideoWithGemini & executeAiVideoGeneration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates video via Paid Gemini Veo :predictLongRunning using x-goog-api-key header", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({
        done: true,
        response: {
          generateVideoResponse: {
            generatedSamples: [
              {
                video: {
                  mimeType: "video/mp4",
                  bytesBase64Encoded: "AAAAIGZ0eXA=",
                },
              },
            ],
          },
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateVideoWithGemini("paid-gemini-key", "Calm ocean waves", {
      aspectRatio: "16:9",
      durationSeconds: 5,
      lang: "en",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("veo-3.0-fast-generate-001:predictLongRunning");
    expect(url).not.toContain("paid-gemini-key");
    expect((init?.headers as Record<string, string>)?.["x-goog-api-key"]).toBe("paid-gemini-key");
    expect(res.modelUsed).toBe("veo-3.0-fast-generate-001");
    expect(res.videos[0].dataUrl).toBe("data:video/mp4;base64,AAAAIGZ0eXA=");
  });

  it("throws GeminiPaidVideoRequiredError when Gemini Free Tier rejects Veo", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      json: async () => ({
        error: { message: "Veo video generation requires billing enabled on your project." },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateVideoWithGemini("free-tier-key", "Flying drone over mountains", { lang: "en" })
    ).rejects.toBeInstanceOf(GeminiPaidVideoRequiredError);
  });

  it("falls back from Free Gemini key to Paid Pollinations video when pollinationsApiKey is set", async () => {
    const stages: string[] = [];
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes("generativelanguage.googleapis.com") && url.includes(":predictLongRunning")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          json: async () => ({
            error: { message: "Veo requires a billed account." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        mode: "generate",
                        imagePrompt: "Golden sunset ocean waves rolling gently under warm clouds",
                        imageTitle: "คลื่นทะเลยามเย็น",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/video/")) {
        return createMockVideoResponse({ modelHeader: "alibaba/wan-2.2-fast" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await executeAiVideoGeneration(
      {
        aiProvider: "gemini",
        geminiApiKey: "free-gemini-key",
        pollinationsApiKey: "sk_paid_pollen",
        autoFallbackImageToPollinations: true,
      },
      "สร้างวิดีโอคลื่นทะเลตอนพระอาทิตย์ตก",
      {
        aspectRatio: "16:9",
        durationSeconds: 5,
        lang: "th",
        onStatus: (ev) => stages.push(ev.stage),
      }
    );

    expect(stages).toContain("generating_video");
    expect(stages).toContain("fallback_pollinations_video");
    expect(res.fallbackFrom).toBe("gemini");
    expect(res.modelUsed).toBe("pollinations/alibaba/wan-2.2-fast");
    expect(res.videoTitle).toBe("คลื่นทะเลยามเย็น");
    expect(res.videos[0].title).toBe("คลื่นทะเลยามเย็น");
  });

  it("throws VideoPaidKeyRequiredError cleanly when neither Gemini nor Pollinations key supports paid video", async () => {
    await expect(
      executeAiVideoGeneration(
        {
          aiProvider: "gemini",
          geminiApiKey: "",
          pollinationsApiKey: "",
        },
        "Sunset ocean waves",
        { lang: "en" }
      )
    ).rejects.toBeInstanceOf(VideoPaidKeyRequiredError);
  });

  it("classifies Pollinations 403 FORBIDDEN on paid_only video models as PollinationsVideoPaidRequiredError", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        status: 403,
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Access denied! You don't have the required permissions for this resource or model.",
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateVideoWithPollinations("Ocean waves", {
        apiKey: "sk_free_pollen_key",
        lang: "en",
      })
    ).rejects.toBeInstanceOf(PollinationsVideoPaidRequiredError);
  });

  it("classifies Gemini Veo 400 billing, 429 quota/billing, and all-404 responses as GeminiPaidVideoRequiredError", async () => {
    // 1. HTTP 400 with billing message
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: async () => ({
          error: {
            status: "FAILED_PRECONDITION",
            message: "Billing must be enabled on your project to use this model.",
          },
        }),
      }))
    );
    await expect(
      generateVideoWithGemini("free-key", "Sunset", { lang: "en" })
    ).rejects.toBeInstanceOf(GeminiPaidVideoRequiredError);

    // 2. HTTP 429 Free Tier quota/plan message without explicit limit: 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        json: async () => ({
          error: {
            message: "You exceeded your current quota, please check your plan and billing details.",
          },
        }),
      }))
    );
    await expect(
      generateVideoWithGemini("free-key", "Sunset", { lang: "en" })
    ).rejects.toBeInstanceOf(GeminiPaidVideoRequiredError);

    // 3. HTTP 404 across all Veo models (unprovisioned on Free Tier)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 404,
        statusText: "Not Found",
        json: async () => ({
          error: {
            message: "models/veo-3.0-fast-generate-001 is not found for API version v1beta.",
          },
        }),
      }))
    );
    await expect(
      generateVideoWithGemini("free-key", "Sunset", { lang: "en" })
    ).rejects.toBeInstanceOf(GeminiPaidVideoRequiredError);
  });

  it("throws VideoPaidKeyRequiredError(triedPollinations: true) when both Free Gemini and Free Pollinations (403) reject paid video", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predictLongRunning")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message: "You exceeded your current quota, please check your plan and billing details.",
            },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        mode: "generate",
                        imagePrompt: "Calm sunset over ocean waves",
                        imageTitle: "Sunset Ocean",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/video/")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            error: {
              code: "FORBIDDEN",
              message: "Access denied! You don't have the required permissions for this resource or model.",
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      executeAiVideoGeneration(
        {
          aiProvider: "gemini",
          geminiApiKey: "free-gemini-key",
          pollinationsApiKey: "sk_free_pollen",
          autoFallbackImageToPollinations: true,
        },
        "Sunset ocean waves",
        { lang: "en" }
      )
    ).rejects.toMatchObject({
      name: "VideoPaidKeyRequiredError",
      triedPollinations: true,
    });
  });

  it("throws VideoPaidKeyRequiredError(triedPollinations: false) when Gemini rejects Veo and auto-fallback is disabled with a Pollinations key set", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predictLongRunning")) {
        return {
          ok: false,
          status: 403,
          statusText: "Forbidden",
          json: async () => ({
            error: { message: "Veo requires billing enabled." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "{}" }] } }],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      executeAiVideoGeneration(
        {
          aiProvider: "gemini",
          geminiApiKey: "free-gemini-key",
          pollinationsApiKey: "sk_paid_pollen",
          autoFallbackImageToPollinations: false,
        },
        "Sunset ocean waves",
        { lang: "en" }
      )
    ).rejects.toMatchObject({
      name: "VideoPaidKeyRequiredError",
      triedPollinations: false,
    });
  });
});
