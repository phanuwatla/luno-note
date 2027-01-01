import React, { useState } from "react";
import {
  Sparkles,
  ShieldCheck,
  Lock,
  FileCode,
  Layers,
  History,
  CheckCircle2,
  ExternalLink,
  X,
  ChevronRight,
  Settings,
  HelpCircle,
  Clock,
  KeyRound,
  FileText,
  EyeOff,
  Zap,
  Video,
  QrCode,
  Archive,
  Mic,
  RefreshCw,
  FolderSync,
  Languages,
  Cloud,
  Download,
  Globe,
  Bookmark,
  CheckSquare,
  Table,
  Image,
  Volume2,
} from "@/components/shared/AppIcon";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  APP_VERSION,
  APP_AUTHOR,
  APP_AUTHOR_URL,
  APP_ABOUT_CREDIT,
  APP_LATEST_RELEASE_URL,
  openExternalUrl,
} from "@/lib/appVersion";

interface WhatsNewViewProps {
  onClose?: () => void;
  onOpenSettings?: (category?: string) => void;
  onOpenHelp?: (category?: string) => void;
  onOpenWebTab?: (url: string, initialTitle?: string) => void;
}

interface ReleaseVersion {
  version: string;
  releaseDate: string;
  isLatest?: boolean;
  tagline: { en: string; th: string };
  highlights: {
    title: { en: string; th: string };
    description: { en: string; th: string };
    icon: React.ElementType;
    badge?: { en: string; th: string; variant?: "default" | "secondary" | "outline" };
  }[];
  changes: {
    category: { en: string; th: string };
    items: { en: string; th: string }[];
  }[];
}

