/**
 * Curated hybrid sticker catalog (Microsoft Fluent Emoji 3D + Iconify SVG Sticker Packs + OpenMoji)
 * with bilingual English/Thai search keywords, CDN mirror fallback helpers, SVG sanitization,
 * and recent sticker persistence.
 */

import { sanitizeHtml } from "./sanitizeHtml";

export type StickerPackId =
  | "recent"
  | "fluent-3d"
  | "stickies"
  | "plump"
  | "freehand"
  | "openmoji"
  | "custom";

export type BuiltinStickerPackId = Exclude<StickerPackId, "recent" | "custom">;

export type IconifyJsonPackId = "stickies" | "plump" | "freehand";

export interface StickerItem {
  /** Stable unique identifier, e.g. "fluent-3d:1f525" or "stickies:sun" or "custom:<uuid>" */
  id: string;
  /** Human-readable label (used as alt text & tooltip) */
  label: string;
  /** Pack category identifier */
  packId: Exclude<StickerPackId, "recent">;
  /** Canonical portable URL (HTTPS CDN URL for built-in packs, or internal ID for custom stickers) */
  url: string;
  /** Optional mirror URLs tried automatically if primary CDN is unreachable */
  fallbackUrls?: string[];
  /** Searchable English & Thai keywords */
  keywords: string[];
  /** Optional custom sticker MIME type */
  mimeType?: string;
}

export interface StickerPackMeta {
  id: BuiltinStickerPackId;
  labelKey: string;
  author: string;
  license: string;
  licenseUrl: string;
  /** Iconify prefix when backed by an @iconify-json pack */
  iconifyPrefix?: string;
  supportsFullPackLoad?: boolean;
}

export interface StickerSelectionPayload {
  id: string;
  label: string;
  packId: Exclude<StickerPackId, "recent">;
  /** Canonical URL for CDN stickers (empty for custom stickers until persisted or resolved) */
  url: string;
  /** Pre-resolved preview URL (blob: or data: URL) when already loaded/cached */
  previewUrl?: string;
  /** Custom sticker ID when packId === "custom" */
  customStickerId?: string;
  /** Optional MIME type */
  mimeType?: string;
  /** Optional natural height/width ratio for exact drop centering */
  aspectRatio?: number;
}

export const STICKER_PACK_METAS: Record<BuiltinStickerPackId, StickerPackMeta> = {
  "fluent-3d": {
    id: "fluent-3d",
    labelKey: "sticker.packFluent3d",
    author: "Microsoft Fluent Emoji",
    license: "MIT",
    licenseUrl: "https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE",
  },
  stickies: {
    id: "stickies",
    labelKey: "sticker.packStickies",
    author: "Streamline",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    iconifyPrefix: "streamline-stickies-color",
    supportsFullPackLoad: true,
  },
  plump: {
    id: "plump",
    labelKey: "sticker.packPlump",
    author: "Streamline",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    iconifyPrefix: "streamline-plump-color",
    supportsFullPackLoad: true,
  },
  freehand: {
    id: "freehand",
    labelKey: "sticker.packFreehand",
    author: "Streamline",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    iconifyPrefix: "streamline-freehand-color",
    supportsFullPackLoad: true,
  },
  openmoji: {
    id: "openmoji",
    labelKey: "sticker.packOpenMoji",
    author: "OpenMoji",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    iconifyPrefix: "openmoji",
  },
};

export const ICONIFY_JSON_PACK_PREFIX: Record<IconifyJsonPackId, string> = {
  stickies: "streamline-stickies-color",
  plump: "streamline-plump-color",
  freehand: "streamline-freehand-color",
};

export const ICONIFY_PREFIX_TO_PACK: Record<string, IconifyJsonPackId> = {
  "streamline-stickies-color": "stickies",
  "streamline-plump-color": "plump",
  "streamline-freehand-color": "freehand",
};

const FLUENT_3D_PRIMARY_BASE = "https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@latest/assets";
const FLUENT_3D_MIRROR_BASE = "https://registry.npmmirror.com/@lobehub/fluent-emoji-3d/latest/files/assets";
const OPENMOJI_PRIMARY_BASE = "https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/svg";
const ICONIFY_API_BASE = "https://api.iconify.design";

export function buildFluent3dUrl(codepoint: string): string {
  return `${FLUENT_3D_PRIMARY_BASE}/${codepoint.toLowerCase()}.webp`;
}

export function buildFluent3dFallbackUrl(codepoint: string): string {
  return `${FLUENT_3D_MIRROR_BASE}/${codepoint.toLowerCase()}.webp`;
}

export function buildIconifySvgUrl(prefix: string, iconName: string): string {
  return `${ICONIFY_API_BASE}/${encodeURIComponent(prefix)}/${encodeURIComponent(iconName)}.svg`;
}

export function buildOpenMojiSvgUrl(codepointUpper: string): string {
  return `${OPENMOJI_PRIMARY_BASE}/${codepointUpper.toUpperCase()}.svg`;
}

export function formatStickerSlugToLabel(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\d+\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase()) || slug;
}

/**
 * Checks whether an HTTPS URL belongs to one of Luno Note's supported sticker CDNs.
 */
export function isKnownStickerCdnUrl(url: string): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (host === "api.iconify.design") return pathname.endsWith(".svg");
    if (host === "cdn.jsdelivr.net") {
      return (
        pathname.includes("/@lobehub/fluent-emoji-3d") ||
        pathname.includes("/hfg-gmuend/openmoji") ||
        pathname.includes("/microsoft/fluentui-emoji")
      );
    }
    if (host === "registry.npmmirror.com") {
      return pathname.includes("/@lobehub/fluent-emoji-3d");
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Extracts `{ prefix, name }` from a canonical `https://api.iconify.design/{prefix}/{name}.svg` URL.
 */
export function parseIconifyStickerUrl(url: string): { prefix: string; name: string } | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() !== "api.iconify.design") return null;
    const match = parsed.pathname.match(/^\/([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/i);
    if (!match) return null;
    return { prefix: match[1].toLowerCase(), name: match[2].toLowerCase() };
  } catch {
    return null;
  }
}

