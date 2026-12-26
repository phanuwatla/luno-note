import type { ImageAspectRatio } from "@/lib/geminiApi";
import type { VideoAspectRatio, VideoDurationSeconds } from "@/lib/pollinationsVideoApi";
import {
  isFollowUpImageRefinement,
  type ImageGenerationHistoryItem,
} from "@/lib/aiProvider";
import { classifyGeminiToolScope } from "@/lib/lunoAiActions";

export type AutoDetectedImageIntent = "none" | "generate" | "edit" | "followup_refine";
export type AutoDetectedVideoIntent = "none" | "generate" | "animate_image";

export interface LunoAiPromptIntentInput {
  prompt: string;
  /** Whether the user explicitly toggled Image Generation mode ON */
  explicitImageMode: boolean;
  /** Whether the user explicitly toggled Video Generation mode ON */
  explicitVideoMode?: boolean;
  /** Whether the user explicitly toggled Agent mode ON */
  explicitAgentMode: boolean;
  /** Currently selected response style in the Luno AI composer */
  selectedModelStyle: "smart" | "fast" | "creative";
  /** Currently selected image aspect ratio in the Luno AI composer */
  selectedAspectRatio: ImageAspectRatio;
  /** Currently selected video aspect ratio in the Luno AI composer */
  selectedVideoAspectRatio?: VideoAspectRatio;
  /** Currently selected video duration in seconds in the Luno AI composer */
  selectedVideoDurationSeconds?: VideoDurationSeconds;
  /** Whether the user explicitly picked a non-image slash/quick-action prefix */
  hasActivePrefix?: boolean;
  /** Number of attached reference images on this turn */
  attachedImageCount?: number;
  /** Whether the user also attached non-image text/code/note files on this turn */
  hasAttachedTextFiles?: boolean;
  /** Prior turns in the active conversation (used for follow-up image refinements) */
  history?: ImageGenerationHistoryItem[];
  /** Whether Settings > AI Assistant > In-App Actions is enabled (default true) */
  actionsEnabled?: boolean;
}

export interface LunoAiResolvedIntent {
  /** Final image generation/editing mode for this turn */
  runImageMode: boolean;
  /** True when Image Generation was activated automatically from prompt intent */
  autoActivatedImageMode: boolean;
  /** Detailed classification of detected image intent */
  imageIntent: AutoDetectedImageIntent;
  /** Resolved image aspect ratio (extracted from prompt when specified, else selectedAspectRatio) */
  aspectRatio: ImageAspectRatio;
  /** Final video generation mode for this turn */
  runVideoMode: boolean;
  /** True when Video Generation was activated automatically from prompt intent */
  autoActivatedVideoMode: boolean;
  /** Detailed classification of detected video intent */
  videoIntent: AutoDetectedVideoIntent;
  /** Resolved video aspect ratio (extracted from prompt when specified, else selectedVideoAspectRatio) */
  videoAspectRatio: VideoAspectRatio;
  /** Resolved video duration in seconds (extracted from prompt when specified, else selectedVideoDurationSeconds) */
  videoDurationSeconds: VideoDurationSeconds;
  /** Final Agent Mode for this turn (respects actionsEnabled) */
  runAgentMode: boolean;
  /** True when Agent Mode was activated automatically from prompt intent */
  autoActivatedAgentMode: boolean;
  /** Effective model style for this turn */
  effectiveModelStyle: "smart" | "fast" | "creative";
  /** True when response style was auto-adjusted from prompt intent */
  autoAdjustedModelStyle: boolean;
}

// ============================================================================
// 1. Aspect Ratio Extraction
// ============================================================================

const EXPLICIT_ASPECT_RATIO_RE = /\b(16\s*:\s*9|9\s*:\s*16|4\s*:\s*3|3\s*:\s*4|1\s*:\s*1)\b/;

const LANDSCAPE_16_9_HINT_RE =
  /\b(?:landscape(?:\s+(?:orientation|mode|format|ratio|image|photo|wallpaper))?|widescreen|wide\s*screen|desktop\s+wallpaper|youtube\s+thumbnail|banner\s+(?:image|art))\b|แนวนอน|ไวด์สกรีน|หน้าจอกว้าง|ปกยูทูป|ปกคลิป|วอลเปเปอร์คอม/i;

const VERTICAL_9_16_HINT_RE =
  /\b(?:vertical(?:\s+(?:orientation|mode|format|ratio|image|photo|wallpaper))?|portrait\s+(?:orientation|mode|format|aspect|ratio)|phone\s+wallpaper|mobile\s+wallpaper|ig\s*story|instagram\s+story|tiktok\s+(?:cover|background|wallpaper)|reels?\s+cover)\b|แนวตั้ง|วอลเปเปอร์มือถือ|ภาพหน้าจอมือถือ|หน้าจอมือถือ|สตอรี่ไอจี/i;

const POSTER_3_4_HINT_RE =
  /\b(?:movie\s+poster|event\s+poster|poster|book\s+cover|novel\s+cover|magazine\s+cover)\b|โปสเตอร์|ปกหนังสือ|ปกนิยาย|ปกนิตยสาร/i;

const SQUARE_1_1_HINT_RE =
  /\b(?:square(?:\s+(?:format|ratio|image|photo|aspect))?|profile\s+(?:picture|photo|pic)|avatar)\b|สี่เหลี่ยมจัตุรัส|จัตุรัส|รูปโปรไฟล์|อวาตาร์/i;

/**
 * Extracts a requested aspect ratio from natural Thai/English prompt text.
 * Explicit numeric ratios (`16:9`, `9:16`, `4:3`, `3:4`, `1:1`) always match;
 * semantic hints (`แนวตั้ง`, `แนวนอน`, `poster`, `square`) match when `includeSemanticHints` is true.
 */
export function extractAspectRatioFromPrompt(
  prompt: string,
  includeSemanticHints: boolean = true
): ImageAspectRatio | null {
  const text = (prompt || "").trim();
  if (!text) return null;

  const explicit = text.match(EXPLICIT_ASPECT_RATIO_RE);
  if (explicit && explicit[1]) {
    const normalized = explicit[1].replace(/\s+/g, "") as ImageAspectRatio;
    if (
      normalized === "16:9" ||
      normalized === "9:16" ||
      normalized === "4:3" ||
      normalized === "3:4" ||
      normalized === "1:1"
    ) {
      return normalized;
    }
  }

  if (!includeSemanticHints) return null;

  if (VERTICAL_9_16_HINT_RE.test(text)) return "9:16";
  if (LANDSCAPE_16_9_HINT_RE.test(text)) return "16:9";
  if (POSTER_3_4_HINT_RE.test(text)) return "3:4";
  if (SQUARE_1_1_HINT_RE.test(text)) return "1:1";
  return null;
}

