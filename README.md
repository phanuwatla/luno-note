# Luno Note

<div align="center">

<img src="electron/icon.ico" alt="Luno Note" width="160" height="160" />

### Modern, High-Performance Note-Taking Application

[![Version](https://img.shields.io/badge/version-1.6.1-26A295.svg?labelColor=64748B)](https://github.com/phanuwatla/luno-note/releases/tag/v1.6.1)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Desktop%20%7C%20Web-06B6D4.svg?labelColor=64748B)](https://github.com/phanuwatla/luno-note)
[![Release](https://img.shields.io/badge/release-v1.6.1-14B8A6.svg?labelColor=64748B)](https://github.com/phanuwatla/luno-note/releases/latest)
[![Tests](https://img.shields.io/badge/tests-passing-10B981.svg?labelColor=64748B)](https://github.com/phanuwatla/luno-note)
[![License](https://img.shields.io/badge/license-MIT-0EA5E9.svg?labelColor=64748B)](LICENSE)

Luno Note is a robust, lightweight, and modern note-taking application engineered for productivity, structured thinking, and knowledge management. It integrates rich-text and Markdown editing, infinite visual Canvas boards (`.canvas`), a dual Cloud & Local AI assistant (Google Gemini + offline Ollama), hierarchical folder organization, visual version history with split-diff comparison, interactive PDF annotations, custom editor wallpapers, and automated desktop release updates.

[Download Version 1.6.1](https://github.com/phanuwatla/luno-note/releases/latest) | [Key Features](#key-features) | [What Is New in Version 1.6.1](#what-is-new-in-version-161) | [Automatic Updates](#in-app-automatic-updates) | [Development](#development)

</div>

---

## What Is New in Version 1.6.1

- <img src="./assets/icons/palette.svg" width="16" height="16" align="center" /> **Custom Editor Wallpapers & Unified 60fps Color Picker**: Set a workspace/custom background image (up to 15 MB) with opacity, blur, fit, and position controls behind Markdown, Text, Code, Canvas, PDF, and Media views, paired with the shared `ColorPickerPanel` (`HSV / HEX / EyeDropper / Presets`) everywhere.
- <img src="./assets/icons/typography.svg" width="16" height="16" align="center" /> **Instant Settings Search, 25 Fonts & 6 Icon Packs**: Filter Settings options & shortcuts live from the header search bar; pick from 25 built-in fonts (`Fira Code`, `Anuphan`, `Plus Jakarta Sans`, `Space Grotesk`, `K2D`, `Trirong`, `Pridi`, `Pixelify Sans`, `Charm`, and more), 6 icon packs (`Lucide`, `Tabler`, `Phosphor`, `Phosphor Duotone`, `Remix`, `Iconoir`), and paginated theme/pack galleries.
- <img src="./assets/icons/git-fork.svg" width="16" height="16" align="center" /> **12 Canvas Starter Templates, Card Styling & Live Preview**: Expanded `.canvas` boards to 12 starter templates (`Mind Map`, `Kanban`, `Flowchart`, `Decision Tree`, `System Architecture`, `User Flow`, `SWOT`, `Retro`, `Roadmap`, `ER Diagram`, `Weekly Planner`, `Study`) plus per-card fonts/fills/borders, Group Arrange tools, and `CanvasEditorPreview`.
- <img src="./assets/icons/file-text.svg" width="16" height="16" align="center" /> **PDF Corner Rotation, 12 Shapes & Searchable Emoji Picker**: Corner-proximity rotation with dynamic angle cursors, 8 additional flowchart/diagram shapes, snug multi-line text highlight rectangles, unified Save/Export dropdown, and a 10-category Emoji Picker with crisp Twemoji Country Flags.
- <img src="./assets/icons/sparkles.svg" width="16" height="16" align="center" /> **Luno AI Session Isolation & Updated Product Knowledge**: Isolated multi-chat AbortControllers and non-duplicating chat auto-titling, refreshed v1.6.1 Luno AI knowledge, trailing `M↓` / `canvas` format indicators, accessible `AppTabs`, centered empty states, and descriptive toasts throughout.

---

## Key Features

- <img src="./assets/icons/file-text.svg" width="16" height="16" align="center" /> **Rich-Text and Markdown Editing**: Full formatting support including headings, lists, tables, checklists, task items, and code blocks with syntax highlighting.
- <img src="./assets/icons/git-fork.svg" width="16" height="16" align="center" /> **Infinite Visual Canvas (`.canvas`)**: JSON Canvas 1.0 compatible boards with shape nodes, freehand ink, live document/web embeds, minimap navigation, and PNG/SVG export.
- <img src="./assets/icons/sparkles.svg" width="16" height="16" align="center" /> **Integrated Luno AI Assistant**: Context-aware artificial intelligence assistant supporting note attachments, voice dictation, automated summarization, language translation, and editing refinements.
- <img src="./assets/icons/folders.svg" width="16" height="16" align="center" /> **Hierarchical Workspaces and Folders**: Multi-level folder structuring with workspace separation and quick workspace switching.
- <img src="./assets/icons/tags.svg" width="16" height="16" align="center" /> **Tags and Quick Switcher**: Organize content using tags and jump directly to any document with the keyboard-driven Quick Switcher (`Ctrl+P` / `Cmd+P`).
- <img src="./assets/icons/paperclip.svg" width="16" height="16" align="center" /> **Media and Audio Attachments**: Attach images, documents, and audio recordings with an integrated audio player and client-side image compression.
- <img src="./assets/icons/history.svg" width="16" height="16" align="center" /> **Version History and Split-Diff Comparison**: Review granular revisions with side-by-side and unified diff viewers, and restore snapshots with one click.
- <img src="./assets/icons/eye.svg" width="16" height="16" align="center" /> **Live Note Preview**: Seamlessly toggle between direct editor view and fully rendered Markdown presentation.
- <img src="./assets/icons/template.svg" width="16" height="16" align="center" /> **Built-in Template Library**: Comprehensive collection of structured templates for meeting minutes, daily journals, project planning, sprint retrospectives, Cornell notes, and OKRs.
- <img src="./assets/icons/palette.svg" width="16" height="16" align="center" /> **Customization and Visual Themes**: Select from 8 Visual Styles (`Default`, `Paper`, `Midnight`, `Nord`, `Glass`, `Cyberpunk`, `Catppuccin`, `Neumorphism`), 19 Accent Themes + Custom Accent Color Picker, custom editor wallpapers, 25 built-in fonts + custom `.ttf/.otf/.woff/.woff2` uploads, and 6 icon packs (`Lucide`, `Tabler`, `Phosphor`, `Phosphor Duotone`, `Remix`, `Iconoir`).
- <img src="./assets/icons/refresh.svg" width="16" height="16" align="center" /> **Automated Desktop Updates**: Background update detection and one-click installation on Windows via GitHub Releases.

---

## Installation and Downloads

### Windows Installer (x64)

Download the production installer directly from [GitHub Releases](https://github.com/phanuwatla/luno-note/releases/latest):

| Package | Description | Link |
| :--- | :--- | :--- |
| **`luno-note-setup-1.6.1.exe`** | Automated Windows installer with differential update support | [![Download v1.6.1](https://img.shields.io/badge/Download-v1.6.1-26A295?style=flat-square&logo=windows&logoColor=white)](https://github.com/phanuwatla/luno-note/releases/download/v1.6.1/luno-note-setup-1.6.1.exe) |

<img src="./assets/callout-note.svg" alt="Note: Users running an earlier desktop installation can apply this update automatically by navigating to Settings > Check for Updates without manual re-installation." width="100%" />

---

## In-App Automatic Updates

Luno Note Desktop includes integrated update distribution powered by `electron-updater`:
1. The application checks GitHub Releases for new published versions automatically on startup or manually through **Settings > Check for Updates**.
2. When a newer version is published, the package is downloaded in the background.
3. Once the download completes, a prompt offers to **Restart & Install**, applying the update without data loss.

---

## Architecture and Technology Stack

- <img src="./assets/icons/code.svg" width="16" height="16" align="center" /> **Frontend Framework**: [React 18](https://react.dev/), [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/)
- <img src="./assets/icons/device-desktop.svg" width="16" height="16" align="center" /> **Desktop Runtime**: [Electron](https://www.electronjs.org/)
- <img src="./assets/icons/file-text.svg" width="16" height="16" align="center" /> **Rich-Text Engine**: [TipTap](https://tiptap.dev/) Core with Extensions (CodeBlockLowlight, Tables, TaskItems, Image, Link)
- <img src="./assets/icons/palette.svg" width="16" height="16" align="center" /> **Styling and UI Components**: [Tailwind CSS](https://tailwindcss.com/) and [Radix UI](https://www.radix-ui.com/)
- <img src="./assets/icons/sparkles.svg" width="16" height="16" align="center" /> **AI Integration**: [Google Gemini API](https://ai.google.dev/) (Multimodal Vision, Audio, Image & Text) & [Ollama](https://ollama.com/) (Offline Local AI)
- <img src="./assets/icons/shield-check.svg" width="16" height="16" align="center" /> **Testing Framework**: [Vitest](https://vitest.dev/) with Testing Library

---

## Development

### Prerequisites
- Node.js (version 22.12 or higher recommended)
- npm

### Local Environment Setup
```bash
# Clone repository
git clone https://github.com/phanuwatla/luno-note.git
cd luno-note

# Install dependencies
npm install

# Start local Vite development server
npm run dev

# Start Electron desktop in development mode
npm run electron:dev

# Execute automated test suites
npm test

# Build production web application bundle
npm run build

# Package Windows desktop installer
npm run electron:build
```

---

## Engineering & Design Standards

Contributors and AI agents must follow the Luno Note system standards documented in [docs/standards/](docs/standards/engineering-standards.md) and enforced by the repository skill at `.agents/skills/luno-note-standards/SKILL.md`.

---

## License and Copyright

Copyright © 2026 [phanuwatla](https://github.com/phanuwatla). All rights reserved.  
Distributed under the MIT License.