const RELEASES: ReleaseVersion[] = [
  {
    version: "1.6.5",
    releaseDate: "2027",
    isLatest: true,
    tagline: {
      en: "Native KaTeX LaTeX Math & Chemistry, Instant Theme-Matched Startup & Lazy-Loaded Speed, Luno AI Office/PDF/EPUB Reading with Direct Image Paste & Split-View Previews, Template Miniature Previews, Cross-Format Relations & Backlinks 1:1 Parity, and Unified System Motion",
      th: "รองรับสูตรคณิตศาสตร์และเคมี KaTeX เต็มรูปแบบ, เปิดแอปเร็วไร้การกะพริบตามธีมจริง, Luno AI อ่านไฟล์เอกสารและวางภาพพร้อมดูตัวอย่างใน Split View, พรีวิวเทมเพลตขนาดย่อ, กราฟความสัมพันธ์และ Backlinks ตรงกัน 100% และต่อยอดอนิเมชันมาตรฐานทั่วระบบ",
    },
    highlights: [
      {
        title: {
          en: "Native KaTeX LaTeX Math & Chemistry Across Editor, Live Preview & Luno AI",
          th: "รองรับสูตรคณิตศาสตร์ LaTeX และสมการเคมี mhchem ครบทั้งเอดิเตอร์และ Luno AI",
        },
        description: {
          en: "Write inline ($...$) and display block ($$...$$) LaTeX equations and mhchem chemical formulas with click-to-edit LaTeX inputs, Live Preview inline expansion, currency-safe parsing (so prices like $50-$100 stay untouched), lossless Markdown saving, and crisp rendering inside Luno AI replies.",
          th: "เขียนสมการคณิตศาสตร์และสูตรเคมีแบบแทรกบรรทัด ($...$) หรือแบบบล็อก ($$...$$) พร้อมคลิกแก้ไขสูตรได้ทันที รองรับการขยายในโหมด Live Preview ป้องกันการแปลงสกุลเงินผิดพลาด บันทึกกลับเป็น Markdown อย่างแม่นยำ และแสดงผลคมชัดในแชต Luno AI",
        },
        icon: FileCode,
        badge: { en: "KaTeX Math", th: "คณิตศาสตร์ & เคมี", variant: "default" },
      },
      {
        title: {
          en: "Instant Flicker-Free Startup & Lighter On-Demand Performance",
          th: "เปิดแอปไวขึ้นแบบไร้การกะพริบ พร้อมโหลดคอมโพเนนต์ตามการใช้งานจริง",
        },
        description: {
          en: "Boot directly into your active Dark/Light mode, Visual Style, and cached Theme Color Tone on Frame 0 with synced Electron window backgrounds, single-frame reveal, lazy-loaded editors, floating widgets, and PDF/updater modules, plus preserved per-tab editor and PDF session states across switches.",
          th: "เปิดโปรแกรมด้วยสีพื้นหลัง โหมดมืด/สว่าง และโทนสีธีมที่เลือกไว้ตั้งแต่เฟรมแรกโดยไม่กะพริบ ซิงก์สีหน้าต่าง Electron อัตโนมัติ แยกโหลดเอดิเตอร์ เครื่องมือลอยตัว และโมดูลขนาดใหญ่เมื่อใช้งานจริง พร้อมคงสถานะการแก้ไขและหน้า PDF ไว้ครบทุกแท็บ",
        },
        icon: Zap,
        badge: { en: "Performance", th: "เร็วและลื่นไหล", variant: "secondary" },
      },
      {
        title: {
          en: "Luno AI Document Extraction, Clipboard Image Paste, Split-View Previews & Smart Follow-Ups",
          th: "Luno AI อ่านไฟล์เอกสารหลากหลาย วางภาพจากคลิปบอร์ด ดูตัวอย่างใน Split View และคำถามต่อยอดตรงบริบท",
        },
        description: {
          en: "Attach .pptx, .docx, .xlsx, .ods, .odp, .odt, .pdf, .epub, .rtf, and .canvas files for clean structured AI reading, paste up to 4 images directly via Ctrl+V or right-click, click any attachment chip to preview it side-by-side in Split View, enjoy faster Gemini Auto-model hedging and richer Markdown previews, and click content-aligned follow-up suggestions matched to your reply language.",
          th: "แนบไฟล์งานนำเสนอ เอกสาร สเปรดชีต PDF และอีบุ๊ก (.pptx, .docx, .xlsx, .pdf, .epub) ให้ Luno AI อ่านโครงสร้างเนื้อหาได้สะอาดชัดเจน วางภาพจากคลิปบอร์ดได้สูงสุด 4 ภาพ คลิกป้ายไฟล์แนบเพื่อเปิดดูคู่กันใน Split View พร้อมระบบเลือกโมเดล Gemini ที่ตอบไวขึ้น และปุ่มคำถามต่อยอดที่ตรงกับเนื้อหาและภาษาที่คุยอยู่",
        },
        icon: Sparkles,
        badge: { en: "Luno AI", th: "อัปเกรด Luno AI", variant: "default" },
      },
      {
        title: {
          en: "Theme-Aware Template Miniature Previews & Cross-Format Relations Graph Parity",
          th: "พรีวิวเทมเพลตขนาดย่อตามธีมจริง พร้อมกราฟความสัมพันธ์และ Backlinks ที่ตรงกันทุกจุด",
        },
        description: {
          en: "Preview every template structure at a glance on Home Split-Peek cards and the 6-category Templates gallery with preserved scroll position, while Relations Graph and Right Panel Backlinks now share a unified cross-format link engine across Markdown, Canvas, Plain Text, HTML/CSS/JS, and local media.",
          th: "เห็นโครงร่างเทมเพลตได้ทันทีจากการ์ดบนหน้าแรกและหน้าเทมเพลตทั้ง 6 หมวดหมู่ พร้อมจำตำแหน่งเลื่อนหน้าเมื่อกลับจากหน้าพรีวิว และปรับเอนจินเชื่อมโยงของกราฟความสัมพันธ์ให้ตรงกับ Backlinks ด้านขวา 100% ครอบคลุมทั้งโน้ต แคนวาส โค้ดเว็บ และไฟล์สื่อ",
        },
        icon: Layers,
        badge: { en: "Workspace", th: "เวิร์กสเปซ & กราฟ", variant: "secondary" },
      },
      {
        title: {
          en: "System Fix Language Reliability, Live Tone Previews & Unified Motion Continuation",
          th: "ปรับปรุงความเสถียรระบบแก้พิมพ์ผิด พรีวิวโทนสีธีมสด และต่อยอดอนิเมชันมาตรฐานทั่วระบบ",
        },
        description: {
          en: "Hardened Windows Fix Language with Alt/Win menu suppression, extended navigation key handling, clipboard retry resilience, and contentEditable selection recovery; added live Theme Color Tone card previews in Settings, subtle tab corner styling, and continued Luno's standard system motion across Tags, Trash, Templates, Home Tips, Luno AI strips, Icon Picker, and Editor AI Diff panels.",
          th: "ยกระดับความแม่นยำของระบบแก้พิมพ์ผิดบน Windows และในช่องแก้ไขข้อความ ปรับพรีวิวโทนสีธีมบนการ์ดในหน้าตั้งค่าให้อัปเดตสดทันที พร้อมต่อยอดอนิเมชันมาตรฐานของระบบให้ครบถ้วนยิ่งขึ้นทั้งหน้าแท็ก ถังขยะ เทมเพลต ทิปหน้าแรก แถบไฟล์แนบและคำถามต่อยอด Luno AI หน้าเลือกไอคอน และแผงตรวจทาน AI Diff",
        },
        icon: RefreshCw,
        badge: { en: "Polish & Motion", th: "ความเสถียร & อนิเมชัน", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "KaTeX Math, Editor & Template Previews", th: "สูตรคณิตศาสตร์ KaTeX เอดิเตอร์ และพรีวิวเทมเพลต" },
        items: [
          {
            en: "Added native KaTeX + mhchem rendering for inline ($...$) and block ($$...$$) LaTeX expressions in Markdown Editor, Live Preview, Turndown serialization, and Luno AI chat/action previews, with currency-safe parsing and click-to-edit inputs.",
            th: "เพิ่มการแสดงผลสูตรคณิตศาสตร์และเคมีด้วย KaTeX และ mhchem ทั้งแบบแทรกบรรทัด ($...$) และแบบบล็อก ($$...$$) ในตัวแก้ไข Markdown โหมด Live Preview การบันทึก Markdown และแชต Luno AI พร้อมตัวกรองป้องกันการแปลงราคาสกุลเงินผิดพลาด",
          },
          {
            en: "Introduced theme-aware TemplateMiniPreview cards on Home (Split-Peek) and Templates (6 localized categories) with preserved catalog scroll position when returning from template preview.",
            th: "เพิ่มพรีวิวโครงร่างเทมเพลตขนาดย่อตามธีมจริงบนหน้าแรกและหน้าเทมเพลตทั้ง 6 หมวดหมู่ พร้อมจดจำตำแหน่งการเลื่อนหน้าแคตตาล็อกเมื่อกลับจากหน้าดูตัวอย่าง",
          },
          {
            en: "Cleaned up unused legacy references in Editor, improved narrow-pane Breadcrumb responsiveness, and added subtle corner geometry on active tabs.",
            th: "ทำความสะอาดโค้ดตกค้างในเอดิเตอร์ ปรับ Breadcrumb ให้รองรับหน้าจอแบ่งฝั่งขนาดแคบได้ดีขึ้น และเพิ่มรายละเอียดขอบมนบริเวณฐานแท็บที่เปิดใช้งาน",
          },
        ],
      },
      {
        category: { en: "Startup Speed, Architecture & Motion Continuation", th: "ความเร็วการเปิดแอป ประสิทธิภาพ และอนิเมชันระบบ" },
        items: [
          {
            en: "Eliminated startup visual flash with Frame-0 boot theme & Theme Color Tone restoration, synced native Electron window background colors, single-frame window reveal, deferred Google Fonts, split react-vendor chunks, lazy-loaded editors/floating widgets/updater, and preserved per-tab editor & PDF session states.",
            th: "ลดอาการหน้าจอกะพริบขณะเปิดโปรแกรมด้วยระบบคืนค่าธีมและโทนสีธีมตั้งแต่เฟรมแรก ซิงก์พื้นหลังหน้าต่าง Electron แยกโหลดเอดิเตอร์ เครื่องมือลอยตัว และตัวอัปเดตเมื่อจำเป็น พร้อมรักษาสถานะเซสชันของแต่ละแท็บและเอกสาร PDF",
          },
          {
            en: "Extended Luno's existing GPU-composited motion classes (luno-section-enter, luno-bar-enter) to TagsTabView, TrashView, TemplatesView category switches, HomeView Tip of the Day transitions, LunoAiView composer attachments & follow-up chips, IconPickerDialog grids, and AiAssistantPanel diff views (always respecting the UI Animations setting).",
            th: "ต่อยอดอนิเมชันมาตรฐานของระบบให้ครอบคลุมหน้าแท็ก ถังขยะ การสลับหมวดหมู่เทมเพลต การเปลี่ยนทิปบนหน้าแรก แถบไฟล์แนบและคำถามต่อยอดใน Luno AI ตารางเลือกไอคอน และแผงตรวจทาน AI Diff โดยเคารพการตั้งค่าเปิด/ปิดอนิเมชันเสมอ",
          },
        ],
      },
      {
        category: { en: "Luno AI Intelligence, Attachments & Relations Parity", th: "Luno AI ไฟล์แนบ และความแม่นยำของกราฟความสัมพันธ์" },
        items: [
          {
            en: "Added structured client-side text extraction for .pptx, .odp, .docx, .odt, .xlsx, .ods, .csv, .pdf, .epub, .rtf, and .canvas files, live text reading for the currently open unlocked PDF, direct Ctrl+V / right-click clipboard image paste (up to 4 images), and 1-click Split View preview on attachment chips.",
            th: "เพิ่มระบบอ่านโครงสร้างเอกสารจากไฟล์แนบ (.pptx, .odp, .docx, .odt, .xlsx, .ods, .csv, .pdf, .epub, .rtf, .canvas) อ่านข้อความจาก PDF ที่เปิดอยู่ วางภาพจากคลิปบอร์ดได้สูงสุด 4 ภาพ และคลิกป้ายไฟล์แนบเพื่อเปิดดูตัวอย่างใน Split View ได้ทันที",
          },
          {
            en: "Upgraded Gemini Auto-model hedging & busy cooldowns, expanded Ollama attached-context budgets, added content-aligned AI Contextual Follow-Up Chips matched to reply language, and enriched Luno AI Markdown rendering with footnotes, #tag badges, and YAML frontmatter stripping.",
            th: "อัปเกรดระบบเลือกโมเดล Gemini Auto ให้ตอบสนองเร็วขึ้น เพิ่มงบประมาณบริบทไฟล์แนบของ Ollama เพิ่มปุ่มคำถามต่อยอดที่ตรงตามเนื้อหาและภาษาที่สนทนา และเพิ่มการแสดงผลเชิงอรรถ ป้าย #tag และการตัด YAML frontmatter ใน Luno AI",
          },
          {
            en: "Unified Relations Graph and Right Panel Backlinks 1:1 across Markdown, Canvas, Plain Text, HTML/CSS/JS, and local media while excluding code blocks, comments, decorative stickers, external URLs, and locked notes, plus hardened Windows Fix Language helper timing and live Settings Theme Color Tone card previews.",
            th: "ปรับกราฟความสัมพันธ์และ Backlinks ด้านขวาให้ใช้กฎการเชื่อมโยงเดียวกัน 100% ข้ามไฟล์ Markdown แคนวาส โค้ดเว็บ และไฟล์สื่อ โดยไม่นับโค้ดบล็อกหรือโน้ตที่ล็อก พร้อมเพิ่มความเสถียรให้ระบบแก้พิมพ์ผิดบน Windows และพรีวิวโทนสีธีมสดในหน้าตั้งค่า",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.4",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "100% System-Wide Icon Pack Coverage, AI Video Generation & Pollinations Fallback, Smart AI Intent Routing, Pinned Chats & Version Snapshots, Split View Tab Drag-and-Drop, Responsive Panes & Unified System Motion",
      th: "ชุดไอคอนครบ 100% ทั่วทั้งแอป, สร้างวิดีโอ AI และสลับ Pollinations อัตโนมัติ, จัดเส้นทางคำสั่ง AI อัจฉริยะ, ปักหมุดแชตและเวอร์ชัน, ลากแท็บข้าม Split View และต่อยอดอนิเมชันมาตรฐานทั่วระบบ",
    },
    highlights: [
      {
        title: {
          en: "100% System-Wide Icon Pack Enforcement Across Every UI Surface",
          th: "ชุดไอคอน 6 สไตล์ครอบคลุมครบ 100% ทุกหน้าต่าง เมนู และเครื่องมือ",
        },
        description: {
          en: "Every standard UI icon across views, dialogs, context menus, toolbars, Radix controls, and floating tools now adapts seamlessly to your chosen Icon Pack (Lucide, Tabler, Phosphor, Phosphor Duotone, Remix, Iconoir) via an isolated high-performance icon context, while keeping custom brand logos intact.",
          th: "ยกระดับไอคอนมาตรฐานทุกจุดทั่วทั้งโปรแกรม ทั้งหน้าต่าง เมนูคลิกขวา กล่องโต้ตอบ แถบเครื่องมือ และเครื่องมือลอยตัว ให้เปลี่ยนตามชุดไอคอนทั้ง 6 สไตล์ได้ทันทีผ่าน Context แยกอิสระที่ทำงานรวดเร็ว โดยยังคงโลโก้แบรนด์เฉพาะของแอปไว้อย่างครบถ้วน",
        },
        icon: Layers,
        badge: { en: "Icon Packs", th: "ชุดไอคอนครบระบบ", variant: "default" },
      },
      {
        title: {
          en: "AI Video Generation, Pollinations AI Fallback & Smart Intent Router",
          th: "สร้างวิดีโอด้วย AI, สลับ Pollinations อัตโนมัติ และตรวจจับเจตนาคำสั่งอัจฉริยะ",
        },
        description: {
          en: "Generate AI videos (Google Veo or Pollinations Paid Pollen) with customizable aspect ratio, duration, preview, download, and 1-click insert into notes; enjoy automatic Pollinations AI image fallback (free keyless mode or optional Pollinations API key), multi-turn image editing, and automatic intent detection across Chat, Agent, Image, and Video modes.",
          th: "รองรับการสร้างวิดีโอ AI (Google Veo หรือ Pollinations แบบชำระเงิน) พร้อมเลือกสัดส่วน ความยาว ดูพรีวิว ดาวน์โหลด และแทรกลงโน้ตในคลิกเดียว เสริมด้วยระบบสลับไปใช้ Pollinations AI สร้างภาพอัตโนมัติ แก้ไขภาพต่อเนื่อง และตรวจจับความตั้งใจจากข้อความธรรมชาติให้อัตโนมัติ",
        },
        icon: Video,
        badge: { en: "AI Media", th: "AI ภาพ & วิดีโอ", variant: "secondary" },
      },
      {
        title: {
          en: "Pinned AI Chats, Pinned Version Snapshots & Background Completion Alerts",
          th: "ปักหมุดแชตและเวอร์ชันสำคัญ พร้อมแจ้งเตือนเมื่อ AI ทำงานเสร็จ",
        },
        description: {
          en: "Pin favorite Luno AI conversations and critical Version History snapshots to the top of their panels, and receive clickable completion notifications ('Open chat') whenever Luno AI finishes replying or generating images/videos while you work in another tab.",
          th: "ปักหมุดห้องแชต Luno AI และสแนปช็อตสำคัญในประวัติเวอร์ชันไว้ด้านบนสุดได้สะดวก พร้อมแจ้งเตือนแบบคลิกเปิดแชตได้ทันทีเมื่อ AI ตอบกลับหรือสร้างภาพและวิดีโอเสร็จขณะทำงานอยู่อีกแท็บ",
        },
        icon: Bookmark,
        badge: { en: "Workflow", th: "การทำงานไว", variant: "default" },
      },
      {
        title: {
          en: "Split View Drag-and-Drop Tab Transfer & Container-Responsive Panes",
          th: "ลากแท็บข้ามฝั่งใน Split View พร้อมเลย์เอาต์ปรับตามความกว้างแต่ละฝั่ง",
        },
        description: {
          en: "Drag and drop tabs smoothly between left and right Split View panes with live drop targets, paired with container-query responsive layouts so Settings, Templates, Luno AI, and Editors adapt crisply to narrow split panes.",
          th: "ลากแท็บสลับย้ายระหว่างหน้าต่างซ้าย-ขวาในโหมด Split View ได้โดยตรงพร้อมแถบแสดงตำแหน่งวาง และปรับเลย์เอาต์ทุกหน้าจอให้ตอบสนองตามความกว้างของแต่ละฝั่งด้วย Container Queries อย่างลงตัว",
        },
        icon: Zap,
        badge: { en: "Split View", th: "แบ่งหน้าจอ", variant: "secondary" },
      },
      {
        title: {
          en: "Interactive AI Mascot Animations & Unified System-Wide Motion Polish",
          th: "อนิเมชันมาสคอต Luno AI และต่อยอดอนิเมชันมาตรฐานทั่วทั้งระบบ",
        },
        description: {
          en: "Click the Luno AI mascot for playful micro-animations and preview Gino on desktop, alongside consistent Luno motion transitions extended across folder pickers, AI action cards, pinned lists, Find/Replace, custom table picker, Settings pagination, and Split View drop indicators (always honoring the UI Animations setting).",
          th: "คลิกมาสคอต Luno AI เพื่อเล่นอนิเมชันน่ารักพร้อมพรีวิว Gino และต่อยอดอนิเมชันมาตรฐานของระบบให้ครบถ้วนยิ่งขึ้นทั้งตัวเลือกโฟลเดอร์ การ์ดคำสั่ง AI รายการปักหมุด แถบแทนที่ข้อความ ตารางกำหนดเอง หน้าแบ่งธีม/ไอคอน และโซนวางแท็บ Split View โดยเคารพการตั้งค่าเปิด/ปิดอนิเมชันเสมอ",
        },
        icon: Sparkles,
        badge: { en: "Motion & Polish", th: "อนิเมชัน & ความลื่นไหล", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "System-Wide Icon Packs & Motion Continuation", th: "ชุดไอคอนครบระบบและอนิเมชันมาตรฐาน" },
        items: [
          {
            en: "Migrated every standard UI icon across 140+ components and Radix primitives to pack-aware AppIcon backed by an isolated IconPackContext so switching packs updates instantly with zero wasted Editor re-renders.",
            th: "ย้ายไอคอน UI มาตรฐานทั้งหมดกว่า 140 คอมโพเนนต์มาใช้ AppIcon ผ่าน IconPackContext แยกอิสระ เพื่อให้เปลี่ยนชุดไอคอนทั้ง 6 แบบได้ครบทุกจุดและลื่นไหลสูงสุด",
          },
          {
            en: "Extended Luno's existing GPU-composited motion classes (luno-tree-reveal, luno-section-enter, luno-bar-enter, luno-check-pop) to WorkspaceFolderTree, WorkspaceMediaPickerShell, LunoAiActionCard, TableInsertPicker, Find & Replace row, VersionHistoryPanel pinned section, LunoAiView pinned chats, Settings pagination & Ollama groups, and Split View drop targets, plus interactive Luno AI mascot click animations.",
            th: "ต่อยอดอนิเมชันมาตรฐานเดิมของระบบให้ครอบคลุมตัวเลือกโฟลเดอร์ การ์ดคำสั่ง AI การ์ดปักหมุด แถบแทนที่ ตารางขนาดกำหนดเอง การแบ่งหน้าธีม/ชุดไอคอน กลุ่มโมเดล Ollama และโซนวางแท็บ Split View พร้อมอนิเมชันคลิกมาสคอต Luno AI",
          },
        ],
      },
      {
        category: { en: "Luno AI Media, Intent Router, Pinning & Notifications", th: "Luno AI ภาพ/วิดีโอ, จัดเส้นทางคำสั่ง และปักหมุด" },
        items: [
          {
            en: "Added AI Video Generation (Google Veo & Pollinations Paid Pollen) with aspect ratio, duration, preview, download, and insert-into-note, plus automatic Pollinations AI image fallback (with optional Pollinations API key in Settings > AI Assistant), multi-turn visual editing, and Smart Intent Routing.",
            th: "เพิ่มการสร้างวิดีโอ AI พร้อมตั้งค่าสัดส่วนและเวลา ระบบสลับ Pollinations AI อัตโนมัติสำหรับสร้างภาพ การแก้ไขภาพต่อเนื่อง และตัววิเคราะห์เจตนาคำสั่งอัตโนมัติ",
          },
          {
            en: "Added Pinned Chats in Luno AI, Pinned Snapshots in Version History, and clickable background completion notifications ('Open chat') when AI finishes replies, images, or videos.",
            th: "เพิ่มระบบปักหมุดห้องแชตใน Luno AI, ปักหมุดสแนปช็อตในประวัติเวอร์ชัน และแจ้งเตือนพร้อมปุ่มเปิดแชตเมื่อ AI ทำงานเสร็จเบื้องหลัง",
          },
        ],
      },
      {
        category: { en: "Split View Ergonomics, Reliability & Standards", th: "Split View, ความเสถียร และมาตรฐานโค้ด" },
        items: [
          {
            en: "Added drag-and-drop tab transfer between Split View panes and custom Tailwind @container query support so every view adapts cleanly inside narrow split panes.",
            th: "เพิ่มการลากย้ายแท็บข้ามฝั่งในโหมด Split View และรองรับ Container Queries ให้ทุกมุมมองจัดวางได้สวยงามแม้เปิดแบ่งครึ่งหน้าจอ",
          },
          {
            en: "Hardened storage recovery, version history persistence, intent regex emoji handling, and icon-pack lint compliance across the codebase.",
            th: "เพิ่มความทนทานของการจัดเก็บประวัติเวอร์ชัน การจัดการพื้นที่จัดเก็บ และแก้ไขข้อผิดพลาดด้าน regex/ESLint ให้ผ่านมาตรฐานครบถ้วน",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.3",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "New Theme-Adaptive App Icon & Brand Menu, Luno AI Agent Mode & Browser Automation, Hybrid Stickers (Editor & Canvas), Plain Text Studio & Find/Replace, Google Drive Sharing & Per-Theme Color Tone",
      th: "ไอคอนโปรแกรมโฉมใหม่ปรับสีตามธีมและเมนูลัดโลโก้, โหมด Luno AI Agent และเบราว์เซอร์อัตโนมัติ, ระบบสติกเกอร์ไฮบริด, เอดิเตอร์ข้อความธรรมดาพร้อมค้นหาและแทนที่, แชร์ไฟล์/โฟลเดอร์ Google Drive และโทนสีเฉพาะธีม",
    },
    highlights: [
      {
        title: {
          en: "New 3D App Icon, Theme-Adaptive Logo & Sidebar Brand Menu",
          th: "ไอคอนโปรแกรมโฉมใหม่แบบ 3 มิติปรับสีตามธีม พร้อมเมนูลัดบนโลโก้",
        },
        description: {
          en: "Refreshed Luno Note's visual identity with a new isometric notebook app icon across Windows desktop, installer, taskbar, and web, paired with theme-adaptive SVG logos that harmonize with every accent color and a clickable Sidebar Brand Menu for instant version info, updates, and What's New.",
          th: "เปิดตัวไอคอนโปรแกรม Luno Note โฉมใหม่ทั่วทั้ง Windows ตัวติดตั้ง แถบงาน และเว็บ พร้อมโลโก้เวกเตอร์ในแอปที่ปรับเฉดสีกลมกลืนตามสีเน้นทุกโทนโดยอัตโนมัติ และเมนูลัดเมื่อคลิกโลโก้ในแถบข้างเพื่อดูเวอร์ชัน ตรวจหาอัปเดต และเปิดหน้ามีอะไรใหม่ได้ทันที",
        },
        icon: Sparkles,
        badge: { en: "New Icon", th: "ไอคอนใหม่", variant: "default" },
      },
      {
        title: {
          en: "Luno AI Agent Mode, Built-in Browser Automation, Memory & Power Tools",
          th: "โหมด Luno AI Agent, สั่งงานเบราว์เซอร์ในตัว, ความจำส่วนตัว และเครื่องมือขั้นสูง",
        },
        description: {
          en: "Switch to Agent Mode for multi-step workspace workflows and safe built-in browser searches/reads in Split View with a non-intrusive Ghost Cursor and instant Esc stop, plus clickable RAG Citation Chips, AI Canvas board generation, targeted Diff-Preview edits, folder-scoped .luno-ai.md rules, and local-only Personal AI Memory.",
          th: "สลับใช้โหมด Agent เพื่อทำงานหลายขั้นตอนใน Split View และค้นหาหรืออ่านเว็บในเบราว์เซอร์ในตัวอย่างปลอดภัยพร้อมเคอร์เซอร์เสมือนและปุ่มหยุด Esc รวมถึงป้ายอ้างอิงโน้ตต้นทาง การสร้างกระดาน Canvas ด้วย AI พรีวิว Diff ก่อนแก้โน้ต กฎโปรเจกต์ .luno-ai.md และความจำส่วนตัวของ AI แบบเก็บเฉพาะในเครื่อง",
        },
        icon: Zap,
        badge: { en: "AI Agent", th: "AI Agent", variant: "secondary" },
      },
      {
        title: {
          en: "Hybrid Sticker System (Markdown & Canvas) + Local Noto Color Emoji",
          th: "ระบบสติกเกอร์ไฮบริด (โน้ตและแคนวาส) พร้อมฟอนต์ Noto Color Emoji ในเครื่อง",
        },
        description: {
          en: "Place borderless, draggable, resizable, and rotatable stickers freely over Markdown notes and Canvas boards from curated 3D Emoji, Stickies, Plump Color, Freehand, OpenMoji, or custom PNG/WebP/SVG/GIF imports with automatic offline caching and crisp local Noto Color Emoji rendering.",
          th: "ติดสติกเกอร์ลอยตัวไร้กรอบบนหน้าโน้ต Markdown และกระดาน Canvas พร้อมลากย้าย ย่อขยาย และหมุนองศาได้อิสระ เลือกได้ทั้ง 3D Emoji, ชุดสติกเกอร์ SVG, OpenMoji หรือนำเข้าภาพของคุณเอง (PNG, WebP, SVG, GIF) พร้อมแคชออฟไลน์และฟอนต์ Noto Color Emoji ในตัว",
        },
        icon: Image,
        badge: { en: "Stickers", th: "สติกเกอร์", variant: "default" },
      },
      {
        title: {
          en: "Plain Text (.txt) Studio Toolbar, Find & Replace & Global Text Menu",
          th: "แถบเครื่องมือไฟล์ข้อความธรรมดา, ค้นหาและแทนที่ และเมนูคลิกขวาข้อความทั่วแอป",
        },
        description: {
          en: "Upgraded Plain Text notes with case transforms, line sorting/deduplication, Quick Insert snippets, Line Numbers, Monospace toggle, Go to Line (Ctrl+G), and 1-click Convert to Markdown, alongside full Find & Replace (Ctrl+H) and a unified right-click text menu (Cut, Copy, Paste, Translate Selection, Fix Language) across all inputs.",
          th: "ยกระดับไฟล์ .txt ด้วยเครื่องมือแปลงตัวพิมพ์ เรียงและลบบรรทัดซ้ำ แทรกรายการและวันเวลา เลขบรรทัด ฟอนต์ Monospace ข้ามบรรทัดด้วย Ctrl+G และแปลงเป็น .md ในคลิกเดียว พร้อมค้นหาและแทนที่ (Ctrl+H) และเมนูคลิกขวาข้อความมาตรฐานเดียวทั่วทั้งแอป",
        },
        icon: FileText,
        badge: { en: "Editor Studio", th: "เอดิเตอร์", variant: "secondary" },
      },
      {
        title: {
          en: "Google Drive File/Folder Sharing, Per-Theme Color Tone & Large-Vault Speed",
          th: "แชร์ไฟล์และโฟลเดอร์ Google Drive, ปรับโทนสีเฉพาะธีม และสแกน Workspace เร็วขึ้น",
        },
        description: {
          en: "Share individual files or entire folders via Google Drive with Drive-style shared badges across all views and automatic share recovery from Trash, customize independent Theme Color Tones per visual style (including tri-color themes), and enjoy unified workspace folder tree pickers plus faster async workspace scanning.",
          th: "แชร์ไฟล์เดี่ยวหรือทั้งโฟลเดอร์ผ่าน Google Drive พร้อมไอคอนแสดงสถานะการแชร์ทั่วทุกมุมมองและกู้คืนสิทธิ์แชร์เมื่อนำกลับจากถังขยะ ปรับโทนสีพื้นหลังเฉพาะธีมแยกจากสีเน้นได้อย่างอิสระ รวมถึงตัวเลือกไฟล์แบบโครงสร้างโฟลเดอร์เดียวทั้งแอปและระบบสแกนไฟล์ขนาดใหญ่แบบไม่บล็อกหน้าจอ",
        },
        icon: Cloud,
        badge: { en: "Sync & UX", th: "ซิงก์ & UX", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "New Brand Identity & Appearance", th: "อัตลักษณ์ไอคอนใหม่และการแสดงผล" },
        items: [
          {
            en: "Replaced app icon across Windows desktop, NSIS installer, taskbar, and web favicons with the new 3D isometric Luno notebook icon and theme-adaptive SVG logos.",
            th: "เปลี่ยนไอคอนโปรแกรมโฉมใหม่ทั่วทั้งแอปเดสก์ท็อป ตัวติดตั้ง แถบงาน และเว็บ พร้อมโลโก้ SVG ที่ปรับสีกลมกลืนตามสีเน้นอัตโนมัติ",
          },
          {
            en: "Added clickable Sidebar Brand Menu popover for version info, What's New, and one-click update checks, plus per-card Theme Color Tone selection (Theme Default, Follow Accent, or 19 preset/tri-color tones).",
            th: "เพิ่มเมนูลัดบนโลโก้แถบข้างสำหรับดูเวอร์ชัน เปิดหน้ามีอะไรใหม่ และตรวจหาอัปเดต พร้อมตัวเลือกโทนสีเฉพาะธีมแยกจากสีเน้นได้อย่างอิสระ",
          },
        ],
      },
      {
        category: { en: "Luno AI Agent Mode & Workspace Power Tools", th: "Luno AI โหมด Agent และเครื่องมือจัดการ Workspace" },
        items: [
          {
            en: "Added Chat / Agent mode switch with Split View Workspace Policy, auto-yielding Agent Ghost Cursor, instant Esc stop, and safe built-in browser automation (blocking password inputs and confirming sensitive submits).",
            th: "เพิ่มสลับโหมด Chat / Agent พร้อมนโยบายการทำงานใน Split View เคอร์เซอร์เสมือนที่หลบอัตโนมัติเมื่อผู้ใช้ขยับเมาส์หรือพิมพ์ หยุดทันทีด้วย Esc และการควบคุมเบราว์เซอร์ในตัวอย่างปลอดภัย",
          },
          {
            en: "Added Hybrid BM25 + Thai word-segmented workspace search with clickable Citation Chips, AI Canvas board generation, targeted Diff-Preview edits, .luno-ai.md project rules, local Personal AI Preferences Memory, Contextual Follow-up Chips, and brand-matched AI model icons.",
            th: "เพิ่มการค้นหาโน้ตแบบผสานคำไทยพร้อมป้ายอ้างอิงคลิกเปิดต้นทาง สร้างกระดาน Canvas ด้วย AI พรีวิว Diff ก่อนแก้ไข กฎโปรเจกต์ .luno-ai.md ความจำส่วนตัวของ AI ปุ่มถามต่อยอดอัตโนมัติ และไอคอนตามตระกูลโมเดล AI",
          },
        ],
      },
      {
        category: { en: "Stickers, Plain Text Studio, Sharing & Performance", th: "สติกเกอร์, ข้อความธรรมดา, การแชร์ และประสิทธิภาพ" },
        items: [
          {
            en: "Added Hybrid Sticker Picker & Side Panel across Markdown and Canvas (Fluent 3D Emoji, Stickies, Plump Color, Freehand, OpenMoji, and custom PNG/WebP/SVG/GIF imports with offline cache) plus bundled local Noto Color Emoji fonts.",
            th: "เพิ่มระบบสติกเกอร์ไฮบริดสำหรับ Markdown และ Canvas พร้อมแคชออฟไลน์ นำเข้าสติกเกอร์ส่วนตัวได้ และฝังฟอนต์ Noto Color Emoji ในเครื่อง",
          },
          {
            en: "Added Plain Text (.txt) Studio Toolbar, In-Note Find & Replace (Ctrl+H), Go to Line (Ctrl+G), Global Text Context Menu, Google Drive file/folder sharing with shared badges, unified Workspace Folder Tree pickers, sticky sidebar folders, Recent Files tracking, and async workspace scanning.",
            th: "เพิ่มแถบเครื่องมือไฟล์ .txt, ค้นหาและแทนที่ (Ctrl+H), ข้ามบรรทัด (Ctrl+G), เมนูคลิกขวาข้อความทั่วแอป, แชร์ไฟล์และโฟลเดอร์ผ่าน Google Drive, ตัวเลือกไฟล์แบบโครงสร้างโฟลเดอร์เดียวกันทั้งแอป และระบบสแกน Workspace แบบไม่บล็อกการทำงาน",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.2",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Luno AI App Awareness & Safe In-App Control, 48 Visual Styles with Harmonized Text Colors, Customizable Keyboard Shortcuts, In-Note Search, Table Grid Picker & Full PIN Locking Parity",
      th: "Luno AI รับรู้และสั่งงานภายในแอปอย่างปลอดภัย, 48 สไตล์ธีมพร้อมปรับสีตัวอักษร, ปรับแต่งคีย์ลัดได้เอง, ค้นหาในโน้ต, ตัวเลือกตารางกริด และล็อก PIN ครบทุกไฟล์ที่สร้างได้",
    },
    highlights: [
      {
        title: {
          en: "Luno AI App Awareness & 3-Tier Safe In-App Control",
          th: "Luno AI รับรู้บริบทในแอปและสั่งงานอย่างปลอดภัย 3 ระดับ",
        },
        description: {
          en: "Allow Luno AI to read unlocked workspace awareness and execute safe UI actions (switching themes, opening tabs, finding notes) with 1-click Undo, or propose note creation, tagging, appending, and trashing via preview Confirmation Cards, with API keys and PIN-locked notes strictly isolated.",
          th: "อนุญาตให้ Luno AI รับรู้ภาพรวมการตั้งค่าและไฟล์ที่ไม่ได้ล็อก พร้อมสั่งปรับธีม เปิดแท็บ หรือจัดการการแสดงผลได้ทันทีโดยมีปุ่มย้อนกลับในคลิกเดียว รวมถึงเสนอสร้าง แก้ชื่อ ติดแท็ก หรือย้ายลงถังขยะผ่านการ์ดยืนยันที่ปลอดภัย โดยไม่เข้าถึงคีย์หรือโน้ตที่ล็อก PIN เด็ดขาด",
        },
        icon: Sparkles,
        badge: { en: "Smart AI", th: "AI สั่งงานได้", variant: "default" },
      },
      {
        title: {
          en: "48 Visual Styles & Dynamic Accent/Text Color Harmonization",
          th: "48 สไตล์ธีมพร้อมระบบปรับสมดุลสีอัตโนมัติและสีตัวอักษรแยกอิสระ",
        },
        description: {
          en: "Expanded Visual Styles to 48 curated looks (from Paper, Nord, and Glass to Matcha, Blueprint, Sakura, Terminal, Holo, Velvet, and Honeyglass) paired with automated WCAG accent harmony and independent Interface & Editor text color pickers.",
          th: "ขยายสไตล์ธีมเป็น 48 รูปแบบ พร้อมระบบคำนวณความกลมกลืนสีเน้นและคอนทราสต์อัตโนมัติ และเพิ่มตัวเลือกกำหนดสีตัวอักษรเมนูกับตัวอักษรเอดิเตอร์แยกกันได้อย่างอิสระ",
        },
        icon: Zap,
        badge: { en: "48 Themes", th: "48 ธีม", variant: "secondary" },
      },
      {
        title: {
          en: "Customizable Keyboard Shortcuts + Global Fix Language Sync",
          th: "ปรับแต่งคีย์ลัดได้เองทั่วแอปพร้อมซิงก์ไปยังตัวช่วยซ่อมภาษาทั้งระบบ",
        },
        description: {
          en: "Record custom keyboard bindings in Settings > Shortcuts across General, Editor formatting, Canvas, PDF tools, and System-wide Fix Language (with real-time validation and conflict detection synced cleanly to Windows Tray helper LunoFixLang).",
          th: "บันทึกคีย์ลัดใหม่ได้เองใน การตั้งค่า > ทางลัด ทั้งคำสั่งทั่วไป จัดรูปแบบข้อความ แคนวาส PDF และคีย์ลัดซ่อมภาษาทั้งระบบ พร้อมตรวจจับปุ่มชนและซิงก์ไปยังตัวช่วยพื้นหลัง LunoFixLang บน Windows ทันที",
        },
        icon: KeyRound,
        badge: { en: "Shortcuts", th: "คีย์ลัดอิสระ", variant: "default" },
      },
      {
        title: {
          en: "In-Note Find, Table Grid Picker, Text/Highlight Colors & Plain Paste",
          th: "ค้นหาในโน้ต, ตัวเลือกตารางกริด, สีตัวอักษร/ไฮไลต์ และวางข้อความล้วน",
        },
        description: {
          en: "Search inside Markdown and Plain Text notes with Ctrl+F match cycling, insert tables via a 6×8 interactive Grid Picker (or custom size up to 20×12 with column alignment), apply custom per-selection text & highlight colors, and paste clean unformatted text anytime.",
          th: "ค้นหาข้อความภายในโน้ตด้วย Ctrl+F พร้อมปุ่มถัดไปและก่อนหน้า แทรกตารางด้วยตารางกริดแบบลากเลือกหรือกำหนดขนาดสูงสุด 20×12 พร้อมจัดแนวคอลัมน์ ระบายสีข้อความและไฮไลต์เฉพาะจุด และวางข้อความล้วนได้อย่างสะอาดตา",
        },
        icon: FileText,
        badge: { en: "Editor UX", th: "เอดิเตอร์", variant: "secondary" },
      },
      {
        title: {
          en: "Full-Format PIN Locking Parity, Drive Mirror Sync & Collision Guard",
          th: "ล็อก PIN ครบทุกไฟล์ที่สร้างได้, Google Drive Mirror Sync และกันไฟล์ซ้ำ",
        },
        description: {
          en: "Unified 6-digit PIN AES-256 locking across every creatable format (.md, .txt, .html, .css, .js, .canvas), added Google Drive Mirror Sync & non-overwriting file/folder collision safety, compact file type badges toggle, and uniform calm Settings-grade copy & tooltips.",
          th: "รองรับการล็อกรหัส PIN 6 หลักครอบคลุมทุกไฟล์ที่สร้างได้ (.md, .txt, .html, .css, .js, .canvas) ยกระดับซิงก์ Google Drive แบบ Mirror ป้องกันการเขียนทับไฟล์หรือโฟลเดอร์ชื่อซ้ำ เพิ่มสวิตช์ป้ายบอกประเภทไฟล์ และปรับปรุงคำอธิบายกับ Tooltip ให้เป็นมาตรฐานเดียวกัน",
        },
        icon: ShieldCheck,
        badge: { en: "Sync & Security", th: "ซิงก์ & ความปลอดภัย", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "Luno AI Awareness & In-App Control", th: "Luno AI และการสั่งงานภายในแอป" },
        items: [
          {
            en: "Added Real-Time App Awareness, In-App Control, and Confirm Every Action settings with interactive LunoAiActionCard approvals and 1-click Undo snapshots.",
            th: "เพิ่มสวิตช์รับรู้บริบทแอป การควบคุมภายในแอป และตัวเลือกยืนยันทุกคำสั่ง พร้อมการ์ดพรีวิวและปุ่มย้อนกลับการตั้งค่าในคลิกเดียว",
          },
          {
            en: "Strictly guards against prompt-injection from note/attachment text and blocks access to API keys, credentials, system paths, or PIN-locked notes.",
            th: "ป้องกันคำสั่งแอบแฝงจากเนื้อหาโน้ตหรือไฟล์แนบ และปิดกั้นการเข้าถึงคีย์ ข้อมูลรับรอง พาธระบบ และโน้ตที่ล็อก PIN อย่างเข้มงวด",
          },
        ],
      },
      {
        category: { en: "Visual Themes, Shortcuts & Rich Editor", th: "สไตล์ธีม คีย์ลัด และเอดิเตอร์" },
        items: [
          {
            en: "Expanded Visual Styles to 48 themes with build-time CSS rule harmony and separate Interface & Editor Text Color customization.",
            th: "ขยายสไตล์ธีมเป็น 48 รูปแบบพร้อมระบบปรับสมดุลสีอัตโนมัติ และเพิ่มการปรับแต่งสีตัวอักษรเมนูและเอดิเตอร์แยกกันได้",
          },
          {
            en: "Added customizable keyboard shortcut recording & conflict validation across General, Formatting, Canvas, PDF, and Windows LunoFixLang global shortcut.",
            th: "เพิ่มระบบบันทึกและปรับแต่งคีย์ลัดได้เองพร้อมตรวจสอบความซ้ำซ้อน รองรับถึงตัวช่วยซ่อมภาษา LunoFixLang บน Windows",
          },
          {
            en: "Added In-Note Search (Ctrl+F in Markdown/Plain Text), interactive Table Insert Grid Picker with column alignment, per-selection text/highlight colors, Paste Plain Text, and optional file type badges.",
            th: "เพิ่มค้นหาข้อความภายในโน้ต ตัวเลือกแทรกตารางแบบกริดพร้อมจัดแนวคอลัมน์ สีข้อความและไฮไลต์เฉพาะจุด วางแบบข้อความล้วน และตัวเลือกแสดงป้ายประเภทไฟล์",
          },
        ],
      },
      {
        category: { en: "Sync, Security, Standards & Packaging", th: "การซิงก์ ความปลอดภัย และมาตรฐานโค้ด" },
        items: [
          {
            en: "Enforced 6-digit PIN encryption parity across all creatable formats (.md, .markdown, .txt, .html, .css, .js, .canvas) plus atomic case-only file renames and duplicate collision guards.",
            th: "รองรับการล็อกรหัส PIN ครบทุกชนิดไฟล์ที่สร้างในแอป ปรับการเปลี่ยนชื่อไฟล์ที่ต่างเฉพาะตัวพิมพ์เล็ก-ใหญ่ให้ปลอดภัย และกันการบันทึกทับไฟล์ชื่อซ้ำ",
          },
          {
            en: "Upgraded Google Drive Mirror Sync reconciliation with clearer offline/success sync toasts, Google Workspace popup sign-in support in Web Viewer, and refreshed Tips & AI knowledge.",
            th: "ปรับปรุงระบบซิงก์ Google Drive แบบ Mirror พร้อมแจ้งเตือนสถานะที่ชัดเจนขึ้น รองรับป๊อปอัปลงชื่อเข้าใช้องค์กรในเบราว์เซอร์ในตัว และอัปเดตเคล็ดลับและคลังความรู้ Luno AI",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.1",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Custom Editor Wallpapers, 25 Font Presets & 6 Icon Packs, Instant Settings Search, 12 Canvas Starter Templates, Unified 60fps Color Picker & PDF/AI Refinements",
      th: "วอลเปเปอร์พื้นหลังเอดิเตอร์, 25 ฟอนต์และชุดไอคอน 6 สไตล์, ช่องค้นหาการตั้งค่าทันที, เทมเพลตแคนวาส 12 แบบ, ตัวเลือกสี 60fps และยกระดับ PDF/AI",
    },
    highlights: [
      {
        title: {
          en: "Custom Editor Background Wallpapers & Unified 60fps Color Picker",
          th: "วอลเปเปอร์พื้นหลังเอดิเตอร์และตัวเลือกสี Custom 60fps มาตรฐานเดียวกัน",
        },
        description: {
          en: "Personalize Markdown, Plain Text, Code, Infinite Canvas, PDF, and Media views with a shared background wallpaper (up to 15 MB) featuring opacity, blur, cover/contain/fill/tile fit, and position controls, paired with a 60fps HSV/HEX/Eyedropper Color Picker unified across Settings, Editor, PDF, Canvas, and Icons.",
          th: "ตั้งค่าภาพพื้นหลังเอดิเตอร์ได้สูงสุด 15 MB (เลือกจากเครื่องหรือ Workspace) ปรับความทึบ เบลอ โหมดจัดวาง และตำแหน่งได้พร้อมกันทั้ง Markdown, โค้ด, แคนวาส, PDF และสื่อ พร้อมแผงเลือกสี custom SV/Hue/HEX/ดูดสี 60fps เดียวกันทั่วทั้งโปรแกรม",
        },
        icon: Image,
        badge: { en: "Personalization", th: "ปรับแต่ง", variant: "default" },
      },
      {
        title: {
          en: "Instant Settings Search, 25 Built-in Fonts, 6 Icon Packs & Theme Pagination",
          th: "ค้นหาการตั้งค่าทันที, 25 ฟอนต์ในตัว, 6 ชุดไอคอน และหน้าเลือกธีมแบบแบ่งหน้า",
        },
        description: {
          en: "Search every setting, preset value, and keyboard shortcut from the Settings header; choose from 25 built-in fonts (adding Fira Code, Anuphan, Plus Jakarta Sans, Space Grotesk, K2D, Trirong, Pridi, Pixelify Sans, Charm), switch across 6 icon packs (adding Phosphor Duotone, Remix Icon, and Iconoir), and browse paginated themes and packs effortlessly.",
          th: "ค้นหาเมนู ตัวเลือก และคีย์ลัดได้ทันทีจากแถบค้นหาในหน้าตั้งค่า เพิ่มฟอนต์ในตัวเป็น 25 แบบ (เช่น Fira Code, Anuphan, Plus Jakarta Sans, Space Grotesk, K2D, Trirong, Pridi, Pixelify Sans, Charm) เพิ่มชุดไอคอนเป็น 6 ชุด (รวม Phosphor Duotone, Remix, Iconoir) และรองรับการแบ่งหน้าธีม/ชุดไอคอนอย่างเป็นระเบียบ",
        },
        icon: Settings,
        badge: { en: "Settings UX", th: "ตั้งค่าฉับไว", variant: "secondary" },
      },
      {
        title: {
          en: "12 Canvas Starter Templates, Card Styling, Group Arrange & Live Canvas Preview",
          th: "เทมเพลตแคนวาส 12 แบบ, แต่งตัวอักษร/สี/จัดเรียงในกลุ่ม และพรีวิวแคนวาสสด",
        },
        description: {
          en: "Expanded Infinite Canvas with 12 visual starter templates (Mind Map, Kanban, Flowchart, Decision Tree, System Architecture, User Flow, SWOT, Retro, Roadmap, ER Diagram, Weekly Planner, Study), per-card font family, text/border/fill controls, Group Arrange alignment tools, and 100% matching Canvas Preview in Version History.",
          th: "ขยายเทมเพลตแคนวาสเป็น 12 แบบ (Mind Map, Kanban, Flowchart, Decision Tree, System Architecture, User Flow, SWOT, Retro, Roadmap, ER Diagram, Weekly Planner, Study) เพิ่มตัวเลือกฟอนต์ สีข้อความ/กรอบ/พื้นในการ์ด คำสั่งจัดเรียงการ์ดในกลุ่ม และพรีวิวแคนวาสในประวัติเวอร์ชันที่ตรงกับเอดิเตอร์จริง",
        },
        icon: Layers,
        badge: { en: "Canvas 1.6.1", th: "แคนวาส 1.6.1", variant: "default" },
      },
      {
        title: {
          en: "PDF Corner Rotation, 12 Shapes, Snug Text Highlights & Upgraded Emoji Picker",
          th: "หมุนชิ้นงาน PDF จากมุม 12 รูปทรง ไฮไลต์พอดีบรรทัด และตัวเลือกอิโมจิใหม่",
        },
        description: {
          en: "Upgraded PDF Editor with corner-proximity rotation and live angle cursors, 8 new flowchart/diagram shapes, snug multi-line text highlight rectangles, Form Data & Flattened PDF inside the unified breadcrumb Save menu, plus a searchable 10-tab Emoji Picker with crisp Twemoji Country Flags.",
          th: "ยกระดับ PDF Editor ด้วยการหมุนจากมุมพร้อมเคอร์เซอร์บอกองศา รูปทรงใหม่ครบ 12 แบบ ไฮไลต์ข้อความพอดีบรรทัด เมนู Save รวมตัวเลือกส่งออก PDF / Word / Form Data ไว้ครบในที่เดียว และตัวเลือกอิโมจิค้นหาได้ทั้งไทย-อังกฤษพร้อมธงชาติ Twemoji",
        },
        icon: Sparkles,
        badge: { en: "Editor & PDF", th: "เอดิเตอร์ & PDF", variant: "secondary" },
      },
      {
        title: {
          en: "Luno AI Session Isolation, Updated Product Knowledge & Descriptive Toast UX",
          th: "แยกเซสชัน Luno AI อิสระ อัปเดตความรู้ AI ครบทุกฟีเจอร์ และแจ้งเตือนละเอียดขึ้น",
        },
        description: {
          en: "Per-session AbortController and non-duplicating smart chat title generation when switching Luno AI threads mid-reply, refreshed AI knowledge covering v1.6.1 features, compact M↓/canvas format badges, centered EmptyStates, accessible AppTabs, and descriptive toast notices across every action.",
          th: "แยกการทำงานสตรีมและตั้งชื่อแชตไม่ซ้ำกันอย่างอิสระเมื่อสลับห้องแชต Luno AI กลางคัน อัปเดตคลังความรู้ Luno AI ให้รองรับฟีเจอร์ v1.6.1 ครบถ้วน เพิ่มป้ายประเภทไฟล์ M↓/canvas ปรับ EmptyState อยู่กึ่งกลาง และแสดงคำอธิบายครบทุก Toast Notification",
        },
        icon: CheckCircle2,
        badge: { en: "Quality & AI", th: "คุณภาพ & AI", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "Personalization, Fonts, Icon Packs & Settings Search", th: "การปรับแต่ง ฟอนต์ ชุดไอคอน และค้นหาตั้งค่า" },
        items: [
          {
            en: "Added custom Editor Background Wallpapers with opacity, blur, fit, and position controls shared behind Markdown, Text, Code, Canvas, PDF, and Media views.",
            th: "เพิ่มวอลเปเปอร์พื้นหลังเอดิเตอร์ (ปรับทึบ เบลอ โหมดจัดวาง และตำแหน่งได้) ใช้ร่วมกันทั้ง Markdown, ข้อความ, โค้ด, แคนวาส, PDF และสื่อ",
          },
          {
            en: "Expanded built-in font presets to 25 fonts (adding Fira Code, Anuphan, Plus Jakarta Sans, Space Grotesk, K2D, Trirong, Pridi, Pixelify Sans, and Charm) plus Twemoji Country Flag polyfill.",
            th: "เพิ่มฟอนต์มาตรฐานเป็น 25 แบบ (เพิ่ม Fira Code, Anuphan, Plus Jakarta Sans, Space Grotesk, K2D, Trirong, Pridi, Pixelify Sans และ Charm) พร้อมรองรับอีโมจิธงชาติ Twemoji",
          },
          {
            en: "Added Phosphor Duotone, Remix Icon, and Iconoir packs (6 icon packs total), paginated Visual Themes (8/page) & Icon Packs (3/page), and instant full-catalog Settings Search.",
            th: "เพิ่มชุดไอคอน Phosphor Duotone, Remix และ Iconoir (รวม 6 ชุดไอคอน) พร้อมระบบแบ่งหน้าธีม (8/หน้า) ชุดไอคอน (3/หน้า) และค้นหาการตั้งค่าทันที",
          },
        ],
      },
      {
        category: { en: "Infinite Canvas, PDF Editor & Writing Tools", th: "แคนวาส PDF และเครื่องมือเขียน" },
        items: [
          {
            en: "Added 12 Canvas starter templates, configurable default Canvas template setting, Group Arrange alignment tools, per-card typography/fill/border controls, and live CanvasEditorPreview.",
            th: "เพิ่มเทมเพลตแคนวาส 12 แบบ, การตั้งค่าเทมเพลตแคนวาสเริ่มต้น, เครื่องมือจัดเรียงในกลุ่ม, ปรับฟอนต์/สีในระดับการ์ด และ CanvasEditorPreview สำหรับพรีวิวประวัติเวอร์ชัน",
          },
          {
            en: "Upgraded PDF Editor with corner-proximity rotation & angled SVG cursor, 12 vector shapes, snug multi-line highlight boxes, and unified Save/Export breadcrumb dropdown.",
            th: "อัปเกรด PDF Editor ด้วยระบบหมุนจากมุมพร้อมเคอร์เซอร์บอกองศา รูปทรงครบ 12 แบบ กล่องไฮไลต์ข้อความพอดีบรรทัด และเมนู Save ที่รวมคำสั่งส่งออก PDF/Word ไว้ครบ",
          },
          {
            en: "Added shared ColorPickerPanel, AppTabs, NoteFormatIndicator (M↓ / canvas), and searchable 10-category EditorEmojiPicker.",
            th: "เพิ่มคอมโพเนนต์กลาง ColorPickerPanel, AppTabs, ป้ายบอกประเภทไฟล์ NoteFormatIndicator (M↓ / canvas) และตัวเลือกอิโมจิ 10 หมวดหมู่ที่ค้นหาได้ทั้งไทย-อังกฤษ",
          },
        ],
      },
      {
        category: { en: "Luno AI & Reliability Refinements", th: "Luno AI และความเสถียรของระบบ" },
        items: [
          {
            en: "Updated Luno AI product knowledge for v1.6.1 capabilities, isolated per-chat abort & auto-title generation, enforced descriptive toast notifications, and resolved TypeScript & ESLint strict checks.",
            th: "อัปเดตความรู้ Luno AI ให้รู้จักทุกฟีเจอร์ใน v1.6.1 แยกการสตรีมและสร้างชื่อห้องแชตอัตโนมัติไม่ชนกัน บังคับให้ Toast มีคำอธิบายครบถ้วน และผ่านการตรวจสอบ TypeScript & ESLint อย่างเข้มงวด",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.0",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Infinite Canvas Boards (.canvas), Unified Status Zoom Control, File Extension Visibility Toggle, Auto Keyboard Layout Switch & Editor/Media Stability",
      th: "บอร์ดแคนวาสไร้ขอบเขต (.canvas), แถบซูมรวมศูนย์ใน Status Bar, สวิตช์แสดงนามสกุลไฟล์ทั่วแอป, สลับคีย์บอร์ดอัตโนมัติใน Fix Language และปรับปรุงความเสถียร",
    },
    highlights: [
      {
        title: {
          en: "Luno Infinite Canvas (.canvas) with Live Document Previews & Freehand Ink",
          th: "Luno Infinite Canvas (.canvas) รองรับพรีวิวไฟล์สดและวาดเส้นอิสระ",
        },
        description: {
          en: "Build visual workspaces, flowcharts, and mind maps on an infinite pan-and-zoom board. Create Text notes, Sticky notes, 12 Basic/Flowchart shapes, colored Group frames, live Workspace File embeds (Markdown, Code, PDF, DOCX, Audio, Video), live Web preview cards, freehand Pen/Highlighter strokes, and directional connectors, complete with Minimap, Outline/Backlinks inspector, 4 built-in templates, SVG/PNG export, and full Search, Tags, Relations Graph & Trash support.",
          th: "ออกแบบกระดานความคิด ผังงาน และ Mind Map บนพื้นที่ไร้ขอบเขต รองรับการ์ดข้อความ Sticky Note รูปทรงเรขาคณิตและ Flowchart 12 แบบ กลุ่มการ์ด การฝังไฟล์จาก Workspace แบบโต้ตอบได้จริง (มาร์กดาวน์, โค้ด, PDF, DOCX, เสียง, วิดีโอ) การ์ดเว็บพรีวิว ปากกา/ไฮไลต์วาดเส้นอิสระ และเส้นเชื่อมแบบมีทิศทาง พร้อม Minimap แผงโครงร่าง/Backlinks เทมเพลตเริ่มต้น 4 แบบ การส่งออกเป็น SVG/PNG และการรองรับในค้นหา แท็ก กราฟความสัมพันธ์ และถังขยะครบวงจร",
        },
        icon: Layers,
        badge: { en: "Major Feature", th: "ฟีเจอร์ใหญ่ใหม่", variant: "default" },
      },
      {
        title: {
          en: "Global Show File Extensions Toggle Across the Workspace",
          th: "สวิตช์เปิด-ปิดการแสดงนามสกุลไฟล์ (.md, .txt, .canvas) ทั่วทั้งแอป",
        },
        description: {
          en: "Control whether file extensions appear in the Sidebar tree, Tab Bar, Breadcrumbs, Home, Favorites, Tags, Templates, Trash, Locked Note viewer, Media Pickers, and AI citations, switching cleanly between minimal note titles and explicit filenames without renaming files on disk.",
          th: "เลือกแสดงหรือซ่อนนามสกุลไฟล์ได้ทั้งในแถบไฟล์ด้านซ้าย แถบแท็บ แถบ Breadcrumb หน้าแรก รายการโปรด แท็ก เทมเพลต ถังขยะ โน้ตที่ล็อก และรายการอ้างอิงของ Luno AI โดยไม่เปลี่ยนชื่อไฟล์จริงบนดิสก์",
        },
        icon: FileText,
        badge: { en: "Workspace UX", th: "จัดการไฟล์", variant: "secondary" },
      },
      {
        title: {
          en: "Auto-Switch System Keyboard Layout in Fix Language + Live Sync",
          th: "Fix Language สลับภาษาคีย์บอร์ดอัตโนมัติทั้งระบบและซิงก์สถานะภาษาแบบเรียลไทม์",
        },
        description: {
          en: "Built-in LunoFixLang Win32 helper converts mistyped Thai/English text in any Windows app AND automatically switches your active Windows keyboard layout so you can keep typing seamlessly, with live tray/status layout synchronization.",
          th: "ตัวช่วยระบบ LunoFixLang (Win32) แปลงข้อความพิมพ์ผิดภาษาไทย/อังกฤษได้ในทุกโปรแกรมบน Windows พร้อมสลับภาษาแป้นพิมพ์ของระบบให้อัตโนมัติทันทีเพื่อพิมพ์ต่อได้ไม่สะดุด และซิงก์สถานะภาษาที่ใช้งานอยู่แบบเรียลไทม์",
        },
        icon: Languages,
        badge: { en: "System Tool", th: "เครื่องมือระบบ", variant: "default" },
      },
      {
        title: {
          en: "Unified Status Bar Zoom Control Across Editor, Graph & Web Viewer",
          th: "แถบควบคุมการซูมมาตรฐานเดียวกันทั้งเอดิเตอร์ กราฟ และเว็บเบราว์เซอร์",
        },
        description: {
          en: "Shared accessible ZoomOut / % preset dropdown / ZoomIn control unified across the Rich-Text Editor, Relations Graph, and Web Viewer right panel for consistent precision and keyboard accessibility.",
          th: "ปรับปรุงปุ่มซูมใน Status Bar ให้ใช้คอมโพเนนต์กลางเดียวกันทั้งในเอดิเตอร์ กราฟความสัมพันธ์ และแผงเว็บเบราว์เซอร์ เพื่อความแม่นยำ สม่ำเสมอ และรองรับการใช้งานด้วยคีย์บอร์ด",
        },
        icon: Zap,
        badge: { en: "UI/UX Polish", th: "ยกระดับ UI", variant: "secondary" },
      },
      {
        title: {
          en: "Scroll-Stable Undo/Redo, Media Byte-Range Streaming & Resilient Storage",
          th: "แก้ปัญหาหน้าจอกระตุกตอน Undo/Redo สตรีมวิดีโอ/เสียงลื่นไหล และจัดการความจำทนทานขึ้น",
        },
        description: {
          en: "Restores focus and scroll position cleanly during Task Item clicks, Undo/Redo, and tab switches; adds HTTP 206 Byte-Range seeking for workspace video/audio via luno-asset://; adds one-click note Share Link copying; and prevents localStorage quota crashes with tiered automatic eviction.",
          th: "รักษาตำแหน่งสโครลและโฟกัสขณะติ๊กรายการงาน กด Undo/Redo หรือสลับแท็บ, รองรับการกรอข้ามช่วงวิดีโอ/เสียงด้วย HTTP 206 Byte-Range ผ่านโปรโตคอล luno-asset://, เพิ่มฟังก์ชันคัดลอกลิงก์แชร์โน้ต และป้องกันแอปค้างเมื่อพื้นที่ localStorage เต็มด้วยระบบจัดการแคชหลายระดับ",
        },
        icon: CheckCircle2,
        badge: { en: "Stability", th: "ความเสถียร", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "Luno Infinite Canvas (.canvas)", th: "ระบบกระดานแคนวาส (.canvas)" },
        items: [
          {
            en: "Full JSON Canvas 1.0 compatible file format (.canvas) extended cleanly under `luno` metadata for custom shapes, freehand strokes, grid style, and snap-to-grid.",
            th: "ใช้รูปแบบไฟล์มาตรฐานเปิด JSON Canvas 1.0 (.canvas) ที่ขยายฟิลด์ `luno` อย่างเป็นระเบียบสำหรับรูปทรงเรขาคณิต เส้นวาด ปรับรูปแบบตาราง และการจัดแนวอัตโนมัติ",
          },
          {
            en: "Supports Text & Sticky cards, 12 Basic/Flowchart SVG shapes, Group frames, directional edges with labels, freehand Pen/Highlighter/Eraser, and live previews for PDF, DOCX, Markdown, Code, Images, Audio, Video, and Web links.",
            th: "รองรับการ์ดข้อความและ Sticky Note, รูปทรง 12 แบบ, กลุ่มการ์ด, เส้นเชื่อมพร้อมป้ายชื่อ, ปากกา/ไฮไลต์/ยางลบ, พรีวิว PDF/DOCX/มาร์กดาวน์/โค้ด/สื่อ/เว็บลิงก์แบบโต้ตอบได้จริง รวมถึง Lightbox และตัวเลือกไฟล์ใน Workspace",
          },
          {
            en: "Integrated with Search, Quick Switcher, Favorites, Tags, Trash filter, Relations Graph backlinks, Minimap, RightPanel Outline/Properties, 4 starter Templates, and SVG / 2x PNG export.",
            th: "เชื่อมต่อสมบูรณ์กับระบบค้นหา Quick Switcher รายการโปรด แท็ก ตัวกรองถังขยะ กราฟความสัมพันธ์ Minimap แผงด้านขวา เทมเพลตเริ่มต้น 4 แบบ และการส่งออก SVG / PNG 2x",
          },
        ],
      },
      {
        category: { en: "Workspace Extensions, Zoom & System Integration", th: "นามสกุลไฟล์ การซูม และเครื่องมือระบบ" },
        items: [
          {
            en: "Added Show File Extensions setting (Settings > General) respected uniformly across Sidebar, Tabs, Breadcrumbs, Home, Favorites, Tags, Templates, Trash, Search, Media Pickers, and AI context.",
            th: "เพิ่มการตั้งค่า แสดงนามสกุลไฟล์ (ตั้งค่า > ทั่วไป) ที่ทำงานสอดคล้องกันทั้งในแถบข้าง แท็บ Breadcrumb หน้าแรก รายการโปรด แท็ก เทมเพลต ถังขยะ และ AI",
          },
          {
            en: "Added Auto-Switch Keyboard Layout option to System Fix Language powered by compiled Win32 helper LunoFixLang.exe with live layout monitoring.",
            th: "เพิ่มตัวเลือกสลับภาษาคีย์บอร์ดอัตโนมัติใน System Fix Language ผ่านตัวช่วย Win32 LunoFixLang.exe พร้อมตรวจจับภาษาที่ใช้อยู่แบบสด",
          },
          {
            en: "Introduced reusable StatusZoomControl across Editor, Relations Graph, and Web Viewer right panel.",
            th: "นำ StatusZoomControl กลางมาใช้ร่วมกันในเอดิเตอร์ กราฟความสัมพันธ์ และแผงเว็บเบราว์เซอร์",
          },
        ],
      },
      {
        category: { en: "Performance, Media & Reliability", th: "ประสิทธิภาพ สื่อ และความเสถียร" },
        items: [
          {
            en: "Added HTTP 206 Partial Content Byte-Range support in luno-asset:// protocol for instant MP4/WebM/MP3 seeking and large media playback.",
            th: "เพิ่มการรองรับ HTTP 206 Byte-Range ในโปรโตคอล luno-asset:// เพื่อให้เล่นและกรอไฟล์วิดีโอ/เสียงขนาดใหญ่ได้ทันที",
          },
          {
            en: "Implemented 4-tier localStorage quota eviction and safe persistence helpers, lazy PDF.js initialization, plus Editor Undo/Redo scroll stability and task-item caret fixes.",
            th: "เพิ่มระบบจัดการพื้นที่ localStorage 4 ระดับเมื่อความจำใกล้เต็ม โหลด PDF.js แบบ Lazy และแก้ปัญหาสโครลกระโดดในเอดิเตอร์ขณะ Undo/Redo หรือคลิก Task Item",
          },
        ],
      },
    ],
  },
  {
    version: "1.5.0",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Dual AI Engine with Local Ollama Support, Live Token Streaming, Auto-Fallback, System-Wide Motion Design & Typing Stability",
      th: "รองรับ AI บนเครื่องด้วย Ollama 100% ออฟไลน์, สตรีมข้อความสดพร้อมปุ่มหยุด, สลับสำรองอัตโนมัติ, ระบบ Motion ทั่วทั้งแอป และปรับปรุงความเสถียรการพิมพ์",
    },
    highlights: [
      {
        title: {
          en: "100% Offline Local AI via Ollama & One-Click Setup",
          th: "AI บนเครื่อง 100% ออฟไลน์ด้วย Ollama พร้อมติดตั้งในคลิกเดียว",
        },
        description: {
          en: "Run Luno AI chat and all 10 inline Editor AI writing tools completely locally using Ollama without internet or cloud API keys. Includes one-click Ollama installation & service startup, live progress downloads for recommended models (Qwen 2.5, Gemma 3, Llama 3.2), cancel/uninstall management, and silent model warm-up.",
          th: "ใช้งานแชท Luno AI และเครื่องมือช่วยเขียนในเอดิเตอร์ทั้ง 10 คำสั่งแบบออฟไลน์บนเครื่องของคุณผ่าน Ollama โดยไม่ต้องพึ่งคีย์ Cloud มาพร้อมระบบติดตั้ง Ollama และเปิดบริการในคลิกเดียว ดาวน์โหลดโมเดลแนะนำ (Qwen 2.5, Gemma 3, Llama 3.2) พร้อมแถบความคืบหน้า ยกเลิก/ถอนการติดตั้ง และอุ่นโมเดลเบื้องหลัง",
        },
        icon: Sparkles,
        badge: { en: "Local AI", th: "AI บนเครื่อง", variant: "default" },
      },
      {
        title: {
          en: "Live Streaming Chat, Stop Control & Gemini > Ollama Auto-Fallback",
          th: "สตรีมคำตอบสด ปุ่มหยุดสร้างข้อความ และสลับสำรองอัตโนมัติ",
        },
        description: {
          en: "Watch Ollama responses stream live token-by-token (with automatic hidden reasoning stripping) and halt generation anytime with the Stop button. When using Gemini, Luno Note can automatically fall back to your local Ollama model on quota limits, offline drops, or transient server errors.",
          th: "เห็นคำตอบจาก Ollama ไหลแบบสตรีมทีละคำแบบเรียลไทม์พร้อมกรองแท็กคิดในใจอัตโนมัติ และกดหยุดการสร้างข้อความได้ทุกเมื่อ หากตั้งค่าใช้ Gemini แล้วยอดโควตาเต็มหรืออินเทอร์เน็ตขาด ระบบสามารถสลับมาใช้โมเดล Ollama บนเครื่องให้อัตโนมัติเป็นการชั่วคราว",
        },
        icon: RefreshCw,
        badge: { en: "Smart Fallback", th: "สลับสำรองอัตโนมัติ", variant: "default" },
      },
      {
        title: {
          en: "Built-in Luno Product Knowledge & Confidentiality Guardrails",
          th: "ความรู้การใช้งาน Luno Note ในตัวและระบบป้องกันความปลอดภัย",
        },
        description: {
          en: "Both Gemini and Ollama assistants understand Luno Note's features, menus, and shortcuts on demand to guide your workflow accurately, while enforcing strict privacy and confidentiality guardrails.",
          th: "ทั้ง Gemini และ Ollama เข้าใจฟีเจอร์ เมนู และคีย์ลัดของ Luno Note อย่างแม่นยำพร้อมแนะนำขั้นตอนการใช้งานได้ทันที ควบคู่กับมาตรการป้องกันความเป็นส่วนตัวและความลับของระบบอย่างเข้มงวด",
        },
        icon: ShieldCheck,
        badge: { en: "Luno AI", th: "ผู้ช่วย AI", variant: "secondary" },
      },
      {
        title: {
          en: "Unified System-Wide Motion Engine & Tactile Micro-Interactions",
          th: "ระบบแอนิเมชันและจังหวะตอบสนองที่เป็นหนึ่งเดียวทั้งโปรแกรม",
        },
        description: {
          en: "Smooth, GPU-composited transitions across views, sidebars, tabs, trees, switches, checkboxes, and dialogs with crisp tactile press feedback, while honoring the Toggle Animations accessibility setting down to 0.001ms across every component.",
          th: "การเปลี่ยนผ่านหน้าจอ แถบข้าง แท็บ รายการต้นไม้ สวิตช์ และกล่องโต้ตอบที่นุ่มนวลและตอบสนองฉับไวด้วย GPU Compositing พร้อมเคารพการตั้งค่าปิด-เปิดแอนิเมชันอย่างสมบูรณ์ทั้งระบบ",
        },
        icon: Zap,
        badge: { en: "UX Polish", th: "ความลื่นไหล UX", variant: "secondary" },
      },
      {
        title: {
          en: "Heading Typing Stability, Spell-Check Polish & Safer File Renaming",
          th: "ปรับปรุงความเสถียรการพิมพ์ในหัวข้อ ตัวตรวจคำสะกด และการเปลี่ยนชื่อไฟล์",
        },
        description: {
          en: "Fixed cursor-jump issues when typing inside collapsible headings (H1–H6), deferred active-word spell underlines while typing, eliminated English false positives in Wrong-Language detection, and hardened file rename queues against sync races.",
          th: "แก้ไขปัญหาเคอร์เซอร์กระโดดขณะพิมพ์ในหัวข้อที่พับได้ (H1–H6) ชะลอเส้นใต้คำสะกดของคำที่กำลังพิมพ์ ลดการแจ้งเตือนผิดภาษาของคำภาษาอังกฤษที่ถูกต้อง และป้องกันปัญหา Race Condition ระหว่างเปลี่ยนชื่อไฟล์",
        },
        icon: CheckCircle2,
        badge: { en: "Stability", th: "ความเสถียร", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "Dual AI Provider & Ollama Integration", th: "ระบบ AI คู่ขนานและ Ollama บนเครื่อง" },
        items: [
          {
            en: "Unified AI Provider switcher (Gemini Cloud / Ollama Local) directly in Luno AI chat header and Settings > AI Assistant.",
            th: "สลับผู้ให้บริการ AI ระหว่าง Gemini (คลาวด์) และ Ollama (บนเครื่อง) ได้ทั้งจากหน้าแชต Luno AI และหน้า ตั้งค่า > ผู้ช่วย AI",
          },
          {
            en: "Full Ollama execution support across multi-turn chat and all 10 inline Editor AI actions (with automatic small-model selection in Fast style).",
            th: "รองรับการทำงานผ่าน Ollama ทั้งในแชต Luno AI และคำสั่งช่วยเขียนในเอดิเตอร์ทั้ง 10 แบบ (พร้อมเลือกโมเดลขนาดเล็กให้อัตโนมัติในโหมดรวดเร็ว)",
          },
          {
            en: "One-click model setup in Settings: checks system Ollama binary, installs Windows runtime automatically, starts daemon, pulls models with serialized queue, progress tracking, resume retries, Cancel, and Uninstall.",
            th: "ติดตั้งโมเดลบนเครื่องในคลิกเดียว: ตรวจสอบและติดตั้ง Ollama อัตโนมัติ เปิดบริการเบื้องหลัง ดาวน์โหลดโมเดลพร้อมแถบสถานะ ลองใหม่เมื่อเน็ตสะดุด กดยกเลิก หรือถอนการติดตั้งได้ทันที",
          },
          {
            en: "Real-time NDJSON streaming chat responses with Stop button and background model warm-up.",
            th: "แสดงคำตอบแบบสตรีมเรียลไทม์พร้อมปุ่มหยุดกลางคันและอุ่นโมเดลล่วงหน้าเพื่อลดเวลารอ",
          },
          {
            en: "Auto-fallback toggle temporarily answers with local Ollama when Gemini hits quota limits, loses network connectivity, or returns 5xx errors.",
            th: "สวิตช์สลับไปใช้ Ollama ชั่วคราวอัตโนมัติเมื่อโควตา Gemini เต็ม ขาดการเชื่อมต่ออินเทอร์เน็ต หรือเซิร์ฟเวอร์ขัดข้อง",
          },
          {
            en: "Strict SSRF protection blocking non-HTTP schemes, credentials in URLs, redirects, and cloud metadata endpoints on custom Ollama URLs.",
            th: "ตรวจสอบความปลอดภัย URL ของเซิร์ฟเวอร์ Ollama ป้องกันการเปลี่ยนเส้นทาง (SSRF) และบล็อกที่อยู่ Metadata ของระบบคลาวด์",
          },
        ],
      },
      {
        category: { en: "Motion System & UI Polish", th: "ระบบแอนิเมชันและอินเทอร์เฟซ" },
        items: [
          {
            en: "Introduced shared motion design tokens and hooks (useAnimationsEnabled, getScrollBehavior, resolveTransition) synchronized across views and Framer Motion panels.",
            th: "เพิ่มมาตรฐานเอนจิน Motion กลางและฮุก (useAnimationsEnabled, getScrollBehavior) เพื่อให้แอนิเมชันและการเลื่อนหน้าจอสอดคล้องทั้งแอป",
          },
          {
            en: "Refined tactile press feedback, rotating folder chevrons, spring switch thumbs, and smooth tree/panel reveal keyframes.",
            th: "เพิ่มแอนิเมชันจังหวะกดปุ่ม ลูกศรโฟลเดอร์หมุนนุ่มนวล สวิตช์แบบสปริง และการเปิดแถบ/รายการอย่างเป็นธรรมชาติ",
          },
        ],
      },
      {
        category: { en: "Editor Stability & File Operations", th: "ความเสถียรของเอดิเตอร์และไฟล์" },
        items: [
          {
            en: "Preserved WidgetType DOM identity inside HeadingToggle and added a typing fast-path so typing in H1–H6 headings never resets cursor position.",
            th: "รักษาตัวตน DOM ของปุ่มพับหัวข้อและเพิ่ม Fast-path ทำให้การพิมพ์ในหัวข้อ H1–H6 ลื่นไหลโดยเคอร์เซอร์ไม่เด้งกลับ",
          },
          {
            en: "Deferred active-word SpellCheck underlines while typing until moving away or blurring, reducing visual flicker.",
            th: "ชะลอการขีดเส้นใต้ตรวจคำสะกดเฉพาะคำที่กำลังพิมพ์อยู่จนกว่าจะพิมพ์เสร็จหรือย้ายเคอร์เซอร์ ลดการกระพริบทางสายตา",
          },
          {
            en: "Integrated Hunspell validation in Wrong-Language detector so valid English words (design, detail, music, etc.) are never misflagged.",
            th: "ผสานการตรวจคำภาษาอังกฤษกับพจนานุกรมในระบบตรวจจับพิมพ์ผิดภาษา เพื่อไม่ให้แนะนำเปลี่ยนภาษาบนคำศัพท์ภาษาอังกฤษที่ถูกต้อง",
          },
          {
            en: "Hardened concurrent file renames, H1 auto-rename async guards, and cross-platform slash normalization across Workspace sync.",
            th: "ป้องกันปัญหาการเปลี่ยนชื่อไฟล์ซ้อนกันและการอัปเดตชื่อไฟล์จากหัวข้อ H1 รวมถึงปรับรูปแบบ Path Separator ให้สอดคล้องกันทั้งระบบ",
          },
        ],
      },
    ],
  },
  {
    version: "1.4.1",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "System-wide Fix Language (Thai/English mistyping converter), AI Vision Image Attachments, Interactive Table Overlay & Media Polish",
      th: "ระบบสลับแก้ภาษาไทย-อังกฤษทั้งระบบ, แนบรูปภาพถามตอบกับ Luno AI, แถบเครื่องมือตารางอินเตอร์แอคทีฟ และปรับปรุงระบบสื่อมัลติมีเดีย",
    },
    highlights: [
      {
        title: {
          en: "System-wide Language Mistyping Fixer (System Fix Language)",
          th: "ระบบแก้พิมพ์ผิดภาษาไทย-อังกฤษทั้งระบบ",
        },
        description: {
          en: "Instantly convert mistyped text between Thai (Kedmanee) and English (QWERTY) layouts across any active application or inside Luno Note with a global shortcut. Powered by a high-efficiency native background helper and intelligent dictionary detection.",
          th: "สลับแก้ข้อความที่พิมพ์ผิดภาษาไปมาระหว่างภาษาไทย (เกษมณี) และภาษาอังกฤษ (QWERTY) ได้ทันทีในทุกโปรแกรมบน Windows หรือภายใน Luno Note ด้วยคีย์ลัดสากล ขับเคลื่อนด้วยระบบผู้ช่วยเบื้องหลังความเร็วสูงพร้อมพจนานุกรมตรวจจับภาษาอัจฉริยะ",
        },
        icon: Languages,
        badge: { en: "System", th: "ระบบ", variant: "default" },
      },
      {
        title: {
          en: "Multimodal AI Vision & Image Attachments in Luno AI",
          th: "แนบรูปภาพถามตอบและวิเคราะห์ภาพด้วย Luno AI",
        },
        description: {
          en: "Attach and upload images directly to the Luno AI chat panel for visual analysis, OCR translation, diagram explanations, and instant contextual assistance powered by Gemini multimodal vision models.",
          th: "แนบไฟล์รูปภาพในหน้าต่างสนทนา Luno AI ได้โดยตรง เพื่อให้ AI ช่วยวิเคราะห์ อธิบายภาพ อ่านข้อความ แปลภาษา และตอบคำถามจากภาพอย่างชาญฉลาดผ่านเอนจิน Gemini Multimodal Vision",
        },
        icon: Image,
        badge: { en: "AI Assistant", th: "ผู้ช่วย AI", variant: "default" },
      },
      {
        title: {
          en: "Interactive Table Controls & Column/Row Manager",
          th: "แถบเครื่องมือจัดการตารางแบบอินเตอร์แอคทีฟ",
        },
        description: {
          en: "Manage rich-text tables with effortless one-click controls to insert, delete, and reorder rows and columns, toggle header rows, and merge cells without navigating complex nested menus.",
          th: "จัดการและแก้ไขตารางในโน้ตได้อย่างสะดวกรวดเร็ว ด้วยแถบควบคุมแบบอินเตอร์แอคทีฟ เพิ่ม/ลบคอลัมน์และแถว สลับแถวส่วนหัว และจัดการเซลล์ได้ในคลิกเดียว",
        },
        icon: Table,
        badge: { en: "Editor", th: "เอดิเตอร์", variant: "secondary" },
      },
      {
        title: {
          en: "Enhanced Media Players with Hover Volume Control",
          th: "ตัวเล่นสื่อมีเดียพร้อมแถบปรับระดับเสียงแบบ Hover",
        },
        description: {
          en: "Embedded audio and video players now feature a sleek, intuitive hover volume slider, unified workspace media selection dialogs, and smooth playback ergonomics.",
          th: "เครื่องเล่นเสียงและวิดีโอที่ฝังในบันทึกมาพร้อมแถบเลื่อนปรับระดับเสียงแบบ Hover ที่นุ่มนวล พร้อมปรับปรุงหน้าต่างเลือกสื่อจากใน Workspace ให้ใช้งานสะดวกและเป็นมาตรฐานเดียวกัน",
        },
        icon: Volume2,
        badge: { en: "Media", th: "มัลติมีเดีย", variant: "secondary" },
      },
      {
        title: {
          en: "System Architecture & Engineering Standards Compliance",
          th: "ยกระดับสถาปัตยกรรมระบบตามมาตรฐานกลาง",
        },
        description: {
          en: "Comprehensive code quality overhaul adopting strict repository standards: symlink-aware Electron path confinement, safeStorage credential encryption, pruned legacy components down to 15 core Radix primitives, tree-shaken icon registries, and 100% dictionary-driven localization.",
          th: "ปรับปรุงคุณภาพโค้ดและสถาปัตยกรรมตามมาตรฐานกลางอย่างเข้มงวด: ป้องกันการเข้าถึงไฟล์ระบบด้วย Symlink Confinement, เข้ารหัสข้อมูลลับด้วย safeStorage, ตัดทอนคอมโพเนนต์ส่วนเกินเหลือเพียง 15 Radix Primitives หลัก, ปรับระบบไอคอนเป็น Registry และรองรับภาษาแบบ 100% Dictionary-driven",
        },
        icon: ShieldCheck,
        badge: { en: "Security & Standards", th: "ความปลอดภัยและมาตรฐาน", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "System Fix Language", th: "ระบบแก้พิมพ์ผิดภาษา" },
        items: [
          {
            en: "System-wide keyboard layout conversion (Thai Kedmanee <-> English QWERTY) accessible via global shortcut.",
            th: "ระบบแปลงผังแป้นพิมพ์แก้ข้อความพิมพ์ผิดภาษา (ไทย เกษมณี <-> อังกฤษ QWERTY) ผ่านคีย์ลัดสากล",
          },
          {
            en: "Native background helper (LunoFixLang.exe) for instant conversion across all external Windows desktop apps.",
            th: "โปรแกรมผู้ช่วยเบื้องหลัง (LunoFixLang.exe) สำหรับสลับภาษาได้ทันทีในทุกโปรแกรมบน Windows",
          },
          {
            en: "Intelligent Thai dictionary analysis and heuristic detection to avoid erroneous layout switches.",
            th: "ระบบวิเคราะห์คำศัพท์ภาษาไทยและ Heuristic ป้องกันการสลับภาษาผิดพลาด",
          },
          {
            en: "Configurable settings in Settings > General / System with system tray integration and status notifications.",
            th: "ปรับแต่งการทำงานได้ในหน้า การตั้งค่า > ทั่วไป พร้อมไอคอน System Tray และการแจ้งเตือนสถานะ",
          },
        ],
      },
      {
        category: { en: "Luno AI Assistant", th: "ผู้ช่วย Luno AI" },
        items: [
          {
            en: "Image attachment and vision comprehension in AI chat panel via Gemini multimodal models.",
            th: "รองรับการแนบไฟล์รูปภาพในหน้าต่างแชต AI เพื่อให้ Gemini ช่วยอ่าน วิเคราะห์ และตอบคำถามจากภาพ",
          },
          {
            en: "Visual thumbnail previews with quick removal and image dimension optimization.",
            th: "พรีวิวรูปภาพขนาดย่อพร้อมปุ่มลบออกและปรับสัดส่วนภาพอัตโนมัติก่อนส่งให้ AI",
          },
        ],
      },
      {
        category: { en: "Note Editor & Media", th: "ตัวแก้ไขโน้ตและสื่อ" },
        items: [
          {
            en: "TableInteractiveOverlay: interactive controls for rows, columns, headers, and cell actions.",
            th: "แถบเครื่องมือตารางอินเตอร์แอคทีฟ เพิ่ม/ลบแถว คอลัมน์ และจัดการโครงสร้างตารางได้สะดวก",
          },
          {
            en: "VolumeHoverSlider: sleek, accessible volume controls on embedded audio and video players.",
            th: "แถบปรับระดับเสียงแบบ Hover สำหรับตัวเล่นเสียงและวิดีโอที่ฝังในเอกสาร",
          },
          {
            en: "WorkspaceMediaPickerShell: unified media asset browsing across workspace folders.",
            th: "หน้าต่างเลือกไฟล์สื่อจาก Workspace ที่มีหน้าตาและมาตรฐานการใช้งานเป็นหนึ่งเดียว",
          },
        ],
      },
      {
        category: { en: "Architecture, Security & Standards", th: "สถาปัตยกรรม ความปลอดภัย และมาตรฐาน" },
        items: [
          {
            en: "Strict symlink-aware Electron path confinement (isPathAllowedForIpc) blocking filesystem escapes.",
            th: "ระบบจำกัดขอบเขตพาธไฟล์ (isPathAllowedForIpc) ป้องกันการเข้าถึงไฟล์ระบบผ่าน Symlink หรือ Junction",
          },
          {
            en: "SafeStorage credential encryption for Google Drive tokens and sensitive auth tokens.",
            th: "เข้ารหัสโทเคน Google Drive และข้อมูลลับในเครื่องด้วย Electron safeStorage",
          },
          {
            en: "Pruned redundant UI components down to 15 standardized Radix primitives.",
            th: "ตัดทอนคอมโพเนนต์ที่ไม่ได้ใช้งาน เหลือเพียง 15 Radix UI Primitives มาตรฐาน",
          },
          {
            en: "Clean removal of obsolete Tauri backend remnants, streamlining repo for pure Electron.",
            th: "ลบไฟล์ที่ไม่เกี่ยวข้องของ Tauri ออกทั้งหมดเพื่อความคลีนและโฟกัสที่สถาปัตยกรรม Electron",
          },
          {
            en: "Explicit tree-shaken icon registries replacing wildcard icon pack imports.",
            th: "เปลี่ยนระบบอิมพอร์ตไอคอนเป็นแบบ Registry เพื่อลดขนาดบันเดิลและป้องกัน Wildcard Import",
          },
          {
            en: "100% dictionary-driven localization in both English and Thai with zero inline ternaries.",
            th: "รองรับภาษาทั้งไทยและอังกฤษครบ 100% ผ่าน Dictionary โดยไม่มีข้อความ Hardcode",
          },
        ],
      },
      {
        category: { en: "Auto-Updater & Reliability", th: "ระบบอัปเดตและความเสถียร" },
        items: [
          {
            en: "Enhanced update toast notifications with progress tracking and fallback external download support.",
            th: "ปรับปรุงการแจ้งเตือนอัปเดตพร้อมแถบแสดงความคืบหน้า และรองรับการดาวน์โหลดภายนอกอัตโนมัติหากพบข้อผิดพลาด",
          },
          {
            en: "Optimized offline spell checking powered by nspell with bundled dictionaries.",
            th: "ระบบตรวจสอบคำสะกดออฟไลน์ด้วย nspell พร้อมพจนานุกรมในตัว",
          },
        ],
      },
    ],
  },
  {
    version: "1.4.0",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Interactive Inko PDF Editor & Annotations, CodeMirror 6 Engine, Collapsible Headings, Dual View Modes & JavaScript Support",
      th: "ระบบแก้ไขและขีดเขียน PDF (Inko Editor), เอนจินโค้ด CodeMirror 6, พับเก็บเนื้อหาตามหัวข้อ, มุมมองการ์ด/รายการ และรองรับไฟล์ JavaScript",
    },
    highlights: [
      {
        title: {
          en: "Interactive PDF Editor & Vector Annotations (Inko Viewer)",
          th: "ระบบแก้ไขและขีดเขียนเอกสาร PDF แบบอินเตอร์แอคทีฟ (Inko Viewer)",
        },
        description: {
          en: "Open, annotate, highlight, draw freehand, insert geometric shapes and text notes directly on PDF documents. Annotations are stored non-destructively in sidecar data preserving pristine base PDFs, complete with thumbnail navigation, bookmarks, and in-PDF search.",
          th: "เปิด อ่าน และขีดเขียนเน้นข้อความ วาดเส้นอิสระ แทรกรูปทรงเรขาคณิต และกล่องข้อความลงบนไฟล์ PDF ได้อย่างลื่นไหล พร้อมระบบบันทึกแบบ Non-destructive ที่แยกชั้นคำอธิบายเพื่อรักษาไฟล์ต้นฉบับ มีระบบสารบัญ บุ๊กมาร์ก และค้นหาข้อความใน PDF ครบครัน",
        },
        icon: FileText,
        badge: { en: "PDF Editor", th: "แก้ไข PDF", variant: "default" },
      },
      {
        title: {
          en: "CodeMirror 6 Engine with Visual Indent Guides",
          th: "เอนจินเขียนโค้ด CodeMirror 6 พร้อมเส้นนำสายตาย่อหน้า",
        },
        description: {
          en: "Upgraded HTML, CSS, and JavaScript editor powered by CodeMirror 6, featuring customizable vertical indentation guide lines, interactive color badges with color picker, code folding, smart tab indenting, and integrated Find and Replace.",
          th: "ยกระดับการเขียนโค้ด HTML, CSS และ JavaScript ด้วยเอนจิน CodeMirror 6 สมรรถนะสูง มาพร้อมเส้นนำสายตาการย่อหน้า, วิดเจ็ตพรีวิวสีและ Color Picker บนโค้ดสี Hex, การพับเก็บโค้ด และระบบค้นหาแทนที่ข้อความ",
        },
        icon: FileCode,
        badge: { en: "Code Editor", th: "ตัวแก้ไขโค้ด", variant: "default" },
      },
      {
        title: {
          en: "Collapsible Headings & Document Sections (Heading Toggle)",
          th: "พับเก็บเนื้อหาตามระดับหัวข้อ",
        },
        description: {
          en: "Collapse and expand any section under H1–H6 headings in the note editor with interactive chevron toggles, keeping long notes clean and organized. Folds are preserved per-note across tab switches and app restarts.",
          th: "จัดระเบียบบันทึกขนาดยาวได้อย่างสะดวกด้วยปุ่มลูกศร Toggle หน้าหัวข้อ H1-H6 เพื่อพับเก็บหรือเปิดขยายเนื้อหาในแต่ละตอน พร้อมจดจำสถานะการพับแยกรายโน้ตแม้ย้ายแท็บหรือปิดเปิดโปรแกรมใหม่",
        },
        icon: ChevronRight,
        badge: { en: "Editor", th: "เอดิเตอร์", variant: "secondary" },
      },
      {
        title: {
          en: "Favorites & Tags Dual View Modes (List / Card View)",
          th: "สลับมุมมองแบบรายการหรือการ์ดในหน้ารายการโปรดและแท็ก",
        },
        description: {
          en: "Switch between compact list view and visual card grid view in Favorites and Tags tab views, with synchronized custom note and folder icons and colors matching the sidebar tree.",
          th: "เลือกดูรายการโน้ตโปรดและแท็กได้ทั้งแบบตารางสรุปย่อหรือมุมมองการ์ด พร้อมดึงไอคอนและสีประจำโน้ต/โฟลเดอร์มาแสดงผลตรงกับแถบด้านข้างอย่างสวยงามลงตัว",
        },
        icon: Layers,
        badge: { en: "UI / UX", th: "ประสบการณ์ผู้ใช้", variant: "outline" },
      },
      {
        title: {
          en: "Native JavaScript File Support & Clean Workspace Portability",
          th: "รองรับไฟล์ JavaScript และการพกพา Workspace แบบแยกโปรไฟล์ส่วนตัว",
        },
        description: {
          en: "Create and edit .js, .mjs, and .cjs files natively with syntax highlighting. Workspace settings now isolate personal usernames to preserve portability across different devices and shared folders.",
          th: "สร้างและแก้ไขไฟล์ .js, .mjs, .cjs ได้โดยตรง พร้อมระบบคัดแยกชื่อผู้ใช้ส่วนตัวออกจากการตั้งค่า Workspace ทำให้พกพาหรือซิงค์โฟลเดอร์ข้ามเครื่องได้อย่างปลอดภัยโดยไม่ทับชื่อโปรไฟล์",
        },
        icon: Globe,
        badge: { en: "Workspace", th: "เวิร์กสเปซ", variant: "default" },
      },
    ],
    changes: [
      {
        category: { en: "PDF Editor & Annotation", th: "ระบบเอกสาร PDF และการขีดเขียน" },
        items: [
          {
            en: "Full Inko viewer integration with pen, highlighter, shapes (rectangle, circle, line, arrow), text boxes, eraser, and laser pointer.",
            th: "ผนวก Inko viewer สำหรับวาดเขียน ไฮไลต์ แทรกรูปทรงเรขาคณิต (สี่เหลี่ยม, วงกลม, เส้นตรง, ลูกศร), กล่องข้อความ, ยางลบ และเลเซอร์พอยเตอร์",
          },
          {
            en: "Non-destructive sidecar annotations (.luno-pdf) saving edits separately while keeping base PDF files untouched.",
            th: "ระบบบันทึกแบบแยกชั้นคำอธิบาย (.luno-pdf) ไม่ดัดแปลงไฟล์ PDF ต้นฉบับ ป้องกันการสูญเสียข้อมูล",
          },
          {
            en: "Smart dirty detection and confirmation dialog when closing tabs with unsaved PDF annotations.",
            th: "ระบบแจ้งเตือนบันทึกคำอธิบาย PDF อัตโนมัติเมื่อมีการปิดแท็บหรือปิดโปรแกรม ป้องกันงานวาดตกหล่น",
          },
          {
            en: "Export support for Flattened PDF (baked annotations) and standard PDF with form data.",
            th: "รองรับการส่งออก PDF รวมลายเส้น และส่งออกพร้อมข้อมูลแบบฟอร์ม",
          },
          {
            en: "Interactive in-PDF search, zoom scale controls, page thumbnail drawer, and page bookmarking.",
            th: "ระบบค้นหาข้อความใน PDF, ปรับระดับการซูม, ถาดภาพขนาดย่อของหน้า และการคั่นหน้า",
          },
        ],
      },
      {
        category: { en: "Code Editor (CodeMirror 6)", th: "ตัวแก้ไขโค้ด (CodeMirror 6)" },
        items: [
          {
            en: "Replaced legacy code editor with modern CodeMirror 6 supporting HTML, CSS, and JavaScript (.js, .mjs, .cjs).",
            th: "เปลี่ยนระบบแก้ไขโค้ดเป็น CodeMirror 6 สมรรถนะสูง รองรับ HTML, CSS และ JavaScript (.js, .mjs, .cjs)",
          },
          {
            en: "Visual indentation guide lines with customizable toggle in Settings > General.",
            th: "เพิ่มเส้นนำสายตาการย่อหน้าโค้ด พร้อมสวิตช์เปิด-ปิดในการตั้งค่า",
          },
          {
            en: "Interactive color badge widgets and color picker popup on hex colors.",
            th: "แสดงวิดเจ็ตพรีวิวสีและกล่อง Color Picker เมื่อคลิกที่รหัสสี Hex ในโค้ด",
          },
          {
            en: "Floating search and replace bar with match counter and navigation shortcuts.",
            th: "แถบค้นหาและแทนที่ข้อความพร้อมตัวนับผลลัพธ์และคีย์ลัดนำทาง",
          },
          {
            en: "Code folding gutter and smooth horizontal scrolling extension for wide code lines.",
            th: "แถบพับเก็บโค้ด และระบบเลื่อนหน้าจอแนวนอนที่ลื่นไหลสำหรับบรรทัดยาว",
          },
        ],
      },
      {
        category: { en: "Note Editor & Formatting", th: "ตัวแก้ไขโน้ตและการจัดรูปแบบ" },
        items: [
          {
            en: "Heading Toggle: collapsible headings with animated chevron controls for H1-H6 sections.",
            th: "ฟังก์ชัน Heading Toggle พับเก็บหรือขยายเนื้อหาใต้หัวข้อ H1-H6 พร้อมลูกศร Toggle",
          },
          {
            en: "Persistent heading fold state preserved across tab switches and app sessions.",
            th: "จดจำสถานะการพับเก็บเนื้อหาแยกรายโน้ต ไม่สูญหายเมื่อสลับแท็บหรือเปิดโปรแกรมใหม่",
          },
          {
            en: "Setting in Settings > General to enable or disable Heading Folding toggles globally.",
            th: "เพิ่มตัวเลือกเปิด-ปิดฟังก์ชันพับเก็บหัวข้อในหน้า การตั้งค่า > ทั่วไป",
          },
        ],
      },
      {
        category: { en: "Workspace & Version History", th: "เวิร์กสเปซและประวัติเวอร์ชัน" },
        items: [
          {
            en: "Favorites and Tags tab views now support toggling between List View and visual Card Grid View.",
            th: "หน้ารายการโปรดและแท็กรองรับการสลับมุมมองระหว่างแบบรายการและแบบการ์ด",
          },
          {
            en: "Custom note and folder icons and colors are synchronized across Favorites and Tags views.",
            th: "ซิงค์ไอคอนและสีประจำโน้ต/โฟลเดอร์ให้ตรงกับ Sidebar ในหน้ารายการโปรดและแท็ก",
          },
          {
            en: "Native creation and recognition for JavaScript files (.js, .mjs, .cjs).",
            th: "รองรับการสร้างและจัดการไฟล์ JavaScript (.js, .mjs, .cjs) อย่างเต็มรูปแบบ",
          },
          {
            en: "Workspace configuration (.luno/settings.json) isolates personal username, preventing profile overwrite across devices.",
            th: "แยกการบันทึกชื่อผู้ใช้ออกจากการตั้งค่า Workspace ทำให้แชร์โฟลเดอร์ข้ามเครื่องได้อย่างปลอดภัย",
          },
          {
            en: "Version history accurately tracks and previews all file formats (.md, .html, .css, .js, .txt) and cleans up on rename or deletion.",
            th: "ระบบประวัติเวอร์ชันบันทึกสแนปช็อตครอบคลุมทุกประเภทไฟล์ พร้อมอัปเดตพาธเมื่อเปลี่ยนชื่อและล้างข้อมูลเมื่อลบโน้ต",
          },
          {
            en: "WindowControls intercepts exit events when unsaved PDF annotations are open, offering Save / Discard / Cancel.",
            th: "ระบบควบคุมหน้าต่างดักจับการปิดโปรแกรมเมื่อมี PDF ที่ยังไม่ได้บันทึก พร้อมตัวเลือกบันทึก ละทิ้ง หรือยกเลิก",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.5",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Luno AI High-Fidelity Markdown & Code Highlighting, Webview Security Delegation, Process Optimization & Profile Ergonomics",
      th: "ระบบเรนเดอร์มาร์กดาวน์ และไฮไลต์โค้ดคุณภาพสูงใน Luno AI, ยกระดับความปลอดภัยลิงก์ภายนอก, ปรับปรุงสถาปัตยกรรมระบบ และเพิ่มความสะดวกในการตั้งค่า",
    },
    highlights: [
      {
        title: {
          en: "High-Fidelity Markdown & Code Syntax Highlighting in Luno AI",
          th: "เรนเดอร์มาร์กดาวน์ และไฮไลต์โค้ดคุณภาพสูงใน Luno AI",
        },
        description: {
          en: "AI messages now render beautifully with syntax highlighting across dozens of languages, custom code headers with language badges, one-click copy code buttons with tooltips, optional code line numbers, math formulas, task lists, and accent headings.",
          th: "ข้อความตอบกลับของ Luno AI แสดงผลด้วยระบบไฮไลต์โค้ดรองรับหลากหลายภาษา พร้อมแถบหัวข้อระบุภาษา, ปุ่มคัดลอกโค้ดพร้อม Tooltip, ตัวเลือกแสดงเลขบรรทัดโค้ด, ตาราง, รายการงาน และสีหัวข้อตามการตั้งค่า Accent Headings",
        },
        icon: Sparkles,
        badge: { en: "Luno AI", th: "Luno AI", variant: "default" },
      },
      {
        title: {
          en: "Sensitive URL Redirection & External Browser Delegation",
          th: "ยกระดับความปลอดภัย ลิงก์สำคัญเปิดในเบราว์เซอร์หลักอัตโนมัติ",
        },
        description: {
          en: "Automatic interception of authentication, cloud consoles, and API key portals (Google AI Studio, Cloud Console, Google Drive, OpenAI, Anthropic, OpenRouter) to open safely in your default system browser, preventing bot blocks and securing credentials.",
          th: "ระบบดักจับลิงก์บริการยืนยันตัวตน, คลาวด์คอนโซล และหน้าจัดการ API Key (เช่น Google AI Studio, Cloud Console, Google Drive, OpenAI, Anthropic) เพื่อเปิดในเว็บเบราว์เซอร์หลักของเครื่องโดยอัตโนมัติ ป้องกันปัญหา Disallowed Useragent และปกป้องข้อมูลส่วนตัว",
        },
        icon: ShieldCheck,
        badge: { en: "Security", th: "ความปลอดภัย", variant: "secondary" },
      },
      {
        title: {
          en: "Streamlined Architecture & Native Process Cleanup",
          th: "ลดขนาดตัวโปรแกรมและทำความสะอาดกระบวนการเบื้องหลัง",
        },
        description: {
          en: "Replaced external PowerShell watchers and background binaries with pure JavaScript, removed redundant unpacking, and optimized Windows desktop installer with explicit shortcuts and asInvoker privileges.",
          th: "ตัดกระบวนการภายนอกของ PowerShell และไฟล์ไบนารีเบื้องหลังที่ไม่จำเป็นออก เปลี่ยนมาใช้ JavaScript ล้วน ลดขนาดไฟล์และเพิ่มประสิทธิภาพ พร้อมปรับแต่งตัวติดตั้ง Windows ให้สร้าง Shortcut และขอสิทธิ์ระบบอย่างถูกต้อง",
        },
        icon: Zap,
        badge: { en: "Performance", th: "ประสิทธิภาพ", variant: "default" },
      },
      {
        title: {
          en: "Reset Default User & Floating Tooltip Polish",
          th: "ปุ่มรีเซ็ตชื่อผู้ใช้และปรับแต่ง Tooltip สวยงามรอบด้าน",
        },
        description: {
          en: "Added a one-click button in Settings > System/Other to restore the detected operating system username, paired with distinct copy prompt vs copy response actions and floating tooltips in chat.",
          th: "เพิ่มปุ่มกดรีเซ็ตชื่อผู้ใช้กลับเป็นชื่อของระบบปฏิบัติการได้ในคลิกเดียวในการตั้งค่า พร้อมแยกปุ่มคัดลอกคำถามและคำตอบ AI พร้อม Tooltip แสดงผลอย่างลื่นไหล",
        },
        icon: Settings,
        badge: { en: "UI / UX", th: "ประสบการณ์ผู้ใช้", variant: "outline" },
      },
    ],
    changes: [
      {
        category: { en: "Luno AI Assistant", th: "ผู้ช่วย Luno AI" },
        items: [
          {
            en: "Built dedicated renderLunoAiMarkdown engine with lowlight code syntax highlighting and language labels.",
            th: "พัฒนาระบบ renderLunoAiMarkdown สำหรับไฮไลต์โค้ดและระบุภาษาด้วย lowlight engine",
          },
          {
            en: "Added one-click copy code button on code blocks with animated tooltip confirmation.",
            th: "เพิ่มปุ่มคัดลอกโค้ดบนบล็อกโค้ดพร้อม Tooltip แสดงสถานะการคัดลอก",
          },
          {
            en: "Supported optional code block line numbers matching editor settings.",
            th: "รองรับการแสดงเลขบรรทัดในบล็อกโค้ดตามการตั้งค่าของเอดิเตอร์",
          },
          {
            en: "Added support for tables, blockquotes, inline highlights, task lists, and accent headings in AI messages.",
            th: "รองรับตาราง ข้อความอ้างอิง ไฮไลต์ข้อความ รายการงาน และสีหัวข้อ Accent Headings ในข้อความ AI",
          },
          {
            en: "Separated copy actions into distinct 'Copy Prompt' and 'Copy Response' with dedicated aria-labels.",
            th: "แยกปุ่มคัดลอกคำถามและคำตอบออกจากกันอย่างชัดเจนพร้อม aria-label สำหรับผู้พิการ",
          },
        ],
      },
      {
        category: { en: "Web Viewer & Security", th: "เว็บเบราว์เซอร์และความปลอดภัย" },
        items: [
          {
            en: "Added urlUtils and automatic interception for sensitive services (Google AI Studio, Cloud, Drive, OpenAI, Anthropic, HuggingFace).",
            th: "เพิ่มโมดูล urlUtils ดักจับและเปิดบริการสำคัญในเว็บเบราว์เซอร์ภายนอกเพื่อความปลอดภัย",
          },
          {
            en: "Added friendly localized notification toasts when navigating to sensitive accounts externally.",
            th: "แจ้งเตือนข้อความแนะนำเมื่อมีการเปิดลิงก์ภายนอกเพื่อความปลอดภัยทั้งภาษาไทยและอังกฤษ",
          },
          {
            en: "Enabled webview plugins flag for improved cross-platform embedded web rendering.",
            th: "เปิดใช้งาน flag plugins สำหรับ webview เพื่อการเรนเดอร์หน้าเว็บที่สมบูรณ์ยิ่งขึ้น",
          },
        ],
      },
      {
        category: { en: "Platform & Packaging", th: "แพลตฟอร์มและการบรรจุโปรแกรม" },
        items: [
          {
            en: "Eliminated closeTab.exe and keyboardLayoutWatcher.ps1, transitioning completely to native JavaScript.",
            th: "ยกเลิกการใช้งาน closeTab.exe และ keyboardLayoutWatcher.ps1 หันมาใช้ JavaScript ล้วน",
          },
          {
            en: "Removed asarUnpack configuration in package.json for cleaner and more compact installation bundles.",
            th: "นำการแตกไฟล์ asarUnpack ออกเพื่อให้ขนาดของตัวติดตั้งมีความกะทัดรัดและปลอดภัย",
          },
          {
            en: "Added desktop and start menu shortcut configurations and asInvoker execution level in Windows NSIS installer.",
            th: "ปรับแต่งตัวติดตั้ง Windows ให้สร้าง Desktop และ Start Menu Shortcut พร้อมระดับสิทธิ์ asInvoker",
          },
        ],
      },
      {
        category: { en: "Settings & Editor Polish", th: "การตั้งค่าและเอดิเตอร์" },
        items: [
          {
            en: "Added 'Reset to Default User' button next to User Name input in Settings > System/Other.",
            th: "เพิ่มปุ่มรีเซ็ตชื่อผู้ใช้กลับเป็นค่าเริ่มต้นของเครื่องในการตั้งค่าระบบ",
          },
          {
            en: "Unified syntax highlighter instance between TipTap editor and AI Assistant.",
            th: "รวม instance ของ lowlight syntax highlighter ระหว่างเอดิเตอร์และผู้ช่วย AI ให้ทำงานร่วมกันได้อย่างมีประสิทธิภาพ",
          },
          {
            en: "Refined footnote insert dialog button styling and hover interactions in note editor.",
            th: "ปรับแต่งสไตล์ปุ่มแทรกและล้างเชิงอรรถในเอดิเตอร์ให้กลมกลืนและสวยงาม",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.4",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Semver Auto-Updater Precision, Clean What's New Tab Launch & Editor Margin Cursor Precision",
      th: "ระบบตรวจสอบอัปเดตอัตโนมัติแม่นยำตาม Semver, เปิดแท็บ What's New สะอาดตาเมื่ออัปเดต และปรับแต่ง Cursor กับขอบเอดิเตอร์",
    },
    highlights: [
      {
        title: {
          en: "Semver Auto-Updater Precision & Smart Notifications",
          th: "ระบบตรวจสอบเวอร์ชันอัปเดตแม่นยำและแจ้งเตือนอย่างชาญฉลาด",
        },
        description: {
          en: "Deep semantic version comparison prevents false-positive update toasts when running the latest version, suppresses redundant toasts on manual checks, and adds a one-click Retry button for network hiccups.",
          th: "ตรวจเปรียบเทียบเวอร์ชันตามมาตรฐาน Semver ป้องกันการแจ้งเตือนอัปเดตซ้ำซ้อนเมื่อใช้งานเวอร์ชันล่าสุดอยู่แล้ว ปิดป๊อปอัปซ้ำซ้อนเมื่อตรวจสอบด้วยตนเอง พร้อมปุ่ม 'ลองใหม่' ในคลิกเดียวเมื่อการเชื่อมต่อขัดข้อง",
        },
        icon: RefreshCw,
        badge: { en: "Updater", th: "การอัปเดต", variant: "default" },
      },
      {
        title: {
          en: "Clean Single-Tab What's New on Version Upgrade",
          th: "เปิดเฉพาะแท็บ What's New หน้าเดียวสะอาดตาหลังอัปเดต",
        },
        description: {
          en: "On first launch after an update, Luno Note cleans stale session tabs and displays exclusively the What's New hub so you can explore newly added features immediately without distractions.",
          th: "เมื่อเปิดโปรแกรมครั้งแรกหลังอัปเดตเวอร์ชันใหม่ Luno Note จะรีเซ็ตแท็บค้างจากเซสชันเดิมและเปิดเฉพาะหน้า What's New เพียงหน้าเดียว เพื่อให้ศึกษาฟีเจอร์ใหม่ได้อย่างสบายตา",
        },
        icon: Sparkles,
        badge: { en: "Onboarding", th: "เริ่มต้นใช้งาน", variant: "secondary" },
      },
      {
        title: {
          en: "Context-Aware Cursor & Margin Click Precision",
          th: "เคอร์เซอร์แม่นยำตรงตามบริบทและป้องกันคลิกขอบกระโดด",
        },
        description: {
          en: "The editor workspace outer margin now shows a clean default cursor without accidental cursor jump to the end of note when clicking side margins. Explicit text cursor styling applies to editing areas, and reading view defaults to default cursor while preserving pointer links and buttons.",
          th: "ขอบพื้นที่รอบกระดาษเอดิเตอร์แสดงเคอร์เซอร์ลูกศรปกติ ไม่ทำให้เคอร์เซอร์กระโดดไปท้ายเอกสารเมื่อคลิกขอบด้านข้าง ตัวหนังสือแสดง Text Cursor ชัดเจน และโหมดอ่านหนังสือแสดงลูกศรปกติพร้อมรักษา Pointer บนลิงก์และปุ่ม",
        },
        icon: CheckCircle2,
        badge: { en: "Editor UX", th: "ประสบการณ์เอดิเตอร์", variant: "default" },
      },
    ],
    changes: [
      {
        category: { en: "Auto-Update System", th: "ระบบอัปเดตอัตโนมัติ" },
        items: [
          {
            en: "Implemented robust semver comparison utility (isNewerVersion) in Electron main process and renderer store.",
            th: "เพิ่มระบบเปรียบเทียบ Semantic Versioning (isNewerVersion) ทั้งใน Electron Main และ Frontend Store",
          },
          {
            en: "Automatically suppress update-available events when remote release matches or is older than the installed desktop version.",
            th: "ยกเลิกการแสดงสถานะอัปเดตโดยอัตโนมัติเมื่อเวอร์ชันบนเซิร์ฟเวอร์ตรงกับหรือเก่ากว่าเวอร์ชันที่กำลังใช้งาน",
          },
          {
            en: "Added localized 'Retry' action in update toast for quick re-checks or re-downloads.",
            th: "เพิ่มปุ่ม 'ลองใหม่' ที่รองรับสองภาษาบนป๊อปอัปแจ้งเตือนอัปเดตเมื่อดาวน์โหลดขัดข้อง",
          },
          {
            en: "Polished error toast title styling and prevented duplicate toast notifications on manual update checks.",
            th: "ปรับแต่งสไตล์ข้อความแจ้งเตือนข้อผิดพลาดให้กลมกลืนและป้องกันป๊อปอัปซ้อนเมื่อกดตรวจหาอัปเดตด้วยตนเอง",
          },
        ],
      },
      {
        category: { en: "Workspace & Tab Management", th: "การจัดการแท็บและโฟลเดอร์งาน" },
        items: [
          {
            en: "Ensured only the What's New tab opens on first launch of a new version, clearing cluttered session tabs.",
            th: "เปิดเฉพาะแท็บ What's New เพียงแท็บเดียวเมื่อเปิดใช้งานเวอร์ชันใหม่ครั้งแรก ลดความรกของแท็บเดิม",
          },
          {
            en: "Gracefully marks version as seen in storage to maintain regular startup tab preferences on subsequent launches.",
            th: "บันทึกสถานะการเปิดดูเวอร์ชันใหม่ลงใน Storage อย่างปลอดภัย พร้อมกลับสู่การเปิดแท็บตามการตั้งค่าปกติในครั้งถัดไป",
          },
        ],
      },
      {
        category: { en: "Editor & Typography Polish", th: "เอดิเตอร์และการแสดงผลเคอร์เซอร์" },
        items: [
          {
            en: "Changed editor scroll container cursor from cursor-text to cursor-default to distinguish document content from margins.",
            th: "เปลี่ยนเคอร์เซอร์ของพื้นที่ขอบรอบเอดิเตอร์จาก Text Cursor เป็น Default Cursor เพื่อแยกแยะขอบกระดาษกับเนื้อหา",
          },
          {
            en: "Eliminated focus('end') trigger when clicking outside text margins in editor container.",
            th: "ยกเลิกคำสั่งเลื่อนเคอร์เซอร์ไปท้ายเอกสารเมื่อคลิกโดนพื้นที่ขอบกระดาษโดยไม่ได้ตั้งใจ",
          },
          {
            en: "Applied explicit cursor: text to headings, paragraphs, lists, blockquotes, and tables in editable mode.",
            th: "กำหนด cursor: text ที่ชัดเจนให้แก่หัวข้อ, ย่อหน้า, รายการ, ข้อความอ้างอิง และตารางขณะกำลังพิมพ์",
          },
          {
            en: "Enhanced reading view to default to cursor: default with cursor: pointer on links, buttons, and task checkboxes.",
            th: "ปรับแต่งโหมดการอ่านให้อยู่ในสถานะลูกศรปกติ พร้อมคง cursor: pointer บนลิงก์, ปุ่ม และช่องกาเครื่องหมาย",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.3",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Integrated Web Browser Hub, Relations Graph Media Nodes, Accidental Exit Confirmation, Welcome Guide & Typing Performance",
      th: "ศูนย์รวมเว็บเบราว์เซอร์แถบข้าง, แสดงโหนดสื่อในกราฟความสัมพันธ์, ยืนยันก่อนปิดโปรแกรม, โน้ตต้อนรับเริ่มต้น และเพิ่มความเร็วในการพิมพ์",
    },
    highlights: [
      {
        title: {
          en: "Integrated Web Browser Hub & Right Drawer",
          th: "แผงควบคุมเว็บเบราว์เซอร์แถบขวาและระบบจัดการประวัติ",
        },
        description: {
          en: "Browse smoothly alongside notes with chronological history groups (Today, Yesterday, Earlier), quick search filter, bookmark manager, zoom controls, and full privacy data clearing.",
          th: "เปิดดูเว็บไซต์ควบคู่กับโน้ตได้อย่างลื่นไหล พร้อมแผงควบคุมแถบขวาจัดกลุ่มประวัติเข้าชม ค้นหา คั่นหน้า ปรับระดับการซูม และล้างข้อมูลแคช/คุกกี้เพื่อความเป็นส่วนตัว",
        },
        icon: Globe,
        badge: { en: "Web Browser", th: "เว็บเบราว์เซอร์", variant: "default" },
      },
      {
        title: {
          en: "One-Click Markdown Link & Active Note Insertion",
          th: "แทรกและคัดลอกลิงก์เว็บลงโน้ตในคลิกเดียว",
        },
        description: {
          en: "Quickly copy URLs as formatted Markdown or insert web links directly into active notes via a dedicated note selector modal with automatic favicon detection.",
          th: "คัดลอกลิงก์เป็นรูปแบบมาร์กดาวน์ หรือแทรกลิงก์เข้าสู่โน้ตที่กำลังเปิดอยู่ได้ทันทีผ่านหน้าต่างเลือกโน้ต พร้อมตรวจจับ Favicon ของเว็บไซต์อัตโนมัติ",
        },
        icon: ExternalLink,
        badge: { en: "Integration", th: "การเชื่อมโยง", variant: "secondary" },
      },
      {
        title: {
          en: "Visual Media Nodes in Knowledge Graph",
          th: "แสดงโหนดไฟล์สื่อ (รูปภาพ วิดีโอ เสียง) ในกราฟความสัมพันธ์",
        },
        description: {
          en: "Explore knowledge connections with optional media nodes in the interactive force-directed graph. Toggle media visibility seamlessly to focus on links or attachments.",
          th: "สำรวจโครงข่ายความรู้ที่เชื่อมโยงถึงกัน พร้อมตัวเลือกเปิด-ปิดแสดงโหนดไฟล์สื่อ (รูปภาพ วิดีโอ เสียง) ในกราฟความสัมพันธ์ เพื่อให้เห็นความเชื่อมโยงของไฟล์แนบได้ชัดเจน",
        },
        icon: Layers,
        badge: { en: "Knowledge Graph", th: "กราฟความรู้", variant: "default" },
      },
      {
        title: {
          en: "Accidental Exit Confirmation & Safety Shield",
          th: "ระบบยืนยันก่อนปิดโปรแกรม ป้องกันการปิดโดยไม่ตั้งใจ",
        },
        description: {
          en: "Prevent accidental window closures during active note taking with configurable exit confirmation dialogs in Settings > System/Other.",
          th: "ป้องกันการปิดหน้าต่างโดยไม่ตั้งใจด้วยกล่องข้อความยืนยันก่อนปิดโปรแกรม สามารถเปิดหรือปิดได้ในการตั้งค่า > ระบบ/อื่น ๆ",
        },
        icon: ShieldCheck,
        badge: { en: "System", th: "ระบบ", variant: "default" },
      },
      {
        title: {
          en: "Real-Time Auto-Update Download Progress & Restart",
          th: "แจ้งเตือนและดาวน์โหลดอัปเดตอัตโนมัติแบบเรียลไทม์",
        },
        description: {
          en: "Track download percentage in a sleek toast notification with interface typography and trigger 'Update & Restart' directly when the new release is ready.",
          th: "แสดงแถบความคืบหน้าและเปอร์เซ็นต์การดาวน์โหลดเวอร์ชันใหม่แบบสด ๆ บนป๊อปอัปแจ้งเตือน พร้อมปุ่ม 'อัปเดตและเริ่มใหม่ทันที' เมื่อดาวน์โหลดเสร็จสิ้น",
        },
        icon: RefreshCw,
        badge: { en: "Updater", th: "การอัปเดต", variant: "secondary" },
      },
      {
        title: {
          en: "Onboarding Welcome Guide for New Workspaces",
          th: "โน้ตต้อนรับเริ่มต้นสำหรับการสร้างโฟลเดอร์งานใหม่",
        },
        description: {
          en: "Initialize new workspaces with an optional comprehensive Welcome guide showcasing Markdown shortcuts, media features, and task management tips.",
          th: "ตัวเลือกสร้างโน้ตต้อนรับอัตโนมัติเมื่อสร้างโฟลเดอร์งานใหม่ รวบรวมคำแนะนำการใช้งาน ทางลัด และฟีเจอร์เด่นเพื่อเริ่มต้นใช้งานได้ทันที",
        },
        icon: FileText,
        badge: { en: "Onboarding", th: "เริ่มต้นใช้งาน", variant: "outline" },
      },
      {
        title: {
          en: "Accessible Editor Checkboxes & Typing Latency Optimization",
          th: "ช่องติ๊กงานที่เข้าถึงง่ายและพิมพ์ได้รวดเร็วขึ้น",
        },
        description: {
          en: "Dedicated accessible checklist elements with custom styling, streamlined typography shortcuts, and reduced input latency during rapid note editing.",
          th: "ปรับแต่งช่องกาเครื่องหมายในเอดิเตอร์ให้รองรับการเข้าถึงและคลิกได้ลื่นไหล ลดการกระตุกขณะพิมพ์งานอย่างรวดเร็ว และปรับปรุงทางลัดจัดรูปแบบอัตโนมัติ",
        },
        icon: Zap,
        badge: { en: "Editor", th: "เอดิเตอร์", variant: "default" },
      },
    ],
    changes: [
      {
        category: { en: "Web Browser Hub", th: "ศูนย์รวมเว็บเบราว์เซอร์" },
        items: [
          {
            en: "Added dedicated right-side Web Browser panel with history and bookmarks management tabs.",
            th: "เพิ่มแผงด้านข้างสำหรับเว็บเบราว์เซอร์ จัดการประวัติการเข้าชมและที่คั่นหน้าเว็บได้อย่างสะดวกรวดเร็ว",
          },
          {
            en: "Grouped browsing history chronologically (Today, Yesterday, Earlier) with quick keyword filtering and item deletion.",
            th: "จัดหมวดหมู่ประวัติการเข้าชมตามช่วงเวลา (วันนี้, เมื่อวาน, ก่อนหน้านี้) พร้อมแถบค้นหาและลบรายการ",
          },
          {
            en: "Added complete browsing data clearing via Electron IPC (cookies, HTTP cache, localStorage, site data).",
            th: "เพิ่มฟังก์ชันล้างข้อมูลประวัติและข้อมูลส่วนตัวของเว็บเบราว์เซอร์ทั้งหมดผ่าน Electron IPC",
          },
          {
            en: "Added page zoom controls (zoom in, zoom out, reset to 100%) and URL address bar quick actions.",
            th: "เพิ่มปุ่มควบคุมการซูมหน้าเว็บ (ขยาย, ย่อ, รีเซ็ต 100%) และการนำทางที่คล่องตัว",
          },
          {
            en: "Added 'Copy as Markdown Link' and 'Insert link to active note' with modal note selection.",
            th: "เพิ่มตัวเลือกคัดลอกลิงก์เป็นมาร์กดาวน์ และปุ่มแทรกลิงก์เข้าสู่โน้ตที่กำลังเปิดอยู่ผ่านหน้าต่างเลือกโน้ต",
          },
          {
            en: "Dynamic favicon resolution utility with fallback caching.",
            th: "ระบบตรวจจับและแสดง Favicon ของเว็บไซต์อัตโนมัติพร้อมระบบสำรองกรณีโหลดไม่สำเร็จ",
          },
        ],
      },
      {
        category: { en: "Relations Graph & Knowledge Management", th: "กราฟความสัมพันธ์และการจัดการองค์ความรู้" },
        items: [
          {
            en: "Added toggle to display or hide media attachments (images, video, audio) in the Knowledge Graph network.",
            th: "เพิ่มปุ่มสลับการแสดงผลโหนดไฟล์สื่อ (รูปภาพ วิดีโอ เสียง) ในแผนผังกราฟความสัมพันธ์",
          },
          {
            en: "Enhanced node categorization and distinct visual styling for media nodes in force-directed graph.",
            th: "ปรับแต่งไอคอนและสไตล์โหนดไฟล์มีเดียในกราฟให้แยกแยะออกจากโน้ตเอกสารได้อย่างชัดเจน",
          },
        ],
      },
      {
        category: { en: "System, Safety & Auto-Update", th: "ระบบ ความปลอดภัย และการอัปเดต" },
        items: [
          {
            en: "Added 'Confirm before exit' setting in Settings > System/Other with modal prompt on close.",
            th: "เพิ่มการตั้งค่ายืนยันก่อนปิดโปรแกรมในหน้าตั้งค่า > ระบบ/อื่น ๆ พร้อมกล่องถามยืนยันก่อนปิดหน้าต่าง",
          },
          {
            en: "Live auto-update download progress toast with percentage indicator using interface typography.",
            th: "แสดงสถานะการดาวน์โหลดอัปเดตแบบสดบนหน้าจอด้วยฟอนต์อินเทอร์เฟซและแถบความคืบหน้า",
          },
          {
            en: "Added optional Welcome Note generation when initializing new workspaces.",
            th: "เพิ่มตัวเลือกสร้างเอกสารต้อนรับ Welcome.md อัตโนมัติเมื่อสร้างโฟลเดอร์งานใหม่",
          },
          {
            en: "Security hardening restricting executable and script file execution in external shell opener.",
            th: "ยกระดับความปลอดภัยด้วยการบล็อกไฟล์นามสกุลอันตรายจากการเปิดผ่านโปรแกรมภายนอก",
          },
        ],
      },
      {
        category: { en: "Editor & Performance", th: "เอดิเตอร์และประสิทธิภาพ" },
        items: [
          {
            en: "Accessible and responsive EditorCheckbox component for task lists.",
            th: "ปรับปรุงช่อง Checkbox ในรายการสิ่งที่ต้องทำให้คลิกง่าย ตอบสนองรวดเร็ว และเป็นมิตรกับผู้ใช้",
          },
          {
            en: "Optimized editor state updates to eliminate input latency during rapid typing.",
            th: "ปรับปรุงการจัดการสถานะภายในเอดิเตอร์เพื่อลดความหน่วงขณะพิมพ์เร็ว",
          },
          {
            en: "Extracted and modularized reusable template definitions and typography helpers.",
            th: "แยกโครงสร้างแม่แบบเอกสาร และตัวช่วยแปลงตัวอักษรให้อยู่ในโมดูลที่สะอาดและเป็นระบบ",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.2",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "HTML Browser & URL Navigation, Comprehensive Tooltip System, Slash Command Toggle, Media PiP & High-Fidelity Exports",
      th: "พรีวิวไฟล์ HTML พร้อมแถบ URL นำทาง, ปรับระบบ Tooltip ทั้งโปรแกรม, ตั้งค่าเปิด-ปิด Slash Command, หน้าต่างวิดีโอลอยตัว และปรับปรุงระบบส่งออกเอกสาร",
    },
    highlights: [
      {
        title: {
          en: "Real File Path & Browser Navigation in HTML Preview",
          th: "แสดงพาธจริงและเปิดในเบราว์เซอร์จากหน้าพรีวิว HTML",
        },
        description: {
          en: "URL bar displays actual relative workspace paths or file:/// URLs with quick 'Open in Default Browser' and robust clipboard copy actions.",
          th: "แถบ URL แสดง Relative Path หรือ file:/// พร้อมปุ่มเปิดในเบราว์เซอร์หลักของเครื่อง และปุ่มคัดลอกพาธลงคลิปบอร์ดที่ทำงานได้จริงทุกสภาพแวดล้อม",
        },
        icon: FileCode,
        badge: { en: "HTML Preview", th: "พรีวิว HTML", variant: "default" },
      },
      {
        title: {
          en: "Unified & Accessible Tooltip Overhaul",
          th: "ยกเครื่องระบบ Tooltip ทั่วทั้งโปรแกรม",
        },
        description: {
          en: "Replaced legacy browser title attributes with polished, accessible UI tooltips across the Sidebar, TabBar, Breadcrumb, Node Views, and Panels.",
          th: "เปลี่ยนป้ายกำกับ title ดั้งเดิมของเบราว์เซอร์เป็น Tooltip ที่สวยงาม สม่ำเสมอ และรองรับ Accessibility ทั้งแถบข้าง, แถบแท็บ, แถบเส้นทาง และแผงควบคุมต่าง ๆ",
        },
        icon: Layers,
        badge: { en: "UI / UX", th: "หน้าตาโปรแกรม", variant: "secondary" },
      },
      {
        title: {
          en: "Customizable Slash Command (/) & Clean Placeholders",
          th: "เปิด-ปิด Slash Command (/) พร้อม Placeholder ที่สะอาดตา",
        },
        description: {
          en: "Toggle Slash Commands on or off in Settings > Editor. When disabled, empty lines display a distraction-free placeholder without prompting for '/'.",
          th: "ตั้งค่าเปิดหรือปิดการเรียกใช้ Slash Command ได้ที่การตั้งค่าเอดิเตอร์ เมื่อปิดใช้งาน บรรทัดว่างจะแสดงข้อความเริ่มต้นที่สะอาดตาโดยไม่มีข้อความชวนพิมพ์ /",
        },
        icon: Settings,
        badge: { en: "Editor", th: "เอดิเตอร์", variant: "default" },
      },
      {
        title: {
          en: "Floating Video Picture-in-Picture (PiP) & Media Pickers",
          th: "หน้าต่างวิดีโอลอยตัวข้ามแท็บ และระบบเลือกสื่อ",
        },
        description: {
          en: "Watch videos seamlessly across tabs with floating Picture-in-Picture playback, dedicated workspace video pickers, and custom protocol caching.",
          th: "รับชมวิดีโอต่อเนื่องได้ทุกแท็บด้วยหน้าต่างลอยตัว พร้อมหน้าต่างเลือกวิดีโอจากโฟลเดอร์งาน และโปรโตคอล luno-asset:// ที่รวดเร็วปลอดภัย",
        },
        icon: Video,
        badge: { en: "Media", th: "มัลติมีเดีย", variant: "default" },
      },
      {
        title: {
          en: "High-Fidelity PDF & Document Exporting",
          th: "ส่งออกเอกสารและ PDF คุณภาพสูง",
        },
        description: {
          en: "Enhanced PDF rendering engine synchronizes web fonts, images, and math formulas before printing, paired with rich DOCX export capabilities.",
          th: "ระบบพิมพ์เป็น PDF โฉมใหม่ รอการโหลดฟอนต์ รูปภาพ และสูตรคณิตศาสตร์ให้เสร็จสิ้นก่อนเรนเดอร์ พร้อมตัวสร้างเอกสาร Word (DOCX) ที่สมบูรณ์แบบ",
        },
        icon: Download,
        badge: { en: "Export", th: "การส่งออก", variant: "secondary" },
      },
      {
        title: {
          en: "Updated Tip of the Day & Editing Polish",
          th: "เกร็ดความรู้ประจำวันใหม่และปรับปรุงการจัดหน้า",
        },
        description: {
          en: "Expanded modern workflow tips, refined multi-file drag-and-drop in the sidebar, and accurate blank line preservation around headings.",
          th: "เพิ่มเคล็ดลับการใช้งานที่หลากหลายและทันสมัยขึ้น ปรับปรุงการลากย้ายหลายไฟล์พร้อมกันใน Sidebar และรักษาบรรทัดว่างรอบหัวข้อได้อย่างแม่นยำ 1:1",
        },
        icon: Sparkles,
        badge: { en: "Improvement", th: "การปรับปรุง", variant: "outline" },
      },
      {
        title: {
          en: "Intelligent WebM Audio & Video Classification",
          th: "ระบบจำแนกประเภทไฟล์ WebM (เสียงและวิดีโอ) อัตโนมัติ",
        },
        description: {
          en: "Deep container header inspection automatically determines whether WebM media is audio-only or video, rendering the optimal player interface.",
          th: "ระบบสแกนส่วนหัวของไฟล์ WebM อัตโนมัติเพื่อแยกแยะระหว่างไฟล์เสียงและไฟล์วิดีโอ พร้อมเลือกแสดงผลเครื่องเล่นที่เหมาะสมที่สุดในทันที",
        },
        icon: ShieldCheck,
        badge: { en: "Media Engine", th: "ระบบสื่อ", variant: "default" },
      },
    ],
    changes: [
      {
        category: { en: "HTML & Web Viewer", th: "การพรีวิว HTML และเว็บ" },
        items: [
          {
            en: "Display relative file paths and file:/// URLs directly in the preview address bar.",
            th: "แสดงพาธสัมพันธ์ และ URL แบบ file:/// ในแถบที่อยู่ของหน้าพรีวิว",
          },
          {
            en: "Added 'Open in default browser' button to launch the rendered HTML document externally.",
            th: "เพิ่มปุ่ม 'เปิดในเบราว์เซอร์หลัก' เพื่อเปิดดูเอกสาร HTML ในเว็บเบราว์เซอร์ภายนอกทันที",
          },
          {
            en: "Fixed 'Copy path' action with robust clipboard utilities and document.execCommand fallback.",
            th: "แก้ไขปุ่ม 'คัดลอกพาธ' ให้บันทึกลงคลิปบอร์ดจริงได้อย่างแม่นยำ พร้อมระบบ Fallback รองรับทุกสภาวะ",
          },
          {
            en: "Automatic live refresh and state persistence when editing linked HTML files.",
            th: "อัปเดตการแสดงผลอัตโนมัติทันทีที่แก้ไขไฟล์ HTML พร้อมจดจำสถานะและบันทึกข้อมูลอย่างปลอดภัย",
          },
        ],
      },
      {
        category: { en: "Editor & Formatting", th: "เอดิเตอร์และการจัดรูปแบบ" },
        items: [
          {
            en: "Added enableSlashCommand setting under Editor > Formatting Helpers to toggle slash commands on or off.",
            th: "เพิ่มการตั้งค่าเปิด-ปิด Slash Command ในเมนูการตั้งค่า > เอดิเตอร์ > เครื่องมือช่วยจัดรูปแบบ",
          },
          {
            en: "Dynamic line placeholder hides '/' prompt when slash command is disabled, showing a clean prompt.",
            th: "ปรับแต่ง Placeholder อัตโนมัติ ไม่แสดงข้อความชวนพิมพ์ / เมื่อปิดการใช้งาน Slash Command",
          },
          {
            en: "Suppressed 'Type to search...' placeholder when slash commands are turned off.",
            th: "ปิดการแสดงคำใบ้ 'พิมพ์เพื่อค้นหา...' เมื่อปิดฟังก์ชัน Slash Command",
          },
          {
            en: "Refined Toggle list header title placeholder to show clean, localized labels.",
            th: "ปรับแต่ง Placeholder บนหัวข้อ Toggle list ให้กระชับ สวยงาม และตรงตามภาษาที่เลือก",
          },
          {
            en: "Guaranteed 1:1 blank line and paragraph spacing preservation around headings and blockquotes across tab switching.",
            th: "คงจำนวนบรรทัดว่างและย่อหน้าก่อนและหลังหัวข้อ/ข้อความอ้างอิงให้แม่นยำ 1:1 เสมอเมื่อสลับแท็บ",
          },
        ],
      },
      {
        category: { en: "User Interface & Experience", th: "อินเทอร์เฟซและประสบการณ์ผู้ใช้" },
        items: [
          {
            en: "System-wide conversion from native title labels to accessible Shadcn/Radix tooltip components.",
            th: "ปรับเปลี่ยนป้ายกำกับ title ทั่วทั้งโปรแกรมให้เป็น Tooltip ที่สวยงาม คมชัด และเป็นมิตรกับผู้ใช้งาน",
          },
          {
            en: "Polished tooltips across Sidebar navigation, TabBar, Breadcrumb, RelationsView, TrashView, and Settings.",
            th: "ปรับแต่ง Tooltip บนแถบข้าง, แถบแท็บ, แถบนำทาง, แผนผังความสัมพันธ์, ถังขยะ และหน้าตั้งค่า",
          },
          {
            en: "Preserved multi-selection state during drag-and-drop operations in the Sidebar tree.",
            th: "คงสถานะการเลือกหลายไฟล์พร้อมกันเมื่อลากย้ายในรายการไฟล์ของแถบข้าง",
          },
          {
            en: "Expanded Tip of the Day library with modern, practical productivity and workflow tips.",
            th: "อัปเดตคลังเกร็ดความรู้ประจำวันด้วยคำแนะนำการใช้งานและเทคนิคการทำงานใหม่ ๆ",
          },
        ],
      },
      {
        category: { en: "Media, Export & Platform", th: "มัลติมีเดีย การส่งออก และระบบภายใน" },
        items: [
          {
            en: "Introduced Global Video Picture-in-Picture (PiP) floating player across tab navigations.",
            th: "เพิ่มระบบเล่นวิดีโอแบบภาพซ้อนภาพลอยตัวข้ามหน้าต่างและสลับแท็บได้อย่างต่อเนื่อง",
          },
          {
            en: "Registered custom luno-asset:// protocol in Electron for fast, sandbox-safe local media streaming.",
            th: "ลงทะเบียนโปรโตคอล luno-asset:// ใน Electron สำหรับโหลดไฟล์สื่อในเครื่องอย่างรวดเร็วและปลอดภัย",
          },
          {
            en: "Added dedicated Workspace Video and Image picker dialogs with context menus.",
            th: "เพิ่มหน้าต่างเลือกไฟล์วิดีโอและรูปภาพจากโฟลเดอร์งาน พร้อมเมนูคลิกขวาจัดการสื่อ",
          },
          {
            en: "Enhanced print-to-PDF pipeline with font and image pre-rendering guarantees.",
            th: "ปรับปรุงกระบวนการส่งออก PDF ให้รอโหลดฟอนต์และรูปภาพทั้งหมดให้สมบูรณ์ก่อนสร้างไฟล์",
          },
          {
            en: "Added native window fullscreen toggle controls via IPC.",
            th: "เพิ่มคำสั่งควบคุมโหมดเต็มหน้าจอผ่าน IPC บนระบบเดสก์ท็อป",
          },
          {
            en: "Added webmClassifier for accurate container detection between audio-only and video WebM media.",
            th: "เพิ่มโมดูล webmClassifier ตรวจสอบประเภทไฟล์ WebM ระหว่างไฟล์เสียงและวิดีโอได้อย่างแม่นยำ",
          },
          {
            en: "Added rich DOCX document export generator supporting formatting, headings, and lists.",
            th: "เพิ่มระบบส่งออกเอกสาร Word (.docx) รองรับการจัดรูปแบบ หัวข้อ และรายการอย่างครบถ้วน",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.1",
    releaseDate: "2026",
    isLatest: false,
    tagline: {
      en: "Security & Media Enhancements: Video Playback, In-Place QR Code Editing, OWASP PBKDF2 600k PIN Encryption, and Anti-Brute Force Lockout",
      th: "อัปเกรดระบบความปลอดภัยและมัลติมีเดีย: เล่นวิดีโอในตัว, แก้ไข QR Code จากในโน้ต, เข้ารหัส PIN 6 หลักตามมาตรฐาน OWASP PBKDF2 และระบบป้องกัน Brute Force",
    },
    highlights: [
      {
        title: {
          en: "Embedded Video Support & Playback",
          th: "แทรกและเล่นวิดีโอในตัว",
        },
        description: {
          en: "Embed and play MP4, WebM, and local workspace video files directly within your notes with alignment and width controls.",
          th: "แทรกและเล่นไฟล์วิดีโอ MP4, WebM และไฟล์วิดีโอใน Workspace ได้โดยตรงในโน้ต พร้อมปรับขนาดความกว้างและจัดตำแหน่งได้อย่างอิสระ",
        },
        icon: Video,
        badge: { en: "Media", th: "มัลติมีเดีย", variant: "default" },
      },
      {
        title: {
          en: "In-Place QR Code Editing & Auto Detection",
          th: "แก้ไข QR Code จากรูปภาพในโน้ตทันที",
        },
        description: {
          en: "Edit embedded QR codes directly in your note with auto-detected content scanning, color options, and error correction levels.",
          th: "แก้ไข QR Code บนรูปภาพในโน้ตได้ทันที พร้อมระบบสแกนอ่านข้อความเดิมอัตโนมัติ ปรับแต่งสี และระดับแก้ไขความผิดพลาด",
        },
        icon: QrCode,
        badge: { en: "Feature", th: "ฟีเจอร์ใหม่", variant: "secondary" },
      },
      {
        title: {
          en: "OWASP-Recommended PBKDF2 (600,000 Iterations)",
          th: "มาตรฐานการเข้ารหัส PBKDF2 600,000 รอบ (OWASP)",
        },
        description: {
          en: "Derives cryptographic keys using 600,000 PBKDF2-HMAC-SHA256 iterations with unique cryptographic salts, making offline dictionary attacks computationally unfeasible.",
          th: "สร้างกุญแจเข้ารหัสด้วย PBKDF2-HMAC-SHA256 จำนวน 600,000 รอบ พร้อม Salt เฉพาะ ป้องกันการถอดรหัสแบบ Brute-force ออฟไลน์ได้อย่างมีประสิทธิภาพสูงสุด",
        },
        icon: KeyRound,
        badge: { en: "Security", th: "ความปลอดภัย", variant: "default" },
      },
      {
        title: {
          en: "Multi-Format Text File Encryption (.md, .txt, .html, .css)",
          th: "ล็อกและเข้ารหัสไฟล์ข้อความหลากหลายรูปแบบ (.md, .txt, .html, .css)",
        },
        description: {
          en: "Lock any supported text-based note in your workspace with full AES-GCM payload encryption, preserving metadata while keeping your private data safe.",
          th: "รองรับการล็อกไฟล์ข้อความในระบบทั้งหมดทั้งมาร์กดาวน์, ข้อความธรรมดา, HTML และ CSS โดยเนื้อหาจะถูกเข้ารหัส AES-GCM ไว้อย่างมิดชิด",
        },
        icon: Lock,
        badge: { en: "Feature", th: "ฟีเจอร์ใหม่", variant: "secondary" },
      },
      {
        title: {
          en: "Progressive Anti-Brute Force Lockout",
          th: "ระบบหน่วงเวลาและป้องกันการสุ่มรหัส",
        },
        description: {
          en: "Escalating lockout cooldowns protect locked notes against automated PIN guessing. Lockout timers remain enforced even across tab switches.",
          th: "เมื่อกรอกรหัสผิดติดต่อกัน ระบบจะเริ่มหน่วงเวลาเพิ่มขึ้นตามลำดับ และคงการนับเวลาต่อเนื่องแม้ย้ายหรือสลับแท็บไปหน้าอื่น",
        },
        icon: ShieldCheck,
        badge: { en: "Protection", th: "การปกป้อง", variant: "default" },
      },
      {
        title: {
          en: "Distraction-Free Locked Experience",
          th: "หน้าต่างปลดล็อกที่สะอาดและรักษาความเป็นส่วนตัว",
        },
        description: {
          en: "Toolbars, sensitive action buttons, and save status indicators are automatically hidden when viewing a locked note until unlocked.",
          th: "ซ่อนแถบเครื่องมือ, ปุ่มคำสั่งที่เกี่ยวข้อง และสถานะการบันทึกระหว่างล็อก เพื่อความเป็นส่วนตัวและความเรียบง่ายสูงสุด",
        },
        icon: EyeOff,
        badge: { en: "UI / UX", th: "หน้าตาโปรแกรม", variant: "outline" },
      },
      {
        title: {
          en: "Interactive Footnote Popover & WhatsNew Hub",
          th: "ป๊อปอัปแทรกเชิงอรรถ และศูนย์ข้อมูลบันทึกเวอร์ชัน",
        },
        description: {
          en: "Insert footnotes at cursor with an anchored floating popover, and explore update release notes anytime from Settings, Help, or on first startup.",
          th: "แทรกเชิงอรรถตรงจุดเคอร์เซอร์ด้วยป๊อปอัปแบบลอยตัว และเปิดดูบันทึกการอัปเดตเวอร์ชันได้จากทั้ง Settings, Help หรือเมื่อเปิดโปรแกรมครั้งแรก",
        },
        icon: Sparkles,
        badge: { en: "Update", th: "การอัปเดต", variant: "secondary" },
      },
    ],
    changes: [
      {
        category: { en: "Multimedia & Editor", th: "มัลติมีเดียและการพิมพ์งาน" },
        items: [
          {
            en: "Added VideoExtension and VideoNodeView for embedding HTML5 video with local asset cache resolution.",
            th: "เพิ่ม VideoExtension และ VideoNodeView สำหรับแทรกวิดีโอ HTML5 พร้อมระบบแคชดึงไฟล์วิดีโอจาก Workspace",
          },
          {
            en: "Added in-place QR Code edit button and auto-scanning text detection in the note editor.",
            th: "เพิ่มปุ่มแก้ไข QR Code ทันทีบนรูปภาพในโน้ต พร้อมระบบตรวจจับและสแกนอ่านข้อความเดิมอัตโนมัติ",
          },
          {
            en: "Added floating footnote reference input popover anchored to insertion cursor position.",
            th: "เพิ่มป๊อปอัปกรอกข้อความอ้างอิงเชิงอรรถแบบลอยตัวตรงตำแหน่งเคอร์เซอร์",
          },
          {
            en: "Refined HTML and CSS code editor with blur autosave flushing and cursor tracking.",
            th: "ปรับปรุงตัวแก้ไขโค้ด HTML/CSS ให้บันทึกอัตโนมัติเมื่อหลุดโฟกัสและระบุพิกัดเคอร์เซอร์แม่นยำ",
          },
        ],
      },
      {
        category: { en: "Security & Encryption", th: "ความปลอดภัยและการเข้ารหัส" },
        items: [
          {
            en: "Upgraded PBKDF2 iteration count to 600,000 according to OWASP guidelines.",
            th: "ปรับค่า Iterations ของ PBKDF2 เป็น 600,000 รอบตามคำแนะนำของ OWASP เพื่อความปลอดภัยสูงสุด",
          },
          {
            en: "Whitelisted encryption capability for .md, .txt, .html, and .css files.",
            th: "เปิดให้ล็อกไฟล์นามสกุล .md, .txt, .html และ .css ได้อย่างสมบูรณ์",
          },
          {
            en: "Implemented pinLockout state management to prevent lockout bypass via tab re-entry.",
            th: "พัฒนาระบบ pinLockout จัดการเวลารอการกรอกรหัสผิด ป้องกันการหลีกเลี่ยงด้วยการสลับแท็บ",
          },
          {
            en: "Distraction-free locked note viewer hides toolbars and indicators until unlocked.",
            th: "ซ่อนแถบเครื่องมือและสถานะการบันทึกระหว่างล็อก เพื่อความเป็นส่วนตัวและความเรียบง่ายสูงสุด",
          },
          {
            en: "Ensured locked notes stored in trash retain ciphertext and do not leak plaintext.",
            th: "ปกป้องโน้ตที่เข้ารหัสในถังขยะให้คงรูป Ciphertext เสมอ ป้องกันข้อมูลรั่วไหล",
          },
        ],
      },
      {
        category: { en: "Version History & Tabs", th: "ประวัติเวอร์ชันและระบบแท็บ" },
        items: [
          {
            en: "Enhanced VersionHistorySplitDiffView with synchronized scrolling and multi-format support.",
            th: "ปรับปรุง VersionHistorySplitDiffView ให้เลื่อนหน้าจอพร้อมกันและรองรับการเปรียบเทียบไฟล์หลากชนิด",
          },
          {
            en: "Added dedicated TabView for What's New / Release Notes (Luno Note vx.x.x).",
            th: "เพิ่ม TabView สำหรับแสดงข้อมูล What's New (Luno Note vx.x.x)",
          },
          {
            en: "First-run on a new version automatically opens release notes, bypassing onStartup preference once.",
            th: "เมื่อเปิดโปรแกรมในเวอร์ชันใหม่เป็นครั้งแรก จะเปิดหน้า Release Notes ให้อัตโนมัติ โดยข้ามการตั้งค่า onStartup ในครั้งแรก",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.0",
    releaseDate: "2026",
    tagline: {
      en: "Major Overhaul: Interactive Knowledge Graph, Custom Fonts, QR Code Generator, and Custom Accent Theming",
      th: "อัปเกรดฟีเจอร์ใหญ่: ผังความสัมพันธ์, ระบบฟอนต์ใน Workspace, เครื่องมือสร้าง QR Code และธีมสี Accent",
    },
    highlights: [
      {
        title: {
          en: "Interactive Knowledge Graph (Relations View)",
          th: "ผังความสัมพันธ์โครงข่ายโน้ต",
        },
        description: {
          en: "Dynamic canvas-based force-directed graph visualizing bi-directional links, wikilinks, and cross-references.",
          th: "ผังแบบ Force-directed แสดงโครงข่ายความสัมพันธ์ ลิงก์สองทิศทาง และ Wikilinks ระหว่างโน้ตทั้งหมดใน Workspace",
        },
        icon: Zap,
      },
      {
        title: {
          en: "Workspace Custom Font Management",
          th: "ติดตั้งฟอนต์ลงใน Workspace ส่วนตัว",
        },
        description: {
          en: "Install .ttf, .otf, and .woff font files directly into the workspace with persistent runtime registration.",
          th: "อัปโหลดฟอนต์ .ttf, .otf และ .woff เข้า Workspace เพื่อใช้แสดงผลทันทีทั้งในแอปและตัวแก้ไข",
        },
        icon: FileText,
      },
      {
        title: {
          en: "Integrated QR Code Generator",
          th: "ระบบสร้างคิวอาร์โค้ดในตัว",
        },
        description: {
          en: "Generate ISO-compliant QR codes with custom colors, transparency, ECC levels, and direct insertion into notes.",
          th: "สร้างคิวอาร์โค้ดความละเอียดสูง ปรับแต่งสี พื้นหลัง ระดับแก้ไขความผิดพลาด และแทรกลงในโน้ตได้ทันที",
        },
        icon: QrCode,
      },
      {
        title: {
          en: "Custom Accent Color Theming",
          th: "ปรับแต่งโทนสี Accent ตามใจชอบ",
        },
        description: {
          en: "Select custom hex colors with automated real-time HSL palette computation and adaptive logo branding.",
          th: "เลือกโทนสี Accent ในแบบของคุณด้วยระบบคำนวณ HSL อัตโนมัติ ปรับสีโลโก้และธีมแอปพลิเคชันอย่างกลมกลืน",
        },
        icon: Sparkles,
      },
      {
        title: {
          en: "Compact Activity Bar Layout (VS Code Style)",
          th: "แถบ Activity Bar สไตล์ VS Code",
        },
        description: {
          en: "Streamlined 52px left activity bar with an independent collapsible workspace explorer panel.",
          th: "แถบเครื่องมือด้านซ้ายสไตล์มินิมอล 52px พร้อมแผง Explorer แบบพับเก็บได้ ช่วยเพิ่มพื้นที่ใช้งานสูงสุด",
        },
        icon: Layers,
      },
    ],
    changes: [
      {
        category: { en: "Features", th: "ฟีเจอร์ใหม่" },
        items: [
          {
            en: "Added Relations graph canvas with physics simulation, search filtering, and node navigation.",
            th: "เพิ่มผังความสัมพันธ์ Relations View พร้อมระบบฟิสิกส์ การค้นหา และกดเปิดโน้ตได้ทันที",
          },
          {
            en: "Added .luno/fonts storage and workspace-level custom font registration.",
            th: "เพิ่มระบบจัดเก็บและโหลดฟอนต์ในโฟลเดอร์ .luno/fonts ประจำแต่ละ Workspace",
          },
          {
            en: "Added standalone QR Code generator dialog with image copy and download.",
            th: "เพิ่มหน้าต่างสร้าง QR Code พร้อมตัวเลือกคัดลอกรูปภาพและบันทึกไฟล์",
          },
          {
            en: "Added Custom accent color theme with live CSS variable injection.",
            th: "เพิ่มตัวเลือกธีม Custom สีตามรหัส Hex พร้อมคำนวณตัวแปร CSS อัตโนมัติ",
          },
          {
            en: "Added VS Code style compact activity bar layout.",
            th: "เพิ่มเค้าโครงหน้าจอแบบแถบเมนูกะทัดรัด Activity Bar สไตล์ VS Code",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.7",
    releaseDate: "2026",
    tagline: {
      en: "Native OAuth Tab Closer, Omni-Channel Image Pasting & UI Improvements",
      th: "ปิดแท็บ OAuth อัตโนมัติ, วางรูปภาพได้ครอบคลุมทุกจุด และปรับปรุงส่วนติดต่อผู้ใช้",
    },
    highlights: [
      {
        title: {
          en: "Native OAuth Auto-Close & Window Focus",
          th: "ปิดแท็บ OAuth อัตโนมัติและโฟกัสหน้าต่าง Luno",
        },
        description: {
          en: "Browser tab automatically closes upon completing Google OAuth authentication, seamlessly refocusing the Luno Note desktop window.",
          th: "ปิดแท็บเบราว์เซอร์ให้อัตโนมัติเมื่อยืนยันสิทธิ์ Google OAuth สำเร็จ พร้อมสลับโฟกัสกลับมายังหน้าต่างโปรแกรม Luno Note ทันที",
        },
        icon: ShieldCheck,
      },
      {
        title: {
          en: "Omni-Channel Clipboard Image Pasting",
          th: "วางรูปภาพจากคลิปบอร์ดได้ทุกตำแหน่ง",
        },
        description: {
          en: "Paste copied images directly anywhere across the editor with automatic asset naming and reliable inline embedding.",
          th: "คัดลอกรูปภาพแล้วกดวางลงในตัวแก้ไขข้อความได้โดยตรงจากทุกที่ พร้อมตั้งชื่อไฟล์แนบและแสดงผลในบรรทัดทันที",
        },
        icon: FileText,
      },
      {
        title: {
          en: "Automated Release Workflow Polish",
          th: "ปรับปรุงกระบวนการปล่อยอัปเดตและเสถียรภาพ",
        },
        description: {
          en: "Refined CI/CD automated build pipelines with pre-clean steps and bash release note generation.",
          th: "ปรับปรุงระบบ CI/CD สร้างตัวติดตั้งเวอร์ชันใหม่อัตโนมัติพร้อมบันทึกประวัติการเปลี่ยนแปลง",
        },
        icon: Sparkles,
      },
    ],
    changes: [
      {
        category: { en: "Authentication & Cloud", th: "การยืนยันตัวตนและคลาวด์" },
        items: [
          {
            en: "Added native browser tab closer and instant desktop focus on Google Drive OAuth completion.",
            th: "เพิ่มระบบปิดแท็บเบราว์เซอร์อัตโนมัติและโฟกัสแอปทันทีเมื่อยืนยัน Google Drive OAuth เสร็จสิ้น",
          },
          {
            en: "Optimized loopback local server port handling for OAuth callbacks.",
            th: "ปรับปรุงการจัดการพอร์ต Local Server สำหรับรับผลการยืนยัน OAuth ให้เสถียรยิ่งขึ้น",
          },
        ],
      },
      {
        category: { en: "Editor & Media", th: "ตัวแก้ไขและสื่อมัลติมีเดีย" },
        items: [
          {
            en: "Enhanced synchronous and asynchronous clipboard image pasting with fallback mechanisms.",
            th: "ยกระดับการวางรูปภาพจากคลิปบอร์ดทั้งแบบ Synchronous และ Asynchronous พร้อมระบบสำรองกรณีฉุกเฉิน",
          },
          {
            en: "Refined local attachment path resolution in markdown view.",
            th: "ปรับปรุงการแปลงพาธไฟล์แนบภายในเครื่องเพื่อแสดงผลรูปภาพในมุมมองมาร์กดาวน์",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.6",
    releaseDate: "2026",
    tagline: {
      en: "Instant Image Pasting with Block Fallback & Dynamic OAuth Security",
      th: "วางรูปภาพทันทีพร้อมระบบ Block Fallback และระบบยืนยันตัวตน Google Drive OAuth",
    },
    highlights: [
      {
        title: {
          en: "Instant Image Pasting with Block Fallback",
          th: "วางรูปภาพทันใจพร้อมระบบ Block Fallback",
        },
        description: {
          en: "Paste image files or clipboard screenshots directly at cursor position with robust node-level block fallbacks.",
          th: "วางไฟล์รูปภาพหรือภาพหน้าจอจากคลิปบอร์ดลงตรงตำแหน่งเคอร์เซอร์ได้ทันที พร้อมระบบจัดการบล็อกสำรอง",
        },
        icon: FileText,
      },
      {
        title: {
          en: "Dynamic OAuth Client Secrets",
          th: "ระบบจัดการกุญแจ Google OAuth แบบไดนามิก",
        },
        description: {
          en: "Secure dynamic resolution of Google Drive OAuth client credentials ensuring permanent sync reliability.",
          th: "จัดการและดึงกุญแจเชื่อมต่อ Google OAuth อย่างปลอดภัย ช่วยให้ระบบซิงก์ทำงานได้อย่างต่อเนื่อง",
        },
        icon: ShieldCheck,
      },
    ],
    changes: [
      {
        category: { en: "Editor", th: "ตัวแก้ไขข้อความ" },
        items: [
          {
            en: "Added instant clipboard image paste handler with custom node insert fallback.",
            th: "เพิ่มระบบตรวจจับการวางรูปภาพจากคลิปบอร์ดพร้อมตัวแทรกบล็อกรูปภาพอัตโนมัติ",
          },
          {
            en: "Resolved image attachment local storage path resolution.",
            th: "แก้ปัญหาการระบุตำแหน่งบันทึกไฟล์รูปภาพแนบในเครื่อง",
          },
        ],
      },
      {
        category: { en: "Cloud & Security", th: "คลาวด์และความปลอดภัย" },
        items: [
          {
            en: "Implemented dynamic resolution for Google Drive OAuth client secrets.",
            th: "พัฒนาระบบตรวจสอบ Client Secret ของ Google Drive OAuth แบบไดนามิก",
          },
          {
            en: "Added OAuth completion confirmation landing page.",
            th: "เพิ่มหน้าเว็บแจ้งสถานะเมื่อยืนยันตัวตน OAuth สำเร็จ",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.2",
    releaseDate: "2026",
    tagline: {
      en: "Workspace ZIP Backup, Superscript/Subscript, Gemini Auto-Fallback & Google Drive OAuth Sync",
      th: "สำรองข้อมูล Workspace เป็นไฟล์ ZIP, รองรับตัวยก/ตัวห้อย, ระบบสลับโมเดล Gemini อัตโนมัติ และ Google Drive Sync",
    },
    highlights: [
      {
        title: {
          en: "Full Workspace ZIP Backup & Export",
          th: "สำรองข้อมูลทั้ง Workspace เป็นไฟล์ ZIP",
        },
        description: {
          en: "Export and back up your entire notes workspace, folders, and attachments into a compressed ZIP file with one click.",
          th: "ส่งออกและสำรองข้อมูลโน้ต โฟลเดอร์ และไฟล์แนบทั้งหมดใน Workspace เป็นไฟล์ ZIP บีบอัดได้ในคลิกเดียว",
        },
        icon: Archive,
      },
      {
        title: {
          en: "Superscript and Subscript Formatting",
          th: "จัดรูปแบบตัวยกและตัวห้อย",
        },
        description: {
          en: "Write mathematical formulas, chemical compounds, and footnotes with dedicated superscript and subscript controls.",
          th: "พิมพ์สูตรคณิตศาสตร์ สมการเคมี และเชิงอรรถได้สะดวกด้วยปุ่มและคีย์ลัดตัวยก (x²) และตัวห้อย (H₂O)",
        },
        icon: FileCode,
      },
      {
        title: {
          en: "Intelligent Gemini Model Auto-Fallback",
          th: "ระบบสลับโมเดล AI Gemini อัตโนมัติเมื่อมีปัญหา",
        },
        description: {
          en: "Automatically falls back to alternative Gemini models if the primary model encounters quota or network errors.",
          th: "สลับไปใช้โมเดล Gemini สำรองโดยอัตโนมัติหากโมเดลหลักติดโควตาหรือมีปัญหาการเชื่อมต่อ",
        },
        icon: Sparkles,
      },
    ],
    changes: [
      {
        category: { en: "Backup & Export", th: "การสำรองข้อมูลและส่งออก" },
        items: [
          {
            en: "Added one-click Workspace ZIP export in Settings.",
            th: "เพิ่มปุ่มส่งออก Workspace ทั้งหมดเป็นไฟล์ ZIP ในหน้าการตั้งค่า",
          },
        ],
      },
      {
        category: { en: "Editor & Formatting", th: "ตัวแก้ไขและการจัดรูปแบบ" },
        items: [
          {
            en: "Added Superscript (Ctrl+.) and Subscript (Ctrl+,) custom marks.",
            th: "เพิ่มปุ่มและคีย์ลัดสำหรับตัวยก (Ctrl+.) และตัวห้อย (Ctrl+,)",
          },
        ],
      },
      {
        category: { en: "AI Assistant", th: "ผู้ช่วย AI" },
        items: [
          {
            en: "Implemented automatic fallback strategy for Gemini 2.5 Flash / Pro models.",
            th: "เพิ่มระบบสลับโมเดลอัตโนมัติระหว่าง Gemini 2.5 Flash / Pro เพื่อความต่อเนื่องในการใช้งาน",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.1",
    releaseDate: "2026",
    tagline: {
      en: "Gemini Voice Dictation, Custom Icon Support, Folder Sync & English README",
      th: "พิมพ์ด้วยเสียงผ่าน Gemini AI, รองรับไอคอนกำหนดเอง และซิงก์โฟลเดอร์",
    },
    highlights: [
      {
        title: {
          en: "Gemini Voice Dictation",
          th: "พิมพ์ด้วยเสียงผ่าน Gemini AI",
        },
        description: {
          en: "Speak naturally and let Gemini AI transcribe and punctuate your speech directly into clean markdown notes.",
          th: "พูดบันทึกเสียงแล้วให้ Gemini AI ถอดความและจัดรูปแบบเป็นข้อความลงในโน้ตให้อัตโนมัติ",
        },
        icon: Mic,
      },
      {
        title: {
          en: "Custom File & Folder Icons",
          th: "ปรับแต่งไอคอนไฟล์และโฟลเดอร์",
        },
        description: {
          en: "Assign customized Lucide, Tabler, and Phosphor icons to any folder or note for visual categorization.",
          th: "เลือกไอคอนที่ต้องการให้กับโฟลเดอร์และไฟล์โน้ตเพื่อจัดหมวดหมู่อย่างสวยงาม",
        },
        icon: Layers,
      },
      {
        title: {
          en: "Hierarchical Folder Sync",
          th: "ซิงก์โฟลเดอร์แบบลำดับชั้น",
        },
        description: {
          en: "Full recursive directory sync preserving nested folder trees with Google Drive cloud storage.",
          th: "ซิงก์โครงสร้างโฟลเดอร์ย่อยหลายชั้นกับ Google Drive ได้อย่างแม่นยำและเป็นระเบียบ",
        },
        icon: FolderSync,
      },
    ],
    changes: [
      {
        category: { en: "AI & Audio", th: "ระบบ AI และเสียง" },
        items: [
          {
            en: "Integrated Gemini multimodal audio transcription for speech-to-text dictation.",
            th: "เชื่อมต่อระบบถอดเสียงด้วย Gemini Multimodal Audio สำหรับพิมพ์งานด้วยเสียง",
          },
        ],
      },
      {
        category: { en: "File Management", th: "การจัดการไฟล์" },
        items: [
          {
            en: "Added Icon Picker dialog for folder and file customization.",
            th: "เพิ่มหน้าต่างเลือกไอคอนสำหรับกำหนดไอคอนเฉพาะของแต่ละโฟลเดอร์และไฟล์",
          },
          {
            en: "Enhanced recursive directory tree sync with Google Drive.",
            th: "ปรับปรุงการซิงก์โฟลเดอร์แบบ Recursive กับ Google Drive",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.0",
    releaseDate: "2026",
    tagline: {
      en: "Cloud Sync with Google Drive, Custom Fonts, and Dual Pane Split View",
      th: "เชื่อมต่อ Google Drive Cloud Sync, ติดตั้งฟอนต์กำหนดเอง และ Dual Pane Split View",
    },
    highlights: [
      {
        title: {
          en: "Google Drive Cloud Synchronization",
          th: "ระบบซิงก์ข้อมูลผ่าน Google Drive",
        },
        description: {
          en: "Sync your markdown notes and attachments effortlessly with your private Google Drive storage.",
          th: "เชื่อมต่อและสำรองไฟล์โน้ตและรูปภาพของคุณเข้ากับ Google Drive ได้อย่างง่ายดายและปลอดภัย",
        },
        icon: Zap,
      },
      {
        title: {
          en: "Custom Typography & Fonts",
          th: "ติดตั้งและเลือกใช้ฟอนต์ได้ตามใจ",
        },
        description: {
          en: "Import and apply your own TTF/OTF fonts across the editor and UI for a personalized writing atmosphere.",
          th: "อัปโหลดฟอนต์ TTF/OTF ของตนเองเพื่อใช้แสดงผลในส่วนพิมพ์งานและส่วนต่อประสานทั้งหมด",
        },
        icon: FileText,
      },
      {
        title: {
          en: "Dual Pane Split Editor",
          th: "แบ่งหน้าจอทำงานสองฝั่ง",
        },
        description: {
          en: "Open and edit two notes simultaneously side-by-side with independent scroll positions and toolbars.",
          th: "เปิดอ่านหรือแก้ไขเอกสารสองไฟล์พร้อมกันแบบแบ่งครึ่งหน้าจอได้อย่างอิสระ",
        },
        icon: Layers,
      },
    ],
    changes: [
      {
        category: { en: "Features", th: "ฟีเจอร์" },
        items: [
          {
            en: "Added Google Drive Cloud Sync with automated conflict resolution.",
            th: "เพิ่มการซิงก์ Google Drive พร้อมระบบจัดการกรณีไฟล์ขัดแย้งกัน",
          },
          {
            en: "Added custom font file uploader and font family selectors in Appearance settings.",
            th: "เพิ่มตัวอัปโหลดฟอนต์และการเลือกฟอนต์ในหน้าตั้งค่า Appearance",
          },
          {
            en: "Added Split View support for all notes and system views.",
            th: "รองรับ Split View สำหรับเอกสารและมุมมองระบบทั้งหมด",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.2",
    releaseDate: "2026",
    tagline: {
      en: "Desktop Auto-Updater with In-App Notifications & Stability Guards",
      th: "ระบบอัปเดตอัตโนมัติบนเดสก์ท็อปพร้อมการแจ้งเตือนแบบ Toast และปรับปรุงเสถียรภาพ",
    },
    highlights: [
      {
        title: {
          en: "Background Desktop Auto-Updater",
          th: "ระบบตรวจหาและดาวน์โหลดอัปเดตเบื้องหลัง",
        },
        description: {
          en: "Automatically detects new releases on startup and downloads them silently in the background.",
          th: "ตรวจหาเวอร์ชันใหม่จาก GitHub เมื่อเปิดโปรแกรม และดาวน์โหลดไฟล์อัปเดตในเบื้องหลังโดยอัตโนมัติ",
        },
        icon: RefreshCw,
      },
      {
        title: {
          en: "Updater Error Recovery & Guards",
          th: "ระบบป้องกันข้อผิดพลาดของ Auto-Updater",
        },
        description: {
          en: "Robust guards against updater initialization errors and clear human-readable update notifications.",
          th: "เพิ่มระบบป้องกันความผิดพลาดในการเริ่มต้นตัวอัปเดตและแสดงข้อความแจ้งเตือนที่เข้าใจง่าย",
        },
        icon: ShieldCheck,
      },
    ],
    changes: [
      {
        category: { en: "Auto-Updater", th: "ระบบอัปเดตอัตโนมัติ" },
        items: [
          {
            en: "Integrated electron-updater with background download and restart-to-install flow.",
            th: "ติดตั้ง electron-updater พร้อมระบบดาวน์โหลดเบื้องหลังและปุ่มรีสตาร์ทเพื่อติดตั้ง",
          },
          {
            en: "Added toast notifications for update available, downloading, and update ready states.",
            th: "เพิ่มการแจ้งเตือนสถานะเมื่อพบอัปเดตใหม่ กำลังดาวน์โหลด และพร้อมติดตั้ง",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.1",
    releaseDate: "2026",
    tagline: {
      en: "GitHub Update Checker, Wrong-Language Detector & HTML Preview Enhancements",
      th: "ระบบตรวจหาอัปเดตจาก GitHub, เครื่องมือแก้ภาษาผิดอัตโนมัติ และปรับปรุง HTML Preview",
    },
    highlights: [
      {
        title: {
          en: "Wrong Language Auto-Detector & Converter",
          th: "ระบบตรวจจับและแปลงภาษาผิดอัตโนมัติ (ไทย-อังกฤษ)",
        },
        description: {
          en: "Detects when text was typed with the wrong keyboard layout (e.g. Kedmanee vs QWERTY) and converts it with a single click.",
          th: "ตรวจจับข้อความที่พิมพ์ผิดภาษา (เช่น ลืมเปลี่ยนภาษาไทย/อังกฤษ) และกดแปลงข้อความที่ถูกต้องได้ทันที",
        },
        icon: Languages,
      },
      {
        title: {
          en: "Interactive HTML & CSS Code Editor with Preview",
          th: "ตัวแก้ไขและพรีวิวโค้ด HTML/CSS ในตัว",
        },
        description: {
          en: "Write and preview standalone HTML and CSS files directly with live syntax highlighting and responsive device previews.",
          th: "เขียนและดูตัวอย่างผลลัพธ์ไฟล์ HTML และ CSS ได้ในโปรแกรม พร้อมไฮไลต์โค้ดและปรับขนาดหน้าจอพรีวิว",
        },
        icon: FileCode,
      },
      {
        title: {
          en: "Dynamic Version Synchronization",
          th: "ซิงก์เวอร์ชันแอปอัตโนมัติ",
        },
        description: {
          en: "App version dynamically reflects package metadata across Settings, Help, and Launcher views.",
          th: "ซิงก์เลขเวอร์ชันของแอปพลิเคชันจาก package.json ไปยังหน้าตั้งค่า คู่มือ และหน้าแรกอย่างถูกต้อง",
        },
        icon: Sparkles,
      },
    ],
    changes: [
      {
        category: { en: "Editor Tools", th: "เครื่องมือในตัวแก้ไข" },
        items: [
          {
            en: "Added wrong language detection and Thai-English keyboard mapper utility.",
            th: "เพิ่มระบบวิเคราะห์และแปลงภาษาแป้นพิมพ์ไทย-อังกฤษ",
          },
          {
            en: "Added dedicated HtmlCodeEditor with line numbering and responsive preview pane.",
            th: "เพิ่มตัวแก้ไข HtmlCodeEditor พร้อมเลขบรรทัดและหน้าต่างพรีวิว Responsive",
          },
        ],
      },
      {
        category: { en: "System & UI", th: "ระบบและหน้าตาโปรแกรม" },
        items: [
          {
            en: "Added GitHub update checker with action toast and direct release links.",
            th: "เพิ่มระบบตรวจสอบอัปเดตจาก GitHub พร้อมปุ่มลิงก์ไปยัง Release Notes",
          },
          {
            en: "Added dedicated TabViews for Tags and Favorites.",
            th: "เพิ่มหน้าต่างแท็บเฉพาะสำหรับจัดการ Tags และ Favorites",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.0",
    releaseDate: "2026",
    tagline: {
      en: "Note Templates, Audio Voice Memos, and Trash Recovery",
      th: "ระบบแม่แบบเอกสาร, บันทึกเสียง และระบบถังขยะกู้คืนข้อมูล",
    },
    highlights: [
      {
        title: {
          en: "Built-in & Custom Note Templates",
          th: "แม่แบบเอกสารสำเร็จรูปและปรับแต่งเอง",
        },
        description: {
          en: "Start notes rapidly with Daily Log, Meeting Notes, Project Canvas, or design your own templates.",
          th: "สร้างโน้ตใหม่อย่างรวดเร็วด้วยแม่แบบ Daily Log, บันทึกการประชุม หรือแม่แบบที่คุณออกแบบเอง",
        },
        icon: FileCode,
      },
      {
        title: {
          en: "Voice Memos & Audio Player",
          th: "บันทึกเสียงและเครื่องเล่นเสียงในตัว",
        },
        description: {
          en: "Record spoken thoughts and embed audio recordings directly inside your notes.",
          th: "อัดเสียงบันทึกการประชุมหรือไอเดียโดยตรงในโน้ต พร้อมเครื่องเล่นเสียงในตัว",
        },
        icon: Zap,
      },
      {
        title: {
          en: "Trash & Permanent Recovery",
          th: "ถังขยะและระบบกู้คืนไฟล์",
        },
        description: {
          en: "Safely delete notes with the option to restore or permanently erase them at your convenience.",
          th: "ลบโน้ตอย่างปลอดภัยพร้อมตัวเลือกในการกู้คืนหรือลบทิ้งถาวรได้ตามต้องการ",
        },
        icon: History,
      },
    ],
    changes: [
      {
        category: { en: "Features", th: "ฟีเจอร์" },
        items: [
          {
            en: "Added Templates gallery and template creation workflow.",
            th: "เพิ่มหน้ารวมเทมเพลตและระบบบันทึกโน้ตเป็นแม่แบบใหม่",
          },
          {
            en: "Added embedded audio recorder and player with waveform visualization.",
            th: "เพิ่มตัวอัดและเล่นเสียงพร้อมแสดงคลื่นเสียงในเอกสาร",
          },
          {
            en: "Added dedicated Trash view with batch restore and empty trash actions.",
            th: "เพิ่มหน้าถังขยะพร้อมปุ่มกู้คืนและล้างถังขยะทั้งหมด",
          },
        ],
      },
    ],
  },
  {
    version: "1.0.0",
    releaseDate: "2026",
    tagline: {
      en: "Initial Release of Luno Note: Fast, Local-first Markdown Workspace",
      th: "เปิดตัว Luno Note เวอร์ชันแรก: พื้นที่จดบันทึกมาร์กดาวน์ที่รวดเร็วและปลอดภัยในเครื่องคุณ",
    },
    highlights: [
      {
        title: {
          en: "Local-First Workspace & Markdown Engine",
          th: "ทำงานแบบ Local-First บนเครื่องคอมพิวเตอร์ของคุณ",
        },
        description: {
          en: "Full offline privacy and performance with instant file saving and directory workspace support.",
          th: "ข้อมูลทั้งหมดอยู่ในเครื่องของคุณแบบออฟไลน์ บันทึกรวดเร็วและปลอดภัย",
        },
        icon: ShieldCheck,
      },
    ],
    changes: [
      {
        category: { en: "Foundation", th: "การเปิดตัว" },
        items: [
          {
            en: "Rich Markdown WYSIWYG & Source editing modes.",
            th: "รองรับโหมดแก้ไขทั้งแบบ WYSIWYG และ Source มาร์กดาวน์",
          },
          {
            en: "Slash commands (/), code blocks, math formulas, and interactive tables.",
            th: "คำสั่งลัด Slash (/), บล็อกโค้ด, สูตรคณิตศาสตร์ และตารางแบบโต้ตอบได้",
          },
          {
            en: "Fast global search and file tree organization.",
            th: "ค้นหาข้อมูลด่วนทั่วทั้งพื้นที่ทำงานและโครงสร้างโฟลเดอร์แบบลำดับชั้น",
          },
        ],
      },
    ],
  },
];

export default function WhatsNewView({
  onClose,
  onOpenSettings,
  onOpenHelp,
  onOpenWebTab,
}: WhatsNewViewProps) {
  const { settings } = useAppSettings();
  const isTh = settings.language === "th";
  const [selectedVersion, setSelectedVersion] = useState<string>(APP_VERSION);
  const [expandedOlderVersions, setExpandedOlderVersions] = useState<Record<string, boolean>>({});

  const activeRelease = RELEASES.find((r) => r.version === selectedVersion) || RELEASES[0];

  const toggleExpand = (version: string) => {
    setExpandedOlderVersions((prev) => ({
      ...prev,
      [version]: !prev[version],
    }));
  };

  return (
    <div
      data-whats-new-view="true"
      className="@container flex-1 h-full min-h-0 overflow-y-auto bg-background text-foreground select-none flex flex-col no-scrollbar"
    >
      <div className="max-w-5xl w-full mx-auto px-6 py-5 flex-1 flex flex-col gap-6">
        {/* 1. Header Section (matching Tags/Favorites tab views) */}
        <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3 shrink-0 pb-1">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-xl @md:text-2xl font-bold tracking-tight text-foreground">
                Luno Note v{APP_VERSION}
              </h1>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">
                {isTh ? "เวอร์ชันล่าสุด" : "Latest Version"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {isTh
                ? "บันทึกการอัปเดตและฟีเจอร์ใหม่ทั้งหมดใน Luno Note"
                : "Changelog and overview of what's new in Luno Note"}
            </p>
          </div>

          {/* Action Buttons Group (Settings, Help, GitHub Release) */}
          <div className="flex items-center gap-1 shrink-0 self-start @md:self-center">
            {onOpenSettings && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onOpenSettings("about")}
                    className="h-8 w-8 rounded-lg shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    <span className="sr-only">{isTh ? "ตั้งค่า" : "Settings"}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{isTh ? "ตั้งค่า" : "Settings"}</TooltipContent>
              </Tooltip>
            )}
            {onOpenHelp && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onOpenHelp("features")}
                    className="h-8 w-8 rounded-lg shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span className="sr-only">{isTh ? "คู่มือ" : "Help"}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{isTh ? "คู่มือ" : "Help"}</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (onOpenWebTab) {
                      onOpenWebTab(APP_LATEST_RELEASE_URL, `GitHub - Luno Note Releases`);
                    } else {
                      openExternalUrl(APP_LATEST_RELEASE_URL);
                    }
                  }}
                  className="h-8 w-8 rounded-lg shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  aria-label={isTh ? "เปิด GitHub Release ล่าสุด" : "Open Latest GitHub Release"}
                >
                  <ExternalLink className="h-4 w-4" />
                  <span className="sr-only">{isTh ? "GitHub Release ล่าสุด" : "Latest GitHub Release"}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isTh ? "GitHub Release ล่าสุด" : "Latest GitHub Release"}</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Release Header & Key Feature Highlights */}
        <div className="space-y-6 pt-1 @sm:pt-2">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground font-medium">
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span>
                {isTh ? `เปิดตัวในปี ${activeRelease.releaseDate}` : `Released in ${activeRelease.releaseDate}`}
              </span>
            </div>
            <h2 className="text-lg @sm:text-xl font-bold text-foreground tracking-tight leading-snug">
              {isTh ? activeRelease.tagline.th : activeRelease.tagline.en}
            </h2>
          </div>

          {/* Key Feature Highlights Grid */}
          <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
            {activeRelease.highlights.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div
                  key={idx}
                  data-whats-new-card="true"
                  className="rounded-2xl border border-border/60 bg-card p-4 @sm:p-5 space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 text-primary shrink-0" />
                      <h3 className="text-xs @sm:text-sm font-bold text-foreground leading-snug truncate">
                        {isTh ? feat.title.th : feat.title.en}
                      </h3>
                    </div>
                    {feat.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {isTh ? feat.badge.th : feat.badge.en}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed pl-6">
                    {isTh ? feat.description.th : feat.description.en}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Detailed Changes List */}
          {activeRelease.changes && activeRelease.changes.length > 0 && (
            <div className="pt-4 border-t border-border/40 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {isTh ? "รายละเอียดการเปลี่ยนแปลงทั้งหมด" : "Changelog Details"}
              </h3>
              <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
                {activeRelease.changes.map((group, gIdx) => (
                  <div
                    key={gIdx}
                    data-whats-new-card="true"
                    className="rounded-2xl border border-border/50 bg-muted/20 p-4 space-y-2.5"
                  >
                    <h4 className="text-xs font-semibold text-foreground flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{isTh ? group.category.th : group.category.en}</span>
                    </h4>
                    <ul className="space-y-1.5 text-xs text-muted-foreground">
                      {group.items.map((item, iIdx) => (
                        <li key={iIdx} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-primary font-bold leading-none mt-1">•</span>
                          <span>{isTh ? item.th : item.en}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Older Versions Section */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <h3 className="text-sm font-bold text-foreground">
                {isTh ? "ประวัติเวอร์ชันก่อนหน้า" : "Previous Releases"}
              </h3>
            </div>
          </div>

          <div className="space-y-3">
            {RELEASES.filter((r) => !r.isLatest).map((rel) => {
              const isExpanded = !!expandedOlderVersions[rel.version];
              return (
                <div
                  key={rel.version}
                  data-whats-new-card="true"
                  className="rounded-2xl border border-border/60 bg-card transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(rel.version)}
                    className={`w-full flex items-center justify-between p-4 text-left hover:bg-muted/40 transition-colors cursor-pointer ${
                      isExpanded ? "rounded-t-2xl" : "rounded-2xl"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-semibold text-foreground shrink-0">
                        v{rel.version}
                      </span>
                      <span className="text-xs font-semibold text-foreground truncate">
                        {isTh ? rel.tagline.th : rel.tagline.en}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground shrink-0 ml-2">
                      <span className="text-[11px]">{rel.releaseDate}</span>
                      <ChevronRight className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? "rotate-90" : ""}`} />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-4 pt-0 border-t border-border/40 bg-card/40 rounded-b-2xl space-y-3 mt-1 luno-tree-reveal">
                      <div className="grid grid-cols-1 @sm:grid-cols-2 gap-2.5 pt-3">
                        {rel.highlights.map((feat, idx) => (
                          <div key={idx} data-whats-new-subcard="true" className="text-xs p-3 rounded-xl bg-muted/30 border border-border/50 space-y-1">
                            <div className="font-semibold text-foreground flex items-center gap-1.5">
                              <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />
                              <span>{isTh ? feat.title.th : feat.title.en}</span>
                            </div>
                            <p className="text-muted-foreground text-[11px] leading-relaxed">
                              {isTh ? feat.description.th : feat.description.en}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer info */}
        <div className="pt-6 pb-8 border-t border-border/40 flex flex-col @sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div>
            <a
              href={APP_AUTHOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenWebTab) {
                  onOpenWebTab(APP_AUTHOR_URL, `GitHub - ${APP_AUTHOR}`);
                } else {
                  openExternalUrl(APP_AUTHOR_URL);
                }
              }}
              className="hover:text-foreground transition-colors cursor-pointer"
            >
              {APP_ABOUT_CREDIT}
            </a>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span>Luno Note v{APP_VERSION}</span>
            <span>•</span>
            <span>Privacy-First & Local-Only</span>
          </div>
        </div>
      </div>
    </div>
  );
}