const EXPLICIT_VIDEO_DURATION_RE =
  /(?:^|[\s(])(\d{1,2})\s*-?\s*(?:วินาที|วิ(?=\s|$|[),.])|seconds?|secs?|sec\b|s(?=\s|$|[),.]))/i;

/**
 * Extracts a supported video aspect ratio (`16:9`, `9:16`, `1:1`) from a prompt.
 */
export function extractVideoAspectRatioFromPrompt(
  prompt: string,
  includeSemanticHints: boolean = true
): VideoAspectRatio | null {
  const ratio = extractAspectRatioFromPrompt(prompt, includeSemanticHints);
  if (ratio === "16:9" || ratio === "9:16" || ratio === "1:1") {
    return ratio;
  }
  if (ratio === "3:4") return "9:16";
  if (ratio === "4:3") return "16:9";
  if (includeSemanticHints && /\b(?:shorts?|reels?|tiktok)\b|คลิปแนวตั้ง/i.test(prompt || "")) {
    return "9:16";
  }
  return null;
}

/**
 * Extracts a requested video duration in seconds from a prompt and maps it to Luno AI's
 * supported durations (`4`, `5`, or `8` seconds).
 */
export function extractVideoDurationFromPrompt(prompt: string): VideoDurationSeconds | null {
  const match = (prompt || "").match(EXPLICIT_VIDEO_DURATION_RE);
  if (!match || !match[1]) return null;
  const secs = Number.parseInt(match[1], 10);
  if (!Number.isFinite(secs) || secs <= 0 || secs > 60) return null;
  if (secs <= 4) return 4;
  if (secs <= 6) return 5;
  return 8;
}

// ============================================================================
// 1b. Video Generation Auto-Detection
// ============================================================================

const VIDEO_META_QUESTION_RE =
  /(?:(?:สร้าง|เจน|ทำ|ผลิต)(?:วิดีโอ|วีดีโอ|คลิป).{0,18}(?:ได้ไหม|ได้มั้ย|ได้ป่าว|ได้หรือเปล่า|ยังไง|อย่างไร|ทำยังไง|ใช้โมเดลอะไร|ฟรีไหม|เสียเงินไหม|ต้องใช้คีย์))|(?:(?:วิธี|สอน|ขั้นตอน|อยากรู้วิธี).{0,14}(?:สร้าง|เจน|ทำ)(?:วิดีโอ|วีดีโอ|คลิป))|(?:luno\s*ai.{0,18}(?:สร้าง|เจน)(?:วิดีโอ|วีดีโอ|คลิป).{0,12}(?:ได้ไหม|ได้มั้ย|ไหม))|\b(?:can\s+you|do\s+you|how\s+(?:do\s+i|to|does)|are\s+you\s+able\s+to|what\s+(?:models?|api))\b.{0,35}\b(?:generate|create|make|render)\s+(?:a\s+|an\s+)?(?:videos?|clips?|animations?)\b/i;

const VIDEO_SCRIPT_OR_PROMPT_REQUEST_RE =
  /(?:เขียน|แต่ง|คิด|ช่วยคิด|ร่าง|สรุป|สร้าง|แนะนำ)\s*(?:สคริปต์|บทพูด|สตอรี่บอร์ด|โครงเรื่อง|แคปชัน|ชื่อคลิป|ไอเดีย|prompt|พรอมต์|พรอมท์|คำสั่ง).{0,28}(?:วิดีโอ|วีดีโอ|คลิป|ยูทูป|youtube|tiktok|reels?|veo|video)|\b(?:write|draft|create|generate|outline|suggest|summarize|give\s+me)\s+(?:me\s+)?(?:a\s+|an\s+|some\s+)?(?:youtube\s+|tiktok\s+|short\s+|veo\s+|ai\s+)?(?:video\s+)?(?:script|storyboard|outline|caption|title|description|ideas?|prompts?)\s+(?:for|about|of|to)\b/i;

const VIDEO_WATCH_OR_BROWSER_RE =
  /(?:(?:เปิด|เข้า|ไปที่|ดู|หา|ค้นหา|เสิร์ช|เล่น).{0,28}(?:ยูทูป|ยูทูบ|youtube|ติ๊กต็อก|ติ๊กต๊อก|tiktok|เว็บ|เบราว์เซอร์|บราวเซอร์|กูเกิล|google))|(?:(?:ดู|เปิด|หา|ค้นหา|เล่น)(?:คลิป|วิดีโอ|วีดีโอ|หนัง|เอ็มวี))|\b(?:watch|play|find|search(?:\s+for)?|open|look\s+up)\s+(?:a\s+|the\s+|some\s+)?(?:videos?|clips?|youtube|tiktok)\b|(?:เปิด|ลบ|เปลี่ยนชื่อ|ย้าย|แทรก|ใส่).{0,14}(?:ไฟล์วิดีโอ|ไฟล์คลิป|\.mp4|\.webm|วิดีโอในโน้ต|วิดีโอในโฟลเดอร์)/i;

const IMAGE_TO_VIDEO_ANIMATE_RE =
  /(?:ทำให้(?:ภาพ|รูป)(?:นี้)?(?:ขยับ|เคลื่อนไหว)|ขยับ(?:ภาพ|รูป)(?:นี้)?|แปลง(?:ภาพ|รูป)(?:นี้)?(?:ให้)?เป็น(?:วิดีโอ|วีดีโอ|คลิป|แอนิเมชัน)|แอนิเมต(?:ภาพ|รูป)(?:นี้)?)|\b(?:animate\s+(?:this|the)\s+(?:image|photo|picture|drawing|illustration)|(?:turn|convert|transform)\s+(?:this|the)\s+(?:image|photo|picture)\s+into\s+(?:a\s+)?(?:video|clip|animation))\b/i;

const DIRECT_VIDEO_GEN_TH_RE =
  /(?:ช่วย|ขอ|ลอง|อยากให้)?(?:สร้าง|เจน|เจเนอเรต|ทำ|ผลิต|เรนเดอร์)\s*(?:วิดีโอ|วีดีโอ|คลิปวิดีโอ|คลิปวีดีโอ|คลิปสั้น|คลิปแอนิเมชัน|แอนิเมชัน|ฟุตเทจ|คลิป(?!เสียง)|video|clip|animation)|(?:อยากได้|อยากเห็น)(?:วิดีโอ|วีดีโอ|คลิปวิดีโอ|คลิปสั้น)(?!สอน|ติว|ความรู้|จากยูทูป|ในยูทูป)/i;

