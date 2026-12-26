import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "@testing-library/react";
import { AiModelIcon, resolveAiModelFamily, type AiModelFamily } from "./AiModelIcon";
import { RECOMMENDED_OLLAMA_MODELS } from "@/lib/ollamaApi";
import AiAssistantPanel from "@/components/AiAssistantPanel";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";

describe("resolveAiModelFamily", () => {
  it("resolves providers and auto mode accurately", () => {
    expect(resolveAiModelFamily("auto")).toBe("auto");
    expect(resolveAiModelFamily("auto", "gemini")).toBe("auto");
    expect(resolveAiModelFamily("auto", "ollama")).toBe("auto");
    expect(resolveAiModelFamily("gemini")).toBe("gemini");
    expect(resolveAiModelFamily("ollama")).toBe("ollama");
    expect(resolveAiModelFamily("Ollama")).toBe("ollama");
  });

  it("resolves Google Gemini, Gemma, and Imagen families distinctly", () => {
    expect(resolveAiModelFamily("gemini-2.5-pro")).toBe("gemini");
    expect(resolveAiModelFamily("models/gemini-2.5-flash")).toBe("gemini");
    expect(resolveAiModelFamily("Gemini 2.0 Flash Lite")).toBe("gemini");
    expect(resolveAiModelFamily("gemini-2.5-flash-image")).toBe("gemini");
    expect(resolveAiModelFamily("gemma3:1b")).toBe("gemma");
    expect(resolveAiModelFamily("gemma3:4b")).toBe("gemma");
    expect(resolveAiModelFamily("codegemma:7b")).toBe("gemma");
    expect(resolveAiModelFamily("Gemma 3 4B")).toBe("gemma");
    expect(resolveAiModelFamily("imagen-4.0-generate-001")).toBe("imagen");
    expect(resolveAiModelFamily("Imagen 3.0")).toBe("imagen");
    expect(resolveAiModelFamily("veo-3.0-fast-generate-001")).toBe("imagen");
    expect(resolveAiModelFamily("veo-2.0-generate-001")).toBe("imagen");
  });

  it("resolves all recommended Ollama models to their specific brand families", () => {
    const resolved = RECOMMENDED_OLLAMA_MODELS.map((m) => ({
      id: m.id,
      family: resolveAiModelFamily(m.id, "ollama"),
    }));
    expect(resolved).toEqual([
      { id: "qwen2.5:1.5b", family: "qwen" },
      { id: "qwen2.5:3b", family: "qwen" },
      { id: "qwen2.5:7b", family: "qwen" },
      { id: "qwen3:4b", family: "qwen" },
      { id: "qwen3:8b", family: "qwen" },
      { id: "qwen2.5-coder:7b", family: "qwen" },
      { id: "gemma3:1b", family: "gemma" },
      { id: "gemma3:4b", family: "gemma" },
      { id: "gemma3:12b", family: "gemma" },
      { id: "scb10x/typhoon2.1-gemma3-4b:latest", family: "gemma" },
      { id: "scb10x/typhoon2.1-gemma3-12b:latest", family: "gemma" },
      { id: "llama3.2:3b", family: "meta" },
      { id: "deepseek-r1:8b", family: "deepseek" },
      { id: "phi4-mini:3.8b", family: "microsoft" },
    ]);
  });

  it("resolves popular open-weight and frontier model families without false positives", () => {
    const cases: Array<[string, AiModelFamily]> = [
      ["qwen3:8b", "qwen"],
      ["qwq:32b", "qwen"],
      ["llama3.1:8b", "meta"],
      ["codellama:7b", "meta"],
      ["tinyllama:latest", "meta"],
      ["hf.co/bartowski/Llama-3.2-3B-Instruct-GGUF", "meta"],
      ["deepseek-r1:8b", "deepseek"],
      ["deepseek-coder-v2", "deepseek"],
      ["mistral:7b", "mistral"],
      ["mixtral:8x7b", "mistral"],
      ["codestral:22b", "mistral"],
      ["claude-3-7-sonnet", "claude"],
      ["gpt-oss:20b", "openai"],
      ["gpt-4o", "openai"],
      ["o3-mini", "openai"],
      ["phi4:14b", "microsoft"],
      ["phi3:mini", "microsoft"],
      ["orca-mini:3b", "microsoft"],
      ["command-r:35b", "cohere"],
      ["aya-expanse:8b", "cohere"],
      ["grok-3", "grok"],
      ["granite3.2:8b", "ibm"],
      ["nemotron-mini:4b", "nvidia"],
      ["glm4:9b", "zhipu"],
      ["yi:6b", "yi"],
      ["kimi-k2", "kimi"],
      ["minimax-m1", "minimax"],
      ["snowflake-arctic-embed:latest", "snowflake"],
      ["sonar-pro", "perplexity"],
      ["smollm2:1.7b", "huggingface"],
      ["starcoder2:3b", "huggingface"],
      ["hf.co/customorg/my-model", "huggingface"],
      ["pollinations/tongyi-mai/z-image-turbo", "pollinations"],
      ["pollinations/sana", "pollinations"],
      ["pollinations/alibaba/wan-2.2-fast", "pollinations"],
    ];

    for (const [modelId, expected] of cases) {
      expect(resolveAiModelFamily(modelId), modelId).toBe(expected);
    }

    // Regression checks: substring traps must not misclassify
    expect(resolveAiModelFamily("ollama", "ollama")).toBe("ollama");
    expect(resolveAiModelFamily("dolphin3:latest", "ollama")).toBe("ollama");
    expect(resolveAiModelFamily("dolphin-mistral:7b", "ollama")).toBe("mistral");
    expect(resolveAiModelFamily("nomic-embed-text:latest", "ollama")).toBe("ollama");
    expect(resolveAiModelFamily("llava:7b")).toBe("ollama");
    expect(resolveAiModelFamily("", "gemini")).toBe("gemini");
    expect(resolveAiModelFamily("", "ollama")).toBe("ollama");
    expect(resolveAiModelFamily("")).toBe("generic");
  });
});

