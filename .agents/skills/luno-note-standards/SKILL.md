---
name: luno-note-standards
description: >-
  Enforces Luno Note's system-wide engineering, UI/UX, architecture, localization,
  security, and component reuse standards. Activate whenever designing, creating,
  modifying, refactoring, or reviewing any feature, UI component, modal, hook,
  Electron IPC handler, translation key, or test in the Luno Note repository.
---

# Luno Note — Engineering & Design Standards Skill

Use this skill as the mandatory operating guide for all work in **Luno Note** (`e:\luno-note`).
For full rule details and examples, read the authoritative documents in `docs/standards/`:
- [Engineering Standards (`LN-UI-01`..`LN-ICON-01`)](../../../docs/standards/engineering-standards.md)
- [UI/UX Design Standards](../../../docs/standards/ui-ux-standards.md)
- [Coding Convention](../../../docs/standards/coding-convention.md)
- [Architecture Guidelines](../../../docs/standards/architecture-guidelines.md)

---

## 0. Strict Scope Discipline — Zero Unrequested Changes (MANDATORY)

**NEVER change anything arbitrarily or outside the direct impact of the user's request.** Every edit must be surgical and strictly justified by the task at hand.

1. **Do NOT alter unmentioned aspects**:
   - **Visual / Design / Canvas / Layout**: When asked to fix logic, bugs, performance, accessibility, or wiring, do NOT change existing colors, borders, strokes, hover/focus visuals, icon/button sizes, bar heights, typography, spacing, opacity, or layout unless explicitly requested or directly broken by the bug.
   - **Behavior / Logic / Defaults**: When asked to adjust styling, UI, or copy, do NOT alter existing interaction flows, state defaults, physics/algorithms, keyboard shortcuts, settings, or persistence behavior.
   - **Copy / Translations / Structure**: Do NOT rewrite existing user-facing labels, rename symbols/files, reorganize imports/sections, or perform opportunistic refactors in untouched areas of a file or across unrelated files.
2. **Respect Existing Working Implementation**:
   - Treat existing visuals, interactions, and behavior as intentional until the user asks to change them.
   - If you spot an unrelated bug, visual polish idea, or refactoring opportunity outside the current request, **leave it untouched** and briefly mention it to the user so they can decide.
3. **Self-Audit Diff Before Delivery**:
   - Review your `git diff` line by line before finishing. Revert any accidental or "nice-to-have" change that does not directly serve the user's prompt.
4. **Execution Efficiency (Fast & Economical Agent Workflow)**:
   - **Locate Before Reading**: Search for symbols, keys, or call sites first (`Select-String` / `rg`) and read only the relevant line ranges instead of whole large files.
   - **Batch Independent Calls**: Run independent read-only lookups or edits to separate files in parallel rather than sequential round-trips.
   - **Scoped Iteration, Single Final Gate**: Run targeted tests (e.g., `npx vitest run <file>`) while iterating, then run the full mandatory verification suite (`npx tsc --noEmit`, `npm test`, `npm run build`, `node --check`) once after your final edit.

---

## A. UI/UX Preservation Rules (`LN-UI-01`, `LN-TW-01`, `LN-MDL-01`, `LN-ZIDX-01`)

