# Luno Note — Repository Agent Instructions

All contributors and AI agents working in this repository **MUST** follow the Luno Note Engineering, UI/UX, Coding, and Architecture Standards:

1. **Activate & Follow the Repository Skill**: Read and strictly enforce [`.agents/skills/luno-note-standards/SKILL.md`](.agents/skills/luno-note-standards/SKILL.md) before designing, implementing, refactoring, or reviewing any change.
2. **Consult Authoritative Standards Docs**:
   - [Engineering Standards](docs/standards/engineering-standards.md) (`LN-UI-01`..`LN-ICON-01`)
   - [UI/UX Design Standards](docs/standards/ui-ux-standards.md)
   - [Coding Convention](docs/standards/coding-convention.md)
   - [Architecture Guidelines](docs/standards/architecture-guidelines.md)
3. **Non-Negotiable Rules**:
   - Reuse before rebuild (`src/components/shared/`, `src/components/ui/`, `src/lib/`).
   - Always use Luno Note's standard Radix `<Tooltip>` (`src/components/ui/tooltip.tsx`) for hover labels/hints on interactive UI controls — never raw native HTML `title` attributes.
   - Render UI, card header, list, notice, and empty-state icons bare without background fills, tinted icon tiles, borders, or rounded container boxes.
   - Valid Tailwind CSS v3.4 classes only; strictly obey the 7-tier Z-index scale (`z-10`..`z-[90]`).
   - 100% localized UI in both `src/translation/en.ts` and `src/translation/th.ts` (zero inline `isTh?` ternaries, zero dead `t() || ...` fallbacks).
   - System-wide Icon Pack enforcement (`LN-ICON-01`): every standard UI icon MUST adapt to `settings.iconPack` via `@/components/shared/AppIcon`, `<NoteIcon />`, or `getToolbarIcon()` — NEVER import directly or with wildcards from `lucide-react`, `@tabler/icons-react`, `@phosphor-icons/react`, `@remixicon/react`, or `iconoir-react` outside `src/lib/iconRegistries.ts` (exempt only Custom / Brand icons such as `LunoAIIcon`, `LunoAiLogoIcon`, `LunoLogoIcon`, `GoogleDriveIcon`, `FootnoteIcon`, and AI provider brand logos).
   - Maintain Electron workspace confinement (`isPathAllowedForIpc`), typed `ElectronAPI` (`src/vite-env.d.ts`), and backward compatibility with existing user vaults, settings, and PIN v1/v2 notes.
   - Keep Luno AI continuously synced with every new setting, option, system tab, and user-facing feature (`LN-AI-01`: `lunoAiActions.ts`, `lunoAiContext.ts`, `lunoKnowledge.ts`, verified by `securityAndIntegrity.test.ts`) while strictly isolating credentials and PIN-locked notes.
   - Verify every task with `npx tsc --noEmit`, `npm test`, and `npm run build` before delivery.
