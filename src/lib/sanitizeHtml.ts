import DOMPurify from "dompurify";

/**
 * Sanitizes an HTML string to protect against XSS vulnerabilities,
 * dangerous script tags, malicious event handlers, and javascript: links.
 */
export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  try {
    if (typeof DOMPurify?.sanitize === "function") {
      return DOMPurify.sanitize(rawHtml, {
        USE_PROFILES: { html: true, svg: true },
        ADD_TAGS: [
          "table",
          "thead",
          "tbody",
          "tfoot",
          "tr",
          "th",
          "td",
          "mark",
          "del",
          "ins",
          "sub",
          "sup",
          "abbr",
          "audio",
          "source",
          "video",
          "details",
          "summary",
          "input",
          "label",
          "button",
          "svg",
          "path",
          "rect",
          "polyline",
          "line",
        ],
        ADD_ATTR: [
          "target",
          "rel",
          "data-relative-src",
          "data-raw-tag",
          "data-footnote-ref",
          "data-footnote-def",
          "data-footnote-id",
          "data-footnote-target",
          "data-footnote-backref",
          "data-wikilink",
          "data-wikilink-embed",
          "data-type",
          "data-latex",
          "data-checked",
          "data-color",
          "data-font-family",
          "data-font-size",
          "data-qr-code",
          "data-qr-text",
          "data-qr-color",
          "data-qr-bg",
          "data-qr-level",
          "data-sticker",
          "class",
          "style",
          "width",
          "height",
          "colspan",
          "rowspan",
          "colwidth",
          "controls",
          "preload",
          "open",
          "type",
          "checked",
          "disabled",
          "data-text-align",
          "data-title",
          "data-copy-code",
          "data-insert-code",
          "data-code",
          "data-language",
          "data-line-numbers",
          "data-accent-headings",
          "data-tooltip",
          "data-tooltip-side",
          "aria-label",
          "aria-hidden",
          "role",
          "title",
        ],
        ALLOWED_URI_REGEXP:
          /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|cid|xmpp|wikilink|luno-asset):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$)|data:(?:image|video|audio)\/|blob:)/i,
      });
    }
  } catch (err) {
    console.warn("DOMPurify sanitize failed:", err);
    return "";
  }

  return "";
}
