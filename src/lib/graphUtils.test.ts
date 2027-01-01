import { describe, it, expect } from "vitest";
import {
  extractNoteLinks,
  resolveLinkedNoteId,
  buildNoteGraph,
  getBacklinksForNote,
  wrapNodeText,
  getNodeBaseRadius,
  extractNoteImageLinks,
} from "./graphUtils";
import type { Note } from "@/hooks/useNotes";

describe("graphUtils", () => {
  it("extracts wikilinks, document embeds, HTML wikilinks, and decoded markdown links", () => {
    const content = `
# Sample Note
Here is a link to [[Second Note]], an alias [[Third Note|Custom Alias]], and a heading link [[Section Note#Intro]].
Embedded note: ![[Embedded Note]] and embedded board: ![[Architecture.canvas]].
Also an HTML link <a href="wikilink:Fourth%20Note" data-wikilink="Fourth Note">Fourth</a>.
And markdown links [Fifth Note](Fifth%20Note.md#top) and [Board](Board%20Map.canvas) and [Draft](./draft.txt).
`;
    const links = extractNoteLinks(content);
    expect(links).toContain("Second Note");
    expect(links).toContain("Third Note");
    expect(links).toContain("Section Note");
    expect(links).toContain("Embedded Note");
    expect(links).toContain("Architecture.canvas");
    expect(links).toContain("Fourth Note");
    expect(links).toContain("Fifth Note.md");
    expect(links).toContain("Board Map.canvas");
    expect(links).toContain("./draft.txt");
  });

  it("ignores links and media inside fenced code blocks, inline code, pre/code HTML, and HTML comments", () => {
    const content = `
# Tutorial
Inline example: \`[[Fake Inline]]\` and \`![fake](attachments/inline.png)\`.
<!-- [[Commented Out]] ![hidden](attachments/commented.png) -->
<!--luno:stickers [{"id":"st-1","src":"attachments/sticker_1.png","alt":"Sticker","x":50,"y":20,"width":96}]-->

\`\`\`markdown
[[Fake Fence]]
![[attachments/fenced.png]]
[Fake Link](Fake.md)
\`\`\`

~~~html
<img src="attachments/tilde.png" />
<a data-wikilink="Fake Tilde">Tilde</a>
~~~

<pre>[[Fake Pre]]</pre>
<code>[[Fake Code]]</code>

Real link: [[Real Target]] and real image: ![Real](attachments/real.png).
`;
    expect(extractNoteLinks(content)).toEqual(["Real Target"]);
    expect(extractNoteImageLinks(content)).toEqual([
      { src: "attachments/real.png", alt: "Real" },
    ]);
  });

  it("resolves note links accurately by title, fileName, relative path, and same-folder priority", () => {
    const mockNotes: Note[] = [
      { id: "1", title: "Welcome to Luno", fileName: "Welcome to Luno.md", content: "", createdAt: 0, updatedAt: 0 },
      { id: "2", title: "Markdown Rendering Test", fileName: "Markdown Rendering Test.md", content: "", createdAt: 0, updatedAt: 0 },
      { id: "3", title: "Deep Note", fileName: "Deep Note.md", folderPath: "subfolder", content: "", createdAt: 0, updatedAt: 0 },
      { id: "4", title: "Notes", fileName: "Notes.md", folderPath: "folderA", content: "", createdAt: 0, updatedAt: 0 },
      { id: "5", title: "Notes", fileName: "Notes.md", folderPath: "folderB", content: "", createdAt: 0, updatedAt: 0 },
      { id: "6", title: "Version 1.2", fileName: "Version 1.2.md", content: "", createdAt: 0, updatedAt: 0 },
    ];

    expect(resolveLinkedNoteId("Welcome to Luno", mockNotes)).toBe("1");
    expect(resolveLinkedNoteId("welcome to luno.md", mockNotes)).toBe("1");
    expect(resolveLinkedNoteId("Welcome to Luno#Getting Started", mockNotes)).toBe("1");
    expect(resolveLinkedNoteId("Markdown Rendering Test", mockNotes)).toBe("2");
    expect(resolveLinkedNoteId("subfolder/deep note", mockNotes)).toBe("3");
    expect(resolveLinkedNoteId("Version 1.2", mockNotes)).toBe("6");
    // Same-folder preference and ../ relative traversal
    expect(resolveLinkedNoteId("Notes", mockNotes, "folderB")).toBe("5");
    expect(resolveLinkedNoteId("./Notes.md", mockNotes, "folderB")).toBe("5");
    expect(resolveLinkedNoteId("../folderA/Notes.md", mockNotes, "folderB")).toBe("4");
    expect(resolveLinkedNoteId("Non Existent", mockNotes)).toBeNull();
  });

  it("never cross-matches explicit extensions such as report.pdf against report.md", () => {
    const notes: Note[] = [
      { id: "md-1", title: "report", fileName: "report.md", content: "See [[report.pdf]]", createdAt: 0, updatedAt: 0 },
      { id: "md-2", title: "summary", fileName: "summary.md", content: "Read [[report.pdf]] and [[meeting.mp4]]", createdAt: 0, updatedAt: 0 },
      { id: "md-3", title: "meeting", fileName: "meeting.md", content: "", createdAt: 0, updatedAt: 0 },
      { id: "pdf-1", title: "report.pdf", fileName: "report.pdf", fileType: "binary", content: "", createdAt: 0, updatedAt: 0 },
    ];

    expect(resolveLinkedNoteId("report.pdf", notes)).toBeNull();
    expect(resolveLinkedNoteId("meeting.mp4", notes)).toBeNull();

    const graph = buildNoteGraph(notes);
    // summary.md connects to pdf-1 and meeting.mp4, NEVER to report.md or meeting.md
    const summaryNode = graph.nodes.find((n) => n.id === "md-2");
    expect(summaryNode?.connectionIds.has("pdf-1")).toBe(true);
    expect(summaryNode?.connectionIds.has("md-1")).toBe(false);
    expect(summaryNode?.connectionIds.has("md-3")).toBe(false);
  });

  it("builds graph with nodes and connected edges for interlinked markdown notes", () => {
    const mockNotes: Note[] = [
      {
        id: "note-1",
        title: "Welcome to Luno",
        fileName: "Welcome to Luno.md",
        content: "Links to [[Markdown Rendering Test]] and [[Test Graph]].",
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "note-2",
        title: "Markdown Rendering Test",
        fileName: "Markdown Rendering Test.md",
        content: "Links back to [[Test Graph]].",
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "note-3",
        title: "Test Graph",
        fileName: "Test Graph.md",
        content: "Central node connecting to [[Welcome to Luno]].",
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "note-4",
        title: "Orphan Note",
        fileName: "Orphan Note.md",
        content: "No links here.",
        createdAt: 0,
        updatedAt: 0,
      },
    ];

    const graph = buildNoteGraph(mockNotes);
    expect(graph.nodes).toHaveLength(4);
    // note-1 <-> note-2, note-1 <-> note-3, note-2 <-> note-3
    expect(graph.edges).toHaveLength(3);

    const n1 = graph.nodes.find((n) => n.id === "note-1");
    const n2 = graph.nodes.find((n) => n.id === "note-2");
    const n3 = graph.nodes.find((n) => n.id === "note-3");
    const orphan = graph.nodes.find((n) => n.id === "note-4");

    expect(n1?.degree).toBe(2);
    expect(n2?.degree).toBe(2);
    expect(n3?.degree).toBe(2);
    expect(orphan?.degree).toBe(0);
  });

  it("always includes visible primary documents (.md, .markdown, .canvas, .txt) and excludes hidden, untitled, or unreferenced assets", () => {
    const mixedNotes: Note[] = [
      { id: "1", title: "Valid Note", fileName: "Valid Note.md", content: "", createdAt: 0, updatedAt: 0 },
      { id: "2", title: "Text File", fileName: "note.txt", contentFormat: "plain", content: "", createdAt: 0, updatedAt: 0 },
      { id: "3", title: "Untitled", fileName: undefined, content: "", createdAt: 0, updatedAt: 0 },
      { id: "4", title: "Image", fileName: "photo.png", fileType: "image", content: "", createdAt: 0, updatedAt: 0 },
      { id: "5", title: "Another MD", fileName: "Another MD.markdown", content: "", createdAt: 0, updatedAt: 0 },
      { id: "6", title: "Mind Map", fileName: "Mind Map.canvas", contentFormat: "canvas", content: '{"nodes":[],"edges":[]}', createdAt: 0, updatedAt: 0 },
      { id: "7", title: "Hidden AI Rule", fileName: ".luno-ai.md", content: "", createdAt: 0, updatedAt: 0 },
      { id: "8", title: "Hidden Folder Note", fileName: "readme.md", folderPath: ".luno", content: "", createdAt: 0, updatedAt: 0 },
      { id: "9", title: "Isolated HTML", fileName: "isolated.html", contentFormat: "html", content: "<h1>Hello</h1>", createdAt: 0, updatedAt: 0 },
    ];

    const graph = buildNoteGraph(mixedNotes);
    expect(graph.nodes.map((n) => n.id)).toEqual(["1", "2", "5", "6"]);
  });

  it("promotes connected web/code files (.html, .css, .js) automatically when linked structurally or referenced by notes", () => {
    const workspaceNotes: Note[] = [
      {
        id: "doc-readme",
        title: "README",
        fileName: "README.md",
        content: "Landing page demo: [[web/index.html]]",
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-html",
        title: "index.html",
        fileName: "index.html",
        folderPath: "web",
        contentFormat: "html",
        content: `
          <!doctype html>
          <html>
            <head>
              <link rel="stylesheet" href="styles/main.css" />
              <script src="./app.js"></script>
            </head>
            <body>
              <img src="../attachments/hero.png" alt="Hero" />
              <script>const ignored = "<a href='orphan.html'>no</a>";</script>
            </body>
          </html>
        `,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-css",
        title: "main.css",
        fileName: "main.css",
        folderPath: "web/styles",
        contentFormat: "css",
        content: `@import "./tokens.css"; body { background: url("../../attachments/bg.webp"); }`,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-tokens",
        title: "tokens.css",
        fileName: "tokens.css",
        folderPath: "web/styles",
        contentFormat: "css",
        content: `:root { --accent: #10b981; }`,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-js",
        title: "app.js",
        fileName: "app.js",
        folderPath: "web",
        contentFormat: "javascript",
        content: `// import "./commented.js"\nimport { init } from "./utils";\nimport externalPkg from "react";`,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-utils",
        title: "utils.js",
        fileName: "utils.js",
        folderPath: "web",
        contentFormat: "javascript",
        content: `export function init() {}`,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "web-orphan",
        title: "orphan.html",
        fileName: "orphan.html",
        folderPath: "web",
        contentFormat: "html",
        content: `<p>Unlinked standalone file</p>`,
        createdAt: 0,
        updatedAt: 0,
      },
    ];

    const graph = buildNoteGraph(workspaceNotes);
    const ids = new Set(graph.nodes.map((n) => n.id));

    expect(ids.has("doc-readme")).toBe(true);
    expect(ids.has("web-html")).toBe(true);
    expect(ids.has("web-css")).toBe(true);
    expect(ids.has("web-tokens")).toBe(true);
    expect(ids.has("web-js")).toBe(true);
    expect(ids.has("web-utils")).toBe(true);
    expect(ids.has("web-orphan")).toBe(false);

    const htmlNode = graph.nodes.find((n) => n.id === "web-html");
    expect(htmlNode?.connectionIds.has("doc-readme")).toBe(true);
    expect(htmlNode?.connectionIds.has("web-css")).toBe(true);
    expect(htmlNode?.connectionIds.has("web-js")).toBe(true);

    const cssNode = graph.nodes.find((n) => n.id === "web-css");
    expect(cssNode?.connectionIds.has("web-tokens")).toBe(true);

    const jsNode = graph.nodes.find((n) => n.id === "web-js");
    expect(jsNode?.connectionIds.has("web-utils")).toBe(true);

    expect(graph.nodes.some((n) => n.label === "hero.png" && n.nodeType === "image")).toBe(true);
    expect(graph.nodes.some((n) => n.label === "bg.webp" && n.nodeType === "image")).toBe(true);
  });

  it("connects markdown, plain text, canvas boards, PDFs, and excludes decorative stickers and external web URLs", () => {
    const notes: Note[] = [
      {
        id: "md-hub",
        title: "Hub",
        fileName: "Hub.md",
        content: [
          "Embed: ![[Plain Draft]]",
          "Board: [Map](Project%20Board.canvas)",
          "External img: ![Banner](https://example.com/banner.png)",
          '<img src="attachments/sticker_happy.png" alt="Sticker" data-sticker="true" />',
        ].join("\n"),
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "txt-draft",
        title: "Plain Draft",
        fileName: "Plain Draft.txt",
        contentFormat: "plain",
        content: "Refers to [[Hub]] and [[handout.pdf]]",
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "canvas-1",
        title: "Project Board",
        fileName: "Project Board.canvas",
        contentFormat: "canvas",
        content: JSON.stringify({
          nodes: [
            { id: "n1", type: "file", x: 0, y: 0, width: 260, height: 140, file: "handout.pdf" },
            { id: "n2", type: "file", x: 0, y: 200, width: 128, height: 128, file: "attachments/sticker_cat.png", subpath: "#sticker" },
            { id: "n3", type: "file", x: 0, y: 400, width: 240, height: 180, file: "https://example.com/remote.png", subpath: "#image" },
            { id: "n4", type: "text", x: 300, y: 0, width: 260, height: 140, text: "See [[Plain Draft]] and ![Sketch](attachments/sketch.png)" },
            { id: "n5", type: "link", x: 300, y: 200, width: 320, height: 200, url: "https://example.com" },
          ],
          edges: [],
        }),
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: "pdf-1",
        title: "handout.pdf",
        fileName: "handout.pdf",
        fileType: "binary",
        content: "",
        createdAt: 0,
        updatedAt: 0,
      },
    ];

    const graph = buildNoteGraph(notes);
    const hub = graph.nodes.find((n) => n.id === "md-hub");
    const txt = graph.nodes.find((n) => n.id === "txt-draft");
    const canvas = graph.nodes.find((n) => n.id === "canvas-1");
    const pdf = graph.nodes.find((n) => n.id === "pdf-1");

    expect(hub?.connectionIds.has("txt-draft")).toBe(true);
    expect(hub?.connectionIds.has("canvas-1")).toBe(true);
    expect(txt?.connectionIds.has("pdf-1")).toBe(true);
    expect(canvas?.connectionIds.has("txt-draft")).toBe(true);
    expect(canvas?.connectionIds.has("pdf-1")).toBe(true);
    expect(pdf?.degree).toBe(2);

    // Local sketch inside canvas text card is linked
    expect(graph.nodes.some((n) => n.label === "sketch.png" && n.nodeType === "image")).toBe(true);
    // Decorative stickers and external URLs must NOT appear
    expect(graph.nodes.some((n) => n.label.includes("sticker"))).toBe(false);
    expect(graph.nodes.some((n) => n.label.includes("banner.png"))).toBe(false);
    expect(graph.nodes.some((n) => n.label.includes("remote.png"))).toBe(false);
  });

  it("wraps short labels in 1 line without truncation", () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapNodeText(measure, "Short Title", 200, 2);
    expect(lines).toEqual(["Short Title"]);
  });

  it("wraps longer labels to 2 lines without truncation if it fits", () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapNodeText(measure, "First Line Here Second Line Here", 160, 2);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("First Line Here");
    expect(lines[1]).toBe("Second Line Here");
    expect(lines[1].endsWith("...")).toBe(false);
  });

  it("truncates with ... on the second line if text exceeds 2 lines", () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapNodeText(measure, "Line One Is Here And Line Two Is Here And Line Three Exceeds", 150, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("...")).toBe(true);
    expect(measure(lines[1])).toBeLessThanOrEqual(150);
  });

  describe("getNodeBaseRadius", () => {
    it("returns base radius of 3.12 (20% increased from 2.6) for 0 or negative degree", () => {
      expect(getNodeBaseRadius(0)).toBeCloseTo(3.12, 2);
      expect(getNodeBaseRadius(-1)).toBeCloseTo(3.12, 2);
    });

    it("scales radius proportionally with higher degrees", () => {
      const r1 = getNodeBaseRadius(1);
      const r2 = getNodeBaseRadius(4);
      const r3 = getNodeBaseRadius(9);

      expect(r1).toBeGreaterThan(3.12);
      expect(r2).toBeGreaterThan(r1);
      expect(r3).toBeGreaterThan(r2);
    });

    it("caps max radius at 9.0 (20% increased from 7.5)", () => {
      expect(getNodeBaseRadius(100)).toBe(9.0);
    });
  });

  describe("image nodes in graph", () => {
    it("extracts inserted images and connects them as image nodes to the note", () => {
      const mockNotes: Note[] = [
        {
          id: "note-1",
          title: "Architecture Review",
          fileName: "review.md",
          content:
            'Here is the diagram: ![System Diagram](attachments/diagram.png) and a logo ![[logo.jpg|200]]. Also <img src="photo.webp" alt="Photo" />.',
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "img-workspace-1",
          title: "diagram.png",
          fileName: "diagram.png",
          folderPath: "attachments",
          fileType: "image",
          content: "data:image/png;base64,...",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const noteNodes = graph.nodes.filter((n) => n.nodeType !== "image");
      const imageNodes = graph.nodes.filter((n) => n.nodeType === "image");

      expect(noteNodes).toHaveLength(1);
      expect(imageNodes).toHaveLength(3);

      const diagramNode = imageNodes.find((n) => n.id === "img-workspace-1" || n.label.includes("diagram.png"));
      expect(diagramNode).toBeDefined();
      expect(diagramNode?.nodeType).toBe("image");
      expect(diagramNode?.connectionIds.has("note-1")).toBe(true);

      const noteNode = noteNodes[0];
      expect(noteNode.degree).toBe(3);
    });

    it("merges shared attachment references across root and nested folders into a single node", () => {
      const mockNotes: Note[] = [
        {
          id: "note-root",
          title: "Root Note",
          fileName: "Root Note.md",
          content: "Image: ![[attachments/shared%20diagram.png]]",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "note-sub",
          title: "Nested Note",
          fileName: "Nested Note.md",
          folderPath: "Chapter 1/Sub",
          content: "Same image: ![Diagram](../../attachments/shared diagram.png)",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const imageNodes = graph.nodes.filter((n) => n.nodeType === "image");
      expect(imageNodes).toHaveLength(1);

      const sharedImg = imageNodes[0];
      expect(sharedImg.label).toBe("shared diagram.png");
      expect(sharedImg.folderPath).toBe("attachments");
      expect(sharedImg.degree).toBe(2);
      expect(sharedImg.connectionIds.has("note-root")).toBe(true);
      expect(sharedImg.connectionIds.has("note-sub")).toBe(true);
    });

    it("connects multiple notes to the same shared image node", () => {
      const mockNotes: Note[] = [
        {
          id: "note-a",
          title: "Note A",
          fileName: "Note A.md",
          content: "Check out this image: ![[shared-asset.png]]",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "note-b",
          title: "Note B",
          fileName: "Note B.md",
          content: "Same image used here: ![Shared](shared-asset.png)",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const imageNodes = graph.nodes.filter((n) => n.nodeType === "image");
      expect(imageNodes).toHaveLength(1);

      const sharedImg = imageNodes[0];
      expect(sharedImg.label).toBe("shared-asset.png");
      expect(sharedImg.degree).toBe(2);
      expect(sharedImg.connectionIds.has("note-a")).toBe(true);
      expect(sharedImg.connectionIds.has("note-b")).toBe(true);
    });

    it("deduces folderPath as 'attachments' or 'attachment' for images in attachment folders", () => {
      const mockNotes: Note[] = [
        {
          id: "note-sub",
          title: "Sub Note",
          fileName: "Sub Note.md",
          folderPath: "Chapter 1/Script",
          content: "![diagram](../../attachments/flow.png) and ![pic](/attachment/hero.jpg) and ![inline](attachments/inline.png)",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const flowNode = graph.nodes.find((n) => n.label === "flow.png");
      const heroNode = graph.nodes.find((n) => n.label === "hero.jpg");
      const inlineNode = graph.nodes.find((n) => n.label === "inline.png");

      expect(flowNode).toBeDefined();
      expect(flowNode?.folderPath).toBe("attachments");

      expect(heroNode).toBeDefined();
      expect(heroNode?.folderPath).toBe("attachment");

      expect(inlineNode).toBeDefined();
      expect(inlineNode?.folderPath).toBe("attachments");
    });

    it("extracts QR code image links with data-relative-src or data-qr-code and sets proper filename and folderPath", () => {
      const mockNotes: Note[] = [
        {
          id: "note-qr",
          title: "Note With QR",
          fileName: "Note With QR.md",
          content:
            '<p>QR Code below:</p><img src="blob:http://localhost/temp-blob" alt="QR Code" width="220" data-relative-src="attachments/qrcode_comsan_choice_123456.png" data-qr-code="true" data-qr-text="comsan-choice.vercel.app" /><p>End</p>',
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const qrNode = graph.nodes.find((n) => n.nodeType === "image");
      expect(qrNode).toBeDefined();
      expect(qrNode?.label).toBe("qrcode_comsan_choice_123456.png");
      expect(qrNode?.title).toBe("qrcode_comsan_choice_123456.png");
      expect(qrNode?.folderPath).toBe("attachments");
      expect(qrNode?.imageSrc).toBe("attachments/qrcode_comsan_choice_123456.png");
    });

    it("prefers data-relative-src when src is a blob or data URL in extractNoteImageLinks", () => {
      const html =
        '<img src="blob:http://localhost/abc" alt="QR Code" data-relative-src="attachment/qrcode_test.png" data-qr-code="true" />';
      const extracted = extractNoteImageLinks(html);
      expect(extracted).toHaveLength(1);
      expect(extracted[0].src).toBe("attachment/qrcode_test.png");
      expect(extracted[0].alt).toBe("QR Code");
    });
  });

  describe("video and audio media nodes in graph", () => {
    it("extracts inserted video and audio files and connects them as video/audio nodes", () => {
      const mockNotes: Note[] = [
        {
          id: "note-multimedia",
          title: "Multimedia Study",
          fileName: "study.md",
          content: `
# Multimedia Lecture
Watch video: ![[attachments/lecture.mp4|640]]
Listen to clip: ![[attachments/recording.mp3]]
HTML Video: <video src="media/presentation.webm" data-title="Presentation"></video>
HTML Audio: <audio src="audio/voice_memo.wav" data-title="Voice Memo"></audio>
Embedded document: ![[attachments/handout.pdf]]
          `,
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const noteNodes = graph.nodes.filter((n) => n.nodeType === "note");
      const videoNodes = graph.nodes.filter((n) => n.nodeType === "video");
      const audioNodes = graph.nodes.filter((n) => n.nodeType === "audio");
      const fileNodes = graph.nodes.filter((n) => n.nodeType === "file");

      expect(noteNodes).toHaveLength(1);
      expect(videoNodes).toHaveLength(2);
      expect(audioNodes).toHaveLength(2);
      expect(fileNodes).toHaveLength(1);

      const lectureNode = graph.nodes.find((n) => n.label === "lecture.mp4");
      expect(lectureNode).toBeDefined();
      expect(lectureNode?.nodeType).toBe("video");
      expect(lectureNode?.folderPath).toBe("attachments");
      expect(lectureNode?.connectionIds.has("note-multimedia")).toBe(true);

      const mp3Node = graph.nodes.find((n) => n.label === "recording.mp3");
      expect(mp3Node).toBeDefined();
      expect(mp3Node?.nodeType).toBe("audio");
      expect(mp3Node?.folderPath).toBe("attachments");
      expect(mp3Node?.connectionIds.has("note-multimedia")).toBe(true);

      const pdfNode = graph.nodes.find((n) => n.label === "handout.pdf");
      expect(pdfNode).toBeDefined();
      expect(pdfNode?.nodeType).toBe("file");
      expect(pdfNode?.connectionIds.has("note-multimedia")).toBe(true);

      const noteNode = noteNodes[0];
      expect(noteNode.degree).toBe(5);
    });

    it("connects multiple notes to the same shared video and audio node", () => {
      const mockNotes: Note[] = [
        {
          id: "note-x",
          title: "Note X",
          fileName: "Note X.md",
          content: "Watch clip: ![[attachments/shared-video.mp4]] and listen: ![[shared-audio.mp3]]",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "note-y",
          title: "Note Y",
          fileName: "Note Y.md",
          content: 'Reference video: <video src="attachments/shared-video.mp4"></video> and [listen](shared-audio.mp3)',
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(mockNotes);
      const sharedVideo = graph.nodes.find((n) => n.label === "shared-video.mp4");
      const sharedAudio = graph.nodes.find((n) => n.label === "shared-audio.mp3");

      expect(sharedVideo).toBeDefined();
      expect(sharedVideo?.nodeType).toBe("video");
      expect(sharedVideo?.degree).toBe(2);
      expect(sharedVideo?.connectionIds.has("note-x")).toBe(true);
      expect(sharedVideo?.connectionIds.has("note-y")).toBe(true);

      expect(sharedAudio).toBeDefined();
      expect(sharedAudio?.nodeType).toBe("audio");
      expect(sharedAudio?.degree).toBe(2);
      expect(sharedAudio?.connectionIds.has("note-x")).toBe(true);
      expect(sharedAudio?.connectionIds.has("note-y")).toBe(true);
    });
  });

  describe("getBacklinksForNote & PIN-lock isolation", () => {
    it("returns only explicit links/embeds and ignores unlinked text mentions, code blocks, and locked notes", () => {
      const targetNote: Note = {
        id: "target-api",
        title: "API",
        fileName: "API.md",
        content: "# API Spec",
        createdAt: 0,
        updatedAt: 0,
      };
      const pdfNote: Note = {
        id: "target-pdf",
        title: "spec.pdf",
        fileName: "spec.pdf",
        fileType: "binary",
        content: "",
        createdAt: 0,
        updatedAt: 0,
      };
      const notes: Note[] = [
        targetNote,
        pdfNote,
        {
          id: "explicit-md",
          title: "Architecture",
          fileName: "Architecture.md",
          content: "Calls [[API#Auth]] and attaches ![[spec.pdf]]",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "plain-mention",
          title: "Random Log",
          fileName: "Random Log.md",
          content: "Today we discussed the API without linking it, and wrote `[[API]]` in code.",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "locked-note",
          title: "Secret",
          fileName: "Secret.md",
          isLocked: true,
          isDecrypted: false,
          content: "Links to [[API]] if accidentally unencrypted in memory",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "canvas-ref",
          title: "Board",
          fileName: "Board.canvas",
          contentFormat: "canvas",
          content: JSON.stringify({
            nodes: [
              { id: "c1", type: "file", x: 0, y: 0, width: 200, height: 120, file: "API.md" },
              { id: "c2", type: "file", x: 0, y: 200, width: 200, height: 120, file: "spec.pdf" },
            ],
            edges: [],
          }),
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      expect(getBacklinksForNote(targetNote, notes).map((n) => n.id)).toEqual([
        "explicit-md",
        "canvas-ref",
      ]);
      expect(getBacklinksForNote(pdfNote, notes).map((n) => n.id)).toEqual([
        "explicit-md",
        "canvas-ref",
      ]);

      // Locked note must not emit outgoing edges in graph either
      const graph = buildNoteGraph(notes);
      const lockedGraphNode = graph.nodes.find((n) => n.id === "locked-note");
      expect(lockedGraphNode?.degree).toBe(0);
    });
  });

  describe("real-world regression guards", () => {
    it("never creates duplicate node IDs when a canvas references a moved markdown file path", () => {
      const notes: Note[] = [
        {
          id: "note-room1",
          title: "Room 1",
          fileName: "Room 1.md",
          folderPath: "Course/Chapter 1/Script",
          content: "Script content",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "note-review",
          title: "review",
          fileName: "review.md",
          content: "Links to [[Room 1]]",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "canvas-test",
          title: "test",
          fileName: "test.canvas",
          contentFormat: "canvas",
          content: JSON.stringify({
            nodes: [
              // Stale path from before file was moved from Chapter 2 -> Chapter 1
              { id: "c1", type: "file", x: 0, y: 0, width: 260, height: 140, file: "Course/Chapter 2/Script/Room 1.md" },
              // Deleted markdown note must not become a broken file attachment node
              { id: "c2", type: "file", x: 0, y: 200, width: 260, height: 140, file: "Course/Deleted Note.md" },
            ],
            edges: [],
          }),
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(notes);
      const room1Nodes = graph.nodes.filter((n) => n.id === "note-room1");
      expect(room1Nodes).toHaveLength(1);
      expect(room1Nodes[0].nodeType).toBe("note");
      expect(room1Nodes[0].connectionIds.has("note-review")).toBe(true);
      expect(room1Nodes[0].connectionIds.has("canvas-test")).toBe(true);
      expect(graph.nodes.some((n) => n.label.includes("Deleted Note"))).toBe(false);
    });

    it("keeps explicit attachments/ image paths distinct from unrelated workspace images with the same filename", () => {
      const notes: Note[] = [
        {
          id: "script-ch1",
          title: "Chapter 1 Script",
          fileName: "Chapter 1 Script.md",
          folderPath: "Project/Chapter 1/Script",
          content: "![part1_1.jpg](../../attachments/part1_1.jpg)\n![part2_1.jpg](../Generate%20Artwork/part2/part2_1.jpg)",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "img-ch10-p1",
          title: "part1_1.jpg",
          fileName: "part1_1.jpg",
          folderPath: "Project/Chapter 10/Generate Artwork/part1",
          fileType: "image",
          content: "",
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: "img-ch1-p2",
          title: "part2_1.jpg",
          fileName: "part2_1.jpg",
          folderPath: "Project/Chapter 1/Generate Artwork/part2",
          fileType: "image",
          content: "",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(notes);
      const p1Node = graph.nodes.find((n) => n.label === "part1_1.jpg");
      const p2Node = graph.nodes.find((n) => n.label === "part2_1.jpg");

      expect(p1Node?.id).toBe("img:attachments/part1_1.jpg");
      expect(p1Node?.folderPath).toBe("attachments");
      expect(p2Node?.id).toBe("img-ch1-p2");
      expect(p2Node?.folderPath).toBe("Project/Chapter 1/Generate Artwork/part2");
    });

    it("excludes cache and generated directory markdown files from graph nodes", () => {
      const notes: Note[] = [
        { id: "real-1", title: "Real Note", fileName: "Real Note.md", content: "", createdAt: 0, updatedAt: 0 },
        {
          id: "cache-md",
          title: "model",
          fileName: "model.md",
          folderPath: "Project/Video/Edited/clip/cache/masks/auto",
          content: "",
          createdAt: 0,
          updatedAt: 0,
        },
      ];

      const graph = buildNoteGraph(notes);
      expect(graph.nodes.map((n) => n.id)).toEqual(["real-1"]);
    });
  });
});