/**
 * Computes ordered CDN fallback URLs for a canonical sticker URL.
 */
export function getStickerFallbackUrls(canonicalUrl: string): string[] {
  const urls: string[] = [];
  if (!canonicalUrl) return urls;
  try {
    const parsed = new URL(canonicalUrl);
    if (parsed.protocol !== "https:") return urls;
    urls.push(canonicalUrl);

    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;

    // Fluent Emoji 3D mirror fallback
    const fluentMatch = pathname.match(/\/@lobehub\/fluent-emoji-3d(?:@[^/]+)?\/assets\/([a-z0-9-]+)\.webp$/i);
    if (host === "cdn.jsdelivr.net" && fluentMatch) {
      urls.push(buildFluent3dFallbackUrl(fluentMatch[1]));
      urls.push(`https://unpkg.com/@lobehub/fluent-emoji-3d@latest/assets/${fluentMatch[1].toLowerCase()}.webp`);
    }

    // OpenMoji raw GitHub fallback
    const openmojiMatch = pathname.match(/\/hfg-gmuend\/openmoji(?:@[^/]+)?\/color\/svg\/([A-Za-z0-9-]+)\.svg$/);
    if (host === "cdn.jsdelivr.net" && openmojiMatch) {
      urls.push(
        `https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/svg/${openmojiMatch[1].toUpperCase()}.svg`
      );
    }

    // Iconify mirrors
    const iconifyParsed = parseIconifyStickerUrl(canonicalUrl);
    if (iconifyParsed) {
      urls.push(`https://api.simplesvg.com/${iconifyParsed.prefix}/${iconifyParsed.name}.svg`);
      urls.push(`https://api.unisvg.com/${iconifyParsed.prefix}/${iconifyParsed.name}.svg`);
    }
  } catch {
    /* ignore invalid URL */
  }
  return Array.from(new Set(urls));
}

/**
 * Sanitizes SVG markup safely (strips scripts, event handlers, foreignObject, and unsafe URIs)
 * before storing or turning into an image Blob.
 */
export function sanitizeSvgMarkup(rawSvg: string): string | null {
  if (!rawSvg || typeof rawSvg !== "string") return null;
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().includes("<svg")) return null;

  // Reject blatantly dangerous constructs before DOMPurify
  const stripped = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");

  const clean = sanitizeHtml(stripped);
  if (!clean || !clean.toLowerCase().includes("<svg")) {
    return null;
  }

  // Ensure xmlns is present so standalone SVG blobs render reliably in <img> and Canvas exports
  if (!/\bxmlns=/.test(clean)) {
    return clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return clean;
}

/**
 * Builds a sanitized standalone SVG Blob from Iconify icon JSON body + dimensions.
 */
export function buildIconifySvgMarkup(
  body: string,
  width = 24,
  height = 24,
  left = 0,
  top = 0
): string | null {
  const safeW = Number.isFinite(width) && width > 0 ? Math.min(1024, width) : 24;
  const safeH = Number.isFinite(height) && height > 0 ? Math.min(1024, height) : 24;
  const safeL = Number.isFinite(left) ? left : 0;
  const safeT = Number.isFinite(top) ? top : 0;
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${safeL} ${safeT} ${safeW} ${safeH}" width="128" height="128">${body}</svg>`;
  return sanitizeSvgMarkup(raw);
}

// ============================================================================
// 1. Microsoft Fluent Emoji 3D (MIT License — 90 verified 200-OK assets)
// ============================================================================
type Fluent3dSeed = [codepoint: string, label: string, keywords: string[]];

