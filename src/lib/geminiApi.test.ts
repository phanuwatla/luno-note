import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  isModelExhausted,
  markModelExhausted,
  clearExhaustedModels,
  clearTransientBusyModels,
  fetchAvailableModels,
} from "@/lib/geminiApi";

describe("geminiApi quota tracking and model selection", () => {
  let mockStorage: Record<string, string> = {};

  beforeEach(() => {
    clearTransientBusyModels();
    mockStorage = {};
    const storageMock = {
      getItem: (key: string) => mockStorage[key] || null,
      setItem: (key: string, val: string) => {
        mockStorage[key] = String(val);
      },
      removeItem: (key: string) => {
        delete mockStorage[key];
      },
      clear: () => {
        mockStorage = {};
      },
    };

    Object.defineProperty(window, "localStorage", {
      value: storageMock,
      writable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: storageMock,
      writable: true,
    });

    clearExhaustedModels();
  });

  it("marks a model as exhausted and detects it correctly", () => {
    expect(isModelExhausted("gemini-2.5-flash")).toBe(false);
    markModelExhausted("gemini-2.5-flash");
    expect(isModelExhausted("gemini-2.5-flash")).toBe(true);
    expect(isModelExhausted("gemini-2.5-pro")).toBe(false);
  });

  it("clears exhausted models properly", () => {
    markModelExhausted("gemini-2.5-flash");
    expect(isModelExhausted("gemini-2.5-flash")).toBe(true);
    clearExhaustedModels();
    expect(isModelExhausted("gemini-2.5-flash")).toBe(false);
  });

  it("returns available models with isExhausted flag set", async () => {
    markModelExhausted("gemini-1.5-flash");
    const models = await fetchAvailableModels("");
    const flash15 = models.find((m) => m.id === "gemini-1.5-flash");
    const flash25 = models.find((m) => m.id === "gemini-2.5-flash");

    expect(flash15).toBeDefined();
    expect(flash15?.isExhausted).toBe(true);
    expect(flash25).toBeDefined();
    expect(flash25?.isExhausted).toBe(false);
  });

  it("distinguishes specialized models from main models", async () => {
    const { isSpecializedModel, STANDARD_MAIN_MODELS, saveStoredSpecializedModels, getAutoModelCandidates } = await import("@/lib/geminiApi");

    // Standard main models should not be specialized
    STANDARD_MAIN_MODELS.forEach((m) => {
      expect(isSpecializedModel(m)).toBe(false);
    });

    // Experimental / thinking / snapshot models should be recognized as specialized
    expect(isSpecializedModel("gemini-2.0-flash-thinking-exp-01-21")).toBe(true);
    expect(isSpecializedModel("gemini-1.5-flash-8b")).toBe(true);
    expect(isSpecializedModel("gemini-2.0-pro-exp-02-05")).toBe(true);
    expect(isSpecializedModel("gemini-1.5-flash-001")).toBe(true);
    expect(isSpecializedModel("learnlm-1.5-pro-experimental")).toBe(true);

    // Stored specialized models should be included in auto candidates
    saveStoredSpecializedModels(["gemini-1.5-flash-8b", "gemini-2.0-flash-thinking-exp"]);
    const autoCandidates = getAutoModelCandidates();
    expect(autoCandidates).toContain("gemini-1.5-flash-8b");
    expect(autoCandidates).toContain("gemini-2.0-flash-thinking-exp");
  });

  it("cleanAiOutputText preserves and normalizes markdown checklists and strips code blocks", async () => {
    const { cleanAiOutputText } = await import("@/lib/geminiApi");

    // Standard checklist preserved
    const standardChecklist = "- [ ] Task 1\n- [x] Task 2\n- [ ] Task 3";
    expect(cleanAiOutputText(standardChecklist)).toBe(standardChecklist);

    // Strips wrapping code blocks
    const fencedChecklist = "```markdown\n- [ ] Task 1\n- [ ] Task 2\n```";
    expect(cleanAiOutputText(fencedChecklist)).toBe("- [ ] Task 1\n- [ ] Task 2");

    // Normalizes * [ ] and [ ] to - [ ]
    const rawChecklist = "* [ ] Buy milk\n* [x] Walk dog\n[ ] Read book";
    expect(cleanAiOutputText(rawChecklist)).toBe("- [ ] Buy milk\n- [x] Walk dog\n- [ ] Read book");

    // Does not truncate multi-line text with quotes inside
    const checklistWithQuote = '- [ ] Read "Atomic Habits" book\n- [ ] Write summary';
    expect(cleanAiOutputText(checklistWithQuote)).toBe('- [ ] Read "Atomic Habits" book\n- [ ] Write summary');

    // Preserves HTML styling spans (color, font-family, font-size) without truncating to internal style quotes
    const styledHtmlSpan = '<span style="color: rgb(38, 162, 149);"><span style="font-family: Sriracha, cursive, sans-serif;"><span style="font-size: 24px;">ไฟล์</span></span></span>';
    expect(cleanAiOutputText(styledHtmlSpan)).toBe(styledHtmlSpan);

    // Decodes entity-escaped spans
    const escapedSpan = '&lt;span style="color: red"&gt;ข้อความ&lt;/span&gt;';
    expect(cleanAiOutputText(escapedSpan)).toBe('<span style="color: red">ข้อความ</span>');
  });

  it("buildAiActionPrompt and cleanAiOutputText adapt output formatting for plain text (.txt) files", async () => {
    const { buildAiActionPrompt, cleanAiOutputText } = await import("@/lib/geminiApi");

    const mdPrompt = buildAiActionPrompt("translate", "- [ ] Task 1", "markdown");
    expect(mdPrompt).toContain("Markdown");
    expect(mdPrompt).toContain("- [ ]");

    const plainPrompt = buildAiActionPrompt("translate", "Overview\n--------\n- Prep Time: 15 mins", "plain");
    expect(plainPrompt).toContain("plain text (.txt)");
    expect(plainPrompt).toContain("PURE PLAIN TEXT");
    expect(plainPrompt).toContain("Do not add Markdown or HTML formatting");

    // Plain-text cleaning must NOT convert [ ]/[x] into Markdown checklists or decode HTML tags
    const plainChecklistLike = "[x] Done item\n[ ] Pending item\n&lt;span style=\"color: red\"&gt;literal&lt;/span&gt;";
    expect(cleanAiOutputText(plainChecklistLike, "plain")).toBe(plainChecklistLike);

    // Strips wrapping ```txt fences
    const fencedPlain = "```txt\nOverview\n--------\n- Prep Time: 15 mins\n```";
    expect(cleanAiOutputText(fencedPlain, "plain")).toBe("Overview\n--------\n- Prep Time: 15 mins");

    // Does not truncate multi-line plain text that contains a quoted phrase
    const multiLineWithQuote = 'Title\nNotes about "Truffle Cream"\nDone';
    expect(cleanAiOutputText(multiLineWithQuote, "plain")).toBe(multiLineWithQuote);
  });

  it("generates image via Gemini native generateContent using x-goog-api-key header", async () => {
    const { generateImageWithGemini } = await import("@/lib/geminiApi");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: "Here is your sunset mountain illustration." },
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await generateImageWithGemini("test-secret-key", "Sunset over mountains", {
        aspectRatio: "16:9",
        lang: "en",
      });

      expect(res.images).toHaveLength(1);
      expect(res.images[0].dataUrl).toMatch(/^data:image\/png;base64,/);
      expect(res.images[0].aspectRatio).toBe("16:9");
      expect(res.text).toBe("Here is your sunset mountain illustration.");
      expect(res.modelUsed).toBe("gemini-2.5-flash-image");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0];
      expect(String(calledUrl)).not.toContain("test-secret-key");
      expect(calledInit.headers["x-goog-api-key"]).toBe("test-secret-key");
      const sentBody = JSON.parse(calledInit.body);
      expect(sentBody.generationConfig.responseModalities).toEqual(["TEXT", "IMAGE"]);
      expect(sentBody.generationConfig.imageConfig.aspectRatio).toBe("16:9");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("retries without imageConfig when model rejects imageConfig and falls back to Imagen predict when needed", async () => {
    const { generateImageWithGemini, STANDARD_IMAGE_MODELS } = await import("@/lib/geminiApi");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            predictions: [
              {
                bytesBase64Encoded: "AAAA",
                mimeType: "image/jpeg",
              },
            ],
          }),
        };
      }
      return {
        ok: false,
        status: 404,
        statusText: "Not Found",
        json: async () => ({ error: { message: "Model not found" } }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await generateImageWithGemini("test-key", "Minimalist desk setup", {
        aspectRatio: "4:3",
        lang: "en",
      });

      expect(res.images).toHaveLength(1);
      expect(res.images[0].dataUrl).toBe("data:image/jpeg;base64,AAAA");
      expect(res.modelUsed).toBe(STANDARD_IMAGE_MODELS.find((m) => m.includes("imagen")));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("throws GeminiFreeTierImageError (not generic quota exceeded) when Free Tier returns limit: 0 and billed-users-only", async () => {
    const { generateImageWithGemini, GeminiFreeTierImageError } = await import("@/lib/geminiApi");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(":predict")) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({
            error: {
              message: "Imagen API is only accessible to billed users at this time.",
            },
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
              "You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-2.5-flash-image",
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      await expect(
        generateImageWithGemini("free-tier-key", "Cute robot", { lang: "th" })
      ).rejects.toBeInstanceOf(GeminiFreeTierImageError);

      // Should fail fast after checking 1 Gemini image model + 1 Imagen model (not all 7)
      expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(2);
      // Should NOT falsely mark model as temporarily exhausted
      expect(isModelExhausted("gemini-2.5-flash-image")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("still reports real quota exceeded (not Free Tier error) when Paid Tier hits a non-zero rate limit", async () => {
    const { generateImageWithGemini, GeminiFreeTierImageError } = await import("@/lib/geminiApi");

    const fetchMock = vi.fn(async () => ({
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

    try {
      let caught: unknown;
      try {
        await generateImageWithGemini("paid-key", "Cute robot", { lang: "en" });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(GeminiFreeTierImageError);
      expect((caught as Error).message).toContain("quota exceeded");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("marks only models supported by the API key as isSupported=true and disables the rest", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        models: [
          {
            name: "models/gemini-2.5-flash",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/gemini-2.0-flash",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/gemini-2.0-flash-lite",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/embedding-001",
            supportedGenerationMethods: ["embedContent"],
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const models = await fetchAvailableModels("valid-key");
      const pro25 = models.find((m) => m.id === "gemini-2.5-pro");
      const flash25 = models.find((m) => m.id === "gemini-2.5-flash");
      const flash20 = models.find((m) => m.id === "gemini-2.0-flash");
      const lite20 = models.find((m) => m.id === "gemini-2.0-flash-lite");
      const flash15 = models.find((m) => m.id === "gemini-1.5-flash");

      expect(pro25?.isSupported).toBe(false);
      expect(flash25?.isSupported).toBe(true);
      expect(flash20?.isSupported).toBe(true);
      expect(lite20?.isSupported).toBe(true);
      expect(flash15?.isSupported).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("marks all models as unsupported when API key is invalid (401/403)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      json: async () => ({ error: { message: "API key not valid" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const models = await fetchAvailableModels("bad-key");
      expect(models.length).toBeGreaterThan(0);
      expect(models.every((m) => m.isSupported === false)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the exact configured model first and steps down to a lower-tier model on quota exhaustion", async () => {
    const { runGeminiChatHistory, saveStoredSupportedModels } = await import("@/lib/geminiApi");

    saveStoredSupportedModels([
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
    ]);

    const calledModels: string[] = [];
    const downgradeEvents: Array<{ fromModel: string; toModel: string }> = [];
    const onDowngrade = (e: Event) => {
      downgradeEvents.push((e as CustomEvent).detail);
    };
    window.addEventListener("luno_gemini_model_downgraded", onDowngrade);

    const fetchMock = vi.fn(async (url: string) => {
      const match = String(url).match(/\/models\/([^:]+):generateContent/);
      const model = match?.[1] || "";
      calledModels.push(model);

      if (model === "gemini-2.0-flash") {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({
            error: { message: "Quota exceeded for metric: requests_per_minute" },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "Fallback success" }] } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "gemini-2.0-flash"
      );

      // Should call the selected model first, then step DOWN to gemini-2.0-flash-lite (NOT jump up to 2.5-pro)
      expect(calledModels).toEqual(["gemini-2.0-flash", "gemini-2.0-flash-lite"]);
      expect(res.modelUsed).toBe("gemini-2.0-flash-lite");
      expect(res.downgradedFrom).toBe("gemini-2.0-flash");
      expect(res.downgradeReason).toBe("quota");
      expect(isModelExhausted("gemini-2.0-flash")).toBe(true);
      expect(downgradeEvents).toEqual([
        { fromModel: "gemini-2.0-flash", toModel: "gemini-2.0-flash-lite" },
      ]);
    } finally {
      window.removeEventListener("luno_gemini_model_downgraded", onDowngrade);
      vi.unstubAllGlobals();
    }
  });

  it("formats -latest aliases distinctly and ranks them above 2.0 models", async () => {
    const { formatModelName, getGeminiModelTierScore } = await import("@/lib/geminiApi");

    expect(formatModelName("gemini-pro-latest")).toBe("Gemini Pro (Latest)");
    expect(formatModelName("gemini-flash-latest")).toBe("Gemini Flash (Latest)");
    expect(formatModelName("gemini-flash-lite-latest")).toBe("Gemini Flash Lite (Latest)");
    expect(formatModelName("gemini-2.0-flash-lite")).toBe("Gemini 2.0 Flash Lite");
    expect(formatModelName("llama3.2:latest")).toBe("llama3.2:latest");

    expect(getGeminiModelTierScore("gemini-pro-latest")).toBeGreaterThan(
      getGeminiModelTierScore("gemini-flash-latest")
    );
    expect(getGeminiModelTierScore("gemini-flash-latest")).toBeGreaterThan(
      getGeminiModelTierScore("gemini-flash-lite-latest")
    );
    expect(getGeminiModelTierScore("gemini-flash-lite-latest")).toBeGreaterThan(
      getGeminiModelTierScore("gemini-2.0-flash")
    );
  });

  it("reports temporary server fallback without permanently disabling or changing the selected model on 503", async () => {
    const { runGeminiChatHistory, saveStoredSupportedModels } = await import("@/lib/geminiApi");

    saveStoredSupportedModels(["gemini-flash-latest", "gemini-flash-lite-latest"]);

    const downgradeEvents: unknown[] = [];
    const onDowngrade = (e: Event) => {
      downgradeEvents.push((e as CustomEvent).detail);
    };
    window.addEventListener("luno_gemini_model_downgraded", onDowngrade);

    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("gemini-flash-latest:generateContent")) {
        return {
          ok: false,
          status: 503,
          statusText: "Service Unavailable",
          json: async () => ({ error: { message: "The model is overloaded." } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "Temporary fallback ok" }] } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hi",
        undefined,
        "smart",
        "en",
        "gemini-flash-latest"
      );

      expect(res.modelUsed).toBe("gemini-flash-lite-latest");
      expect(res.downgradedFrom).toBe("gemini-flash-latest");
      expect(res.downgradeReason).toBe("server");
      expect(isModelExhausted("gemini-flash-latest")).toBe(false);
      expect(downgradeEvents).toHaveLength(0);
    } finally {
      window.removeEventListener("luno_gemini_model_downgraded", onDowngrade);
      vi.unstubAllGlobals();
    }
  });

  it("skips an already-exhausted configured model and picks the next lower-tier active model", async () => {
    const { resolvePreferredGeminiModels, saveStoredSupportedModels, pickLowerTierAvailableModel } = await import(
      "@/lib/geminiApi"
    );

    saveStoredSupportedModels([
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
    ]);
    markModelExhausted("gemini-2.5-flash");

    const candidates = resolvePreferredGeminiModels("gemini-2.5-flash");
    expect(candidates[0]).toBe("gemini-2.0-flash");
    expect(candidates[1]).toBe("gemini-2.0-flash-lite");

    const picked = pickLowerTierAvailableModel("gemini-2.5-flash", [
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", isExhausted: false, isSupported: true },
      { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", isExhausted: true, isSupported: true },
      { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", isExhausted: false, isSupported: true },
      { id: "gemini-2.0-flash-lite", name: "Gemini 2.0 Flash Lite", isExhausted: false, isSupported: true },
    ]);
    expect(picked).toBe("gemini-2.0-flash");
  });

  it("prefers fast Flash models in Auto mode while honoring explicit Pro model selection", async () => {
    const { getAutoModelCandidates, resolvePreferredGeminiModels, saveStoredSupportedModels } = await import(
      "@/lib/geminiApi"
    );

    saveStoredSupportedModels([
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
    ]);

    const smartAuto = getAutoModelCandidates("smart");
    expect(smartAuto[0]).toBe("gemini-2.5-flash");

    const explicitPro = resolvePreferredGeminiModels("gemini-2.5-pro", "smart");
    expect(explicitPro[0]).toBe("gemini-2.5-pro");
  });

  it("applies adaptive thinkingBudget for Gemini 2.5 models and omits thinkingConfig for 2.0 models", async () => {
    const { buildGeminiGenerationConfig } = await import("@/lib/geminiApi");

    // Simple prompt on 2.5-flash -> instant (0 thinking budget)
    expect(
      buildGeminiGenerationConfig({
        model: "gemini-2.5-flash",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "adaptive_chat",
        promptHint: { promptText: "สวัสดีครับ เปลี่ยนเป็นโหมดมืดหน่อย" },
      })
    ).toEqual({
      temperature: 0.3,
      thinkingConfig: { thinkingBudget: 0 },
    });

    // Complex analytical prompt on 2.5-flash -> bounded light reasoning (1024)
    expect(
      buildGeminiGenerationConfig({
        model: "gemini-2.5-flash",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "adaptive_chat",
        promptHint: { promptText: "ช่วยวิเคราะห์ละเอียดและเปรียบเทียบข้อดีข้อเสียของสถาปัตยกรรมนี้" },
      })
    ).toEqual({
      temperature: 0.3,
      thinkingConfig: { thinkingBudget: 1024 },
    });

    // Pro models require >= 128 budget
    expect(
      buildGeminiGenerationConfig({
        model: "gemini-2.5-pro",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "instant",
      })
    ).toEqual({
      temperature: 0.3,
      thinkingConfig: { thinkingBudget: 128 },
    });

    // Gemini 3 uses thinkingLevel (never thinkingBudget)
    expect(
      buildGeminiGenerationConfig({
        model: "gemini-3-flash-preview",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "adaptive_chat",
        promptHint: { promptText: "สวัสดี" },
      })
    ).toEqual({
      temperature: 0.3,
      thinkingConfig: { thinkingLevel: "minimal" },
    });

    expect(
      buildGeminiGenerationConfig({
        model: "gemini-3-pro",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "instant",
      })
    ).toEqual({
      temperature: 0.3,
      thinkingConfig: { thinkingLevel: "low" },
    });

    // Gemini 2.0 does not support thinkingConfig
    expect(
      buildGeminiGenerationConfig({
        model: "gemini-2.0-flash",
        baseConfig: { temperature: 0.3 },
        thinkingMode: "instant",
      })
    ).toEqual({
      temperature: 0.3,
    });
  });

  it("extracts array error payloads on SSE endpoints and adapts thinkingConfig on the same model without cascading", async () => {
    const { extractGeminiErrorMessage, runGeminiChatHistory } = await import("@/lib/geminiApi");

    expect(
      extractGeminiErrorMessage([{ error: { code: 400, message: "thinkingBudget not supported, use thinkingLevel" } }], "fallback")
    ).toBe("thinkingBudget not supported, use thinkingLevel");

    const capturedBodies: Array<Record<string, unknown>> = [];
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calledUrls.push(String(url));
      const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      capturedBodies.push(parsed);
      if (capturedBodies.length === 1) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => [{ error: { code: 400, message: "thinkingBudget is not supported; use thinkingLevel" } }],
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "Adapted cleanly!" }] } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hi",
        undefined,
        "fast",
        "en",
        "gemini-flash-latest",
        undefined,
        undefined,
        () => {}
      );

      // Should retry on the EXACT SAME model (gemini-flash-latest) with thinkingLevel, not cascade to other models
      expect(calledUrls).toHaveLength(2);
      expect(calledUrls[0]).toContain("gemini-flash-latest:streamGenerateContent?alt=sse");
      expect(calledUrls[1]).toContain("gemini-flash-latest:streamGenerateContent?alt=sse");
      expect((capturedBodies[1].generationConfig as Record<string, unknown>)?.thinkingConfig).toEqual({
        thinkingLevel: "minimal",
      });
      expect(res.result).toBe("Adapted cleanly!");
      expect(res.modelUsed).toBe("gemini-flash-latest");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("streams Gemini SSE chunks incrementally, hides thought parts, and skips redundant round 2 on direct action calls with text", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    const encoder = new TextEncoder();
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"hidden chain","thought":true}]}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"เรียบร้อยครับ "}]}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"เปลี่ยนเป็นโหมดมืดแล้ว"},{"functionCall":{"name":"update_app_settings","args":{"updates":{"colorScheme":"dark"}}}}]}}]}\n\n'
          )
        );
        controller.close();
      },
    });

    const fetchMock = vi.fn(async (url: string) => {
      expect(String(url)).toContain(":streamGenerateContent?alt=sse");
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sseStream,
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const streamed: string[] = [];
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "เปลี่ยนเป็นโหมดมืด",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: true },
        (visible) => streamed.push(visible)
      );

      // Single round-trip! No redundant Round 2 because text + direct control tool already arrived
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(streamed).toEqual(["เรียบร้อยครับ", "เรียบร้อยครับ เปลี่ยนเป็นโหมดมืดแล้ว"]);
      expect(res.result).toBe("เรียบร้อยครับ เปลี่ยนเป็นโหมดมืดแล้ว");
      expect(res.proposedActions).toEqual([
        { type: "update_app_settings", payload: { updates: { colorScheme: "dark" } } },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("emits real-time status events across analysis, tool execution, and reply drafting", async () => {
    const { runGeminiChatHistory, mapAiStatusEventToTranslation } = await import("@/lib/geminiApi");

    expect(mapAiStatusEventToTranslation({ stage: "tool", toolName: "update_app_settings" })).toEqual({
      key: "lunoAi.statusToolUpdateSettings",
      isToolStep: true,
    });
    expect(mapAiStatusEventToTranslation({ stage: "tool", toolName: "search_workspace_notes" })).toEqual({
      key: "lunoAi.statusToolSearchNotes",
      isToolStep: true,
    });

    let callNum = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        callNum += 1;
        if (callNum === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    role: "model",
                    parts: [
                      {
                        functionCall: {
                          name: "update_app_settings",
                          args: { updates: { colorScheme: "dark" } },
                        },
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { role: "model", parts: [{ text: "Switched to dark mode." }] } }],
          }),
        };
      })
    );

    try {
      const stages: string[] = [];
      await runGeminiChatHistory(
        "test-key",
        [],
        "Switch to dark mode",
        undefined,
        "smart",
        "en",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: true },
        undefined,
        (evt) => stages.push(evt.stage === "tool" ? `tool:${evt.toolName}` : evt.stage)
      );

      expect(stages).toEqual([
        "analyzing_request",
        "tool:update_app_settings",
        "writing_reply",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("suppresses speculative Round-0 preamble text before a lookup/browser tool call so UI never flashes and restarts", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    const encoder = new TextEncoder();
    let fetchRound = 0;
    const fetchMock = vi.fn(async () => {
      fetchRound += 1;
      if (fetchRound === 1) {
        const sseRound1 = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"เดี๋ยวผมตรวจสอบโน้ตทั้งหมดให้สักครู่นะครับ"}]}}]}\n\n'
              )
            );
            controller.enqueue(
              encoder.encode(
                'data: {"candidates":[{"content":{"role":"model","parts":[{"functionCall":{"name":"extract_pending_tasks","args":{}}}]}}]}\n\n'
              )
            );
            controller.close();
          },
        });
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "text/event-stream" }),
          body: sseRound1,
        };
      }
      const sseRound2 = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"สรุปงานที่ค้างทั้งหมด: "}]}}]}\n\n'
            )
          );
          controller.enqueue(
            encoder.encode(
              'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"มี 1 รายการครับ"}]}}]}\n\n'
            )
          );
          controller.close();
        },
      });
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sseRound2,
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const streamed: string[] = [];
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "สรุปงานที่ค้างทั้งหมด",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        undefined,
        {
          actionsEnabled: true,
          agentMode: true,
          extractPendingTasks: () => ({
            totalPending: 1,
            totalCompleted: 0,
            scannedNotesCount: 1,
            byNote: [
              {
                noteId: "n1",
                fileName: "tasks.md",
                folderPath: "",
                pendingTasks: ["ส่งรายงาน"],
                completedCount: 0,
              },
            ],
          }),
        },
        (visible) => streamed.push(visible)
      );

      expect(fetchMock).toHaveBeenCalledTimes(2);
      // Throwaway Round-0 preamble must NEVER reach onToken
      expect(streamed.some((chunk) => chunk.includes("สักครู่"))).toBe(false);
      expect(streamed[streamed.length - 1]).toBe("สรุปงานที่ค้างทั้งหมด: มี 1 รายการครับ");
      expect(res.result).toBe("สรุปงานที่ค้างทั้งหมด: มี 1 รายการครับ");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("passes agentMode flag to openBrowserSearchOrUrl so Normal mode jumps directly while Agent mode runs step-by-step", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    const observedAgentModes: boolean[] = [];
    for (const isAgent of [false, true]) {
      let round = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          round += 1;
          if (round === 1) {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [
                  {
                    content: {
                      role: "model",
                      parts: [
                        {
                          functionCall: {
                            name: "browser_open_and_search",
                            args: { url: "https://www.youtube.com", query: "นาฬิกาทราย" },
                          },
                        },
                      ],
                    },
                  },
                ],
              }),
            };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [{ content: { role: "model", parts: [{ text: "Done" }] } }],
            }),
          };
        })
      );

      try {
        await runGeminiChatHistory(
          "test-key",
          [],
          "เปิดยูทูปค้นหานาฬิกาทราย",
          undefined,
          "smart",
          "th",
          "gemini-2.5-flash",
          undefined,
          {
            actionsEnabled: true,
            agentMode: isAgent,
            openBrowserSearchOrUrl: async (p) => {
              observedAgentModes.push(Boolean(p.agentMode));
              return { ok: true, url: "https://www.youtube.com/results?search_query=test", openedInSplit: true };
            },
          }
        );
      } finally {
        vi.unstubAllGlobals();
      }
    }

    expect(observedAgentModes).toEqual([false, true]);
  });

  it("downgrades thinkingLevel from minimal to low on HTTP 400 instead of dropping thinkingConfig into slow server default", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    const capturedBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        capturedBodies.push(parsed);
        if (capturedBodies.length === 1) {
          return {
            ok: false,
            status: 400,
            statusText: "Bad Request",
            json: async () => [{ error: { code: 400, message: "thinkingLevel minimal is not supported" } }],
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Fast low-thinking reply!" }] } }],
          }),
        };
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "gemini-4-hydrogen-test",
        undefined,
        { actionsEnabled: false },
        () => {}
      );
      expect(capturedBodies).toHaveLength(2);
      expect((capturedBodies[0].generationConfig as Record<string, unknown>)?.thinkingConfig).toEqual({
        thinkingLevel: "minimal",
      });
      expect((capturedBodies[1].generationConfig as Record<string, unknown>)?.thinkingConfig).toEqual({
        thinkingLevel: "low",
      });
      expect(res.result).toBe("Fast low-thinking reply!");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("places overloaded 503/504 models on temporary cooldown so the next request skips straight to a healthy model", async () => {
    const { runGeminiChatHistory, clearTransientBusyModels } = await import("@/lib/geminiApi");
    clearTransientBusyModels();

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calledUrls.push(String(url));
        if (String(url).includes("gemini-2.5-pro")) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            json: async () => ({ error: { code: 503, message: "Model overloaded" } }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Quick reply!" }] } }],
          }),
        };
      })
    );

    try {
      // Turn 1: gemini-2.5-pro returns 503 -> switches to fallback flash and caches cooldown
      const res1 = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "gemini-2.5-pro",
        undefined,
        { actionsEnabled: false }
      );
      expect(res1.result).toBe("Quick reply!");
      expect(calledUrls.some((u) => u.includes("gemini-2.5-pro"))).toBe(true);

      // Turn 2: must skip gemini-2.5-pro immediately without wasting another 503 round-trip
      calledUrls.length = 0;
      const res2 = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello again",
        undefined,
        "smart",
        "en",
        "gemini-2.5-pro",
        undefined,
        { actionsEnabled: false }
      );
      expect(res2.result).toBe("Quick reply!");
      expect(calledUrls).toHaveLength(1);
      expect(calledUrls[0]).not.toContain("gemini-2.5-pro");
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
    }
  });

  it("skips models returning HTTP 400 'Developer instruction is not enabled for this model' and falls back cleanly in Auto mode", async () => {
    const { runGeminiChatHistory, saveStoredSupportedModels } = await import("@/lib/geminiApi");
    saveStoredSupportedModels(["gemini-4-special-flash", "gemini-2.5-flash"]);

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calledUrls.push(String(url));
        if (String(url).includes("gemini-4-special-flash")) {
          return {
            ok: false,
            status: 400,
            statusText: "Bad Request",
            json: async () => ({
              error: { code: 400, message: "Developer instruction is not enabled for this model" },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Fallback model worked!" }] } }],
          }),
        };
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(res.result).toBe("Fallback model worked!");
      expect(res.modelUsed).toBe("gemini-2.5-flash");
      expect(calledUrls[0]).toContain("gemini-4-special-flash");
      expect(calledUrls[1]).toContain("gemini-2.5-flash");

      // Next request in Auto mode must not touch the incompatible model again
      calledUrls.length = 0;
      const res2 = await runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดีอีกครั้ง",
        undefined,
        "smart",
        "th",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(res2.result).toBe("Fallback model worked!");
      expect(calledUrls).toHaveLength(1);
      expect(calledUrls[0]).toContain("gemini-2.5-flash");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("pins the fast healthy Auto failover model for subsequent turns so congested primary models are skipped", async () => {
    const { runGeminiChatHistory, saveStoredSupportedModels, clearTransientBusyModels } = await import(
      "@/lib/geminiApi"
    );
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-3.6-flash", "gemini-2.5-flash"]);

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calledUrls.push(String(url));
        if (String(url).includes("gemini-3.6-flash")) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            json: async () => ({ error: { code: 503, message: "Model busy" } }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Fast sticky reply!" }] } }],
          }),
        };
      })
    );

    try {
      const res1 = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(res1.modelUsed).toBe("gemini-2.5-flash");

      // Subsequent turn starts immediately on the pinned fast model in 1 fetch call
      calledUrls.length = 0;
      const res2 = await runGeminiChatHistory(
        "test-key",
        [],
        "Second turn",
        undefined,
        "smart",
        "en",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(res2.modelUsed).toBe("gemini-2.5-flash");
      expect(calledUrls).toHaveLength(1);
      expect(calledUrls[0]).toContain("gemini-2.5-flash");
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
    }
  });

  it("caps 404 model discovery to fast Flash models first instead of looping endlessly through Pro and Preview models", async () => {
    const { runGeminiChatHistory, saveStoredSupportedModels, clearTransientBusyModels } = await import(
      "@/lib/geminiApi"
    );
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-old-a-flash", "gemini-old-b-flash"]);

    const calledUrls: string[] = [];
    let discoveryCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.endsWith("/v1beta/models")) {
          discoveryCalls += 1;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              models: [
                { name: "models/gemini-3-pro-preview", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.0-flash", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
              ],
            }),
          };
        }
        if (u.includes("gemini-old-")) {
          return {
            ok: false,
            status: 404,
            statusText: "Not Found",
            json: async () => ({ error: { code: 404, message: "Model not found" } }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Recovered via Flash!" }] } }],
          }),
        };
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(discoveryCalls).toBe(1);
      expect(res.result).toBe("Recovered via Flash!");
      // Must pick healthy Flash model first, NOT slow gemini-3-pro-preview or gemini-2.5-pro
      expect(res.modelUsed).toBe("gemini-2.5-flash");
      expect(calledUrls.some((u) => u.includes("gemini-3-pro-preview"))).toBe(false);
      expect(calledUrls.some((u) => u.includes("gemini-2.5-pro"))).toBe(false);
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
    }
  });

  it("isolates background title generation so it avoids chat model collision and never hijacks Auto model or poisons quota state", async () => {
    const {
      runGeminiTitleGeneration,
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
      isModelExhausted,
      isModelTemporarilyBusy,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

    const downgradeEvents: unknown[] = [];
    const onDowngrade = (e: Event) => downgradeEvents.push((e as CustomEvent).detail);
    window.addEventListener("luno_gemini_model_downgraded", onDowngrade);

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        calledUrls.push(u);
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Quick Reply" }] } }],
          }),
        };
      })
    );

    try {
      // 1. Title generation on pinned gemini-2.5-flash prefers fast lite sibling to avoid burst collision
      await runGeminiTitleGeneration("test-key", "Generate title", "en", "gemini-2.5-flash");
      expect(calledUrls[0]).toContain("gemini-2.5-flash-lite");
      expect(downgradeEvents).toHaveLength(0);

      // 2. Title generation in Auto mode succeeds on flash-lite, but must NOT hijack Auto chat model
      calledUrls.length = 0;
      await runGeminiTitleGeneration("test-key", "Generate title", "en", "auto");
      expect(calledUrls[0]).toContain("gemini-2.5-flash-lite");

      calledUrls.length = 0;
      const chatRes = await runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "auto",
        undefined,
        { actionsEnabled: false }
      );
      expect(chatRes.modelUsed).toBe("gemini-2.5-flash");
      expect(calledUrls[0]).toContain("gemini-2.5-flash");

      // 3. Burst 429/503 on background title generation must NOT poison shared quota/busy caches
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({ error: { code: 429, message: "Quota exceeded" } }),
        }))
      );
      await expect(
        runGeminiTitleGeneration("test-key", "Generate title", "en", "auto")
      ).rejects.toThrow();
      expect(isModelExhausted("gemini-2.5-flash-lite")).toBe(false);
      expect(isModelExhausted("gemini-2.5-flash")).toBe(false);
      expect(isModelTemporarilyBusy("gemini-2.5-flash-lite")).toBe(false);
    } finally {
      window.removeEventListener("luno_gemini_model_downgraded", onDowngrade);
      clearTransientBusyModels();
      vi.unstubAllGlobals();
    }
  });

  it("steps down to minimal positive thinkingBudget (budget_min) instead of unbounded default thinking when Budget 0 is rejected", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    const capturedBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        capturedBodies.push(parsed);
        if (capturedBodies.length === 1) {
          return {
            ok: false,
            status: 400,
            statusText: "Bad Request",
            json: async () => [
              { error: { code: 400, message: "Budget 0 is invalid. This model only works in thinking mode." } },
            ],
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Bounded thinking ok!" }] } }],
          }),
        };
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hi",
        undefined,
        "smart",
        "en",
        "gemini-2.5-flash-thinking-test",
        undefined,
        { actionsEnabled: false },
        () => {}
      );
      expect(capturedBodies).toHaveLength(2);
      expect((capturedBodies[0].generationConfig as Record<string, unknown>)?.thinkingConfig).toEqual({
        thinkingBudget: 0,
      });
      expect((capturedBodies[1].generationConfig as Record<string, unknown>)?.thinkingConfig).toEqual({
        thinkingBudget: 128,
      });
      expect(res.result).toBe("Bounded thinking ok!");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("includes gemini-2.5-flash-lite in default Auto candidates ahead of legacy 2.0/1.5 models", async () => {
    const { getAutoModelCandidates, clearStoredSupportedModels } = await import("@/lib/geminiApi");
    clearStoredSupportedModels();

    const smartAuto = getAutoModelCandidates("smart");
    expect(smartAuto[0]).toBe("gemini-2.5-flash");
    expect(smartAuto[1]).toBe("gemini-2.5-flash-lite");
    expect(smartAuto.slice(0, 4)).not.toContain("gemini-1.5-flash");

    const fastAuto = getAutoModelCandidates("fast");
    expect(fastAuto[0]).toBe("gemini-2.5-flash-lite");
  });

  it("executes inline generate_image tool during compound chat turns and returns both text and generated images", async () => {
    const { runGeminiChatHistory } = await import("@/lib/geminiApi");

    let round = 0;
    const generateImageSpy = vi.fn(async (params: { prompt: string; aspectRatio?: string }) => ({
      ok: true,
      images: [
        {
          id: "inline-img-1",
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
          mimeType: "image/png",
          alt: "Coffee Art",
          promptUsed: params.prompt,
          aspectRatio: (params.aspectRatio as "16:9") || "16:9",
        },
      ],
      modelUsed: "pollinations/zimage",
      imageTitle: "Coffee Art",
    }));

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        round += 1;
        if (round === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    role: "model",
                    parts: [
                      {
                        functionCall: {
                          name: "generate_image",
                          args: { prompt: "Warm watercolor pour-over coffee illustration", aspectRatio: "16:9" },
                        },
                      },
                    ],
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: "นี่คือบทความสั้นๆ เรื่องกาแฟดริปพร้อมภาพประกอบครับ" }],
                },
              },
            ],
          }),
        };
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "ช่วยเขียนบทความสั้นๆ เรื่องกาแฟแล้วสร้างภาพประกอบให้ด้วย",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        undefined,
        {
          actionsEnabled: true,
          agentMode: false,
          generateImage: generateImageSpy,
        }
      );

      expect(generateImageSpy).toHaveBeenCalledTimes(1);
      expect(generateImageSpy).toHaveBeenCalledWith({
        prompt: "Warm watercolor pour-over coffee illustration",
        aspectRatio: "16:9",
      });
      expect(res.result).toContain("กาแฟดริป");
      expect(res.generatedImages).toHaveLength(1);
      expect(res.generatedImages?.[0].id).toBe("inline-img-1");
      expect(res.imageAspectRatio).toBe("16:9");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("diversifies Auto candidates across flagship Flash, Flash-Lite, and distinct major versions instead of stacking 4 same-tier siblings", async () => {
    const { getAutoModelCandidates, saveStoredSupportedModels, clearTransientBusyModels } =
      await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels([
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
    ]);

    const candidates = getAutoModelCandidates("smart");
    expect(candidates.slice(0, 4)).toEqual([
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
    ]);
    clearTransientBusyModels();
  });

  it("races fast Flash-Lite backup at 2.2s in Auto mode when primary flagship gets 400 and stalls, then pins the fast winner", async () => {
    vi.useFakeTimers();
    const {
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
      isModelTemporarilyBusy,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels([
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
    ]);

    const calledUrls: string[] = [];
    let primaryCalls = 0;
    let primaryAborted = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.includes("gemini-3.8-flash")) {
          primaryCalls += 1;
          if (primaryCalls === 1) {
            return Promise.resolve({
              ok: false,
              status: 400,
              statusText: "Bad Request",
              json: async () => [{ error: { code: 400, message: "thinkingLevel minimal not supported" } }],
            });
          }
          // Retry with thinkingLevel: low stalls silently
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              primaryAborted = true;
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          });
        }
        if (u.includes("gemini-3.5-flash-lite")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              candidates: [{ content: { parts: [{ text: "สวัสดีครับ ตอบไวทันที!" }] } }],
            }),
          });
        }
        return Promise.reject(new Error(`Unexpected model called: ${u}`));
      })
    );

    try {
      const pending = runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "auto",
        undefined,
        { actionsEnabled: false },
        () => {}
      );

      // Advance just past the 2.2s Auto hedge delay (well under old 11-16s hang!)
      await vi.advanceTimersByTimeAsync(2_300);
      const res = await pending;

      expect(res.result).toBe("สวัสดีครับ ตอบไวทันที!");
      expect(res.modelUsed).toBe("gemini-3.5-flash-lite");
      expect(primaryAborted).toBe(true);
      expect(isModelTemporarilyBusy("gemini-3.8-flash")).toBe(true);

      // Next turn skips straight to pinned gemini-3.5-flash-lite in a single fetch call
      calledUrls.length = 0;
      const res2 = await runGeminiChatHistory(
        "test-key",
        [],
        "คำถามที่สอง",
        undefined,
        "smart",
        "th",
        "auto",
        undefined,
        { actionsEnabled: false },
        () => {}
      );
      expect(res2.modelUsed).toBe("gemini-3.5-flash-lite");
      expect(calledUrls).toHaveLength(1);
      expect(calledUrls[0]).toContain("gemini-3.5-flash-lite");
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("does not fire a backup hedge request when Auto primary responds quickly within 2.2s", async () => {
    vi.useFakeTimers();
    const { runGeminiChatHistory, saveStoredSupportedModels, clearTransientBusyModels } =
      await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        calledUrls.push(String(url));
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Primary was fast!" }] } }],
          }),
        });
      })
    );

    try {
      const res = await runGeminiChatHistory(
        "test-key",
        [],
        "Hi",
        undefined,
        "smart",
        "en",
        "auto",
        undefined,
        { actionsEnabled: false },
        () => {}
      );
      await vi.advanceTimersByTimeAsync(5_000);
      expect(res.result).toBe("Primary was fast!");
      expect(res.modelUsed).toBe("gemini-3.8-flash");
      expect(calledUrls).toHaveLength(1);
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("auto-retries once on a fresh socket when a cold pinned Gemini request stalls waiting for HTTP headers", async () => {
    vi.useFakeTimers();
    const {
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
      isModelTemporarilyBusy,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

    const calledUrls: string[] = [];
    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        attempt += 1;
        calledUrls.push(String(url));
        if (attempt === 1) {
          // Simulate a hung cold TCP/TLS/HTTP2 socket that never sends response headers until aborted
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Recovered cleanly on fresh socket!" }] } }],
          }),
        });
      })
    );

    try {
      const pending = runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: false },
        () => {}
      );

      // Advance past the 4.5s cold header probe timeout
      await vi.advanceTimersByTimeAsync(4_600);
      const res = await pending;

      expect(res.result).toBe("Recovered cleanly on fresh socket!");
      // Must retry on the SAME primary model without prematurely banning it
      expect(res.modelUsed).toBe("gemini-2.5-flash");
      expect(calledUrls).toHaveLength(2);
      expect(calledUrls[0]).toContain("gemini-2.5-flash");
      expect(calledUrls[1]).toContain("gemini-2.5-flash");
      expect(isModelTemporarilyBusy("gemini-2.5-flash")).toBe(false);
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("does not let leading whitespace SSE chunks disarm the first-output timeout and fails over cleanly", async () => {
    vi.useFakeTimers();
    const {
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

    const encoder = new TextEncoder();
    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.includes("gemini-2.5-flash:")) {
          // Emit only whitespace, then hang indefinitely until aborted
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(
                encoder.encode(
                  'data: {"candidates":[{"content":{"parts":[{"text":"   \\n"}]}}]}\n\n'
                )
              );
              init?.signal?.addEventListener("abort", () => {
                try {
                  controller.error(Object.assign(new Error("Aborted"), { name: "AbortError" }));
                } catch {
                  /* ignore */
                }
              });
            },
          });
          return Promise.resolve({
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "text/event-stream" }),
            body: stream,
          });
        }

        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Fast lite fallback!" }] } }],
          }),
        });
      })
    );

    try {
      const pending = runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: false },
        () => {}
      );

      await vi.advanceTimersByTimeAsync(8_600);
      const res = await pending;

      expect(res.result).toBe("Fast lite fallback!");
      expect(res.modelUsed).toBe("gemini-2.5-flash-lite");
      expect(calledUrls).toHaveLength(2);
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("terminates a mid-stream stalled SSE response via the inactivity watchdog instead of hanging forever", async () => {
    vi.useFakeTimers();
    const {
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-2.5-flash"]);

    const encoder = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'data: {"candidates":[{"content":{"parts":[{"text":"Partial answer received"}]}}]}\n\n'
              )
            );
            // Stream never closes on its own (simulates broken half-open HTTP/2 connection)
            init?.signal?.addEventListener("abort", () => {
              try {
                controller.error(Object.assign(new Error("Aborted"), { name: "AbortError" }));
              } catch {
                /* ignore */
              }
            });
          },
        });
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "text/event-stream" }),
          body: stream,
        });
      })
    );

    try {
      const streamed: string[] = [];
      const pending = runGeminiChatHistory(
        "test-key",
        [],
        "Hello",
        undefined,
        "smart",
        "en",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: false },
        (visible) => streamed.push(visible)
      );

      await vi.advanceTimersByTimeAsync(15_200);
      const res = await pending;

      expect(streamed[streamed.length - 1]).toBe("Partial answer received");
      expect(res.result).toBe("Partial answer received");
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("warmUpGeminiConnection retries once on a cold stall, refreshes supported models, and throttles repeat calls", async () => {
    vi.useFakeTimers();
    const {
      warmUpGeminiConnection,
      clearTransientBusyModels,
      getStoredSupportedModels,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();

    let callCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        callCount += 1;
        if (callCount === 1) {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            models: [
              { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
              { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
            ],
          }),
        });
      })
    );

    try {
      const warmupPromise = warmUpGeminiConnection("warm-key", { timeoutMs: 2_000 });
      await vi.advanceTimersByTimeAsync(2_100);
      const ok = await warmupPromise;

      expect(ok).toBe(true);
      expect(callCount).toBe(2);
      expect(getStoredSupportedModels()).toEqual(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

      // Second call immediately after must be throttled (0 extra fetches)
      const okAgain = await warmUpGeminiConnection("warm-key");
      expect(okAgain).toBe(true);
      expect(callCount).toBe(2);
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("demotes a sluggish primary model when the user presses Stop after 5s+ with zero output so immediate resend skips it", async () => {
    vi.useFakeTimers();
    const {
      runGeminiChatHistory,
      saveStoredSupportedModels,
      clearTransientBusyModels,
      isModelTemporarilyBusy,
    } = await import("@/lib/geminiApi");
    clearTransientBusyModels();
    saveStoredSupportedModels(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.includes("gemini-2.5-flash:")) {
          // Headers return quickly, then stream hangs silently until user hits Stop
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              init?.signal?.addEventListener("abort", () => {
                try {
                  controller.error(Object.assign(new Error("Aborted"), { name: "AbortError" }));
                } catch {
                  /* ignore */
                }
              });
            },
          });
          return Promise.resolve({
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "text/event-stream" }),
            body: stream,
          });
        }

        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Instant resend reply!" }] } }],
          }),
        });
      })
    );

    try {
      const userAbort = new AbortController();
      const firstAttempt = runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        userAbort.signal,
        { actionsEnabled: false },
        () => {}
      );
      // Attach catch immediately so Vitest doesn't flag unhandled rejection during timer advance
      const firstResultPromise = firstAttempt.catch((err) => err);

      await vi.advanceTimersByTimeAsync(5_500);
      userAbort.abort();

      const err = await firstResultPromise;
      expect(err).toBeInstanceOf(Error);
      expect(isModelTemporarilyBusy("gemini-2.5-flash")).toBe(true);

      // Immediate resend must skip gemini-2.5-flash and hit gemini-2.5-flash-lite directly
      calledUrls.length = 0;
      const resendRes = await runGeminiChatHistory(
        "test-key",
        [],
        "สวัสดี",
        undefined,
        "smart",
        "th",
        "gemini-2.5-flash",
        undefined,
        { actionsEnabled: false },
        () => {}
      );
      expect(resendRes.modelUsed).toBe("gemini-2.5-flash-lite");
      expect(resendRes.result).toBe("Instant resend reply!");
      expect(calledUrls).toHaveLength(1);
      expect(calledUrls[0]).toContain("gemini-2.5-flash-lite");
    } finally {
      clearTransientBusyModels();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
