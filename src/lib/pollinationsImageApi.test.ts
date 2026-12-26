import { describe, it, expect, vi, afterEach } from "vitest";
import {
  encodePollinationsPromptSegment,
  generateImageWithPollinations,
  PollinationsImageError,
  resolvePollinationsDimensions,
} from "@/lib/pollinationsImageApi";
import {
  executeAiImageGeneration,
  isFollowUpImageRefinement,
  mergeImagePromptWithHistoryFallback,
  parsePreparedImagePlanJson,
  sanitizeGeneratedImageTitle,
  sanitizePositiveVisualPrompt,
  stripImageCommandPrefix,
  type ImageGenerationHistoryItem,
} from "@/lib/aiProvider";
import { formatModelName, GeminiFreeTierImageError } from "@/lib/geminiApi";

const TINY_JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

function createMockImageResponse(options?: {
  mime?: string;
  modelHeader?: string;
  bytes?: Uint8Array;
}) {
  const bytes = options?.bytes || TINY_JPEG_BYTES;
  const headers = new Headers({
    "content-type": options?.mime || "image/jpeg",
    ...(options?.modelHeader ? { "x-model-used": options.modelHeader } : {}),
  });
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("pollinationsImageApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps aspect ratios to clean pixel dimensions", () => {
    expect(resolvePollinationsDimensions("1:1")).toEqual({ width: 1024, height: 1024 });
    expect(resolvePollinationsDimensions("16:9")).toEqual({ width: 1024, height: 576 });
    expect(resolvePollinationsDimensions("9:16")).toEqual({ width: 576, height: 1024 });
    expect(resolvePollinationsDimensions("4:3")).toEqual({ width: 1024, height: 768 });
    expect(resolvePollinationsDimensions("3:4")).toEqual({ width: 768, height: 1024 });
  });

  it("clamps long Thai/Unicode prompts to safe percent-encoded URL segment length", () => {
    const longThaiPrompt = "แมวส้มใส่แว่นตากันแดดนั่งอ่านหนังสือในร้านกาแฟริมทะเลตอนพระอาทิตย์ตก ".repeat(20);
    const encoded = encodePollinationsPromptSegment(longThaiPrompt);
    expect(encoded.length).toBeGreaterThan(0);
    expect(encoded.length).toBeLessThanOrEqual(1200);
    expect(() => decodeURIComponent(encoded)).not.toThrow();
  });

  it("uses gen.pollinations.ai with Authorization Bearer header (never ?key=) when API key is provided", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      createMockImageResponse({ modelHeader: "tongyi-mai/z-image-turbo" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateImageWithPollinations("Minimalist lake at sunrise", {
      aspectRatio: "16:9",
      apiKey: "sk_test_pollinations_123",
      lang: "en",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain("https://gen.pollinations.ai/image/");
    expect(calledUrl).toContain("width=1024");
    expect(calledUrl).toContain("height=576");
    expect(calledUrl).toContain("model=zimage");
    expect(calledUrl).not.toContain("sk_test_pollinations_123");
    expect((init?.headers as Record<string, string>)?.Authorization).toBe("Bearer sk_test_pollinations_123");

    expect(res.endpointUsed).toBe("gen");
    expect(res.modelUsed).toBe("pollinations/tongyi-mai/z-image-turbo");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (Z-Image Turbo)");
    expect(res.images).toHaveLength(1);
    expect(res.images[0].dataUrl).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("falls back across gen.pollinations.ai models on transient 503 error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: "Service Unavailable",
        headers: new Headers({ "content-type": "text/plain" }),
        text: async () => "Model busy",
      })
      .mockResolvedValueOnce(
        createMockImageResponse({ modelHeader: "black-forest-labs/flux.1-schnell" })
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateImageWithPollinations("Mountain cabin", {
      apiKey: "sk_test_key",
      lang: "en",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain("model=zimage");
    expect(String(fetchMock.mock.calls[1][0])).toContain("model=flux");
    expect(res.modelUsed).toBe("pollinations/black-forest-labs/flux.1-schnell");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (FLUX.1 Schnell)");
  });

  it("uses keyless image.pollinations.ai free endpoint when no Pollinations API key is set", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      createMockImageResponse({ modelHeader: "sana" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateImageWithPollinations("Cute orange cat", {
      aspectRatio: "1:1",
      lang: "th",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain("https://image.pollinations.ai/prompt/");
    expect(init?.headers).toBeUndefined();
    expect(res.endpointUsed).toBe("free");
    expect(res.modelUsed).toBe("pollinations/sana");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (Sana)");
  });

  it("surfaces a clear cooldown message when keyless free mode returns 402 FREE_LIMIT", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 402,
      statusText: "Payment Required",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        status: 402,
        success: false,
        error: {
          code: "FREE_LIMIT",
          message: "Free limit reached: 1 image every 45 seconds per network. Retry after 28s.",
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateImageWithPollinations("Forest waterfall", { lang: "th" })
    ).rejects.toMatchObject({
      name: "PollinationsImageError",
      code: "RATE_LIMIT",
      retryAfterSeconds: 28,
    });
  });
});

describe("executeAiImageGeneration routing & fallback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses Gemini directly and never calls Pollinations when Gemini Paid API succeeds", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
                  },
                },
              ],
            },
          },
        ],
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await executeAiImageGeneration(
      {
        aiProvider: "gemini",
        geminiApiKey: "paid-gemini-key",
        autoFallbackImageToPollinations: true,
        pollinationsApiKey: "sk_poll_key",
      },
      "Minimalist desk",
      { lang: "en" }
    );

    expect(res.fallbackFrom).toBeUndefined();
    expect(res.modelUsed).toBe("gemini-2.5-flash-image");
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("generativelanguage.googleapis.com"))
    ).toBe(true);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("pollinations.ai"))
    ).toBe(false);
  });

  it("automatically switches to gen.pollinations.ai when Gemini plan does not include image generation (Free Tier)", async () => {
    const statusEvents: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("generativelanguage.googleapis.com") && url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("gen.pollinations.ai")) {
        return createMockImageResponse({ modelHeader: "tongyi-mai/z-image-turbo" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await executeAiImageGeneration(
      {
        aiProvider: "gemini",
        geminiApiKey: "free-tier-key",
        autoFallbackImageToPollinations: true,
        pollinationsApiKey: "sk_free_pollen",
      },
      "Neon cyberpunk noodle shop",
      {
        aspectRatio: "16:9",
        lang: "en",
        onStatus: (ev) => statusEvents.push(ev.stage),
      }
    );

    expect(statusEvents).toContain("fallback_pollinations");
    expect(res.fallbackFrom).toBe("gemini");
    expect(res.fallbackReason).toBe("free_tier");
    expect(res.pollinationsEndpointUsed).toBe("gen");
    expect(res.modelUsed).toBe("pollinations/tongyi-mai/z-image-turbo");
    expect(res.images).toHaveLength(1);
  });

  it("does NOT fall back to Pollinations on paid Gemini real rate limits or safety blocks", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      json: async () => ({
        error: {
          message:
            "You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: requests_per_minute, limit: 10",
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      executeAiImageGeneration(
        {
          aiProvider: "gemini",
          geminiApiKey: "paid-key",
          autoFallbackImageToPollinations: true,
        },
        "Sunset beach",
        { lang: "en" }
      )
    ).rejects.not.toBeInstanceOf(PollinationsImageError);

    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("pollinations.ai"))
    ).toBe(false);
  });

  it("routes straight to Pollinations when active provider is Ollama with no Gemini key", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toContain("image.pollinations.ai/prompt/");
      return createMockImageResponse({ modelHeader: "sana" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await executeAiImageGeneration(
      {
        aiProvider: "ollama",
        geminiApiKey: "",
        autoFallbackImageToPollinations: true,
      },
      "Cozy library in autumn",
      { lang: "en" }
    );

    expect(res.fallbackFrom).toBe("ollama");
    expect(res.fallbackReason).toBe("ollama_provider");
    expect(res.pollinationsEndpointUsed).toBe("free");
    expect(res.images).toHaveLength(1);
  });

  it("preserves GeminiFreeTierImageError when autoFallbackImageToPollinations is disabled", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      return {
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        json: async () => ({
          error: {
            message:
              "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      executeAiImageGeneration(
        {
          aiProvider: "gemini",
          geminiApiKey: "free-tier-key",
          autoFallbackImageToPollinations: false,
        },
        "A watercolor cat",
        { lang: "en" }
      )
    ).rejects.toBeInstanceOf(GeminiFreeTierImageError);

    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("pollinations.ai"))
    ).toBe(false);
  });
});