const FLUENT_3D_SEEDS: Fluent3dSeed[] = [
  // Faces & Emotions
  ["1f600", "Grinning Face", ["smile", "happy", "grin", "ยิ้ม", "ดีใจ", "มีความสุข"]],
  ["1f602", "Joy", ["laugh", "lol", "funny", "ขำ", "หัวเราะ", "ตลก"]],
  ["1f60d", "Heart Eyes", ["love", "crush", "adore", "รัก", "หลงรัก", "หัวใจ"]],
  ["1f970", "Smiling Hearts", ["love", "warm", "cute", "อบอุ่น", "น่ารัก", "รัก"]],
  ["1f60e", "Cool", ["sunglasses", "cool", "awesome", "เท่", "คูล", "เจ๋ง"]],
  ["1f929", "Star Struck", ["wow", "amazing", "star", "ว้าว", "สุดยอด", "ตื่นเต้น"]],
  ["1f973", "Party Face", ["party", "celebrate", "congrats", "ฉลอง", "ยินดี", "ปาร์ตี้"]],
  ["1f914", "Thinking", ["think", "hmm", "idea", "คิด", "สงสัย", "ครุ่นคิด"]],
  ["1f92f", "Mind Blown", ["shock", "wow", "mindblown", "อึ้ง", "ทึ่ง", "ตะลึง"]],
  ["1f62d", "Crying", ["cry", "sad", "tears", "ร้องไห้", "เศร้า", "เสียใจ"]],
  ["1f631", "Surprised", ["scream", "omg", "shock", "ตกใจ", "ช็อก"]],
  ["1f621", "Angry", ["mad", "angry", "upset", "โกรธ", "โมโห"]],
  ["1f634", "Sleeping", ["sleep", "zzz", "tired", "ง่วง", "นอน", "หลับ"]],
  ["1f917", "Hugging", ["hug", "care", "support", "กอด", "กำลังใจ"]],
  ["1f97a", "Pleading", ["please", "cute", "puppy", "อ้อน", "ขอร้อง", "น่ารัก"]],
  ["1f607", "Halo", ["angel", "good", "innocent", "นางฟ้า", "คนดี"]],

  // Hands & Reactions
  ["1f44d", "Thumbs Up", ["ok", "good", "like", "เยี่ยม", "ดีมาก", "ถูกใจ"]],
  ["1f44f", "Clapping", ["clap", "bravo", "congrats", "ปรบมือ", "เก่งมาก", "ยินดี"]],
  ["1f64c", "Raising Hands", ["yay", "hooray", "celebrate", "เย้", "สำเร็จ", "ดีใจ"]],
  ["1f64f", "Thank You", ["thanks", "please", "pray", "ขอบคุณ", "ไหว้", "สาธุ"]],
  ["1f4aa", "Strong", ["power", "fight", "muscle", "สู้ๆ", "แข็งแรง", "พลัง"]],

  // Highlights, Badges & Sparkles
  ["1f389", "Party Popper", ["celebrate", "party", "confetti", "ฉลอง", "พลุ", "ยินดี"]],
  ["1f525", "Fire", ["hot", "fire", "lit", "ไฟ", "มาแรง", "ฮอต", "เด็ด"]],
  ["2728", "Sparkles", ["sparkle", "magic", "new", "วิ้ง", "ประกาย", "วิเศษ"]],
  ["2b50", "Star", ["star", "favorite", "best", "ดาว", "เด่น", "โปรด"]],
  ["1f31f", "Glowing Star", ["glow", "star", "shine", "ดาวสว่าง", "เปล่งประกาย"]],
  ["1f4af", "100 Points", ["perfect", "100", "score", "เต็มร้อย", "สมบูรณ์แบบ", "เป๊ะ"]],
  ["26a1", "Lightning", ["fast", "energy", "bolt", "สายฟ้า", "เร็ว", "พลังงาน"]],
  ["1f3c6", "Trophy", ["win", "winner", "award", "ถ้วยรางวัล", "ชนะ", "รางวัล"]],
  ["1f451", "Crown", ["king", "queen", "vip", "มงกุฎ", "สุดยอด", "อันดับหนึ่ง"]],
  ["1f48e", "Gem", ["diamond", "gem", "precious", "เพชร", "อัญมณี", "ล้ำค่า"]],
  ["1f3af", "Target", ["goal", "focus", "bullseye", "เป้าหมาย", "โฟกัส", "ตรงเป้า"]],
  ["1f680", "Rocket", ["launch", "startup", "boost", "จรวด", "พุ่ง", "เริ่มต้น"]],

  // Hearts
  ["2764-fe0f", "Red Heart", ["heart", "love", "หัวใจ", "รัก"]],
  ["1f9e1", "Orange Heart", ["heart", "orange", "หัวใจส้ม", "อบอุ่น"]],
  ["1f49b", "Yellow Heart", ["heart", "yellow", "หัวใจเหลือง", "สดใส"]],
  ["1f49a", "Green Heart", ["heart", "green", "หัวใจเขียว", "ธรรมชาติ"]],
  ["1f499", "Blue Heart", ["heart", "blue", "หัวใจฟ้า", "สงบ"]],
  ["1f49c", "Purple Heart", ["heart", "purple", "หัวใจม่วง"]],

  // Study, Work & Notes
  ["1f4a1", "Light Bulb", ["idea", "tip", "bright", "ไอเดีย", "ความคิด", "หลอดไฟ", "เคล็ดลับ"]],
  ["1f4cc", "Pushpin", ["pin", "important", "note", "ปักหมุด", "สำคัญ", "หมุด"]],
  ["1f4ce", "Paperclip", ["attach", "clip", "file", "คลิปหนีบ", "แนบไฟล์"]],
  ["1f4dd", "Memo", ["note", "write", "memo", "จดบันทึก", "โน้ต", "เขียน"]],
  ["1f4da", "Books", ["study", "read", "books", "หนังสือ", "เรียน", "อ่าน"]],
  ["1f4bb", "Laptop", ["work", "code", "computer", "คอมพิวเตอร์", "ทำงาน", "เขียนโค้ด"]],
  ["1f9e0", "Brain", ["smart", "think", "mind", "สมอง", "คิดวิเคราะห์", "ความรู้"]],
  ["1f4bc", "Briefcase", ["business", "work", "office", "งาน", "ธุรกิจ", "ออฟฟิศ"]],
  ["1f393", "Graduation Cap", ["study", "degree", "school", "เรียนจบ", "การศึกษา", "มหาวิทยาลัย"]],
  ["1f4b0", "Money Bag", ["money", "finance", "budget", "เงิน", "การเงิน", "งบประมาณ"]],
  ["1f6e0-fe0f", "Tools", ["build", "fix", "tools", "เครื่องมือ", "ซ่อม", "ตั้งค่า"]],
  ["1f50d", "Magnifying Glass", ["search", "find", "inspect", "ค้นหา", "ตรวจสอบ", "แว่นขยาย"]],
  ["1f512", "Lock", ["secure", "private", "lock", "ล็อก", "ปลอดภัย", "ส่วนตัว"]],
  ["1f511", "Key", ["key", "secret", "solution", "กุญแจ", "คำตอบ", "สำคัญ"]],
  ["1f4c5", "Calendar", ["date", "schedule", "plan", "ปฏิทิน", "ตาราง", "นัดหมาย"]],
  ["23f0", "Alarm Clock", ["time", "deadline", "reminder", "นาฬิกา", "เวลา", "เตือนความจำ"]],
  ["1f514", "Bell", ["notify", "alert", "bell", "กระดิ่ง", "แจ้งเตือน"]],

  // Status & Bubbles
  ["2705", "Check Mark", ["done", "check", "yes", "เสร็จ", "ถูกต้อง", "ผ่าน"]],
  ["274c", "Cross Mark", ["no", "wrong", "cancel", "ผิด", "ยกเลิก", "ไม่ผ่าน"]],
  ["26a0-fe0f", "Warning", ["caution", "warning", "alert", "เตือน", "ระวัง"]],
  ["2757", "Exclamation", ["important", "urgent", "สำคัญมาก", "ด่วน"]],
  ["2753", "Question", ["question", "help", "why", "คำถาม", "สงสัย"]],
  ["1f4ac", "Speech Bubble", ["chat", "comment", "talk", "แชท", "พูดคุย", "คอมเมนต์"]],
  ["1f4ad", "Thought Bubble", ["dream", "thought", "imagine", "ความคิด", "จินตนาการ"]],

  // Nature & Sky
  ["1f308", "Rainbow", ["rainbow", "colorful", "สายรุ้ง", "สีสัน"]],
  ["2600-fe0f", "Sun", ["sunny", "morning", "bright", "พระอาทิตย์", "แดด", "เช้า"]],
  ["1f319", "Crescent Moon", ["moon", "night", "luno", "พระจันทร์", "กลางคืน", "ลูโน"]],
  ["1f30d", "Earth Globe", ["world", "global", "earth", "โลก", "สากล"]],
  ["1f338", "Cherry Blossom", ["flower", "sakura", "pink", "ดอกไม้", "ซากุระ", "น่ารัก"]],
  ["1f33b", "Sunflower", ["flower", "sunflower", "happy", "ทานตะวัน", "สดใส"]],
  ["1f340", "Four Leaf Clover", ["luck", "lucky", "green", "โชคดี", "ใบโคลเวอร์"]],

  // Cute Animals
  ["1f431", "Cat", ["cat", "kitty", "pet", "แมว", "เหมียว", "สัตว์เลี้ยง"]],
  ["1f436", "Dog", ["dog", "puppy", "pet", "หมา", "สุนัข", "น้องหมา"]],
  ["1f43b", "Bear", ["bear", "cute", "หมี", "น่ารัก"]],
  ["1f43c", "Panda", ["panda", "cute", "แพนด้า", "น่ารัก"]],
  ["1f98a", "Fox", ["fox", "clever", "จิ้งจอก", "ฉลาด"]],
  ["1f984", "Unicorn", ["unicorn", "magic", "dream", "ยูนิคอร์น", "แฟนตาซี"]],
  ["1f41d", "Honeybee", ["bee", "busy", "work", "ผึ้ง", "ขยัน"]],
  ["1f98b", "Butterfly", ["butterfly", "pretty", "ผีเสื้อ", "สวย"]],

  // Food, Art & Lifestyle
  ["2615", "Coffee", ["coffee", "cafe", "tea", "break", "กาแฟ", "พักเบรก", "คาเฟ่"]],
  ["1f370", "Shortcake", ["cake", "sweet", "birthday", "เค้ก", "ขนม", "วันเกิด"]],
  ["1f355", "Pizza", ["pizza", "food", "party", "พิซซ่า", "อาหาร"]],
  ["1f353", "Strawberry", ["strawberry", "fruit", "cute", "สตรอว์เบอร์รี", "ผลไม้"]],
  ["1f351", "Peach", ["peach", "fruit", "พีช", "ผลไม้"]],
  ["1f951", "Avocado", ["avocado", "healthy", "food", "อะโวคาโด", "สุขภาพ"]],
  ["1f3b5", "Musical Note", ["music", "song", "audio", "เพลง", "ดนตรี"]],
  ["1f3a8", "Artist Palette", ["art", "design", "draw", "ศิลปะ", "วาดรูป", "ออกแบบ"]],
  ["1f4f8", "Camera", ["photo", "camera", "memory", "กล้อง", "ถ่ายรูป", "ความทรงจำ"]],
  ["1f3ae", "Game Controller", ["game", "play", "fun", "เกม", "เล่นเกม", "สนุก"]],
  ["1f381", "Wrapped Gift", ["gift", "present", "surprise", "ของขวัญ", "เซอร์ไพรส์"]],
  ["1f388", "Balloon", ["balloon", "party", "celebrate", "ลูกโป่ง", "ฉลอง"]],
];

