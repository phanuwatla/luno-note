export type TipCategory =
  | "shortcuts"
  | "editor"
  | "workspace"
  | "templates"
  | "ai"
  | "customization";

export interface TipItem {
  id: string;
  category: TipCategory;
  th: string;
  en: string;
}

export const TIPS: TipItem[] = [
  // 1. Shortcuts & Navigation
  {
    id: "shortcut-new-note",
    category: "shortcuts",
    th: "กด Ctrl + N เพื่อสร้างโน้ตใหม่ได้ทันทีจากทุกหน้าจอ",
    en: "Press Ctrl + N to create a new note instantly from anywhere in the app.",
  },
  {
    id: "shortcut-quick-search",
    category: "shortcuts",
    th: "กด Ctrl + K หรือ Ctrl + F เพื่อค้นหาไฟล์ใน Workspace และสลับโน้ตได้อย่างรวดเร็ว",
    en: "Press Ctrl + K or Ctrl + F to quickly search workspace files and switch between notes.",
  },
  {
    id: "shortcut-find-in-file",
    category: "shortcuts",
    th: "กด Ctrl + F เพื่อค้นหา, Ctrl + H เพื่อค้นหาและแทนที่ หรือ Ctrl + G เพื่อข้ามไปยังบรรทัดที่ต้องการภายในโน้ตได้ทันที",
    en: "Press Ctrl + F to find, Ctrl + H to Find & Replace, or Ctrl + G to Go to Line inside open notes.",
  },
  {
    id: "shortcut-fix-language",
    category: "shortcuts",
    th: "พิมพ์ลืมเปลี่ยนภาษา? กด Ctrl + Shift + L เพื่อแก้ข้อความไทย / อังกฤษ และสลับภาษาแป้นพิมพ์อัตโนมัติได้ทั้งในแอปและบน Windows",
    en: "Typed in the wrong layout? Press Ctrl + Shift + L (customizable) to convert Thai / English text and switch layouts inside Luno Note and across Windows apps.",
  },
  {
    id: "shortcut-customizable",
    category: "shortcuts",
    th: "ปรับแต่งปุ่มลัดได้เองใน การตั้งค่า > ทางลัด คลิกที่รายการที่ต้องการเพื่อบันทึกคีย์ลัดใหม่พร้อมตรวจเช็กปุ่มซ้ำอัตโนมัติ",
    en: "Customize shortcuts in Settings > Shortcuts. Click any binding to record your own keys with automatic conflict detection.",
  },
  {
    id: "shortcut-tab-cycling",
    category: "shortcuts",
    th: "กด Ctrl + Tab เพื่อสลับแท็บที่เปิดอยู่ หรือกด Ctrl + W เพื่อปิดแท็บปัจจุบันได้อย่างรวดเร็ว",
    en: "Press Ctrl + Tab to cycle through open tabs, or Ctrl + W to close the active tab.",
  },
  {
    id: "shortcut-toggle-sidebar",
    category: "shortcuts",
    th: "กด Ctrl + \\ เพื่อซ่อนหรือแสดงแถบด้านข้าง เพิ่มพื้นที่โฟกัสในการเขียนให้เต็มจอ",
    en: "Press Ctrl + \\ to collapse or expand the sidebar and maximize your writing space.",
  },
  {
    id: "shortcut-settings",
    category: "shortcuts",
    th: "กด Ctrl + , เพื่อเปิดหน้าการตั้งค่า หรือกด F1 เพื่อเปิดคู่มือวิธีใช้งานและรวมคีย์ลัดทั้งหมด",
    en: "Press Ctrl + , to open Settings, or press F1 anytime for the Help guide and full shortcuts list.",
  },
  {
    id: "shortcut-luno-ai",
    category: "shortcuts",
    th: "กด Ctrl + Shift + A เพื่อเปิดใช้งาน Luno AI ผู้ช่วยอัจฉริยะได้ทันทีจากทุกหน้าจอ",
    en: "Press Ctrl + Shift + A to launch the Luno AI assistant instantly from anywhere.",
  },
  {
    id: "shortcut-floating-calc",
    category: "shortcuts",
    th: "กด Ctrl + Shift + C เพื่อเปิด/ปิดเครื่องคิดเลขลอยตัวสำหรับคำนวณด่วนระหว่างจดบันทึก",
    en: "Press Ctrl + Shift + C to toggle the draggable floating calculator while taking notes.",
  },
  {
    id: "shortcut-floating-clock",
    category: "shortcuts",
    th: "กด Ctrl + Shift + T เพื่อเปิดนาฬิกาลอยตัวพร้อมโหมดจับเวลา นับถอยหลัง นาฬิกาปลุก และ Pomodoro",
    en: "Press Ctrl + Shift + T to open the floating Clock with Stopwatch, Timer, Alarm, and Pomodoro modes.",
  },
  {
    id: "shortcut-floating-trans",
    category: "shortcuts",
    th: "เปิดหน้าต่างแปลภาษาลอยตัวจากแถบเครื่องมือหรือพิมพ์ /translator เพื่อแปลข้อความและแทรกลงโน้ตได้ในคลิกเดียว",
    en: "Open the floating Translator from the toolbar or type /translator to translate text and insert it in one click.",
  },
  {
    id: "shortcut-split-view",
    category: "shortcuts",
    th: "คลิกขวาที่แท็บแล้วเลือก 'แยกแท็บ' หรือลากแท็บข้ามฝั่งไปวางอีกฝั่งใน Split View เพื่อเปิดดูและแก้ไขสองไฟล์พร้อมกันได้ทันที",
    en: "Right-click any tab and choose 'Split tab', or drag tabs directly between Split View panes to view and edit two files side-by-side.",
  },

  // 2. Editor, Canvas & Rich Viewers
  {
    id: "editor-slash-commands",
    category: "editor",
    th: "พิมพ์ / ในตัวแก้ไขเพื่อเปิดเมนูคำสั่งด่วนสำหรับแทรกหัวข้อ ตาราง โค้ด รายการงาน และเครื่องมือ AI",
    en: "Type / in the editor to open the slash command menu for headings, tables, code blocks, tasks, and AI tools.",
  },
  {
    id: "editor-collapsible-headings",
    category: "editor",
    th: "คลิกลูกศรหน้าหัวข้อ (H1–H6) เพื่อพับเก็บหรือขยายเนื้อหาด้านใต้ โดยระบบจะจำสถานะการพับไว้แยกรายโน้ต",
    en: "Click the toggle arrow beside any heading (H1–H6) to collapse or expand sections; fold states stay saved per note.",
  },
  {
    id: "editor-toggle-blocks",
    category: "editor",
    th: "พิมพ์ /toggle เพื่อสร้างกล่องพับซ่อนเนื้อหา สำหรับเก็บรายละเอียดเสริมหรือข้อสรุปให้หน้าโน้ตสะอาดตา",
    en: "Type /toggle to create collapsible toggle blocks, great for keeping extra details or study notes tidy.",
  },
  {
    id: "editor-live-preview",
    category: "editor",
    th: "เปิด 'Live Preview ขณะแก้ไข' ใน การตั้งค่า > มาร์กดาวน์ เพื่อซ่อนสัญลักษณ์มาร์กดาวน์และเผยโค้ดเฉพาะจุดที่เคอร์เซอร์อยู่",
    en: "Enable 'Live Preview in edit mode' under Settings > Markdown to hide syntax and reveal raw markup only on the active cursor element.",
  },
  {
    id: "editor-wrong-lang-ghost",
    category: "editor",
    th: "เมื่อเผลอพิมพ์ผิดภาษา (เช่น \"l;ylfu\") ตัวแก้ไขจะแสดงคำแนะนำ Ghost Text (\"สวัสดี\") แล้วกด Tab เพื่อแทนที่ได้ทันที",
    en: "Mistyped in the wrong keyboard layout? Look for inline Ghost Text suggestions and press Tab to replace them instantly.",
  },
  {
    id: "editor-tagging",
    category: "editor",
    th: "พิมพ์ #tag ในเนื้อหาหรือกำหนดใน YAML Frontmatter เพื่อจัดหมวดหมู่โน้ตและกรองดูในแท็บแท็กโดยอัตโนมัติ",
    en: "Type #tag anywhere in your note or YAML frontmatter to categorize notes and browse them in the Tags tab.",
  },
  {
    id: "editor-wikilinks",
    category: "editor",
    th: "พิมพ์ [[ เพื่อสร้างลิงก์เชื่อมโยงไปยังโน้ตอื่น พร้อมดูรายการ Backlinks ที่อ้างถึงโน้ตนี้ในแผงด้านขวา",
    en: "Type [[ to link directly to another note and inspect incoming Backlinks in the right inspector panel.",
  },
  {
    id: "editor-code-blocks",
    category: "editor",
    th: "พิมพ์ ``` ตามด้วยชื่อภาษา (เช่น ```ts) เพื่อสร้างบล็อกโค้ดพร้อมไฮไลต์สี เส้นนำระยะย่อหน้า และปุ่มคัดลอก",
    en: "Type ``` plus a language name (e.g. ```ts) for syntax-highlighted code blocks with indent guides and 1-click copy.",
  },
  {
    id: "editor-katex-math",
    category: "editor",
    th: "พิมพ์สูตรคณิตศาสตร์และสมการเคมีด้วย LaTeX ได้โดยตรงทั้งแบบแทรกบรรทัด ($E = mc^2$) และแบบบล็อก ($$...$$) รองรับ mhchem พร้อมคลิกแก้ไขสูตรได้ทันที",
    en: "Write LaTeX math and mhchem chemistry formulas inline ($E = mc^2$) or as display blocks ($$...$$), with click-to-edit inputs, Live Preview expansion, and currency-safe parsing.",
  },
  {
    id: "editor-tables",
    category: "editor",
    th: "เลือกขนาดตารางได้จากตารางกริดหรือกำหนดเองสูงสุด 20 × 12 พร้อมแถบควบคุมลอยสำหรับสลับแถว คอลัมน์ จัดแนว และผสานเซลล์",
    en: "Insert tables with the interactive grid picker or custom dimensions up to 20 × 12, then reorder columns, align columns, and merge cells cleanly.",
  },
  {
    id: "editor-text-highlight-color",
    category: "editor",
    th: "เปลี่ยนสีข้อความและสีไฮไลต์เฉพาะจุดได้จากแผงเลือกสีและเครื่องมือดูดสี หรือตั้งสีเริ่มต้นของตัวอักษรได้ใน การตั้งค่า > การแสดงผลและธีม",
    en: "Style selected text or highlights using the 60fps HSV/HEX/Eyedropper Color Picker, or tune default UI and Editor text colors in Settings > Appearance.",
  },
  {
    id: "editor-paste-plain-text",
    category: "editor",
    th: "ใช้คำสั่ง 'วางแบบข้อความล้วน' จากเมนูคลิกขวาหรือ Ctrl + Shift + V เมื่อต้องการวางข้อความสะอาดโดยไม่ติดรูปแบบเว็บเดิม",
    en: "Use 'Paste Plain Text' (or Ctrl + Shift + V) from the context menu whenever you want clean unstyled text without source web formatting.",
  },
  {
    id: "editor-footnotes",
    category: "editor",
    th: "พิมพ์ /footnote หรือใส่ [^1] เพื่อสร้างเชิงอรรถอ้างอิงท้ายโน้ตที่คลิกกระโดดไปมาระหว่างข้อความกับคำอธิบายได้",
    en: "Type /footnote or [^1] to add clickable footnotes that jump smoothly between inline citations and definitions.",
  },
  {
    id: "editor-highlight-tasks",
    category: "editor",
    th: "กด Ctrl + Shift + H (หรือ ==ข้อความ==) เพื่อไฮไลต์จุดสำคัญ และกด Ctrl + Shift + 9 เพื่อสร้างรายการติ๊กงาน (- [ ])",
    en: "Press Ctrl + Shift + H (or ==text==) to highlight key text, and Ctrl + Shift + 9 to insert interactive task checklists.",
  },
  {
    id: "editor-smart-typography",
    category: "editor",
    th: "เปิด Smart Typography ใน การตั้งค่า > มาร์กดาวน์ เพื่อแปลงขีด (—), อัญประกาศโค้ง และลิงก์ URL ให้อัตโนมัติขณะพิมพ์",
    en: "Use Smart Typography in Settings > Markdown to auto-format dashes (—), curly quotes, symbols, and clickable URLs as you type.",
  },
  {
    id: "editor-audio-record",
    category: "editor",
    th: "กดไอคอนไมโครโฟนบนแถบเครื่องมือหรือพิมพ์ /audio เพื่ออัดเสียงบรรยายและการประชุมแทรกลงในโน้ตได้โดยตรง",
    en: "Click the microphone button or type /audio to record voice memos and lectures directly into your note.",
  },
  {
    id: "editor-video-pip",
    category: "editor",
    th: "แทรกวิดีโอลงในโน้ตแล้วกดปุ่ม PiP เพื่อเปิดหน้าต่างวิดีโอลอยตัว ดูไปจดบันทึกไปได้แม้สลับแท็บ",
    en: "Embed videos into notes and click the PiP button to float playback across tabs while you keep writing.",
  },
  {
    id: "editor-media-lightbox",
    category: "editor",
    th: "คลิกที่รูปภาพในโน้ตหรือบนกระดาน Canvas เพื่อเปิดดูเต็มหน้าจอด้วย Media Lightbox พร้อมซูมและดูรายละเอียดภาพ",
    en: "Click any image in a note or Canvas board to open it in full-screen Media Lightbox with smooth zoom.",
  },
  {
    id: "editor-stickers",
    category: "editor",
    th: "ติดสติกเกอร์ลอยตัวแบบไม่มีกรอบบนหน้าโน้ต Markdown หรือกระดาน Canvas พร้อมลากย้าย ย่อขยาย หมุนองศา และนำเข้าสติกเกอร์ของคุณเอง (PNG, WebP, SVG, GIF) ได้",
    en: "Place borderless, draggable, resizable, and rotatable stickers on Markdown pages or Canvas boards from 3D Emoji, SVG packs, OpenMoji, or your own custom sticker imports.",
  },
  {
    id: "editor-plain-text-studio",
    category: "editor",
    th: "ไฟล์ .txt มาพร้อมแถบเครื่องมือข้อความธรรมดา ทั้งเปลี่ยนตัวพิมพ์ใหญ่-เล็ก เรียงบรรทัด ลบบรรทัดซ้ำ แสดงเลขบรรทัด ฟอนต์ Monospace และแปลงเป็น .md ในคลิกเดียว",
    en: "Plain Text (.txt) notes include a dedicated toolbar for case transforms, sorting/deduplicating lines, line numbers, monospace font, quick snippets, and 1-click conversion to .md.",
  },
  {
    id: "editor-global-text-context",
    category: "editor",
    th: "คลิกขวาที่ช่องข้อความใดก็ได้ในแอปเพื่อใช้งานเมนูลัด ตัด คัดลอก วาง แปลข้อความที่เลือก หรือซ่อมภาษาพิมพ์ผิดได้ทันที",
    en: "Right-click any text input or editable field across the app for quick Cut, Copy, Paste, Select All, Translate Selection, and Fix Language.",
  },
  {
    id: "editor-qr-code",
    category: "editor",
    th: "พิมพ์ /qr เพื่อสร้างและแทรก QR Code จากข้อความหรือลิงก์ลงในโน้ต พร้อมคัดลอกรูปภาพไปแชร์ต่อได้ทันที",
    en: "Type /qr to generate and insert a QR Code from text or URLs into your note, ready to copy or share.",
  },
  {
    id: "editor-canvas-board",
    category: "editor",
    th: "สร้างไฟล์ Infinite Canvas (.canvas) เพื่อวางการ์ดข้อความ โพสต์อิท รูปทรง วาดเส้นอิสระ และส่งออกเป็น PNG หรือ SVG ได้",
    en: "Create an Infinite Canvas (.canvas) board for cards, sticky notes, shapes, freehand sketches, and PNG/SVG export.",
  },
  {
    id: "editor-canvas-shortcuts",
    category: "editor",
    th: "ใน Infinite Canvas ดับเบิลคลิกที่ว่างเพื่อเพิ่มการ์ด ลากจากขอบการ์ดเพื่อโยงเส้น และกด Ctrl + 0 เพื่อซูมพอดีหน้าจอ",
    en: "On Infinite Canvas, double-click anywhere to add a card, drag node ports to connect arrows, and press Ctrl + 0 to fit all.",
  },
  {
    id: "editor-pdf-inko",
    category: "editor",
    th: "เปิดไฟล์ .pdf ใน Luno เพื่อวาดเส้น ไฮไลต์ข้อความ แทรกกล่องข้อความ คั่นหน้า และบันทึกแยกชั้นโดยไม่แก้ไฟล์ต้นฉบับ",
    en: "Open .pdf files to draw, highlight, add text boxes, and bookmark pages, saved non-destructively without altering the base PDF.",
  },
  {
    id: "editor-code-codemirror",
    category: "editor",
    th: "เปิดไฟล์ .html, .css หรือ .js เพื่อเขียนโค้ดบน CodeMirror 6 พร้อมตัวเลือกสี Hex Color Picker และพรีวิวหน้าเว็บสดในแอป",
    en: "Edit .html, .css, and .js files with CodeMirror 6 indent guides, an interactive Hex color picker, and live HTML preview.",
  },

  // 3. Workspace, Knowledge & File Management
  {
    id: "workspace-local-first",
    category: "workspace",
    th: "ไฟล์ทั้งหมด (.md, .txt, .canvas, .html, .pdf) จัดเก็บในโฟลเดอร์เครื่องของคุณโดยตรง ทำงานออฟไลน์ได้ 100%",
    en: "All files (.md, .txt, .canvas, .html, .pdf) live directly in your local folder, 100% private and offline-first.",
  },
  {
    id: "workspace-relations-graph",
    category: "workspace",
    th: "เปิดแท็บความสัมพันธ์เพื่อสำรวจกราฟเชื่อมโยงข้ามรูปแบบ ทั้งโน้ต แคนวาส โค้ดเว็บ และไฟล์สื่อ โดยข้อมูล Backlinks ด้านขวาจะตรงกัน 100%",
    en: "Open the Relations tab to explore cross-format links across notes, Canvas boards, web code, and local media, synced 1:1 with the Right Panel Backlinks list.",
  },
  {
    id: "workspace-right-panel",
    category: "workspace",
    th: "เปิดแผงด้านขวาเพื่อดูสารบัญหัวข้อ จัดการแท็ก สถิติจำนวนคำ และตรวจดูโน้ตที่ลิงก์มา",
    en: "Open the right inspector panel to jump via the Outline, manage #tags, check stats, and view Backlinks.",
  },
  {
    id: "workspace-favorites",
    category: "workspace",
    th: "ติดดาวโน้ตสำคัญไว้ในรายการโปรด และสลับดูได้ทั้งแบบรายการหรือแบบการ์ด ในหน้ารายการโปรดและแท็ก",
    en: "Star key notes for Favorites and switch between compact List and visual Card views in Favorites and Tags.",
  },
  {
    id: "workspace-folders",
    category: "workspace",
    th: "คลิกขวาที่ไฟล์หรือโฟลเดอร์ในแถบข้างเพื่อสร้างโฟลเดอร์ย่อย เปลี่ยนไอคอน/สีประจำไฟล์ หรือจัดการโครงสร้างได้ทันที",
    en: "Right-click any sidebar item to create nested subfolders, customize icons or colors, and organize your workspace.",
  },
  {
    id: "workspace-file-extensions",
    category: "workspace",
    th: "อยากให้รายชื่อไฟล์สะอาดตา? เลือกเปิดหรือปิดการแสดงนามสกุลไฟล์ (.md, .canvas) ได้ที่ การตั้งค่า > ไฟล์และถังขยะ",
    en: "Prefer cleaner file names? Toggle 'Show file extensions' on or off under Settings > Files & Trash.",
  },
  {
    id: "workspace-multi-tab",
    category: "workspace",
    th: "เปิดหลายโน้ต กระดาน Canvas และ PDF พร้อมกันบนแถบแท็บด้านบน เพื่อสลับทำงานและอ้างอิงข้อมูลได้ต่อเนื่อง",
    en: "Keep multiple notes, Canvas boards, and PDFs open in top tabs to multitask and cross-reference effortlessly.",
  },
  {
    id: "workspace-copy-path",
    category: "workspace",
    th: "คลิกขวาที่ไฟล์หรือโฟลเดอร์ในแถบข้างเพื่อคัดลอกพาธสัมพัทธ์ หรือพาธแบบเต็มลงคลิปบอร์ดได้ทันที",
    en: "Right-click files or folders in the sidebar to copy relative or full absolute paths directly to your clipboard.",
  },
  {
    id: "workspace-pin-lock",
    category: "workspace",
    th: "คลิกขวาที่ไฟล์ทุกชนิดที่สร้างใน Luno (.md, .txt, .html, .css, .js, .canvas) เพื่อล็อกด้วยรหัส PIN 6 หลักและการเข้ารหัส AES-256 เฉพาะในเครื่อง",
    en: "Right-click any creatable file (.md, .txt, .html, .css, .js, .canvas) to lock it locally with a 6-digit PIN and AES-256 encryption.",
  },
  {
    id: "workspace-version-history",
    category: "workspace",
    th: "เปิดประวัติเวอร์ชัน เพื่อดูสแนปช็อตย้อนหลัง ปักหมุดเวอร์ชันสำคัญไว้ด้านบน เปรียบเทียบแบบ Side-by-Side Diff และกู้คืนได้ทุกเมื่อ",
    en: "Open Version History to review snapshots, pin key versions to the top, compare in Side-by-Side Diff view, and restore anytime.",
  },
  {
    id: "workspace-gdrive-sync",
    category: "workspace",
    th: "เชื่อมต่อ Google Drive ใน การตั้งค่า > พื้นที่จัดเก็บข้อมูล เพื่อซิงค์ Workspace ข้ามอุปกรณ์ และคลิกขวาแชร์ได้ทั้งไฟล์เดี่ยวหรือทั้งโฟลเดอร์",
    en: "Connect Google Drive in Settings > Data & Storage to mirror-sync workspaces across devices and share individual files or entire folders.",
  },
  {
    id: "workspace-drive-share",
    category: "workspace",
    th: "ไฟล์และโฟลเดอร์ที่แชร์ผ่าน Google Drive จะแสดงไอคอนสถานะการแชร์ชัดเจนทั่วทั้งแถบข้าง หน้าแรก รายการโปรด แท็ก และถังขยะ พร้อมกู้คืนสิทธิ์แชร์อัตโนมัติ",
    en: "Shared files and folders show Drive-style shared indicators across Sidebar, Home, Favorites, Tags, Trash, and Breadcrumb, with share state preserved when restoring from Trash.",
  },
  {
    id: "workspace-brand-popover",
    category: "workspace",
    th: "คลิกที่โลโก้ Luno ด้านบนแถบข้างเพื่อดูเลขเวอร์ชัน เปิดหน้า 'มีอะไรใหม่' หรือกดตรวจหาอัปเดตได้ทันที",
    en: "Click the Luno logo at the top of the sidebar to check your version, open What's New, or check for app updates in one click.",
  },
  {
    id: "workspace-zip-backup",
    category: "workspace",
    th: "สำรองโน้ตและโฟลเดอร์ทั้ง Workspace เป็นไฟล์ .zip ได้ในคลิกเดียวที่เมนู การตั้งค่า > สำรองข้อมูล",
    en: "Export a full .zip backup of your entire workspace in one click from Settings > Backup.",
  },
  {
    id: "workspace-web-viewer",
    category: "workspace",
    th: "เปิดพรีวิวไฟล์ HTML หรือแท็บเว็บเบราว์เซอร์ภายใน Luno พร้อมจัดการบุ๊กมาร์ก ซูมหน้าเว็บ และแทรกลิงก์เข้าโน้ตได้ทันที",
    en: "Preview HTML files or browse web tabs inside Luno with bookmarks, zoom controls, and 1-click note link insertion.",
  },
  {
    id: "workspace-trash-recovery",
    category: "workspace",
    th: "ไฟล์ที่ถูกลบจะถูกย้ายไปยังถังขยะชั่วคราว สามารถกู้คืนหรือตั้งระยะเวลาเก็บอัตโนมัติได้ใน การตั้งค่า > ไฟล์และถังขยะ",
    en: "Deleted files move safely to Trash for recovery. Configure retention rules in Settings > Files & Trash.",
  },
  {
    id: "workspace-switching",
    category: "workspace",
    th: "กด Ctrl + O หรือคลิก 'เปิดโฟลเดอร์' เพื่อเปิดโฟลเดอร์ใดก็ได้บนเครื่องมาใช้งานเป็น Workspace แยกอิสระ",
    en: "Press Ctrl + O or click Open Folder to open any local directory on your device as an independent workspace.",
  },

  // 4. Templates & Productivity
  {
    id: "template-starters",
    category: "templates",
    th: "เริ่มต้นงานไวขึ้นจากแท็บเทมเพลตพร้อมพรีวิวโครงร่างขนาดย่อตามธีมจริง กรองได้ 6 หมวดหมู่ ทั้งเอกสารมาร์กดาวน์ ข้อความ HTML และกระดาน Canvas",
    en: "Jumpstart work from the Templates tab with live theme-aware miniature previews across 6 categories for Markdown, Plain Text, HTML pages, and starter Canvas boards.",
  },
  {
    id: "template-defaults",
    category: "templates",
    th: "กำหนดเทมเพลตเริ่มต้นแยกตามนามสกุลไฟล์ (.md, .txt, .html, .canvas) และรูปแบบตั้งชื่อไฟล์อัตโนมัติได้ใน การตั้งค่า",
    en: "Set default starter templates per file type (.md, .txt, .html, .canvas) and automatic new-file naming patterns in Settings.",
  },
  {
    id: "productivity-reading-mode",
    category: "templates",
    th: "สลับไปที่โหมดอ่าน เพื่ออ่านและตรวจทานเนื้อหาอย่างมีสมาธิโดยไม่มีแถบเครื่องมือรบกวน",
    en: "Switch to Reading mode for a clean, distraction-free reading layout without editing toolbars.",
  },
  {
    id: "productivity-word-stats",
    category: "templates",
    th: "ดูจำนวนคำ ตัวอักษร และเวลาอ่านโดยประมาณแบบเรียลไทม์ได้ที่แถบสถานะด้านล่างหรือในแผง Inspector ด้านขวา",
    en: "Track real-time word count, character count, and estimated reading time on the status bar or right panel.",
  },
  {
    id: "productivity-auto-save",
    category: "templates",
    th: "Luno บันทึกการเปลี่ยนแปลงให้อัตโนมัติระหว่างพิมพ์ พร้อมระบบกู้คืนฉบับร่างเมื่อสลับแท็บหรือเปิดแอปใหม่",
    en: "Luno automatically saves changes in the background with safe draft recovery across tabs and sessions.",
  },
  {
    id: "productivity-export-docs",
    category: "templates",
    th: "ส่งออกโน้ตเป็นไฟล์ PDF, Word (.doc) หรือ HTML พร้อมคงรูปแบบฟอนต์ รูปภาพ ตาราง และการจัดหน้าให้ครบถ้วน",
    en: "Export notes to PDF, Word (.doc), or HTML while preserving typography, embedded images, and tables.",
  },
  {
    id: "productivity-print",
    category: "templates",
    th: "สั่งพิมพ์โน้ตออกเครื่องพิมพ์หรือส่งออก Flattened PDF พร้อมลายเส้นและไฮไลต์จากหน้าเอกสาร PDF ได้โดยตรง",
    en: "Print notes directly to printers or export Flattened PDFs with your ink annotations and highlights baked in.",
  },

  // 5. Luno AI & Smart Assistance
  {
    id: "ai-local-ollama",
    category: "ai",
    th: "ใช้งาน Luno AI แบบออฟไลน์ 100% บนเครื่องผ่าน Ollama พร้อมติดตั้งในคลิกเดียว สตรีมคำตอบสด และปุ่มหยุดสร้างข้อความ",
    en: "Run Luno AI 100% offline on your device with Ollama, featuring 1-click setup, live token streaming, and a Stop button.",
  },
  {
    id: "ai-auto-fallback",
    category: "ai",
    th: "เปิด 'สลับไปใช้ Ollama อัตโนมัติ' ใน การตั้งค่า > ผู้ช่วย AI เพื่อให้ระบบสลับมาใช้ AI บนเครื่องเมื่อโควตา Gemini เต็มหรือออฟไลน์",
    en: "Enable 'Auto-fallback to Ollama' in Settings > AI Assistant so Luno switches seamlessly to local AI if Gemini hits limits or goes offline.",
  },
  {
    id: "ai-agent-mode",
    category: "ai",
    th: "สลับโหมดใน Luno AI เป็นโหมด Agent เพื่อช่วยค้นหาโน้ต เปิดเว็บในเบราว์เซอร์ในตัว หรือจัดการงานหลายขั้นตอนใน Split View พร้อมปุ่มหยุดทันทีด้วย Esc",
    en: "Switch Luno AI to Agent Mode to run multi-step workspace workflows and safe built-in browser lookups in Split View, with Ghost Cursor feedback and instant Esc stop.",
  },
  {
    id: "ai-personal-memory",
    category: "ai",
    th: "บันทึกสไตล์คำตอบที่ชอบไว้ใน 'ความจำส่วนตัวของ Luno AI' ใน การตั้งค่า > ผู้ช่วย AI หรือกดจดจำจากการ์ดแนะนำ โดยเก็บไว้เฉพาะในเครื่องเท่านั้น",
    en: "Save recurring style preferences in Personal AI Memory under Settings > AI Assistant (or via 1-click Memory Suggestions), stored locally on your device only.",
  },
  {
    id: "ai-canvas-and-citations",
    category: "ai",
    th: "คลิกป้ายอ้างอิงท้ายคำตอบของ Luno AI เพื่อเปิดไปยังโน้ตต้นทางทันที หรือสั่งให้ AI ช่วยสร้างกระดาน Infinite Canvas จากสรุปเนื้อหาได้",
    en: "Click Citation Chips under Luno AI answers to jump straight to source notes, or ask AI to generate a structured Infinite Canvas board from any summary.",
  },
  {
    id: "ai-in-app-control",
    category: "ai",
    th: "เปิด 'การรับรู้บริบทและการควบคุมแอป' ใน การตั้งค่า > ผู้ช่วย AI เพื่อให้ Luno AI ช่วยปรับธีม เปิดแท็บ หรือสร้าง/ติดแท็กโน้ตพร้อมปุ่มย้อนกลับและกล่องยืนยันความปลอดภัย",
    en: "Enable App Awareness & In-App Control under Settings > AI Assistant so Luno AI can tune settings with 1-click Undo, open tabs, or propose note edits safely.",
  },
  {
    id: "ai-assistant-polish",
    category: "ai",
    th: "คลุมข้อความแล้วใช้เครื่องมือ Editor AI (หรือพิมพ์ /) เพื่อเกลา แก้ไวยากรณ์ ย่อ ขยาย หรือแปล พร้อมดู Diff ก่อนกดรับ",
    en: "Highlight text to run 10 inline Editor AI actions (improve, fix grammar, shorten, translate) with a visual Diff preview before applying.",
  },
  {
    id: "ai-video-pollinations",
    category: "ai",
    th: "สร้างรูปภาพและวิดีโอด้วย Luno AI ได้โดยตรง พร้อมระบบสลับไปใช้ Pollinations AI อัตโนมัติสำหรับสร้างภาพเมื่อใช้แผนฟรี และเลือกสัดส่วนหรือความยาววิดีโอได้",
    en: "Generate images (with automatic free Pollinations AI fallback) or AI videos directly in Luno AI chat, with customizable aspect ratio, duration, and 1-click insert into notes.",
  },
  {
    id: "ai-pinned-chats-notify",
    category: "ai",
    th: "ปักหมุดแชตสำคัญใน Luno AI ไว้ด้านบนประวัติแชตได้ และเมื่อสลับไปทำงานแท็บอื่น ระบบจะแจ้งเตือนพร้อมปุ่มเปิดแชตทันทีที่ AI ตอบหรือสร้างสื่อเสร็จ",
    en: "Pin key Luno AI chats to the top of Chat History, and get clickable 'Open chat' notifications whenever AI finishes replying or generating media in the background.",
  },
  {
    id: "ai-mascot-animations",
    category: "ai",
    th: "ลองคลิกที่ตัวมาสคอต Luno AI บนหน้าเริ่มแชตเพื่อเล่นอนิเมชันพิเศษ หรือปรับเปิด/ปิดอนิเมชันทั้งระบบได้ใน การตั้งค่า > ทั่วไป",
    en: "Click the Luno AI hero mascot on the welcome screen to play fun mini animations, or toggle UI animations across the app anytime in Settings > General.",
  },
  {
    id: "ai-vision-images",
    category: "ai",
    th: "วางภาพจากคลิปบอร์ดด้วย Ctrl + V ได้สูงสุด 4 ภาพ หรือแนบไฟล์เอกสาร Office, PDF และ EPUB ในแชต Luno AI แล้วคลิกป้ายไฟล์แนบเพื่อเปิดดูคู่กันใน Split View",
    en: "Paste images directly with Ctrl + V (up to 4 per message) or attach Office, PDF, and EPUB documents in Luno AI chat, then click any attachment chip to preview it side-by-side in Split View.",
  },
  {
    id: "ai-contextual-followups",
    category: "ai",
    th: "หลังจบคำตอบของ Luno AI สามารถคลิกปุ่มคำถามต่อยอดที่คัดสรรตามเนื้อหาและภาษาที่คุยอยู่ เพื่อเจาะลึก เปรียบเทียบ หรือสร้างคำถามทบทวนได้ทันที",
    en: "After Luno AI replies, click content-aligned contextual follow-up chips matched to your chat language to dive deeper, compare options, or quiz yourself.",
  },
  {
    id: "ai-attach-notes-voice",
    category: "ai",
    th: "แนบไฟล์โน้ตจาก Workspace เข้าไปถาม-ตอบใน Luno AI หรือกดปุ่มไมโครโฟนเพื่อพูดสั่งงานด้วยเสียง (Gemini)",
    en: "Attach workspace notes as context in Luno AI chat, or press the mic button to dictate voice prompts (Gemini).",
  },
  {
    id: "ai-assistant-summary",
    category: "ai",
    th: "ใช้ Luno AI (Ctrl + Shift + A) เพื่อสรุปโน้ตยาว ๆ ระดมไอเดีย หรือแปลงบันทึกการประชุมเป็นรายการสิ่งที่ต้องทำ",
    en: "Use Luno AI (Ctrl + Shift + A) to summarize long notes, brainstorm ideas, or turn meeting notes into action items.",
  },
  {
    id: "ai-assistant-formula",
    category: "ai",
    th: "ให้ Luno AI ช่วยเขียนและอธิบายโค้ดโปรแกรมในภาษาต่าง ๆ พร้อมกล่องโค้ดไฮไลต์สีและปุ่มคัดลอกในคลิกเดียว",
    en: "Ask Luno AI to generate and explain code snippets across languages with syntax-highlighted blocks and 1-click copy.",
  },

  // 6. Customization & Appearance
  {
    id: "customization-themes",
    category: "customization",
    th: "เลือกสไตล์ธีมได้ถึง 48 แบบ พร้อมปรับ 'โทนสีของธีม' แยกจากสีเน้นได้อย่างอิสระ และกำหนดสีตัวอักษรเมนูกับเอดิเตอร์แยกกันได้ใน การตั้งค่า",
    en: "Choose from 48 visual styles with an independent per-theme Color Tone picker, 19 preset accents or custom colors, plus separate Interface and Editor text color pickers.",
  },
  {
    id: "customization-wallpapers",
    category: "customization",
    th: "ตั้งภาพพื้นหลังเอดิเตอร์ใน การตั้งค่า > การแสดงผลและธีม พร้อมปรับความทึบ เบลอ และการจัดวางภาพหลัง Markdown, โค้ด, แคนวาส และ PDF",
    en: "Set a custom Editor Background wallpaper under Settings > Appearance with adjustable opacity, blur, and fit behind Markdown, Code, Canvas, and PDF views.",
  },
  {
    id: "customization-accents",
    category: "customization",
    th: "ปรับแต่งสีเน้น จากชุดสีแนะนำ หรือกำหนดรหัสสี HEX เองได้อิสระใน การตั้งค่า > การแสดงผลและธีม",
    en: "Pick a preset accent color or dial in any custom HEX accent palette under Settings > Appearance.",
  },
  {
    id: "customization-icons",
    category: "customization",
    th: "สลับชุดไอคอนได้ครบทุกหน้าต่างและปุ่มทั่วทั้งแอปถึง 6 สไตล์ (Lucide, Tabler, Phosphor, Phosphor Duotone, Remix, Iconoir) พร้อมตั้งไอคอนเฉพาะไฟล์และโฟลเดอร์ได้",
    en: "Switch across 6 system-wide icon packs (Lucide, Tabler, Phosphor, Phosphor Duotone, Remix, Iconoir) that update every view, menu, dialog, and toolbar, plus custom file/folder icons.",
  },
  {
    id: "customization-settings-search",
    category: "customization",
    th: "พิมพ์ในช่องค้นหาด้านบนของหน้า การตั้งค่า เพื่อกระโดดไปยังเมนู ตัวเลือกธีม ฟอนต์ หรือคีย์ลัดที่ต้องการได้ทันที",
    en: "Type in the top search bar inside Settings to jump straight to any preference, visual theme, font, or keyboard shortcut.",
  },
  {
    id: "customization-fonts",
    category: "customization",
    th: "อัปโหลดไฟล์ฟอนต์ของคุณเอง (.ttf, .otf, .woff, .woff2) ลงใน Workspace และแยกฟอนต์ระหว่างเมนู UI กับพื้นที่เขียนได้",
    en: "Upload custom workspace fonts (.ttf, .otf, .woff, .woff2) and configure separate UI and Editor fonts in Settings.",
  },
  {
    id: "customization-layout-activity-bar",
    category: "customization",
    th: "สลับเลย์เอาต์ระหว่างแถบด้านข้างมาตรฐานกับ Activity Bar ขนาดกะทัดรัด พร้อมปรับความกว้างกระดาษเขียนและขนาด UI ได้",
    en: "Switch between the Standard sidebar and compact Activity Bar layout, and tune editor width and UI scale in Settings.",
  },
  {
    id: "customization-toolbar-presets",
    category: "customization",
    th: "จัดเรียง ซ่อน/แสดงปุ่มบน Toolbar หรือเลือกพรีเซ็ตสำเร็จรูป (มินิมอล, งานและประชุม, วิชาการ, โปรแกรมเมอร์) ได้ใน การตั้งค่า > ตัวแก้ไขและการพิมพ์",
    en: "Reorder or hide toolbar buttons, or apply 1-click Toolbar Presets (Minimal, Tasks, Academic, Code) in Settings > Editor.",
  },
  {
    id: "customization-motion-safety",
    category: "customization",
    th: "เปิด/ปิดเอฟเฟกต์แอนิเมชัน หรือตั้งค่า 'ยืนยันก่อนปิดแอป' เพื่อป้องกันการเผลอกดปิดหน้าต่างได้ใน การตั้งค่า > ทั่วไป",
    en: "Toggle UI animations off for reduced motion or enable 'Confirm before exit' under Settings > General to avoid accidental exits.",
  },
];

/** Get a random index from the tips array */
export function getRandomTipIndex(): number {
  if (TIPS.length === 0) return 0;
  return Math.floor(Math.random() * TIPS.length);
}

/** Get the next tip index in the sequence (with wrap-around) */
export function getNextTipIndex(currentIndex: number): number {
  if (TIPS.length === 0) return 0;
  const normalized = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : 0;
  return (((normalized + 1) % TIPS.length) + TIPS.length) % TIPS.length;
}
