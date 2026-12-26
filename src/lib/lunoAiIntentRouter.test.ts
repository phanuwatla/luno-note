import { describe, expect, it } from "vitest";
import {
  detectAgentModeIntent,
  detectImageGenerationIntent,
  detectVideoGenerationIntent,
  extractAspectRatioFromPrompt,
  extractVideoAspectRatioFromPrompt,
  extractVideoDurationFromPrompt,
  resolveLunoAiPromptIntent,
} from "@/lib/lunoAiIntentRouter";
import type { ImageGenerationHistoryItem } from "@/lib/aiProvider";

const BASE_INPUT = {
  explicitImageMode: false,
  explicitVideoMode: false,
  explicitAgentMode: false,
  selectedModelStyle: "smart" as const,
  selectedAspectRatio: "1:1" as const,
  selectedVideoAspectRatio: "16:9" as const,
  selectedVideoDurationSeconds: 5 as const,
  actionsEnabled: true,
};

describe("lunoAiIntentRouter — automatic mode routing from natural prompts", () => {
  describe("Image Generation & Image Editing auto-detection", () => {
    it("auto-activates Image Generation for Thai & English creation prompts and extracts aspect ratio", () => {
      const thCat = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "สร้างภาพแมวส้มน่ารักๆ 16:9",
      });
      expect(thCat.runImageMode).toBe(true);
      expect(thCat.autoActivatedImageMode).toBe(true);
      expect(thCat.imageIntent).toBe("generate");
      expect(thCat.aspectRatio).toBe("16:9");
      expect(thCat.runVideoMode).toBe(false);
      expect(thCat.runAgentMode).toBe(false);

      const thVertical = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "วาดรูปภูเขาไฟฟูจิแนวตั้งสไตล์สีน้ำ",
      });
      expect(thVertical.runImageMode).toBe(true);
      expect(thVertical.aspectRatio).toBe("9:16");

      const thPoster = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "ช่วยออกแบบโปสเตอร์งานดนตรีแจ๊สหน่อย",
      });
      expect(thPoster.runImageMode).toBe(true);
      expect(thPoster.aspectRatio).toBe("3:4");

      const enDraw = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "Draw a cozy neon ramen shop in Tokyo at night, landscape",
      });
      expect(enDraw.runImageMode).toBe(true);
      expect(enDraw.autoActivatedImageMode).toBe(true);
      expect(enDraw.aspectRatio).toBe("16:9");

      const enPortraitSubject = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "Paint a watercolor portrait of a golden retriever",
      });
      expect(enPortraitSubject.runImageMode).toBe(true);
      // "portrait of a golden retriever" refers to subject framing, not forced 9:16 phone ratio
      expect(enPortraitSubject.aspectRatio).toBe("1:1");
    });

    it("distinguishes attached-image editing from multimodal Vision Q&A", () => {
      const editTh = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "เปลี่ยนพื้นหลังรูปนี้เป็นชายหาดตอนเย็น",
        attachedImageCount: 1,
      });
      expect(editTh.runImageMode).toBe(true);
      expect(editTh.imageIntent).toBe("edit");

      const editEn = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "Turn this photo into anime style and remove the outline",
        attachedImageCount: 1,
      });
      expect(editEn.runImageMode).toBe(true);
      expect(editEn.imageIntent).toBe("edit");

      // Vision Q&A must stay in normal chat mode!
      const qaTh = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "อธิบายรายละเอียดในรูปนี้และอ่านข้อความให้หน่อย",
        attachedImageCount: 1,
      });
      expect(qaTh.runImageMode).toBe(false);

      const qaEn = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "What is in this image? Transcribe the text please.",
        attachedImageCount: 1,
      });
      expect(qaEn.runImageMode).toBe(false);
    });

    it("auto-detects follow-up visual refinements immediately after a generated image without false-matching normal chat", () => {
      const imageHistory: ImageGenerationHistoryItem[] = [
        { role: "user", content: "สร้างภาพแมวส้มสไตล์แบน", isImageGeneration: true },
        {
          role: "assistant",
          content: "",
          isImageGeneration: true,
          imageTitle: "แมวส้มสไตล์แบน",
          imagePromptUsed: "flat vector orange tabby cat sitting",
        },
      ];

      const refineTh = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "ขอสมจริงกว่านี้และเปลี่ยนพื้นหลังเป็นห้องนั่งเล่น",
        history: imageHistory,
      });
      expect(refineTh.runImageMode).toBe(true);
      expect(refineTh.imageIntent).toBe("followup_refine");

      const refineRatio = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "Make it darker and 16:9",
        history: imageHistory,
      });
      expect(refineRatio.runImageMode).toBe(true);
      expect(refineRatio.aspectRatio).toBe("16:9");

      // Non-refinement follow-ups must NOT trigger image regeneration
      expect(
        resolveLunoAiPromptIntent({ ...BASE_INPUT, prompt: "ขอบคุณครับ สวยมาก", history: imageHistory })
          .runImageMode
      ).toBe(false);
      expect(
        resolveLunoAiPromptIntent({ ...BASE_INPUT, prompt: "เปลี่ยนเป็นโหมดมืดหน่อย", history: imageHistory })
          .runImageMode
      ).toBe(false);
      const switchToAgent = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "เปิดยูทูปเพื่อฟังเพลงนาฬิกาทราย",
        history: imageHistory,
      });
      expect(switchToAgent.runImageMode).toBe(false);
      expect(switchToAgent.runAgentMode).toBe(true);
    });

    it("excludes meta questions, prompt-writing requests, diagrams/canvas, idioms, browser searches, and compound text+image prompts", () => {
      const nonPureImagePrompts = [
        "Luno AI สร้างภาพได้ไหม",
        "วิธีสร้างภาพด้วย AI ทำยังไง",
        "Can you generate images?",
        "เขียน prompt สร้างภาพแมวให้หน่อย",
        "Write a Midjourney prompt for a cyberpunk city",
        "สร้างแผนผัง mind map เรื่อง React",
        "วาด flowchart ระบบ login ด้วย mermaid",
        "Create a canvas board for our project roadmap",
        "ขอรูปแบบการเขียนอีเมลทางการ",
        "สรุปภาพรวมของโปรเจกต์นี้ให้หน่อย",
        "สร้างภาพลักษณ์แบรนด์ที่ดีต้องทำยังไง",
        "เปิดกูเกิลค้นหารูปแมวให้หน่อย",
        "เปลี่ยนภาพพื้นหลังเอดิเตอร์เป็นปิด",
        // Compound text + image stays in chat/agent so LLM writes text AND invokes generate_image tool
        "ช่วยเขียนบทความสั้นๆ เรื่องกาแฟแล้วสร้างภาพประกอบให้ด้วย",
        "Write a short poem about the ocean and generate an illustration for it",
      ];

      for (const prompt of nonPureImagePrompts) {
        expect(
          detectImageGenerationIntent({ prompt }),
          `Prompt "${prompt}" should NOT trigger pure image-only mode`
        ).toBe("none");
      }
    });

    it("respects explicit active writing prefix over image heuristics", () => {
      const res = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "สร้างภาพแมวส้มน่ารักๆ",
        hasActivePrefix: true,
      });
      expect(res.runImageMode).toBe(false);
    });
  });

  describe("Video Generation auto-detection", () => {
    it("auto-activates Video Generation with extracted aspect ratio and duration", () => {
      const thVid = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "สร้างวิดีโอคลื่นทะเลตอนพระอาทิตย์ตก 9:16 8 วินาที",
      });
      expect(thVid.runVideoMode).toBe(true);
      expect(thVid.autoActivatedVideoMode).toBe(true);
      expect(thVid.videoAspectRatio).toBe("9:16");
      expect(thVid.videoDurationSeconds).toBe(8);
      expect(thVid.runImageMode).toBe(false);

      const enVid = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "Generate a 4s vertical video of cherry blossoms falling in Kyoto",
      });
      expect(enVid.runVideoMode).toBe(true);
      expect(enVid.videoAspectRatio).toBe("9:16");
      expect(enVid.videoDurationSeconds).toBe(4);

      const animateImg = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "ทำให้ภาพนี้ขยับเป็นวิดีโอแบบคลื่นน้ำไหลช้าๆ",
        attachedImageCount: 1,
      });
      expect(animateImg.runVideoMode).toBe(true);
      expect(animateImg.videoIntent).toBe("animate_image");
      expect(animateImg.runImageMode).toBe(false);
    });

    it("does NOT trigger Video Generation for watching YouTube, scripts, or meta questions", () => {
      expect(detectVideoGenerationIntent({ prompt: "เปิดยูทูปดูคลิปแมว" })).toBe("none");
      expect(detectVideoGenerationIntent({ prompt: "Watch a React tutorial video on YouTube" })).toBe("none");
      expect(detectVideoGenerationIntent({ prompt: "เขียนสคริปต์วิดีโอ YouTube เรื่องกาแฟ" })).toBe("none");
      expect(detectVideoGenerationIntent({ prompt: "Write a video prompt for Veo" })).toBe("none");
      expect(detectVideoGenerationIntent({ prompt: "Luno AI สร้างวิดีโอได้ไหม" })).toBe("none");
    });

    it("extracts aspect ratios and video durations cleanly", () => {
      expect(extractAspectRatioFromPrompt("4:3 cat")).toBe("4:3");
      expect(extractVideoAspectRatioFromPrompt("คลิปแนวตั้ง tiktok")).toBe("9:16");
      expect(extractVideoDurationFromPrompt("4 วินาที")).toBe(4);
      expect(extractVideoDurationFromPrompt("5s cinematic clip")).toBe(5);
      expect(extractVideoDurationFromPrompt("10 seconds loop")).toBe(8);
    });
  });

  describe("Agent Mode auto-detection", () => {
    it("auto-activates Agent Mode for interactive browser goals, DOM actions, explicit agent cues, and compound workflows", () => {
      const agentPrompts = [
        "เปิดยูทูปเพื่อฟังเพลงนาฬิกาทราย",
        "เปิดยูทูปฟังเพลงคำยินดี ถ้ามีโฆษณาให้รอข้ามด้วย",
        "Open YouTube to play Lo-fi beats",
        "Play Bohemian Rhapsody on YouTube",
        "เปิดวิกิพีเดียเพื่ออ่านเรื่องแมววิเชียรมาศ",
        "อ่านหน้าเว็บที่เปิดอยู่แล้วสรุปให้หน่อย",
        "Summarize the open webpage",
        "คลิกปุ่มถัดไปบนหน้าเว็บ",
        "Click the first video result",
        "ถ้ามีโฆษณาให้รอข้ามด้วย",
        "หาข้อมูลเรื่อง AI Agent บนเว็บแล้วสร้างโน้ตสรุปให้หน่อย",
        "เปลี่ยนเป็นโหมดมืดแล้วเปิดโน้ตงานประชุมแบบแบ่งหน้าจอ",
        "สรุปงานที่ค้างทั้งหมดแล้วสร้าง Daily Note วันนี้ให้หน่อย",
        "เปิดโหมดโฟกัสและจับเวลา Pomodoro 25 นาที แล้วเปิดโน้ต Study",
        "ใช้โหมด Agent ช่วยจัดการงานให้หน่อย",
        "Use agent mode to inspect my workspace",
      ];

      for (const prompt of agentPrompts) {
        const res = resolveLunoAiPromptIntent({ ...BASE_INPUT, prompt });
        expect(res.runAgentMode, `Prompt "${prompt}" should auto-activate Agent mode`).toBe(true);
        expect(res.autoActivatedAgentMode).toBe(true);
      }
    });

    it("keeps simple single-step chat/settings/lookup prompts lightweight without Agent overhead", () => {
      const normalPrompts = [
        "สวัสดีครับ ช่วยแต่งกลอน 2 บรรทัด",
        "เปลี่ยนเป็นโหมดมืด",
        "สรุปงานที่ค้างทั้งหมด",
        "เปิดเครื่องคิดเลขหน่อย",
        "อธิบายความต่างระหว่าง REST กับ GraphQL",
      ];

      for (const prompt of normalPrompts) {
        expect(detectAgentModeIntent(prompt), `Prompt "${prompt}" should stay lightweight`).toBe(false);
      }
    });

    it("strictly respects Settings actionsEnabled=false security gate", () => {
      const res = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "เปิดยูทูปเพื่อฟังเพลงนาฬิกาทราย",
        actionsEnabled: false,
      });
      expect(res.runAgentMode).toBe(false);
      expect(res.autoActivatedAgentMode).toBe(false);
    });
  });

  describe("Response Style auto-adjustment", () => {
    it("auto-selects creative, fast, or smart style when prompt strongly signals it", () => {
      const creative = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "แต่งนิยายสยองขวัญในรั้วมหาลัยให้หน่อย",
      });
      expect(creative.effectiveModelStyle).toBe("creative");
      expect(creative.autoAdjustedModelStyle).toBe(true);

      const fast = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        prompt: "ตอบสั้นๆ เร็วๆ ว่า HTTP 429 คืออะไร",
      });
      expect(fast.effectiveModelStyle).toBe("fast");
      expect(fast.autoAdjustedModelStyle).toBe(true);

      const smartFromFast = resolveLunoAiPromptIntent({
        ...BASE_INPUT,
        selectedModelStyle: "fast",
        prompt: "วิเคราะห์เชิงลึกสถาปัตยกรรม microservices ให้หน่อย",
      });
      expect(smartFromFast.effectiveModelStyle).toBe("smart");
      expect(smartFromFast.autoAdjustedModelStyle).toBe(true);
    });
  });
});