export const FLUENT_3D_STICKERS: StickerItem[] = FLUENT_3D_SEEDS.map(([codepoint, label, keywords]) => ({
  id: `fluent-3d:${codepoint}`,
  label,
  packId: "fluent-3d",
  url: buildFluent3dUrl(codepoint),
  fallbackUrls: [buildFluent3dFallbackUrl(codepoint)],
  keywords: [label.toLowerCase(), codepoint, ...keywords],
  mimeType: "image/webp",
}));

// ============================================================================
// 2. Streamline Stickies Color (CC BY 4.0 — Verified curated starter set)
// ============================================================================
type IconifySeed = [name: string, label: string, keywords: string[]];

const STICKIES_SEEDS: IconifySeed[] = [
  ["star", "Star Sticker", ["star", "favorite", "highlight", "ดาว", "เด่น"]],
  ["love", "Love Sticker", ["love", "heart", "cute", "รัก", "หัวใจ"]],
  ["sun", "Sun Sticker", ["sun", "sunny", "day", "พระอาทิตย์", "แดด"]],
  ["sun-clound-weather", "Sunny Cloud", ["weather", "cloud", "sun", "เมฆ", "อากาศ"]],
  ["plant-1", "Potted Plant", ["plant", "nature", "green", "ต้นไม้", "พืช"]],
  ["world-nature", "Earth Nature", ["nature", "eco", "world", "ธรรมชาติ", "โลก"]],
  ["rocket-launch-chart", "Rocket Growth", ["rocket", "growth", "launch", "จรวด", "เติบโต"]],
  ["medal", "Medal", ["medal", "winner", "award", "เหรียญ", "รางวัล"]],
  ["reward", "Reward", ["reward", "gift", "prize", "รางวัล", "ของขวัญ"]],
  ["wand", "Magic Wand", ["magic", "wand", "sparkle", "วิเศษ", "คทา"]],
  ["pen", "Pen", ["pen", "write", "draw", "ปากกา", "เขียน"]],
  ["book-library", "Books", ["book", "study", "library", "หนังสือ", "ห้องสมุด"]],
  ["school", "School", ["school", "study", "learn", "โรงเรียน", "เรียน"]],
  ["education-degree", "Graduation", ["degree", "graduate", "education", "เรียนจบ", "ปริญญา"]],
  ["science-lab", "Science Lab", ["science", "lab", "experiment", "วิทยาศาสตร์", "ทดลอง"]],
  ["telescope", "Telescope", ["space", "star", "explore", "กล้องโทรทรรศน์", "อวกาศ"]],
  ["astrology-study", "Astrology", ["stars", "moon", "magic", "ดวงดาว", "โหราศาสตร์"]],
  ["coding", "Coding", ["code", "dev", "programming", "เขียนโค้ด", "โปรแกรม"]],
  ["labtop", "Laptop", ["laptop", "computer", "work", "แล็ปท็อป", "คอม"]],
  ["bug", "Bug", ["bug", "debug", "fix", "บั๊ก", "แมลง"]],
  ["graph-bar", "Bar Chart", ["chart", "data", "analytics", "กราฟ", "สถิติ"]],
  ["graph-pie", "Pie Chart", ["chart", "pie", "report", "กราฟวงกลม", "รายงาน"]],
  ["money-coin-2", "Coins", ["coin", "money", "save", "เหรียญ", "เงิน"]],
  ["pile-of-money", "Money Stack", ["money", "finance", "rich", "เงิน", "การเงิน"]],
  ["time", "Clock Time", ["time", "clock", "schedule", "เวลา", "นาฬิกา"]],
  ["date-time-setting", "Date & Time", ["calendar", "date", "plan", "ปฏิทิน", "วันที่"]],
  ["mail", "Mail", ["mail", "email", "letter", "จดหมาย", "อีเมล"]],
  ["key", "Key", ["key", "unlock", "important", "กุญแจ", "สำคัญ"]],
  ["search", "Search", ["search", "find", "discover", "ค้นหา"]],
  ["validation-1", "Verified Check", ["check", "done", "valid", "ถูกต้อง", "เสร็จ"]],
  ["cancel-2", "Cancel", ["cancel", "no", "close", "ยกเลิก", "ผิด"]],
  ["help", "Help", ["help", "question", "info", "ช่วยเหลือ", "คำถาม"]],
  ["photography", "Camera", ["camera", "photo", "กล้อง", "รูปภาพ"]],
  ["picture", "Picture Frame", ["picture", "art", "image", "ภาพ", "กรอบรูป"]],
  ["filming-movie", "Movie Clapper", ["movie", "video", "film", "หนัง", "วิดีโอ"]],
  ["instruments-piano", "Piano", ["music", "piano", "เพลง", "เปียโน"]],
  ["earpod-connected", "Earbuds", ["music", "audio", "listen", "หูฟัง", "เพลง"]],
  ["backpack", "Backpack", ["travel", "bag", "school", "กระเป๋า", "เดินทาง"]],
  ["balloon-tour", "Hot Air Balloon", ["balloon", "travel", "sky", "บอลลูน", "เที่ยว"]],
  ["compass-1", "Compass", ["compass", "direction", "map", "เข็มทิศ", "นำทาง"]],
  ["globe-1", "Globe", ["globe", "world", "travel", "ลูกโลก", "ท่องเที่ยว"]],
  ["eiffel-tower", "Eiffel Tower", ["paris", "travel", "landmark", "หอไอเฟล", "เที่ยว"]],
  ["ghost", "Cute Ghost", ["ghost", "halloween", "cute", "ผี", "น่ารัก"]],
  ["snowman", "Snowman", ["winter", "snow", "holiday", "ตุ๊กตาหิมะ", "หน้าหนาว"]],
  ["candy-cane", "Candy Cane", ["sweet", "candy", "holiday", "ลูกกวาด", "ขนม"]],
  ["easter-egg", "Easter Egg", ["egg", "pastel", "cute", "ไข่", "พาสเทล"]],
  ["recycle", "Recycle", ["eco", "green", "recycle", "รีไซเคิล", "รักษ์โลก"]],
  ["wrench", "Wrench", ["tool", "fix", "build", "ประแจ", "ซ่อม"]],
];