1. **Inspect Reference UI First**: Before building or editing any view, inspect existing Luno Note reference screens (`HomeView`, `SettingsTabView`, `FavoritesTabView`, `TrashView`, `WorkspaceMediaPickerShell`). Preserve Luno Note's visual identity rather than inventing a different style.
2. **Design Tokens & Visual Signatures**:
   - Use semantic CSS variables (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `bg-destructive`) — never hardcoded light/dark palette colors for surfaces or text.
   - Keep `rounded-2xl` on dialogs, floating windows, and settings cards; `rounded-xl` on buttons, inputs, menus, and toasts; `rounded-full` on pills.
   - **Bare Icons Only (No Background Fills or Icon Tiles)**: Render UI, card header, list, notice, and empty-state icons bare (`<Icon className="h-4 w-4 text-primary shrink-0" />`) — **NEVER** wrap icons in tinted background boxes, square/rounded badge tiles (`bg-primary/[0.09]`, `bg-muted/60`, `bg-destructive/[0.10]`), or circular container fills (unless the element itself is an interactive button/chip with its own hover state).
   - **System-Wide Icon Pack Enforcement (`LN-ICON-01`)**: Every standard UI icon across ALL components, views, modals, toolbars, menus, floating widgets, and Radix `src/components/ui/` primitives **MUST** follow the user's active Icon Pack setting (`settings.iconPack`: `lucide`, `tabler`, `phosphor`, `phosphor-duotone`, `remix`, `iconoir`) via `@/components/shared/AppIcon` (`<AppIcon name="..." />` or pack-aware named exports like `import { Search, Plus, X } from "@/components/shared/AppIcon"`), `<NoteIcon />`, or `getToolbarIcon(key, pack)` (for explicit pack previews). **NEVER** import directly from `lucide-react`, `@tabler/icons-react`, `@phosphor-icons/react`, `@remixicon/react`, or `iconoir-react` outside `src/lib/iconRegistries.ts` (enforced automatically by `LN-ICON-01` in `src/lib/securityAndIntegrity.test.ts`). **Custom / Brand Icons Exempt**: Do NOT force bespoke brand or domain icons through icon-pack switching — keep `LunoAIIcon`, `LunoAiLogoIcon`, `LunoLogoIcon`, `GoogleDriveIcon`, AI provider brand logos inside `AiModelIcon` (generic `Sparkles`/`Cpu` fallbacks still follow the active pack), `FootnoteIcon`, `TextColorIcon`, `DeleteRowIcon` / `DeleteColumnIcon` / `DeleteTableIcon`, `Grid3x3OffIcon` / `LayoutGridCirclesIcon`, and geometric UI/canvas glyphs (`CanvasShapeGlyph`, edge-curve previews, `EditorCheckbox`, resize handles, fold carets) intact.
   - Keep crisp input borders (`focus:border-primary`, no fuzzy ring glow).
   - **Standard Tooltips Only (No Native `title` Attributes)**: Whenever an interactive element (button, icon button, input, pill, control) needs a hover label or hint, **ALWAYS** use Luno Note's standard Radix `<Tooltip><TooltipTrigger asChild>...</TooltipTrigger><TooltipContent>...</TooltipContent></Tooltip>` from `src/components/ui/tooltip.tsx` (matching the system-wide tooltip style at `z-[70]`) — **NEVER** use raw HTML `title="..."` attributes on interactive UI controls.
   - Keep toasts neutral (`bg-card` + `text-foreground` title) with semantic status color on the **icon** only. Every toast (`toast({ title, description })` and custom `<Toast>` items) **MUST** include a clear, localized `description` (`<ToastDescription>`) — never title-only (enforced by required `description` in `src/hooks/use-toast.ts`).
   - Use `bg-destructive text-destructive-foreground hover:bg-destructive/90` for destructive actions (never hardcoded `bg-red-600`).
3. **Tailwind CSS v3.4 Validity Only**:
   - NEVER use Tailwind v4 classes (`shadow-2xs`, `shadow-xs`, `rounded-xs`) or unbracketed custom opacity steps (`/8`, `/12`, `/18`). Use `shadow-sm`, `rounded-sm`, `bg-primary/[0.08]`, `bg-primary/[0.12]`, `bg-primary/[0.18]`, `z-20`, `py-0.5`.
   - In `src/index.css`, scope dark overrides for `midnight` / `cyberpunk` strictly under `.dark:root[data-app-style="..."]`, and never clobber `.rounded-full` or `[role="switch"]` border-radius.
4. **Overlay Tiers & Strict 7-Tier Z-Index Scale**:
   - Confirmation / destructive prompts → `<AlertDialog>` (`sm:max-w-md`, safe Enter behavior).
   - Forms / pickers / info modals → `<Dialog>` (`w-[calc(100vw-2rem)] sm:w-full`, `rounded-2xl`, scrollable on small viewports — never blocking `overflow-hidden`).
   - Full-screen image/video previews → `<MediaLightbox>`.
   - Draggable tool windows → `<FloatingWindow>` (header-scoped `dragControls`, `z-index` clamped `40..49`, hosted globally in `FloatingWidgetsHost`).
   - Strictly follow the Z-index scale: Sticky `z-10..20` < Chrome `z-30` < Floating `z-40..49` < Modal/Lightbox `z-50` < Popover/Select/Dropdown/ContextMenu `z-[60]` < Tooltip `z-[70]` < Toast `z-[80]` < Fullscreen Video `z-[90]`. NEVER use `z-[9999]`.
5. **Responsive & Accessible**:
   - Two-column views (`SettingsTabView`, `HelpTabView`) collapse to `flex-col md:flex-row` with semantic `<nav>` / `<main>`.
   - Never suppress `:focus-visible` globally; suppress focus outline only on `:focus:not(:focus-visible)`.
   - Every icon-only button needs a localized `aria-label` or `sr-only` text.

---

## B. Coding Standards (`LN-TS-01`, `LN-PERF-01`, `LN-PERF-02`, `LN-PERF-03`, `LN-SEC-01`, `LN-SEC-02`, `LN-LOCK-01`, `LN-AI-01`, `LN-ICON-01`)