describe("AiModelIcon component", () => {
  it("renders accessible SVGs without raw native <title> tooltips and generates unique gradient IDs", () => {
    const { container } = render(
      <div>
        <AiModelIcon modelId="gemini-2.5-flash" />
        <AiModelIcon modelId="gemini-2.5-pro" />
        <AiModelIcon modelId="gemma3:4b" />
        <AiModelIcon modelId="qwen2.5:3b" />
        <AiModelIcon modelId="llama3.2:3b" />
        <AiModelIcon modelId="ollama" />
        <AiModelIcon modelId="deepseek-r1:8b" />
        <AiModelIcon modelId="mistral:7b" />
        <AiModelIcon modelId="auto" />
      </div>
    );

    const svgs = Array.from(container.querySelectorAll("svg"));
    expect(svgs.length).toBe(9);
    for (const svg of svgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg.querySelector("title")).toBeNull();
    }

    const families = svgs.map((svg) => svg.getAttribute("data-ai-model-family"));
    expect(families).toEqual([
      "gemini",
      "gemini",
      "gemma",
      "qwen",
      "meta",
      "ollama",
      "deepseek",
      "mistral",
      "auto",
    ]);

    // Ensure every gradient ID across repeated instances is globally unique
    const gradientIds = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
    expect(gradientIds.length).toBeGreaterThan(6);
    expect(new Set(gradientIds).size).toBe(gradientIds.length);
  });

  it("renders the matching model icon inside AiAssistantPanel model badge", () => {
    const { container } = render(
      <TooltipProvider>
        <AppSettingsProvider>
          <AiAssistantPanel
            isOpen
            onClose={() => {}}
            onAccept={() => {}}
            onReject={() => {}}
            onInsertBelow={() => {}}
            diffState={{
              from: 0,
              to: 5,
              originalText: "Hello",
              proposedText: "Hello!",
              action: "improve",
              modelUsed: "qwen2.5:3b",
            }}
          />
        </AppSettingsProvider>
      </TooltipProvider>
    );

    const modelSvg = container.querySelector('[data-ai-model-family="qwen"]');
    expect(modelSvg).not.toBeNull();
  });
});