export const STICKIES_CURATED_STICKERS: StickerItem[] = STICKIES_SEEDS.map(([name, label, keywords]) => ({
  id: `stickies:${name}`,
  label,
  packId: "stickies",
  url: buildIconifySvgUrl("streamline-stickies-color", name),
  keywords: [label.toLowerCase(), name.replace(/-/g, " "), ...keywords],
  mimeType: "image/svg+xml",
}));

// ============================================================================
// 3. Streamline Plump Color (CC BY 4.0 — Verified curated starter set)
// ============================================================================
const PLUMP_SEEDS: IconifySeed[] = [
  ["ai-technology-spark", "AI Spark", ["ai", "spark", "magic", "เอไอ", "ประกาย"]],
  ["ai-edit-robot", "Cute Robot", ["robot", "ai", "bot", "หุ่นยนต์", "เอไอ"]],
  ["ai-generate-variation-spark", "Magic Spark", ["sparkle", "creative", "วิเศษ", "สร้างสรรค์"]],
  ["balloon", "Balloon", ["balloon", "party", "celebrate", "ลูกโป่ง", "ฉลอง"]],
  ["bell", "Bell", ["bell", "alert", "notify", "กระดิ่ง", "แจ้งเตือน"]],
  ["book-1", "Book", ["book", "read", "study", "หนังสือ", "อ่าน"]],
  ["bookmark", "Bookmark", ["bookmark", "save", "favorite", "บุ๊กมาร์ก", "บันทึก"]],
  ["calendar-heart", "Calendar Heart", ["calendar", "date", "love", "ปฏิทิน", "วันสำคัญ"]],
  ["calendar-check", "Calendar Done", ["calendar", "done", "plan", "ปฏิทิน", "เสร็จ"]],
  ["calendar-mark", "Calendar Event", ["calendar", "event", "schedule", "นัดหมาย"]],
  ["cake-slice", "Cake Slice", ["cake", "sweet", "dessert", "เค้ก", "ขนม"]],
  ["coffee-mug", "Coffee Mug", ["coffee", "tea", "cafe", "กาแฟ", "ชา"]],
  ["coffee-bean", "Coffee Bean", ["coffee", "roast", "เมล็ดกาแฟ"]],
  ["camera-1", "Camera", ["camera", "photo", "กล้อง", "ถ่ายรูป"]],
  ["chat-bubble-oval-smiley-1", "Happy Chat", ["chat", "smile", "talk", "แชท", "ยิ้ม"]],
  ["chat-two-bubbles-oval", "Conversation", ["chat", "discuss", "คุย", "สนทนา"]],
  ["check-thick", "Check Mark", ["check", "done", "ok", "ถูก", "เสร็จ"]],
  ["circle-clock", "Clock", ["clock", "time", "นาฬิกา", "เวลา"]],
  ["compass-navigator", "Compass", ["compass", "explore", "เข็มทิศ", "สำรวจ"]],
  ["diamond-1", "Diamond", ["diamond", "gem", "vip", "เพชร", "อัญมณี"]],
  ["document-certificate", "Certificate", ["award", "certificate", "ใบรับรอง", "รางวัล"]],
  ["dog-1", "Cute Dog", ["dog", "puppy", "pet", "หมา", "สุนัข"]],
  ["fish", "Cute Fish", ["fish", "ocean", "pet", "ปลา", "ทะเล"]],
  ["earth-1", "Earth", ["earth", "world", "global", "โลก"]],
  ["feather-pen", "Feather Pen", ["pen", "write", "author", "ปากกาขนนก", "เขียน"]],
  ["eraser", "Eraser", ["eraser", "clean", "edit", "ยางลบ"]],
  ["file-folder", "Folder", ["folder", "files", "organize", "โฟลเดอร์", "แฟ้ม"]],
  ["airplane-enabled", "Airplane", ["travel", "flight", "plane", "เครื่องบิน", "เที่ยว"]],
  ["bicycle-bike", "Bicycle", ["bike", "sport", "travel", "จักรยาน", "ออกกำลัง"]],
  ["bag-suitcase-4", "Suitcase", ["travel", "trip", "luggage", "กระเป๋าเดินทาง", "เที่ยว"]],
  ["browser-code-1", "Code Window", ["code", "web", "dev", "โค้ด", "เว็บ"]],
  ["code-monitor-2", "Dev Monitor", ["computer", "code", "work", "คอม", "ทำงาน"]],
  ["bug", "Cute Bug", ["bug", "debug", "บั๊ก", "แมลง"]],
  ["dollar-coin", "Gold Coin", ["coin", "money", "เหรียญ", "เงิน"]],
  ["dumbell", "Dumbbell", ["fitness", "gym", "health", "ออกกำลังกาย", "ฟิตเนส"]],
  ["arrow-roadmap", "Roadmap", ["roadmap", "plan", "goal", "แผนงาน", "เป้าหมาย"]],
];