1. **Strict Electron IPC Contract & Symlink-Aware Confinement**:
   - Every IPC handler in `electron/main.js` touching the filesystem MUST check `isPathAllowedForIpc()`, which validates both lexical and real filesystem paths (`resolveExistingRealPath` via `fs.realpathSync.native`) to block `../` traversal and symlink/Windows junction escapes, and blocks sensitive system/credential paths (`isCriticalSystemPath`: `.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `AppData`, `/etc`, `/var`, `/usr`, etc.).
   - Workspace root promotion handlers (`set-saved-workspace`, `read-workspace-tree`, `open-workspace-in-new-window`, `create-new-workspace`) MUST verify `isAllowedWorkspaceRoot()`, and `scanWorkspaceTree` / `read-directory-files` MUST skip symbolic links (`isSymbolicLink()`).
   - Every `ipcMain.handle` file I/O handler MUST use non-blocking `fs.promises.*` so main-process event loops never freeze during auto-save or media loads.
   - Every method exposed in `electron/preload.js` MUST be declared in `src/vite-env.d.ts` (`interface ElectronAPI`) — NEVER add `[key: string]: any` or `(window as any).electronAPI` / `Record<string, Function>`.
2. **Zero Direct or Wildcard Icon Imports & On-Demand Heavy Asset Loading (`LN-PERF-01`, `LN-ICON-01`)**:
   - NEVER use wildcard imports (`import * as ...`) on `lucide-react`, `@tabler/icons-react`, `@phosphor-icons/react`, `@remixicon/react`, or `iconoir-react`.
   - NEVER import directly from any of those 5 icon-pack libraries in UI components/primitives/hooks outside `src/lib/iconRegistries.ts`. Always import standard UI icons from `@/components/shared/AppIcon` (backed by isolated `useIconPack()` context so icons only re-render when `settings.iconPack` changes). When a brand-new standard icon is needed: add explicit named imports for all 5 libraries in `src/lib/iconRegistries.ts`, map all 6 packs in `TOOLBAR_ICON_MAP` (`src/lib/iconPacks.ts`), and export its pack-aware component in `src/components/shared/AppIcon.tsx`. Only genuine Custom / Brand icons (such as `LunoAIIcon`, `LunoAiLogoIcon`, `LunoLogoIcon`, `GoogleDriveIcon`, `FootnoteIcon`, `TextColorIcon`, and `AiModelIcon` provider logos) are exempt from icon-pack switching.
   - NEVER eagerly inject large UMD/browser scripts (such as `mammoth.browser.min.js`) at application startup in `src/main.tsx` or `index.html`; lazy-load them on demand when the feature is invoked (`ensureMammothLoaded()` in `src/lib/docxUtils.ts`).
3. **React, Canvas & Large-Vault Performance Hygiene (`LN-PERF-02`, `LN-PERF-03`)**:
   - Wrap expensive initializers in lazy `useState(() => ...)` / `useRef`.
   - Keep `keyboardLanguage` isolated in `KeyboardLanguageContext` (`useKeyboardLanguage()`); never put high-frequency typing state into `AppSettingsContext`.
   - Continuous `requestAnimationFrame` canvas loops (such as `RelationsView.tsx`) MUST be demand-driven: pause when hidden in background tabs (`width <= 0 || height <= 0 || document.hidden`) or when physics/camera/hover animations converge, cache `getComputedStyle(document.documentElement)` lookups via `MutationObserver`, and reuse module-scoped `Intl.Segmenter` singletons (`src/lib/graphUtils.ts`).
   - Do not mount nested `<TooltipProvider>` wrappers (root `src/App.tsx` owns the single `<TooltipProvider>`).
   - **Large-Vault & High-Frequency Hygiene (`LN-PERF-03`)**: Debounce/throttle high-frequency operations (search filtering, auto-save, index/graph rebuilds, persistence writes); bound, paginate, or virtualize large lists/trees (large vaults, search results, trash) and avoid O(N²) full-vault scans, repeated regex/parser instantiation inside loops, or deep-cloning entire note trees on every edit.
4. **Security & Data Integrity (International Standard)**:
   - `sanitizeHtml` fails closed (`return ""`). Always sanitize HTML from external document imports (`docxToHtml`), PDF/Print/DOC export generators (`generatePdfHtml`, `generateDocHtml`), and dynamic SVG/HTML strings (`dangerouslySetInnerHTML`). Validate dynamic SVG colors (`SAFE_CSS_COLOR_RE`), clamp numeric SVG dimensions (`clampNumericOption`), and sanitize custom `@font-face` rules.
   - OAuth 2.0 loopback flows (`google-oauth-login`) MUST enforce both PKCE (`code_challenge`) and cryptographic `state` CSRF verification (`queryState === oauthState`), sanitize loopback HTML parameters, and emit `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.
   - Hidden `BrowserWindow`s (`print-content`, `export-pdf`) MUST enable `sandbox: true`, deny `setWindowOpenHandler`, and block `will-navigate`. `<webview>` and fallback `<iframe>`s must block `javascript:`/`vbscript:`, verify `file://` targets with `isPathAllowedForIpc`, and omit `allow-same-origin` on `data:`/`blob:`/`file:` iframe sandboxes.
   - Validate clipboard image payloads (`^data:image\/[a-z0-9.+-]+;base64,...`) in `write-clipboard-image` before constructing HTML clipboard markup.
   - Never store locked note plaintext in `localStorage` recovery backups (`if (!note.isLocked)`).
   - **Creatable File PIN Locking Parity (`LN-LOCK-01`)**: Every file type that can be created inside Luno Note (`.md`, `.markdown`, `.txt`, `.html`, `.htm`, `.css`, `.js`, `.mjs`, `.cjs`, `.canvas`, and any future creatable format) MUST be lockable with 6-digit PIN encryption (`CREATABLE_LOCKABLE_EXTENSIONS` / `CREATABLE_LOCKABLE_CONTENT_FORMATS` in `src/lib/noteCrypto.ts`). Non-creatable binary/media/system files remain non-lockable.
   - Never persist `userName`, `geminiApiKey`, `googleDriveClientId`, `ollamaBaseUrl`, or `aiMemoryNotes` in `.luno/settings.json` or Drive sync.
   - **Continuous Luno AI Feature & Setting Parity (`LN-AI-01`)**: Whenever ANY new user-facing setting, visual theme/tone/font/icon pack, template, system tab, floating utility, shortcut, or major app capability is added or changed in Luno Note, you MUST update Luno AI in the SAME change so Luno AI stays continuously aware and able to manage it safely:
     1. Classify every new `AppSettings` key into EXACTLY ONE security bucket in `src/lib/lunoAiActions.ts` (`SAFE_TIER0_SETTING_KEYS`, `SENSITIVE_TIER1_SETTING_KEYS`, or `FORBIDDEN_SETTING_KEYS`) and add its strict value validator (never allow secrets or security-override flags into Tier 0/1).
     2. Expose non-secret settings/states inside `src/lib/lunoAiContext.ts` (`buildLunoAiLiveContext` + `formatLunoAiLiveContextForPrompt` for both `"full"` Gemini and `"compact"` Ollama modes, and dynamic `getAvailableAppOptionsCatalog()`).
     3. Update user-facing product reference in `src/lib/lunoKnowledge.ts` (`LUNO_COMPACT_PRODUCT_IDENTITY` and matching topic entries/keywords — zero internal implementation details) and, when adding a new controllable workflow, wire it cleanly through `src/lib/lunoAiActions.ts` + `src/hooks/useLunoAiBridge.tsx`.
     4. Verify the automated `LN-AI-01` parity guard in `src/lib/securityAndIntegrity.test.ts` passes.
   - Send Gemini API keys via `x-goog-api-key` header (never URL `?key=`). Restrict `ollama-request` IPC strictly to allowlisted endpoints (`/api/tags`, `/api/chat`, `/api/generate`, `/api/version`) with SSRF host validation and no redirect following.
   - Never auto-share uploaded Google Drive attachments (`anyone: reader`).
   - Keep PDF annotation keys (`luno-pdf-annotations:*`) and bookmark keys (`luno-pdf-bookmarks:*`) strictly disjoint.
5. **Keyboard Shortcuts (`LN-KBD-01`)**:
   - Every global shortcut has a single owner (`Index.tsx`); gate editor shortcuts on `editor.isFocused` and `Ctrl+S` on active pane; ignore floating tool keydown events when focus is inside editable inputs.

---

## C. Localization Standards (`LN-I18N-01`)

1. **100% Dictionary-Driven UI**:
   - React components use `const { t } = useTranslation();`.
   - Non-React helpers/services use `translate(lang, key, vars)` + `getActiveAppLanguage()` from `src/translation/translate.ts`.
   - Add every new key to BOTH `src/translation/en.ts` and `src/translation/th.ts` (`th: TranslationSchema`) with identical `{placeholder}` tokens.
2. **Concise Thai Copy — No Unnecessary Parenthetical English**:
   - In `src/translation/th.ts` and all Thai user-facing data modules (`templateDefinitions.ts`, `templates.ts`, `canvasTemplates.ts`, `tips.ts`, `welcomeNote.ts`, `WhatsNewView.tsx`, `inkoPdfBridge.ts`), **NEVER append redundant English translations/glosses in parentheses** when the Thai phrase is already clear (e.g., use `"ทำซ้ำ"`, `"เขียวมรกต"`, `"สีเน้น"`, `"เต็มพื้นที่"`, `"แผนผังความคิด"`, `"ถังขยะ"` — NOT `"ทำซ้ำ (Duplicate)"`, `"เขียวมรกต (Emerald)"`, `"สีเน้น (Accent Color)"`, `"เต็มพื้นที่ (Cover)"`, `"แผนผังความคิด (Mind Map)"`, `"ถังขยะ (Trash)"`). Also avoid reversed `English (คำแปลไทย)` labels when a clean Thai label works (e.g., `"แบ่งหน้าต่างทำงาน"`, not `"Split View (แบ่งหน้าต่างทำงาน)"`).
   - When an industry acronym adds distinct meaning, integrate it inline without parentheses (`"วิเคราะห์ SWOT"`, `"แผนภาพฐานข้อมูล ER"`, `"เอกสารสเปก API"`). Bilingual search does NOT need parenthetical English (`settingsSearch.ts` and `TemplatesView.tsx` already index both `en` and `th`).
   - **Allowed parentheses only when genuinely functional/non-redundant**: keyboard shortcuts (`(Ctrl+F)`, `(V)`), file extensions/formats & exact filename patterns (`(.md)`, `(.canvas)`, `(ZIP)`, `(Welcome.md)`, `(Note_YYYY-MM-DD)`), protocols/heading tags/math symbols (`(HTTPS)`, `(H1–H6)`, `(x²)`), dimensions/units/counts (`(640px)`, `({count})`), concrete examples (`(เช่น https://example.com)`), and rare technical terms/proper identifiers where omitting English would cause genuine ambiguity.
3. **Uniform Settings-Grade Register, Tone & Terminology (System-Wide)**:
   - Every user-facing string across the entire app (settings, banners, notices, toasts, dialogs, empty states, errors, tooltips, browser UI, AI messages, help) MUST match the **calm, neutral-polite, clear product tone** of Luno Note's Settings pages (`settings.*` in `src/translation/th.ts` & `src/translation/en.ts`).
   - **Thai register**:
     - Use polished, consistent product terms: `"ลงชื่อเข้าใช้"` / `"เข้าสู่ระบบ"` (never casual `"ล็อกอิน"`), `"เบราว์เซอร์ในตัว"` & `"เบราว์เซอร์ภายนอก"` / `"เบราว์เซอร์หลักของเครื่อง"` (never `"เบราว์เซอร์ฝังตัว"` / `"เว็บวิว"`), `"ไม่สามารถ...ได้"` / `"จำกัดการ..."` (avoid harsh/blunt `"บล็อก..."`).
     - Phrase guidance politely and clearly (`"สามารถ...เพื่อดำเนินการต่อ"`, `"กรุณาลองใหม่อีกครั้ง"`, calm parenthetical notes like `"(บัญชีองค์กรหรือสถานศึกษายังใช้งานได้ตามปกติ)"` matching `globalFixLanguageConflict` / `cloudSyncActiveDesc`).
     - Avoid leaking developer jargon (`SSO`, `WebView`, `OAuth`, `IPC`, raw domains like `@gmail.com`) into everyday UI messages unless the feature/setting explicitly configures that technical parameter.
   - **English register**:
     - Match the same calm, concise desktop-app voice: `"built-in browser"` / `"external browser"` (not `"embedded browser"` / `"webview"`), `"Sign-in unavailable..."` / `"Could not..."` / `"restricts..."` (not harsh `"blocked"` or internal jargon).
   - Always inspect existing `settings.*` and `webViewer.*` entries in `th.ts`/`en.ts` before authoring new copy so vocabulary and register stay unified.
4. **Formal Punctuation & Navigation Separators (No Arrow Glyphs or Em-Dashes in UI Copy)**:
   - **No Directional Arrows in UI Text**: Never use Unicode arrow glyphs (`→`, `←`, `↑`, `↓`, `↔`, or extended arrows) in UI copy, navigation paths, breadcrumbs, What's New, tips, or error guidance. Use `>` for menu/setting paths (e.g., `Settings > Shortcuts`, `การตั้งค่า > ทางลัด`) and `/` for language or bidirectional pairs (e.g., `Thai / English`, `ไทย / อังกฤษ`). Exceptions: literal symbol badges/previews such as `M↓` (`NoteFormatIndicator`), Smart Typography rules/examples `(© / → / …)`, and emoji picker items.
   - **No Em-Dashes (`—`) in UI Copy**: Never use the long em-dash (`—`) in user-facing text, release notes, tips, templates, or messages, as it reads like unpolished AI-generated prose. Use standard punctuation instead (commas `,`, colons `:`, periods `.`, semicolons `;`, or standard hyphens `-` where appropriate). Exceptions: literal Smart Typography rules/examples and empty-value placeholders (`—`).
5. **Forbidden Patterns** (enforced automatically by `src/translation/translations.test.ts`):
   - NO inline `isTh ? "ไทย" : "EN"` or `language === "th" ? ... : ...` ternaries in UI components.
   - NO dead `t("existing.key") || "Fallback"` fallbacks.
   - NO hardcoded Thai or English user-facing strings in toasts, aria-labels, tooltips, or modals.
   - NO ad-hoc `toLocaleDateString` / `toLocaleTimeString` — use `src/lib/dateTimeFormatter.ts`.

---

## D. Component Reusability Rules (`LN-REUSE-01`)

Follow this mandatory decision workflow before creating any file or helper:
**`Inspect → Compare → Reuse → Adapt → Extend → Create`**

Always check and reuse these canonical shared modules first:
- **UI Primitives** (`src/components/ui/`): 15 pure Radix primitives (`alert-dialog`, `button`, `context-menu`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `select`, `slider`, `switch`, `textarea`, `toast`, `toaster`, `tooltip`).
- **Shared Domain Components** (`src/components/shared/`):
  - `AppIcon` — canonical pack-aware icon primitive (`<AppIcon name="..." />`) & named pack-aware UI icon exports (`Search`, `Plus`, `X`, etc.) backed by isolated `useIconPack()` context (`LN-ICON-01`)
  - `NoteIcon` — file/system/custom/locked icons respecting `showFileIcons` & `iconPack`
  - `NoteFormatIndicator` — compact trailing format badge (`M↓` for Markdown, `canvas` for Canvas) in file trees, breadcrumb dropdowns, and pickers
  - `NoteSharedIndicator` — Google Drive-style shared people-group icon (`users`) with Radix `<Tooltip>` across Sidebar, Home, Favorites, Tags, Trash, and Breadcrumb
  - `EmptyState` — consistent empty views across tabs & panels
  - `PageLoader` — standardized startup-style page/view loading state across views, Suspense fallbacks, and media loaders
  - `MediaLightbox` — accessible full-screen media preview overlay
  - `FloatingWindow` & `FloatingWidgetsHost` — draggable floating tool shell & root singleton host
  - `useMarkdownCodeCopyTooltip` & `MarkdownFloatingTooltip` — AI markdown code copy & tooltips
  - `ShortcutsSection`, `ShortcutKeyRecorder`, & `AboutUpdateCard` — shared Settings/Help cards and customizable shortcut recorder
  - `NoteCollectionPrimitives` — shared sort/filter/badge/view-mode hooks & helpers
  - `EditorCheckbox` — accessible task-style checkbox
  - `EditorBackgroundLayer` — shared non-interactive background image layer rendered behind all editors (Markdown, Plain Text, CodeMirror, Canvas, PDF, Media)
  - `StatusZoomControl` — unified PDF/Canvas-style `ZoomOut | % Dropdown | ZoomIn` control across views
  - `ColorPickerPanel` — unified 60fps custom SV/Hue/HEX/EyeDropper/Presets color picker panel across Settings, Editor, PDF, Canvas, Code Editor, Icon Picker, and QR Code Dialog (never use native `<input type="color">`)
  - `AppTabs` — unified accessible tab bar primitive (`underline` for navigation/panel headers and any tablist with ≥ 4 tabs; `segmented` strictly for 2–3 mode/source options inside dialogs/cards)
  - `LunoAiActionCard` — standardized neutral-card action receipt / confirmation / security-restriction card inside Luno AI chat
  - `AiModelIcon` — shared brand icon & model-family resolver (`resolveAiModelFamily`) for AI providers and model families across Settings, Luno AI chat, and `AiAssistantPanel`
  - `DriveShareDialog` — unified Google Drive sync-confirmation `AlertDialog` + share-link management `Dialog` shared across Editor and Sidebar file/folder sharing
  - `WorkspaceFolderTree` & `WorkspacePickerSearchBox` — unified Luno AI-style workspace file/note folder tree, custom folder/file icons, and search box shared across Luno AI, Canvas file picker, Editor link picker, and Workspace media pickers
  - `GlobalTextContextMenu` — root singleton right-click context menu (`z-[60]`) for all `<input>`, `<textarea>`, generic `contentEditable`, and bridged same-origin iframe text boxes (with Cut, Copy, Paste, Select All, Translate Selection, and Fix Language)
  - `StickerPicker` & `StickerSidePanel` — unified offline-cached hybrid sticker picker and standard 268px right slide-in drawer (Microsoft Fluent Emoji 3D, Iconify SVG Sticker Packs, OpenMoji, and user-imported custom PNG/WebP/SVG/GIF stickers) shared across Markdown Editor and Infinite Canvas
  - `TemplateMiniPreview` — theme-aware miniature document, canvas, web, plain-text, and blank wireframe preview (`gallery` and `peek` variants) shared across `TemplatesView` and `HomeView`
- **Editor Shared Modules** (`src/components/editor/`): `WorkspaceMediaPickerShell`, `TableInteractiveOverlay`, `EditorStickerLayer`, `slashItems.tsx`, `turndownService.ts`, `extensions/editorExtensions.ts`.
- **Shared Utilities** (`src/lib/`): `shortcuts.ts` (`SHORTCUT_DEFINITIONS`, `matchesActionShortcut`, `getEffectiveShortcut`, `getShortcutDisplay`, `toElectronAccelerator`, `validateShortcutBinding`, `findShortcutConflict`, `setShortcutRecordingActive`, `isShortcutRecordingActive`), `annotationPresets.ts` (`ANNOTATION_STROKE_COLORS`, `ANNOTATION_HIGHLIGHT_COLORS`, `ANNOTATION_FONT_SIZES`, `ANNOTATION_TOOL_DEFAULTS`, `ANNOTATION_TOOL_RANGES`), `colorUtils.ts` (`hsvToHex`, `hexToHsv`, `parseColorToHex`, `normalizeHexColor`), `storageUtils.ts` (`safeSetLocalStorageItem`, `pruneEvictableLocalStorage`, `saveNoteRecoveryBackup`, `clearNoteRecoveryBackup`, `trimSnapshotListForLocalStorage`), `motion.ts` (`LUNO_EASE`, `LUNO_SPRING_SNAPPY`, `LUNO_SPRING_SOFT`, `areAnimationsEnabled`, `useAnimationsEnabled`, `getScrollBehavior`, `resolveTransition`), `htmlUtils.ts` (`escapeHtml`), `systemTabs.ts` (`isSystemTab`, `isWebViewerTab`, `isVirtualTab`), `fileIconUtils.ts` (`formatFileSize`), `dateTimeFormatter.ts`, `fixLanguageSystem.ts` (`triggerInAppFixLanguage`, `FIX_LANGUAGE_EVENT`), `textContextMenuUtils.ts` (`resolveTextContextMenuTarget`, `attachTextContextMenuToIframe`), `aiProvider.ts` (`executeAiAction`, `executeAiChatHistory`, `isAiProviderConfigured`), `ollamaApi.ts` (`fetchOllamaModels`, `normalizeOllamaBaseUrl`, `warmUpOllamaModel`), `lunoKnowledge.ts` (`LUNO_COMPACT_PRODUCT_IDENTITY`, `LUNO_SECURITY_AND_IP_GUARDRAIL`, `getRelevantLunoKnowledge`), `lunoAiContext.ts` (`buildLunoAiLiveContext`, `formatLunoAiLiveContextForPrompt`, `getAvailableAppOptionsCatalog`, `isNoteStrictlyLockedForAi`), `lunoAiActions.ts` (`validateAndClassifyAiActions`, `SAFE_TIER0_SETTING_KEYS`, `SENSITIVE_TIER1_SETTING_KEYS`, `FORBIDDEN_SETTING_KEYS`), `lunoAiCanvasGenerator.ts` (`generateAiCanvasBoard`), `lunoAiWorkspaceIntel.ts` (`readUnlockedNotesExcerpts`, `extractPendingTasksAcrossWorkspace`, `suggestWikilinksAndTagsForNote`, `summarizeNoteVersionDiff`), `workspaceSharedItems.ts` (`loadWorkspaceSharedState`, `saveWorkspaceSharedState`, `getNoteShareStatus`, `getFolderShareStatus`, `setSharedFileEntry`, `setSharedFolderEntry`, `renameSharedFilePath`, `renameSharedFolderPath`, `removeSharedFilePath`, `removeSharedFolderPath`), `workspaceVisibility.ts` (`WORKSPACE_HIDDEN_FOLDERS`, `WORKSPACE_CACHE_AND_GENERATED_FOLDERS`, `normalizeWorkspaceRelativePath`, `isHiddenWorkspaceFolderPath`, `isHiddenWorkspaceFileName`, `isHiddenWorkspaceRelativePath`, `getNoteWorkspaceRelativePath`, `isWorkspaceVisibleNote`, `isCacheOrGeneratedWorkspaceFolderPath`, `isCacheOrGeneratedWorkspaceFileName`, `isAiEligibleWorkspaceNote`), `workspaceRecentFiles.ts` (`loadWorkspaceRecentFiles`, `saveWorkspaceRecentFiles`, `recordRecentFileOpen`, `renameRecentFilePath`, `renameRecentFolderPath`, `removeRecentFilePath`, `removeRecentFolderPath`, `resolveVisibleRecentNotes`), `stickerCatalog.ts` (`CURATED_STICKERS_BY_PACK`, `isKnownStickerCdnUrl`, `sanitizeSvgMarkup`, `getRecentStickers`, `recordRecentSticker`), `stickerStore.ts` (`resolveCachedStickerUrl`, `resolveCachedStickerDataUrl`, `loadIconifyPackStickers`, `importCustomStickerFile`, `listCustomStickers`, `deleteCustomSticker`, `persistCustomStickerToWorkspace`), `selectionCursor.ts` (`getFigmaRotateCursor`, `getRotateCursorForPoint`, `getRotatedResizeCursor`), and `useLunoAiBridge.tsx` (`LunoAiBridgeProvider`, `useLunoAiBridge`).

---

## E. Feature Development Workflow

1. **Audit & Reuse**: Search `src/components/shared/`, `src/components/ui/`, `src/components/editor/`, and `src/lib/` before writing new code.
2. **Integrate Properly**:
   - New system tab → register in `src/lib/systemTabs.ts`, `src/components/shared/NoteIcon.tsx`, and `renderPaneViews()` in `src/pages/Index.tsx` (never duplicate across split/single panes).
   - New creatable file format (`LN-LOCK-01`) → register its extension(s) and `contentFormat` in `CREATABLE_LOCKABLE_EXTENSIONS` / `CREATABLE_LOCKABLE_CONTENT_FORMATS` (`src/lib/noteCrypto.ts`), gate rendering behind `<LockedNoteViewer />` when locked, expose `onRelockNote` when decrypted, flush/encrypt cleanly on save & lock without plaintext recovery/version/history leaks (`clearNoteEditorHistory`), mask locked previews/snippets/search/graph, and verify the automated `LN-LOCK-01` guard in `src/lib/securityAndIntegrity.test.ts`.
   - New setting / feature / option (`LN-AI-01`) → classify any new `AppSettings` key in `src/lib/lunoAiActions.ts`, expose safe live state in `src/lib/lunoAiContext.ts`, update user-facing docs/keywords in `src/lib/lunoKnowledge.ts`, wire any new safe action in `src/hooks/useLunoAiBridge.tsx`, and verify the automated `LN-AI-01` guard in `src/lib/securityAndIntegrity.test.ts`.
   - New UI icon (`LN-ICON-01`) → import from `@/components/shared/AppIcon`; if not yet mapped, register explicit named imports across all 5 icon packages in `src/lib/iconRegistries.ts`, map all 6 packs in `TOOLBAR_ICON_MAP` (`src/lib/iconPacks.ts`), and export the pack-aware component in `src/components/shared/AppIcon.tsx` (exempt only genuine Custom / Brand icons such as `LunoAIIcon`, `LunoLogoIcon`, `GoogleDriveIcon`, `FootnoteIcon`, and `AiModelIcon` provider logos).
   - New floating utility → wrap with `<FloatingWindow>` and register inside `FloatingWidgetsHost.tsx`.
   - New Electron IPC → add path confinement in `electron/main.js`, expose in `electron/preload.js`, type in `src/vite-env.d.ts`.
   - Preserve Breadcrumb portal IDs (`#breadcrumb-save-status-${paneId}`, `#breadcrumb-editor-actions-${paneId}`) and `luno:breadcrumb-mounted` events.
3. **Preserve Backward Compatibility (`LN-BC-01`)**: Never break `.md` format, `.luno/*`, PIN v1/v2 envelopes, or existing `localStorage` keys.
4. **Write Focused Tests**: Never hardcode `APP_VERSION` in update tests; add regression tests for bug/security fixes.

---

## F. Mandatory Pre-Delivery Enforcement Checklist

Before finishing ANY code task in Luno Note, verify every item:
- [ ] **Strict Scope Audit**: Reviewed `git diff` — zero unrequested changes to visual design, styling, layout, canvas rendering, behavior, defaults, copy, or unrelated files outside the direct impact of the user's request.
- [ ] Reused existing `shared/` / `ui/` / `lib/` primitives where applicable (no copy-paste duplication).
- [ ] All Tailwind classes are valid v3.4 utilities; Z-index strictly follows the 7-tier scale; overlays match their intent tier (`AlertDialog` vs `Dialog` vs `MediaLightbox` vs `FloatingWindow`); icons are rendered bare without background fills or tinted tile boxes; every hover label/hint uses Radix `<Tooltip>` (`src/components/ui/tooltip.tsx`) rather than native HTML `title`; every toast includes a localized `description`.
- [ ] All UI text exists in BOTH `src/translation/en.ts` and `src/translation/th.ts` with matching `{placeholders}`, zero inline `isTh?` ternaries, zero dead `t() || ...` fallbacks, **zero unnecessary parenthetical English** in Thai copy, and **consistent Settings-grade register, tone, and terminology** across the entire app.
- [ ] No wildcard or direct icon-pack imports outside `src/lib/iconRegistries.ts` (`LN-ICON-01` / `LN-PERF-01`: all standard UI icons come from `@/components/shared/AppIcon`, `<NoteIcon />`, or `getToolbarIcon()`, with only genuine Custom / Brand icons like `LunoAIIcon` exempt), no new `ElectronAPI` `any`/`Function` casts, no leaked secrets/locked-note backups, every creatable file type supports PIN locking (`LN-LOCK-01`), and any new user-facing setting/feature is synced with Luno AI (`LN-AI-01`: `lunoAiActions.ts`, `lunoAiContext.ts`, `lunoKnowledge.ts`).
- [ ] All verification gates executed and passing:
  - `npx tsc --noEmit` (Exit 0)
  - `npm test` (100% passing, including `translations.test.ts` & `securityAndIntegrity.test.ts`)
  - `npm run build` (Exit 0)
  - `node --check electron/main.js` & `node --check electron/preload.js` (when Electron files changed)

---

## G. Skill Maintenance & Evolution Rules

Update this skill and `docs/standards/*` in the same PR/commit whenever:
- A new shared primitive is added to `src/components/shared/` or `src/lib/`.
- A new system tab, CustomEvent, Z-index tier, or Electron IPC security boundary is introduced.
- A new user-facing feature, `AppSettings` key, system tab, or safe AI capability is added (`LN-AI-01` — keep `lunoAiContext.ts`, `lunoAiActions.ts`, `lunoKnowledge.ts`, and `securityAndIntegrity.test.ts` in sync).
- A recurring bug pattern is discovered that warrants a new rule ID (`LN-*`) or automated test guard.
Keep `SKILL.md` concise and actionable; place deep rationale and extended tables in `docs/standards/*`.