const DIRECT_VIDEO_GEN_EN_RE =
  /\b(?:generate|create|make|render|produce)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:\d{1,2}\s*-?\s*(?:sec(?:ond)?s?|s)\s+)?(?:(?:short|cinematic|realistic|photorealistic|3d|2d|anime|vertical|landscape|square|slow-?motion|timelapse|time-?lapse|looping|animated|drone|aerial|cute|futuristic|cozy|beautiful|smooth)\s+){0,4}(?:video|clip|animation|footage|movie\s+clip)\b/i;

/**
 * Determines whether a natural-language prompt intends AI Video Generation
 * (or image-to-video animation) even when the user has not manually toggled Video Mode ON.
 */
export function detectVideoGenerationIntent(params: {
  prompt: string;
  hasActivePrefix?: boolean;
  attachedImageCount?: number;
  hasAttachedTextFiles?: boolean;
}): AutoDetectedVideoIntent {
  const trimmed = (params.prompt || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "none";
  if (params.hasActivePrefix) return "none";

  if (VIDEO_META_QUESTION_RE.test(trimmed)) return "none";
  if (VIDEO_SCRIPT_OR_PROMPT_REQUEST_RE.test(trimmed)) return "none";
  if (VIDEO_WATCH_OR_BROWSER_RE.test(trimmed)) return "none";

  if (IMAGE_TO_VIDEO_ANIMATE_RE.test(trimmed)) {
    return "animate_image";
  }

  if (DIRECT_VIDEO_GEN_TH_RE.test(trimmed) || DIRECT_VIDEO_GEN_EN_RE.test(trimmed)) {
    if (
      params.hasAttachedTextFiles &&
      /(?:สรุป|วิเคราะห์|อธิบาย|แปล|summarize|analyze|explain|translate)/i.test(trimmed)
    ) {
      return "none";
    }
    return (params.attachedImageCount || 0) > 0 ? "animate_image" : "generate";
  }

  return "none";
}

// ============================================================================
// 2. Image Generation & Image Editing Auto-Detection
// ============================================================================

const IMAGE_META_QUESTION_RE =
  /(?:(?:สร้าง|วาด|เจน|ทำ|แก้|แต่ง)(?:ภาพ|รูปภาพ|รูป|โปสเตอร์|โลโก้).{0,18}(?:ได้ไหม|ได้มั้ย|ได้ป่าว|ได้หรือเปล่า|ยังไง|อย่างไร|ทำยังไง|ใช้โมเดลอะไร|ฟรีไหม|เสียเงินไหม|ต้องทำยังไง))|(?:(?:วิธี|สอน|ขั้นตอน|อยากรู้วิธี).{0,14}(?:สร้าง|วาด|เจน|แต่ง)(?:ภาพ|รูป))|(?:luno\s*ai.{0,18}(?:สร้าง|วาด|เจน)(?:ภาพ|รูป).{0,12}(?:ได้ไหม|ได้มั้ย|ไหม))|\b(?:can\s+you|do\s+you|could\s+you\s+tell\s+me\s+(?:if|how)|how\s+(?:do\s+i|to|does)|are\s+you\s+able\s+to|what\s+(?:models?|api|engine)|is\s+it\s+possible\s+to)\b.{0,35}\b(?:generate|create|make|draw|paint|edit|render)\s+(?:an?\s+)?(?:images?|pictures?|photos?|illustrations?|art(?:work)?)\b/i;

const IMAGE_PROMPT_WRITING_REQUEST_RE =
  /(?:เขียน|คิด|ช่วยคิด|แต่ง|แนะนำ|ขอ|สร้าง)\s*(?:prompt|พรอมต์|พรอมท์|พร็อมพ์|คำสั่ง).{0,30}(?:สร้างภาพ|สร้างรูป|วาดภาพ|วาดรูป|เจนภาพ|เจนรูป|สร้างโปสเตอร์|midjourney|dall-?e|flux|stable\s*diffusion|imagen|pollinations)|\b(?:write|give\s+me|create|generate|suggest|craft|draft|make)\s+(?:me\s+)?(?:an?\s+|some\s+|5\s+|3\s+)?(?:detailed\s+|good\s+)?(?:image\s+|art\s+|ai\s+|midjourney\s+|dall-?e\s+|flux\s+|sdxl\s+|stable\s*diffusion\s+)?prompts?\s+(?:for|to)\b/i;

const NON_PIXEL_VISUAL_ARTIFACT_RE =
  /\b(?:canvas(?:\s+board)?|mind\s*map|flowchart|flow\s*chart|kanban|er\s*diagram|sequence\s*diagram|class\s*diagram|state\s*diagram|gantt\s*chart|mermaid|graphviz|svg\s+code|html\s+page|css|javascript|typescript|react\s+component|chart\.js|bar\s*chart|pie\s*chart|line\s*chart|scatter\s*plot|ascii\s*art|uml\s+diagram|wireframe\s+code)\b|แคนวาส|มายด์แมป|ผังงาน|ผังองค์กร|แผนผังความคิด|แผนภาพฐานข้อมูล|แผนภาพระบบ|คัมบัง|โค้ด\s*svg|กราฟแท่ง|กราฟวงกลม|กราฟเส้น|ตารางเปรียบเทียบ/i;

const APP_OR_WEB_IMAGE_ACTION_RE =
  /(?:เปลี่ยน|ตั้ง|ใส่|เลือก|ปิด|เปิด|ลบ).{0,14}(?:ภาพพื้นหลัง|รูปพื้นหลัง|วอลเปเปอร์)(?:เอดิเตอร์|ของแอป|แอป|แอพ|โน้ต|หน้าจอแอป|โปรแกรม)|\b(?:editor\s+background|app\s+wallpaper|background\s+wallpaper\s+(?:setting|in\s+luno)|icon\s+pack|file\s+icon|folder\s+icon)\b|(?:เปิด(?:เว็บ|กูเกิล|เบราว์เซอร์|บราวเซอร์|google)|ค้นหา|เสิร์ช).{0,20}(?:รูป|ภาพ)|\b(?:search|find|look\s+up|google)\b.{0,22}\b(?:images?|pictures?|photos?)\s+(?:of|on|in|for)\b|(?:เปิด|ลบ|เปลี่ยนชื่อ|ย้าย).{0,14}(?:ไฟล์ภาพ|ไฟล์รูป|รูปในโฟลเดอร์|รูปภาพในโน้ต)/i;

const COMPOUND_TEXT_AND_IMAGE_RE =
  /(?:(?:เขียน|แต่ง|ร่าง|สรุป|วิเคราะห์|อธิบาย|แปล|สร้างโน้ต|จดโน้ต|หาข้อมูล)(?:บทความ|นิยาย|เรื่องสั้น|กลอน|เพลง|เนื้อหา|โน้ต|รายงาน|อีเมล|เอกสาร|สคริปต์|บล็อก|โพสต์|แคปชัน|ข้อมูล)?.{2,80}(?:แล้ว|และ|พร้อม(?:กับ)?|รวมถึง).{0,30}(?:สร้าง|วาด|เจน|ทำ|ออกแบบ|ขอ)?(?:ภาพประกอบ|รูปประกอบ|ภาพปก|รูปปก|ภาพ|รูป(?!แบบ|ร่าง|ทรง|นาม|ธรรม|ประโยค)))|\b(?:write\s+(?:me\s+)?(?:an?\s+)?(?:[a-z]+\s+){0,2}(?:article|story|poem|essay|blog|post|report|note|summary|caption|letter|email|script|guide)|summarize\s+(?:this|the|my)|explain\s+|translate\s+|create\s+(?:a\s+)?note|research\s+).{2,90}\b(?:and\s+(?:also\s+)?|then\s+|along\s+with\s+|plus\s+).{0,25}\b(?:generate|create|draw|paint|make|illustrate|design)\s+(?:an?\s+)?(?:matching\s+|accompanying\s+|cover\s+)?(?:image|picture|photo|illustration|artwork|poster|cover|visual)\b/i;

const VISION_QA_EXCLUSION_RE =
  /(?:อธิบาย|คืออะไร|มีอะไรบ้าง|ใน(?:รูป|ภาพ)นี้(?:มี|คือ|เขียน|บอก)|อ่านข้อความ|แกะข้อความ|ถอดข้อความ|แปลข้อความ|แปล(?:รูป|ภาพ)นี้|สรุป(?:จาก)?(?:รูป|ภาพ)นี้|สรุปตาราง|วิเคราะห์(?:รูป|ภาพ)นี้|ช่วยดู(?:รูป|ภาพ)นี้|บอกหน่อยว่า|นี่คือ(?:อะไร|ใคร|ที่ไหน)|ตัวอักษรใน(?:รูป|ภาพ)|\b(?:describe|explain|what\s+is|what's\s+in|whats\s+in|what\s+does\s+this|read\s+(?:the\s+)?text|ocr|transcribe|extract\s+(?:the\s+)?text|translate\s+(?:this|the)\s+(?:image|photo|picture|text)|summarize\s+(?:this|the)\s+(?:image|photo|picture|chart|table)|analyze\s+(?:this|the)\s+(?:image|photo|picture)|identify\s+(?:this|the|what))\b)/i;

const ATTACHED_IMAGE_EDIT_RE =
  /(?:(?:เปลี่ยน|ลบ|เอาออก|ตัดออก|แทนที่|ปรับ|แก้|แก้ไข|แต่ง|รีทัช|ไดคัท|ใส่|เพิ่ม|เติม|แปลง|ทำ(?:ให้)?|วาดใหม่|สร้างใหม่|ขยาย|ซูม|เบลอ|คมชัด|ปรับแสง|ปรับสี|ย้อมสี).{0,28}(?:พื้นหลัง|ฉากหลัง|รูป(?:นี้|ภาพนี้)?|ภาพ(?:นี้)?|เส้นขอบ|สโตรก|สไตล์|สี|แสง|โทน|อนิเมะ|การ์ตูน|สมจริง|3d|สีน้ำ|สีน้ำมัน|ขาวดำ|หน้า|ชุด|เสื้อ|ผม|ท้องฟ้า|วัตถุ|คน|แมว|หมา|ลายน้ำ|ข้อความ))|(?:^(?:ช่วย|ลอง|ขอ)?(?:เปลี่ยนพื้นหลัง|ลบพื้นหลัง|ไดคัท|แต่งภาพ|แต่งรูป|แก้ภาพ|แก้รูป|ปรับรูป|ปรับภาพ|แปลงเป็น|ทำให้เป็น|ทำรูปนี้|เอา.+ออก|ลบ.+ออก|เพิ่ม.+ใน(?:รูป|ภาพ)|ใส่.+ใน(?:รูป|ภาพ)|ลบเส้นขอบ))|\b(?:edit|modify|alter|change|replace|remove|erase|delete|add|insert|put|turn|convert|transform|restyle|retouch|upscale|colorize|enhance|make|redraw|reimagine|paint\s+over)\b.{0,40}\b(?:this\s+(?:image|photo|picture|drawing|illustration)|the\s+(?:image|photo|picture|background|sky|lighting|colors?|style|outline|stroke|watermark|text)|background|into\s+(?:an?\s+)?(?:anime|cartoon|watercolor|oil\s+painting|3d|pixel\s*art|realistic|sketch|cyberpunk|ghibli|flat\s+vector)|realistic|photorealistic|anime|cartoon|watercolor|black\s+and\s+white|darker|brighter|warmer|cooler)\b|^(?:please\s+)?(?:change|replace|remove|erase)\s+(?:the\s+)?(?:background|sky|outline|stroke|line\s+stroke|text|watermark|object|person)\b/i;

const DIRECT_IMAGE_GEN_TH_RE =
  /(?:ช่วย|ขอ|ลอง|อยากให้)?(?:สร้าง|วาด|เจน|เจเนอเรต|เพนต์|สเก็ตช์|เรนเดอร์|ออกแบบ|ทำ)\s*(?:รูปภาพ|รูปถ่าย|รูปวาด|รูปการ์ตูน|รูปประกอบ|รูปโปรไฟล์|รูปปก|รูปสวยๆ|รูป(?!แบบ|ร่าง|ทรง|นาม|ธรรม|การ|การณ์|ประโยค|คำ|คดี|เกม|เล่ม|โฉม)|ภาพถ่าย|ภาพวาด|ภาพประกอบ|ภาพการ์ตูน|ภาพเหมือน|ภาพปก|ภาพพื้นหลัง|ภาพสวยๆ|ภาพ(?!รวม|ลักษณ์|พจน์|สะท้อน|จำ|ลวงตา|ใหญ่|กว้าง)|โปสเตอร์|วอลเปเปอร์|โลโก้|อวาตาร์|สติกเกอร์|สติ๊กเกอร์|แบนเนอร์|ปกคลิป|ปกหนังสือ|ปกนิยาย|ตัวละครการ์ตูน|การ์ตูน(?:ช่อง|น่ารัก|รูป|ภาพ))|(?:อยากได้|อยากเห็น|ขอ)(?:รูปภาพ|รูปวาด|รูปถ่าย|รูปการ์ตูน|รูปประกอบ|รูปสวยๆ|รูป(?!แบบ|ร่าง|ทรง|นาม|ธรรม|การ|การณ์|ประโยค|คำ|คดี|เกม)|ภาพวาด|ภาพถ่าย|ภาพประกอบ|ภาพการ์ตูน|ภาพสวยๆ|ภาพ(?!รวม|ลักษณ์|พจน์|สะท้อน|จำ|ลวงตา|ใหญ่|กว้าง)|โปสเตอร์|วอลเปเปอร์|โลโก้|อวาตาร์)/i;

const DIRECT_IMAGE_GEN_EN_RE =
  /\b(?:generate|create|make|draw|paint|sketch|illustrate|render|design|produce)\s+(?:me\s+)?(?:an?\s+)?(?:(?:photorealistic|hyperrealistic|realistic|cute|minimalist|minimal|3d|2d|flat|watercolor|oil|digital|anime|cartoon|cinematic|vintage|retro|futuristic|cyberpunk|fantasy|abstract|pastel|neon|isometric|pixel\s*art|line\s*art|studio|high-?res(?:olution)?|detailed|beautiful|aesthetic|modern|simple|colorful|dark|bright|cozy|adorable|epic|kawaii|lineless|vector)\s+){0,4}(?:image|picture|photo(?:graph)?|illustration|artwork|drawing|painting|portrait|poster|wallpaper|avatar|banner|thumbnail|cover\s*(?:art|image)?|logo|sticker|character|landscape|icon\s+art|visual\s+art|scene)\b|\b(?:draw|paint|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?!(?:conclusion|attention|comparison|distinction|line\s+between|parallel|flowchart|diagram|chart|graph|table|mind\s*map|uml|wireframe|er\s+diagram|sequence|architecture|box|arrow|canvas|board|note|outline|plan|map\s+of\s+my\s+notes)\b)[a-zA-Z0-9]/i;

const FOLLOWUP_NON_IMAGE_CHAT_RE =
  /^(?:ขอบคุณ|ขอบใจ|สวยมาก|สวยดี|ดีมาก|น่ารักมาก|เยี่ยม|โอเค|เค|เข้าใจแล้ว|ได้ครับ|ได้ค่ะ|ครับ|ค่ะ|thanks?|thank\s+you|awesome|great|nice|cool|perfect|looks?\s+good|love\s+it|ok(?:ay)?|got\s+it)(?:[\s!.]|🙏|❤️?|😊)*$|[?？]|(?:ไหม|มั้ย|ยังไง|อย่างไร|คืออะไร|อธิบาย|ตั้งชื่อ|ช่วยบอก|สร้างโน้ต|เปิดโน้ต|โหมดมืด|โหมดสว่าง|ธีมแอป|ฟอนต์|ตั้งค่า|เครื่องคิดเลข|นาฬิกา|เปิดเว็บ|ยูทูป|youtube|google|dark\s+mode|light\s+mode|settings?|open\s+note|create\s+note|explain|describe|what\s+style|how\s+did)/i;

const FOLLOWUP_VISUAL_REFINEMENT_CUE_RE =
  /(?:สมจริง|เหมือนจริง|การ์ตูน|อนิเมะ|สีน้ำ|สีน้ำมัน|3d|2d|มินิมอล|ไซเบอร์พังค์|จิบลิ|วินเทจ|พาสเทล|ขาวดำ|พื้นหลัง|ฉากหลัง|เส้นขอบ|สโตรก|แสง|สี|โทน|สว่างขึ้น|มืดลง|ชัดขึ้น|คมชัด|โคลสอัพ|มุมกว้าง|แนวตั้ง|แนวนอน|16\s*:\s*9|9\s*:\s*16|4\s*:\s*3|3\s*:\s*4|1\s*:\s*1|ภาพนี้|รูปนี้|ภาพเดิม|รูปเดิม|อันเดิม|ลบ.+ออก|เอา.+ออก|เพิ่ม.+เข้าไป|ใส่.+เข้าไป|เปลี่ยนเป็น|ปรับให้)|\b(?:realistic|photorealistic|hyperrealistic|cinematic|anime|cartoon|watercolor|oil\s+painting|3d|2d|minimalist|cyberpunk|ghibli|vintage|pastel|monochrome|black\s+and\s+white|background|backdrop|outline|stroke|line\s+stroke|lighting|colors?|tone|brighter|darker|warmer|cooler|sharper|closer|wider|zoom|vertical|landscape|portrait|16:9|9:16|4:3|3:4|1:1|this\s+image|this\s+photo|previous\s+image|make\s+it|change\s+the\s+background|remove\s+the|add\s+a|add\s+some|more\s+detailed|less\s+busy)\b/i;

function isImmediatelyAfterGeneratedImage(history?: ImageGenerationHistoryItem[]): boolean {
  if (!Array.isArray(history) || history.length === 0) return false;
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (!item) continue;
    if (item.role === "assistant" || item.role === "model") {
      return Boolean(item.isImageGeneration || item.imagePromptUsed || item.imageTitle);
    }
    break;
  }
  return false;
}

/**
 * Determines whether a natural-language prompt intends pure Image Generation or Image Editing
 * even when the user has not manually toggled Image Mode ON.
 */
export function detectImageGenerationIntent(params: {
  prompt: string;
  hasActivePrefix?: boolean;
  attachedImageCount?: number;
  hasAttachedTextFiles?: boolean;
  history?: ImageGenerationHistoryItem[];
}): AutoDetectedImageIntent {
  const trimmed = (params.prompt || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "none";
  if (params.hasActivePrefix) return "none";

  // Hard exclusions: meta questions, prompt-writing requests, diagrams/canvas/code, app/web actions, compound text+image
  if (IMAGE_META_QUESTION_RE.test(trimmed)) return "none";
  if (IMAGE_PROMPT_WRITING_REQUEST_RE.test(trimmed)) return "none";
  if (NON_PIXEL_VISUAL_ARTIFACT_RE.test(trimmed)) return "none";
  if (APP_OR_WEB_IMAGE_ACTION_RE.test(trimmed)) return "none";
  if (COMPOUND_TEXT_AND_IMAGE_RE.test(trimmed)) return "none";

  const attachedImages = params.attachedImageCount || 0;

  // 1. Editing an explicitly attached image (strictly separate from Vision Q&A)
  if (attachedImages > 0) {
    if (VISION_QA_EXCLUSION_RE.test(trimmed) && !ATTACHED_IMAGE_EDIT_RE.test(trimmed)) {
      return "none";
    }
    if (ATTACHED_IMAGE_EDIT_RE.test(trimmed)) {
      return "edit";
    }
  }

  // 2. Direct image generation request (skip if user attached text/note files asking to work on them unless explicit draw/generate command)
  if (DIRECT_IMAGE_GEN_TH_RE.test(trimmed) || DIRECT_IMAGE_GEN_EN_RE.test(trimmed)) {
    // Avoid catching "ทำรูปภาพในโน้ต..." or pure non-visual requests with attached docs if it's actually asking about text
    if (params.hasAttachedTextFiles && /(?:สรุป|วิเคราะห์|อธิบาย|แปล|summarize|analyze|explain|translate)/i.test(trimmed)) {
      return "none";
    }
    return attachedImages > 0 ? "edit" : "generate";
  }

  // 3. Follow-up visual refinement immediately after a generated image in the same chat
  if (
    attachedImages === 0 &&
    !params.hasAttachedTextFiles &&
    isImmediatelyAfterGeneratedImage(params.history) &&
    !FOLLOWUP_NON_IMAGE_CHAT_RE.test(trimmed) &&
    FOLLOWUP_VISUAL_REFINEMENT_CUE_RE.test(trimmed) &&
    isFollowUpImageRefinement(trimmed, params.history || [])
  ) {
    return "followup_refine";
  }

  return "none";
}

// ============================================================================
// 3. Agent Mode Auto-Detection
// ============================================================================

const EXPLICIT_AGENT_REQUEST_RE =
  /(?:โหมด\s*(?:agent|เอเจนต์)|ใช้\s*(?:agent|เอเจนต์)|ให้\s*(?:agent|เอเจนต์)|เปิด\s*(?:agent|เอเจนต์)|ทำงานแบบอัตโนมัติ|ทำอัตโนมัติให้เลย|จัดการให้ครบทุกขั้นตอน|ทำทีละขั้นให้หน่อย|ควบคุม(?:เบราว์เซอร์|บราวเซอร์|หน้าเว็บ|หน้าจอ))|\b(?:agent\s*mode|use\s+(?:the\s+)?agent|act\s+as\s+(?:an?\s+)?agent|run\s+as\s+agent|autonomously|control\s+the\s+browser|automate\s+this)\b/i;

const INTERACTIVE_BROWSER_GOAL_RE =
  /(?:(?:เปิด|เข้า|ไปที่).{0,28}(?:ยูทูป|ยูทูบ|youtube|สปอติฟาย|spotify|ติ๊กต็อก|ติ๊กต๊อก|tiktok|ซาวด์คลาวด์|soundcloud|twitch|ทวิช|bilibili).{0,40}(?:เพื่อ|แล้ว|ฟังเพลง|เปิดเพลง|เล่นเพลง|ดูคลิป|ดูวิดีโอ|เปิดดู|เล่นวิดีโอ))|(?:(?:อยาก)?(?:ฟังเพลง|เปิดเพลง|เล่นเพลง|ดูคลิป|ดูวิดีโอ|ดูหนัง|เปิดดูคลิป).{0,45}(?:ใน|บน|จาก|ที่)?\s*(?:ยูทูป|ยูทูบ|youtube|สปอติฟาย|spotify|ติ๊กต็อก|ติ๊กต๊อก|tiktok|เว็บ))|(?:(?:เปิด|เข้า|ไปที่).{0,28}(?:วิกิพีเดีย|wikipedia|กูเกิล|google|กิตฮับ|github|พันทิป|pantip|เรดดิต|reddit|ช้อปปี้|shopee|ลาซาด้า|lazada|เว็บ|เบราว์เซอร์|บราวเซอร์|web\s*view|https?:\/\/\S+).{0,45}(?:เพื่ออ่าน|แล้วคลิก|แล้วกด|แล้วอ่าน|แล้วค้นหา|แล้วเสิร์ช|แล้วสรุป|แล้วพิมพ์|แล้วเข้า|แล้วเปิด|อ่านเรื่อง|หาข้อมูล.{0,20}แล้ว))|\b(?:open|go\s+to|visit)\s+(?:youtube|spotify|tiktok|soundcloud|twitch|wikipedia|google|github|reddit|the\s+browser|browser|https?:\/\/\S+)\b.{0,50}\b(?:to\s+(?:play|watch|listen|read|find|check|open|summarize)|and\s+(?:play|watch|listen|read|click|search|type|scroll|open|summarize|skip))\b|\b(?:play|watch|listen\s+to)\b.{0,45}\b(?:on\s+(?:youtube|spotify|tiktok|twitch|soundcloud)|youtube\s+video|music\s+video)\b/i;

const DIRECT_BROWSER_DOM_ACTION_RE =
  /(?:ข้ามโฆษณา|รอข้ามโฆษณา|กดข้าม|ถ้ามีโฆษณา)|(?:(?:คลิก|กด)(?:ปุ่ม|ลิงก์|ลิ้งก์|คลิป|วิดีโอ|เพลง|อันแรก|ผลลัพธ์|เมนู|เข้าเว็บ|เข้าไป|เล่น))|(?:(?:เลื่อนหน้าเว็บ|เลื่อนลง|เลื่อนขึ้น|สกรอลล์)(?:หน้าเว็บ|ในเว็บ|ในเบราว์เซอร์|ในบราวเซอร์)?)|(?:(?:พิมพ์|กรอก).{1,30}(?:ในช่องค้นหา|ในเว็บ|บนหน้าเว็บ|ในเบราว์เซอร์|ในบราวเซอร์))|(?:อ่านหน้าเว็บ|สรุปหน้าเว็บ|สรุปเว็บที่เปิดอยู่|ดูหน้าเว็บที่เปิดอยู่|ดึงข้อมูลจากหน้าเว็บ|เนื้อหาบนหน้าเว็บนี้|หน้าเว็บนี้เขียนว่าอะไร)|\b(?:skip\s+(?:the\s+)?ads?|wait\s+(?:and\s+)?skip)\b|\b(?:click|press|tap)\s+(?:on\s+)?(?:the\s+)?(?:button|link|video|song|first\s+(?:result|video|link)|result|tab|menu|play|skip|next|submit|item)\b|\b(?:scroll\s+(?:down|up|to\s+top|to\s+bottom))\s+(?:the\s+)?(?:page|webpage|browser|site)\b|\b(?:type|enter)\s+.{1,40}\s+(?:in|into)\s+(?:the\s+)?(?:search\s*(?:bar|box|input)|browser|website|page)\b|\b(?:read|summarize|check|inspect|extract)\s+(?:the\s+)?(?:current\s+|open\s+)?(?:web\s*page|webpage|browser\s*(?:page|tab)|site|article\s+on\s+(?:the\s+)?(?:page|browser))\b/i;

const MULTI_STEP_CONNECTOR_RE =
  /(?:แล้ว(?:ก็)?|จากนั้น|ต่อด้วย|พร้อม(?:ทั้ง|กับ)?|และ(?:ช่วย|เปิด|สร้าง|เปลี่ยน|ปรับ|จับเวลา|ส่งออก|เพิ่ม|แก้|ลบ)?|\band\s+(?:then\s+|also\s+)?|\bthen\b)/i;

const BROWSER_SOURCE_CUE_RE =
  /\b(?:web|online|google|youtube|wikipedia|browser|website|internet|https?:\/\/)\b|บนเว็บ|ในเว็บ|จากเว็บ|หน้าเว็บ|เบราว์เซอร์|บราวเซอร์|กูเกิล|ยูทูป|วิกิพีเดีย|อินเทอร์เน็ต/i;

const WORKSPACE_MUTATION_OR_CREATION_CUE_RE =
  /(?:สร้างโน้ต|จด(?:ลง)?โน้ต|บันทึก(?:ลง|เป็น)โน้ต|เพิ่ม(?:ลง|ใน)โน้ต|สร้างแคนวาส|สร้าง\s*mind\s*map|สร้าง\s*daily\s*note|สร้างบันทึกประจำวัน|ส่งออก(?:เป็น)?|เพิ่ม\s*wikilink|เพิ่มลิงก์เชื่อม|อัปเดตแท็ก|แก้(?:ไข)?โน้ต)|\b(?:create\s+(?:a\s+)?(?:summary\s+)?(?:note|daily\s+note|canvas|mind\s*map|board)|save\s+(?:it\s+)?(?:to|as)\s+(?:a\s+)?note|append\s+to\s+(?:the\s+)?note|export\s+(?:to|as)\s+(?:pdf|word|doc)|add\s+wikilinks?|update\s+tags?)\b/i;

const WORKSPACE_LOOKUP_CUE_RE =
  /(?:สรุปงาน(?:ที่)?ค้าง|อ่านโน้ต|ค้นหาโน้ต|หาโน้ต|เช็กโน้ต|ตรวจสอบโน้ต|เทียบเวอร์ชัน|งานที่ยังไม่เสร็จ)|\b(?:search\s+(?:my\s+)?notes?|read\s+(?:my\s+)?notes?|extract\s+(?:pending\s+)?tasks?|find\s+related\s+notes?|compare\s+versions?)\b/i;

const MULTI_APP_SETTINGS_CHAIN_RE =
  /(?:(?:โหมดโฟกัส|โหมดอ่าน|โหมดมืด|โหมดสว่าง|โฟกัส|จับเวลา|โพโมโดโร|pomodoro|focus\s*(?:mode|preset)|reading\s*mode|dark\s*mode).{2,50}(?:จับเวลา|โพโมโดโร|pomodoro|เปิดโน้ต|แบ่งหน้าจอ|เปิดเครื่องคิดเลข|ฟอนต์|ธีม|timer|open\s+note|split\s*view))/i;

/**
 * Determines whether a prompt conveys intent for Agent Mode (multi-step autonomous
 * browser interaction, compound cross-domain workflows, or explicit Agent commands)
 * even when the user has not manually toggled Agent Mode ON.
 */
export function detectAgentModeIntent(
  prompt: string,
  history?: ImageGenerationHistoryItem[]
): boolean {
  const trimmed = (prompt || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return false;

  if (EXPLICIT_AGENT_REQUEST_RE.test(trimmed)) return true;
  if (INTERACTIVE_BROWSER_GOAL_RE.test(trimmed)) return true;
  if (DIRECT_BROWSER_DOM_ACTION_RE.test(trimmed)) return true;

  const hasChaining = MULTI_STEP_CONNECTOR_RE.test(trimmed);
  if (!hasChaining) return false;

  // Compound Browser + Workspace (e.g. "หาข้อมูลบนเว็บแล้วสร้างโน้ตสรุปให้หน่อย")
  if (BROWSER_SOURCE_CUE_RE.test(trimmed) && WORKSPACE_MUTATION_OR_CREATION_CUE_RE.test(trimmed)) {
    return true;
  }

  // Compound Workspace lookup + mutation/creation (e.g. "สรุปงานที่ค้างทั้งหมดแล้วสร้าง Daily Note วันนี้")
  if (WORKSPACE_LOOKUP_CUE_RE.test(trimmed) && WORKSPACE_MUTATION_OR_CREATION_CUE_RE.test(trimmed)) {
    return true;
  }

  // Compound Settings + Workspace (e.g. "เปลี่ยนเป็นโหมดมืดแล้วเปิดโน้ตงานประชุมแบบแบ่งหน้าจอ")
  const recentTexts = (history || []).slice(-2).map((m) => m.content || "");
  if (classifyGeminiToolScope(trimmed, recentTexts) === "all" && MULTI_APP_SETTINGS_CHAIN_RE.test(trimmed)) {
    return true;
  }

  // General cross-domain Settings + Workspace chaining when both cues appear explicitly in this single prompt
  const singleTurnScope = classifyGeminiToolScope(trimmed);
  if (
    singleTurnScope === "all" &&
    /(?:เปลี่ยน(?:เป็น|ธีม|ฟอนต์|ภาษา|สไตล์)|เปิดโหมด|ปิดโหมด|ตั้งค่า|จับเวลา|โพโมโดโร|switch\s+to|change\s+(?:theme|font|style)|dark\s+mode|light\s+mode|focus\s+mode|pomodoro|timer)/i.test(
      trimmed
    ) &&
    /(?:เปิดโน้ต|สร้างโน้ต|แบ่งหน้าจอ|แคนวาส|มายด์แมป|สรุปโน้ต|ส่งออก|open\s+note|create\s+note|split\s*view|canvas|mind\s*map|export)/i.test(
      trimmed
    )
  ) {
    return true;
  }

  return false;
}

// ============================================================================
// 4. Response Style ("smart" | "fast" | "creative") Auto-Adjustment
// ============================================================================

const CREATIVE_STYLE_INTENT_RE =
  /(?:แต่งนิยาย|เขียนนิยาย|แต่งเรื่องสั้น|เขียนเรื่องสั้น|แต่งกลอน|แต่งบทกวี|แต่งเพลง|แต่งเนื้อเพลง|แต่งคำขวัญ|แต่งสโลแกน|เขียนบทละคร|คิดพล็อต|โหมดสร้างสรรค์|แบบสร้างสรรค์)|\b(?:write\s+(?:me\s+)?(?:a\s+)?(?:short\s+story|novel|poem|poetry|song|lyrics|fairy\s*tale|fable|script|screenplay|slogan|tagline)|creative\s+(?:mode|writing|story)|brainstorm\s+(?:wild|creative|unique)\s+ideas)\b/i;

const FAST_STYLE_INTENT_RE =
  /(?:ตอบสั้นๆ|ตอบแบบสั้นๆ|ขอสั้นๆ|ตอบด่วน|ตอบเร็วๆ|โหมดเร็ว|แบบเร็ว)|\b(?:quick\s+answer|fast\s+mode|tl;?dr|in\s+one\s+(?:line|sentence)|briefly\s+answer)\b/i;

const SMART_STYLE_INTENT_RE =
  /(?:วิเคราะห์เชิงลึก|วิเคราะห์อย่างละเอียด|คิดอย่างละเอียด|อธิบายเชิงลึก|พิสูจน์สูตร|ดีบัก|แก้บั๊ก|ออกแบบสถาปัตยกรรม|โหมดฉลาด)|\b(?:deep\s+analysis|analyze\s+in\s+depth|think\s+step\s+by\s+step|prove\s+that|debug\s+this|architect(?:ure)?\s+design|smart\s+mode)\b/i;

const TECHNICAL_OR_CODE_CUE_RE =
  /\b(?:code|typescript|javascript|python|sql|regex|algorithm|bug|error|stack\s*trace|api|json|function|class|refactor)\b|โค้ด|บั๊ก|สูตรคณิต|สมการ/i;

export function detectPreferredModelStyle(params: {
  prompt: string;
  selectedModelStyle: "smart" | "fast" | "creative";
  runAgentMode: boolean;
  runImageMode: boolean;
  runVideoMode?: boolean;
}): { style: "smart" | "fast" | "creative"; autoAdjusted: boolean } {
  const trimmed = (params.prompt || "").trim();
  if (!trimmed || params.runImageMode || params.runVideoMode || params.runAgentMode) {
    return { style: params.selectedModelStyle, autoAdjusted: false };
  }

  if (FAST_STYLE_INTENT_RE.test(trimmed)) {
    return {
      style: "fast",
      autoAdjusted: params.selectedModelStyle !== "fast",
    };
  }

  if (SMART_STYLE_INTENT_RE.test(trimmed)) {
    return {
      style: "smart",
      autoAdjusted: params.selectedModelStyle !== "smart",
    };
  }

  if (CREATIVE_STYLE_INTENT_RE.test(trimmed) && !TECHNICAL_OR_CODE_CUE_RE.test(trimmed)) {
    return {
      style: "creative",
      autoAdjusted: params.selectedModelStyle !== "creative",
    };
  }

  return { style: params.selectedModelStyle, autoAdjusted: false };
}

// ============================================================================
// 5. Unified Prompt-Intent Resolver
// ============================================================================

/**
 * Resolves the effective Luno AI execution mode (Video Generation, Image Generation/Editing,
 * Aspect Ratios, Video Duration, Agent Mode, and Response Style) from both explicit UI toggles
 * and natural prompt intent. Never overrides Settings-level security gates (`actionsEnabled === false`).
 */
export function resolveLunoAiPromptIntent(
  input: LunoAiPromptIntentInput
): LunoAiResolvedIntent {
  const actionsEnabled = input.actionsEnabled !== false;
  const defaultVideoAspect: VideoAspectRatio = input.selectedVideoAspectRatio || "16:9";
  const defaultVideoDuration: VideoDurationSeconds = input.selectedVideoDurationSeconds || 5;

  // 1. Video Generation resolution (checked before Image so image-to-video prompts resolve to Video)
  let videoIntent: AutoDetectedVideoIntent = "none";
  let runVideoMode = Boolean(input.explicitVideoMode);
  let autoActivatedVideoMode = false;

  if (!runVideoMode && !input.explicitImageMode) {
    videoIntent = detectVideoGenerationIntent({
      prompt: input.prompt,
      hasActivePrefix: input.hasActivePrefix,
      attachedImageCount: input.attachedImageCount,
      hasAttachedTextFiles: input.hasAttachedTextFiles,
    });
    if (videoIntent !== "none") {
      runVideoMode = true;
      autoActivatedVideoMode = true;
    }
  } else if (runVideoMode) {
    videoIntent = (input.attachedImageCount || 0) > 0 ? "animate_image" : "generate";
  }

  const includeSemanticVideoRatioHints =
    autoActivatedVideoMode || defaultVideoAspect === "16:9";
  const extractedVideoRatio = runVideoMode
    ? extractVideoAspectRatioFromPrompt(input.prompt, includeSemanticVideoRatioHints)
    : null;
  const videoAspectRatio: VideoAspectRatio = extractedVideoRatio || defaultVideoAspect;
  const extractedVideoDuration = runVideoMode
    ? extractVideoDurationFromPrompt(input.prompt)
    : null;
  const videoDurationSeconds: VideoDurationSeconds =
    extractedVideoDuration || defaultVideoDuration;

  // 2. Image Generation / Editing resolution
  let imageIntent: AutoDetectedImageIntent = "none";
  let runImageMode = !runVideoMode && Boolean(input.explicitImageMode);
  let autoActivatedImageMode = false;

  if (!runVideoMode && !runImageMode) {
    imageIntent = detectImageGenerationIntent({
      prompt: input.prompt,
      hasActivePrefix: input.hasActivePrefix,
      attachedImageCount: input.attachedImageCount,
      hasAttachedTextFiles: input.hasAttachedTextFiles,
      history: input.history,
    });
    if (imageIntent !== "none") {
      runImageMode = true;
      autoActivatedImageMode = true;
    }
  } else if (runImageMode) {
    imageIntent = (input.attachedImageCount || 0) > 0 ? "edit" : "generate";
  }

  // 3. Image Aspect Ratio resolution
  // Explicit numeric ratio (e.g. "16:9") always wins; semantic cues ("แนวตั้ง", "poster") apply
  // when image mode was auto-detected or when the UI dropdown is still at its default "1:1".
  const includeSemanticRatioHints =
    autoActivatedImageMode || input.selectedAspectRatio === "1:1";
  const extractedRatio = runImageMode
    ? extractAspectRatioFromPrompt(input.prompt, includeSemanticRatioHints)
    : null;
  const aspectRatio: ImageAspectRatio = extractedRatio || input.selectedAspectRatio;

  // 4. Agent Mode resolution (only when not in pure video/image mode and actionsEnabled is true)
  let runAgentMode = !runVideoMode && !runImageMode && Boolean(input.explicitAgentMode);
  let autoActivatedAgentMode = false;
  if (!runVideoMode && !runImageMode && !runAgentMode && actionsEnabled) {
    if (detectAgentModeIntent(input.prompt, input.history)) {
      runAgentMode = true;
      autoActivatedAgentMode = true;
    }
  }

  // 5. Response Style resolution ("smart" | "fast" | "creative")
  const { style: effectiveModelStyle, autoAdjusted: autoAdjustedModelStyle } =
    detectPreferredModelStyle({
      prompt: input.prompt,
      selectedModelStyle: input.selectedModelStyle,
      runAgentMode,
      runImageMode,
      runVideoMode,
    });

  return {
    runImageMode,
    autoActivatedImageMode,
    imageIntent,
    aspectRatio,
    runVideoMode,
    autoActivatedVideoMode,
    videoIntent,
    videoAspectRatio,
    videoDurationSeconds,
    runAgentMode,
    autoActivatedAgentMode,
    effectiveModelStyle,
    autoAdjustedModelStyle,
  };
}