export const PLUMP_CURATED_STICKERS: StickerItem[] = PLUMP_SEEDS.map(([name, label, keywords]) => ({
  id: `plump:${name}`,
  label,
  packId: "plump",
  url: buildIconifySvgUrl("streamline-plump-color", name),
  keywords: [label.toLowerCase(), name.replace(/-/g, " "), ...keywords],
  mimeType: "image/svg+xml",
}));

// ============================================================================
// 4. Streamline Freehand Color (CC BY 4.0 — Verified curated starter set)
// ============================================================================
const FREEHAND_SEEDS: IconifySeed[] = [
  ["business-metaphor-lucky-cat", "Lucky Cat", ["cat", "lucky", "cute", "แมวกวัก", "โชคดี", "แมว"]],
  ["business-cash-idea", "Bright Idea", ["idea", "bulb", "money", "ไอเดีย", "หลอดไฟ"]],
  ["business-coaching-idea-jigsaw", "Puzzle Idea", ["puzzle", "idea", "team", "จิ๊กซอว์", "ไอเดีย"]],
  ["business-management-teamwork-clap", "Teamwork Clap", ["team", "clap", "win", "ปรบมือ", "ทีมเวิร์ก"]],
  ["business-workflow-project-management", "Project Plan", ["plan", "project", "workflow", "แผนงาน", "โปรเจกต์"]],
  ["advertising-money-idea", "Idea Spark", ["idea", "creative", "ความคิด", "สร้างสรรค์"]],
  ["alert-alarm-bell", "Alarm Bell", ["bell", "alert", "notify", "กระดิ่ง", "เตือน"]],
  ["alert-alarm-clock", "Alarm Clock", ["clock", "alarm", "time", "นาฬิกาปลุก", "เวลา"]],
  ["alerts-warning-triangle", "Warning Sign", ["warning", "caution", "เตือน", "ระวัง"]],
  ["book-bookmark", "Book Bookmark", ["book", "read", "study", "หนังสือ", "อ่าน"]],
  ["book-flip-page", "Open Book", ["book", "notes", "journal", "สมุด", "บันทึก"]],
  ["book-library-shelf-1", "Bookshelf", ["library", "books", "study", "ชั้นหนังสือ", "เรียน"]],
  ["bookmarks-document", "Marked Note", ["note", "bookmark", "เอกสาร", "บันทึก"]],
  ["calendar-date", "Calendar Date", ["calendar", "date", "plan", "ปฏิทิน", "วันที่"]],
  ["calendar-grid", "Monthly Planner", ["planner", "month", "schedule", "แพลนเนอร์", "ตาราง"]],
  ["camera", "Sketch Camera", ["camera", "photo", "กล้อง", "ถ่ายรูป"]],
  ["analytics-graph-pie", "Pie Chart", ["chart", "analytics", "กราฟ", "สถิติ"]],
  ["analytics-graph-bar-horizontal", "Bar Chart", ["chart", "report", "กราฟแท่ง", "รายงาน"]],
  ["analytics-board-graph-line", "Growth Board", ["board", "chart", "growth", "บอร์ด", "เติบโต"]],
  ["app-window-source-code", "Code Sketch", ["code", "dev", "เขียนโค้ด", "โปรแกรม"]],
  ["cloud-check", "Cloud Synced", ["cloud", "sync", "done", "คลาวด์", "ซิงก์"]],
  ["cash-payment-pen-signature", "Signature Pen", ["pen", "sign", "write", "เซ็นชื่อ", "ปากกา"]],
  ["cash-payment-coin-1", "Coin Sketch", ["coin", "money", "เหรียญ", "เงิน"]],
  ["board-game-chess-figures", "Strategy Chess", ["chess", "strategy", "game", "หมากรุก", "กลยุทธ์"]],
  ["board-game-dice-pawn", "Board Game", ["game", "dice", "fun", "เกม", "ลูกเต๋า"]],
  ["cleaning-robot-vacuum", "Robot Helper", ["robot", "home", "clean", "หุ่นยนต์", "บ้าน"]],
  ["accounting-abacus", "Abacus", ["math", "count", "calculate", "ลูกคิด", "คำนวณ"]],
  ["accounting-calculator", "Calculator", ["calc", "math", "budget", "เครื่องคิดเลข", "คำนวณ"]],
  ["accessories-retro-film-1", "Retro Film", ["film", "retro", "photo", "ฟิล์ม", "วินเทจ"]],
  ["bug-alert-message", "Bug Alert", ["bug", "fix", "issue", "บั๊ก", "แจ้งเตือน"]],
];