describe("multi-turn image prompt continuity & AI image title planning", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("cleans command prefixes in fallback titles while preserving natural prompts", () => {
    expect(stripImageCommandPrefix("สร้างภาพแมว")).toBe("แมว");
    expect(stripImageCommandPrefix("Generate an image of a red fox")).toBe("a red fox");
    expect(stripImageCommandPrefix("Cozy minimalist desk at sunset")).toBe("Cozy minimalist desk at sunset");
    expect(sanitizeGeneratedImageTitle('ชื่อภาพ: "ภาพถ่ายแมวสมจริง.jpg"', "ขอสมจริง")).toBe("ภาพถ่ายแมวสมจริง");
  });

  it("parses structured JSON plans from plain or fenced LLM output and rejects non-JSON text", () => {
    expect(
      parsePreparedImagePlanJson(
        '<think>plan</think>\n```json\n{"imagePrompt":"Photorealistic tabby cat, no text, no watermark","imageTitle":"ภาพถ่ายแมวสมจริง"}\n```'
      )
    ).toEqual({
      imagePrompt: "Photorealistic tabby cat, no text, no watermark",
      imageTitle: "ภาพถ่ายแมวสมจริง",
    });
    expect(parsePreparedImagePlanJson("Generated cozy desk scene.")).toBeNull();
  });

  it("detects follow-up refinements deterministically when text AI is unavailable", () => {
    const history: ImageGenerationHistoryItem[] = [
      { role: "user", content: "สร้างภาพแมว", isImageGeneration: true },
      {
        role: "assistant",
        content: "",
        isImageGeneration: true,
        imageTitle: "แมวลายสลิดน่ารัก",
        imagePromptUsed: "Cute tabby cat, soft lighting",
      },
    ];

    expect(isFollowUpImageRefinement("ขอสมจริง", history)).toBe(true);
    expect(isFollowUpImageRefinement("make it realistic", history)).toBe(true);
    expect(isFollowUpImageRefinement("สร้างภาพภูเขาไฟฟูจิตอนหิมะตก", history)).toBe(false);
    expect(mergeImagePromptWithHistoryFallback("ขอสมจริง", history)).toBe(
      "Cute tabby cat, soft lighting, ขอสมจริง"
    );
    expect(mergeImagePromptWithHistoryFallback("สร้างภาพภูเขาไฟฟูจิตอนหิมะตก", history)).toBe(
      "สร้างภาพภูเขาไฟฟูจิตอนหิมะตก"
    );
  });

  it("translates negative stroke/outline phrases into positive lineless vocabulary (anti-pink-elephant)", () => {
    const resEn = sanitizePositiveVisualPrompt("Cute 2D flat orange cat, no stroke line");
    expect(resEn.toLowerCase()).not.toContain("stroke");
    expect(resEn.toLowerCase()).not.toContain("outline");
    expect(resEn.toLowerCase()).toContain("lineless flat vector");

    const resRemove = sanitizePositiveVisualPrompt("remove line stroke");
    expect(resRemove.toLowerCase()).not.toContain("stroke");
    expect(resRemove.toLowerCase()).toContain("borderless");

    const resTh = sanitizePositiveVisualPrompt("แมวส้ม 2d flat ไม่เอาเส้นขอบ");
    expect(resTh).not.toContain("เส้นขอบ");
    expect(resTh.toLowerCase()).toContain("lineless flat vector");
  });

  it("edits images directly via POST gen.pollinations.ai/v1/images/edits when source image and API key are provided", async () => {
    let editRequestBody: Record<string, unknown> | null = null;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://gen.pollinations.ai/v1/images/edits") {
        editRequestBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "application/json",
            "x-model-used": "black-forest-labs/flux.2-klein-4b",
          }),
          json: async () => ({
            created: 1766700000,
            data: [
              {
                b64_json: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
                media_type: "image/jpeg",
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateImageWithPollinations(
      "Keep the exact orange-and-white lineless flat cat and replace the blue background with a cozy living room",
      {
        aspectRatio: "1:1",
        apiKey: "sk_edit_test",
        referenceImages: [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==", mimeType: "image/jpeg" }],
        lang: "en",
      }
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(editRequestBody?.model).toBe("black-forest-labs/flux.2-klein-4b");
    expect(editRequestBody?.size).toBe("1024x1024");
    expect(editRequestBody?.response_format).toBe("b64_json");
    expect(editRequestBody?.image).toEqual([
      { image_url: "data:image/jpeg;base64,/9j/4AAQSkZJRg==" },
    ]);
    expect(res.endpointUsed).toBe("gen_edit");
    expect(res.modelUsed).toBe("pollinations/black-forest-labs/flux.2-klein-4b");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (FLUX.2 Klein 4B)");
    expect(res.images[0].dataUrl).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("falls back across edit models (flux.2-klein-4b -> mai-image-2.7-flash) on transient 503", async () => {
    const modelsTried: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://gen.pollinations.ai/v1/images/edits") {
        const parsed = JSON.parse(String(init?.body || "{}")) as { model?: string };
        modelsTried.push(String(parsed.model || ""));
        if (modelsTried.length === 1) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            headers: new Headers({ "content-type": "text/plain" }),
            text: async () => "Busy",
          };
        }
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "application/json",
            "x-model-used": "microsoft/mai-image-2.7-flash",
          }),
          json: async () => ({
            data: [{ b64_json: "iVBORw0KGgo=", media_type: "image/png" }],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await generateImageWithPollinations("Convert cat to lineless flat vector art", {
      apiKey: "sk_edit_test",
      referenceImages: [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQ", mimeType: "image/jpeg" }],
      lang: "en",
    });

    expect(modelsTried).toEqual([
      "black-forest-labs/flux.2-klein-4b",
      "microsoft/mai-image-2.7-flash",
    ]);
    expect(res.endpointUsed).toBe("gen_edit");
    expect(formatModelName(res.modelUsed)).toBe("Pollinations (MAI Image 2.7 Flash)");
  });

  it("sends previous generated image to Gemini Vision planner AND Pollinations /v1/images/edits on follow-up edit", async () => {
    let plannerHadInlineImage = false;
    let editCalledWithPrevImage = false;
    const statusStages: string[] = [];

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("generativelanguage.googleapis.com") && url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({ error: { message: "Imagen API is only accessible to billed users at this time." } }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com") && url.includes("-image")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        const body = JSON.parse(String(init?.body || "{}")) as {
          contents?: Array<{ parts?: Array<{ inlineData?: { data?: string }; text?: string }> }>;
        };
        const parts = body.contents?.[0]?.parts || [];
        plannerHadInlineImage = parts.some((p) => Boolean(p.inlineData?.data));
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
                        mode: "edit",
                        imagePrompt:
                          "Cute orange-and-white tabby cat sitting in a cozy pastel living room with sofa and green plant, lineless flat vector illustration, solid color-block shapes, crisp borderless color edges",
                        editPrompt:
                          "Keep the exact same orange-and-white lineless flat vector cat in the center and replace only the blue background with a cozy pastel living room rendered in matching lineless solid color blocks",
                        imageTitle: "Flat Orange Cat in Living Room",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }
      if (url === "https://gen.pollinations.ai/v1/images/edits") {
        const body = JSON.parse(String(init?.body || "{}")) as {
          image?: Array<{ image_url?: string }>;
        };
        editCalledWithPrevImage = Boolean(
          body.image?.[0]?.image_url?.startsWith("data:image/jpeg;base64,")
        );
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({
            "content-type": "application/json",
            "x-model-used": "black-forest-labs/flux.2-klein-4b",
          }),
          json: async () => ({
            data: [{ b64_json: "iVBORw0KGgo=", media_type: "image/jpeg" }],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await executeAiImageGeneration(
      {
        aiProvider: "gemini",
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_pollinations_key",
        autoFallbackImageToPollinations: true,
      },
      "Change background to living room",
      {
        aspectRatio: "1:1",
        previousGeneratedImage: {
          dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
          mimeType: "image/jpeg",
        },
        history: [
          { role: "user", content: "สร้างภาพแมว 2d flat no stroke line", isImageGeneration: true },
          {
            role: "assistant",
            content: "",
            isImageGeneration: true,
            imageTitle: "2D Flat Orange Cat",
            imagePromptUsed:
              "Cute orange-and-white tabby cat, lineless flat vector illustration, solid pastel blue background",
          },
        ],
        lang: "en",
        onStatus: (ev) => statusStages.push(ev.stage),
      }
    );

    expect(plannerHadInlineImage).toBe(true);
    expect(editCalledWithPrevImage).toBe(true);
    expect(statusStages).toContain("editing_image");
    expect(res.wasImageEdit).toBe(true);
    expect(res.pollinationsEndpointUsed).toBe("gen_edit");
    expect(res.referenceImagesOmitted).toBe(false);
    expect(res.imageTitle).toBe("Flat Orange Cat in Living Room");
    expect(res.images[0].alt).toBe("Flat Orange Cat in Living Room");
    expect(res.images[0].promptUsed?.toLowerCase()).not.toContain("stroke");
  });

  it("preserves prior cat subject on follow-up 'ขอสมจริง' and applies AI-generated localized image title", async () => {
    let plannerRequestBody = "";
    const pollinationsUrls: string[] = [];

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("generativelanguage.googleapis.com") && url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: { message: "Imagen API is only accessible to billed users at this time." },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com") && url.includes("-image")) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: {
              message:
                "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
            },
          }),
        };
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        plannerRequestBody = String(init?.body || "");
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
                        imagePrompt:
                          "Photorealistic close-up photograph of a cute tabby and white cat, ultra-detailed fur, soft natural daylight, DSLR shallow depth of field, no text, no watermark",
                        imageTitle: "ภาพถ่ายแมวลายสลิดสมจริง",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }
      if (url.includes("gen.pollinations.ai/image/")) {
        pollinationsUrls.push(url);
        return createMockImageResponse({ modelHeader: "tongyi-mai/z-image-turbo" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const history: ImageGenerationHistoryItem[] = [
      { role: "user", content: "สร้างภาพแมว", isImageGeneration: true },
      {
        role: "assistant",
        content: "",
        isImageGeneration: true,
        imageTitle: "แมวลายสลิดน่ารัก",
        imagePromptUsed: "Cute tabby and white cat illustration, pastel pink background, no text, no watermark",
      },
    ];

    const res = await executeAiImageGeneration(
      {
        aiProvider: "gemini",
        geminiApiKey: "free-tier-key",
        pollinationsApiKey: "sk_pollinations_key",
        autoFallbackImageToPollinations: true,
      },
      "ขอสมจริง",
      {
        aspectRatio: "1:1",
        history,
        lang: "th",
      }
    );

    expect(plannerRequestBody).toContain("Cute tabby and white cat illustration");
    expect(plannerRequestBody).toContain("ขอสมจริง");
    expect(pollinationsUrls).toHaveLength(1);
    expect(decodeURIComponent(pollinationsUrls[0])).toContain("Photorealistic close-up photograph of a cute tabby");
    expect(res.imageTitle).toBe("ภาพถ่ายแมวลายสลิดสมจริง");
    expect(res.images[0].alt).toBe("ภาพถ่ายแมวลายสลิดสมจริง");
    expect(res.images[0].promptUsed).toContain("Photorealistic close-up photograph of a cute tabby");
  });
});