export const FREEHAND_CURATED_STICKERS: StickerItem[] = FREEHAND_SEEDS.map(([name, label, keywords]) => ({
  id: `freehand:${name}`,
  label,
  packId: "freehand",
  url: buildIconifySvgUrl("streamline-freehand-color", name),
  keywords: [label.toLowerCase(), name.replace(/-/g, " "), ...keywords],
  mimeType: "image/svg+xml",
}));

// ============================================================================
// 5. OpenMoji Color SVG (CC BY-SA 4.0 — Verified jsDelivr individual SVGs)
// ============================================================================
const OPENMOJI_SEEDS: Fluent3dSeed[] = [
  ["1F600", "Grinning Face", ["smile", "happy", "ยิ้ม", "ดีใจ"]],
  ["1F60D", "Heart Eyes", ["love", "heart", "รัก", "หัวใจ"]],
  ["1F973", "Party Face", ["party", "celebrate", "ฉลอง", "ปาร์ตี้"]],
  ["1F60E", "Cool Sunglasses", ["cool", "awesome", "เท่", "เจ๋ง"]],
  ["1F914", "Thinking Face", ["think", "hmm", "คิด", "สงสัย"]],
  ["1F525", "Fire", ["fire", "hot", "ไฟ", "มาแรง"]],
  ["2728", "Sparkles", ["sparkles", "magic", "วิ้ง", "ประกาย"]],
  ["2B50", "Star", ["star", "favorite", "ดาว", "เด่น"]],
  ["2764", "Red Heart", ["heart", "love", "หัวใจ", "รัก"]],
  ["1F389", "Party Popper", ["party", "confetti", "ฉลอง", "พลุ"]],
  ["1F680", "Rocket", ["rocket", "launch", "จรวด", "เริ่มต้น"]],
  ["1F4A1", "Light Bulb", ["idea", "bulb", "ไอเดีย", "หลอดไฟ"]],
  ["1F4CC", "Pushpin", ["pin", "note", "ปักหมุด", "หมุด"]],
  ["1F4DD", "Memo Note", ["memo", "write", "จดบันทึก", "โน้ต"]],
  ["1F4DA", "Stack of Books", ["books", "study", "หนังสือ", "เรียน"]],
  ["1F3AF", "Direct Hit", ["target", "goal", "เป้าหมาย", "โฟกัส"]],
  ["1F3C6", "Trophy", ["trophy", "award", "ถ้วยรางวัล", "ชนะ"]],
  ["1F451", "Crown", ["crown", "vip", "มงกุฎ"]],
  ["1F308", "Rainbow", ["rainbow", "color", "สายรุ้ง"]],
  ["1F319", "Crescent Moon", ["moon", "night", "luno", "พระจันทร์", "กลางคืน"]],
  ["1F338", "Cherry Blossom", ["flower", "sakura", "ดอกไม้", "ซากุระ"]],
  ["1F340", "Four Leaf Clover", ["clover", "lucky", "โชคดี"]],
  ["1F431", "Cat Face", ["cat", "kitty", "แมว", "เหมียว"]],
  ["1F436", "Dog Face", ["dog", "puppy", "หมา", "สุนัข"]],
  ["1F43C", "Panda", ["panda", "cute", "แพนด้า"]],
  ["1F984", "Unicorn", ["unicorn", "magic", "ยูนิคอร์น"]],
  ["1F98B", "Butterfly", ["butterfly", "nature", "ผีเสื้อ"]],
  ["2615", "Hot Coffee", ["coffee", "cafe", "กาแฟ", "พักเบรก"]],
  ["1F370", "Shortcake", ["cake", "sweet", "เค้ก", "ขนม"]],
  ["1F3A8", "Artist Palette", ["art", "paint", "ศิลปะ", "วาดรูป"]],
  ["1F3B5", "Music Note", ["music", "song", "เพลง", "ดนตรี"]],
  ["1F381", "Gift Box", ["gift", "present", "ของขวัญ"]],
  ["2705", "Check Mark", ["done", "check", "เสร็จ", "ถูกต้อง"]],
  ["26A1", "High Voltage", ["bolt", "fast", "สายฟ้า", "เร็ว"]],
  ["1F4AC", "Speech Balloon", ["chat", "speech", "แชท", "พูดคุย"]],
  ["1F4AD", "Thought Balloon", ["thought", "idea", "ความคิด"]],
];

export const OPENMOJI_CURATED_STICKERS: StickerItem[] = OPENMOJI_SEEDS.map(([codepoint, label, keywords]) => ({
  id: `openmoji:${codepoint}`,
  label,
  packId: "openmoji",
  url: buildOpenMojiSvgUrl(codepoint),
  fallbackUrls: [
    `https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/svg/${codepoint.toUpperCase()}.svg`,
  ],
  keywords: [label.toLowerCase(), codepoint.toLowerCase(), ...keywords],
  mimeType: "image/svg+xml",
}));

export const CURATED_STICKERS_BY_PACK: Record<BuiltinStickerPackId, StickerItem[]> = {
  "fluent-3d": FLUENT_3D_STICKERS,
  stickies: STICKIES_CURATED_STICKERS,
  plump: PLUMP_CURATED_STICKERS,
  freehand: FREEHAND_CURATED_STICKERS,
  openmoji: OPENMOJI_CURATED_STICKERS,
};

export const ALL_CURATED_STICKERS: StickerItem[] = [
  ...FLUENT_3D_STICKERS,
  ...STICKIES_CURATED_STICKERS,
  ...PLUMP_CURATED_STICKERS,
  ...FREEHAND_CURATED_STICKERS,
  ...OPENMOJI_CURATED_STICKERS,
];

// ============================================================================
// Recent Stickers Persistence
// ============================================================================
export const RECENT_STICKERS_STORAGE_KEY = "luno-recent-stickers";
const MAX_RECENT_STICKERS = 24;

export interface RecentStickerEntry {
  id: string;
  label: string;
  packId: Exclude<StickerPackId, "recent">;
  url: string;
  customStickerId?: string;
  mimeType?: string;
}

export function getRecentStickers(): RecentStickerEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_STICKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentStickerEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof item.id === "string" &&
          typeof item.label === "string" &&
          typeof item.packId === "string" &&
          typeof item.url === "string"
      )
      .slice(0, MAX_RECENT_STICKERS);
  } catch {
    return [];
  }
}

export const LUNO_STICKER_DRAG_MIME = "application/x-luno-sticker";
export const RECENT_STICKERS_UPDATED_EVENT = "luno:recent-stickers-updated";

const VALID_STICKER_DRAG_PACKS: ReadonlySet<string> = new Set<Exclude<StickerPackId, "recent">>([
  "fluent-3d",
  "stickies",
  "plump",
  "freehand",
  "openmoji",
  "custom",
]);

export function serializeStickerDragPayload(payload: StickerSelectionPayload): string {
  const aspectRatio =
    typeof payload.aspectRatio === "number" &&
    Number.isFinite(payload.aspectRatio) &&
    payload.aspectRatio > 0
      ? Math.round(Math.max(0.2, Math.min(5, payload.aspectRatio)) * 1000) / 1000
      : undefined;
  return JSON.stringify({
    id: payload.id,
    label: payload.label,
    packId: payload.packId,
    url: payload.packId === "custom" ? "" : payload.url,
    customStickerId: payload.customStickerId,
    mimeType: payload.mimeType,
    ...(aspectRatio !== undefined ? { aspectRatio } : {}),
  });
}

export function parseStickerDragPayload(
  raw: string | null | undefined
): StickerSelectionPayload | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const id = typeof parsed.id === "string" ? parsed.id.trim() : "";
    const label = typeof parsed.label === "string" ? parsed.label.trim() : "";
    const packId = typeof parsed.packId === "string" ? parsed.packId : "";
    if (!id || !label || !VALID_STICKER_DRAG_PACKS.has(packId)) return null;

    const typedPackId = packId as Exclude<StickerPackId, "recent">;
    const mimeType = typeof parsed.mimeType === "string" ? parsed.mimeType.trim() : undefined;
    const aspectRatio =
      typeof parsed.aspectRatio === "number" &&
      Number.isFinite(parsed.aspectRatio) &&
      parsed.aspectRatio > 0
        ? Math.max(0.2, Math.min(5, parsed.aspectRatio))
        : undefined;

    if (typedPackId === "custom") {
      const customStickerId =
        typeof parsed.customStickerId === "string" ? parsed.customStickerId.trim() : "";
      if (!customStickerId || /[\\/]|\.\./.test(customStickerId)) return null;
      return {
        id,
        label,
        packId: "custom",
        url: "",
        customStickerId,
        mimeType,
        ...(aspectRatio !== undefined ? { aspectRatio } : {}),
      };
    }

    const rawUrl = typeof parsed.url === "string" ? parsed.url.trim() : "";
    if (!/^https?:\/\//i.test(rawUrl)) return null;
    const parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") return null;

    return {
      id,
      label,
      packId: typedPackId,
      url: parsedUrl.href,
      mimeType,
      ...(aspectRatio !== undefined ? { aspectRatio } : {}),
    };
  } catch {
    return null;
  }
}

export function hasStickerDragPayload(dataTransfer: DataTransfer | null | undefined): boolean {
  if (!dataTransfer?.types) return false;
  return Array.from(dataTransfer.types).some(
    (type) => type.toLowerCase() === LUNO_STICKER_DRAG_MIME
  );
}

function notifyRecentStickersUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(RECENT_STICKERS_UPDATED_EVENT));
  }
}

export function recordRecentSticker(entry: RecentStickerEntry): RecentStickerEntry[] {
  const existing = getRecentStickers().filter((item) => item.id !== entry.id);
  const next = [entry, ...existing].slice(0, MAX_RECENT_STICKERS);
  try {
    localStorage.setItem(RECENT_STICKERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  notifyRecentStickersUpdated();
  return next;
}

export function removeRecentStickerById(id: string): RecentStickerEntry[] {
  const next = getRecentStickers().filter((item) => item.id !== id);
  try {
    localStorage.setItem(RECENT_STICKERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  notifyRecentStickersUpdated();
  return next;
}
