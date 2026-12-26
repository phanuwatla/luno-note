import React, { useState } from "react";
import { NodeViewWrapper, NodeViewContent, NodeViewProps } from "@tiptap/react";
import { Copy, Check } from "@/components/shared/AppIcon";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";

const LANGUAGES = [
  { value: "plaintext", label: "Plain Text" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "python", label: "Python" },
  { value: "json", label: "JSON" },
  { value: "bash", label: "Bash" },
  { value: "sql", label: "SQL" },
  { value: "cpp", label: "C++" },
  { value: "c", label: "C" },
  { value: "java", label: "Java" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "php", label: "PHP" },
  { value: "ruby", label: "Ruby" },
  { value: "yaml", label: "YAML" },
  { value: "markdown", label: "Markdown" },
];

const CodeBlockNodeViewComponent: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
}) => {
  const [copied, setCopied] = useState(false);
  const { settings } = useAppSettings();
  const { t } = useTranslation();

  const showLineNumbers = settings.showCodeLineNumbers;
  const codeFontSize = Math.max(11, Math.round((settings.editorFontSize ?? 15) * 0.88));
  const codeLineHeight = Math.round(codeFontSize * 1.55);
  const codeText = node.textContent || "";
  const linesCount = Math.max(1, codeText.split("\n").length);

  const rawLang = node.attrs.language || "";
  const foundLang = LANGUAGES.find(
    (l) =>
      l.value === rawLang.toLowerCase() ||
      (l.value === "plaintext" && (rawLang.toLowerCase() === "text" || !rawLang))
  );
  const displayLabel = foundLang
    ? (foundLang.value === "plaintext" ? t("codeBlock.plainText") : foundLang.label)
    : rawLang
    ? rawLang.charAt(0).toUpperCase() + rawLang.slice(1)
    : t("codeBlock.plainText");

  const handleCopy = () => {
    const textContent = node.textContent || "";
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(textContent);
      setCopied(true);
      toast({
        title: t("codeBlock.copiedToClipboard"),
        description: t("codeBlock.copiedDesc"),
      });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <NodeViewWrapper className="code-block-wrapper my-4 sm:my-5 rounded-xl border border-border/50 bg-muted/70 overflow-hidden shadow-sm transition-all">
      {/* Seamless Header Bar with System Select & Tooltip UI */}
      <div className="flex items-center justify-between px-3.5 pt-2 pb-1 text-[11px] select-none border-b border-border/30">
        <Select
          value={rawLang ? rawLang.toLowerCase() : "plaintext"}
          onValueChange={(val) => updateAttributes({ language: val })}
        >
          <SelectTrigger className="h-auto w-auto border-0 bg-transparent p-0 gap-1 font-medium text-muted-foreground/80 hover:text-foreground outline-none shadow-none focus:ring-0 focus:ring-offset-0 text-[11px]">
            <span className="font-semibold text-muted-foreground/90">{displayLabel}</span>
          </SelectTrigger>
          <SelectContent align="start" className="w-36 max-h-56 p-1 text-xs">
            {LANGUAGES.map((l) => (
              <SelectItem key={l.value} value={l.value} className="text-xs py-1.5 cursor-pointer">
                {l.value === "plaintext" ? t("codeBlock.plainText") : l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 p-1 rounded-md text-muted-foreground/70 hover:text-foreground hover:bg-background/40 transition-all cursor-pointer outline-none"
              aria-label={t("codeBlock.copyCode")}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-[11px] px-2 py-1">
            {copied ? t("codeBlock.copied") : t("codeBlock.copyCode")}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Code Content Area with Line Numbers */}
      <div
        className="flex px-3.5 py-2.5 overflow-x-auto text-foreground items-start"
        style={{ fontSize: `${codeFontSize}px` }}
      >
        {showLineNumbers && (
          <div
            aria-hidden="true"
            className="flex flex-col select-none pr-2.5 text-right text-muted-foreground/65 border-r border-border/40 mr-3 shrink-0"
            style={{
              fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: `${codeFontSize}px`,
              lineHeight: `${codeLineHeight}px`,
            }}
          >
            {Array.from({ length: linesCount }, (_, i) => (
              <span
                key={i + 1}
                className="block select-none"
                style={{
                  height: `${codeLineHeight}px`,
                  lineHeight: `${codeLineHeight}px`,
                  margin: 0,
                  padding: 0,
                }}
              >
                {i + 1}
              </span>
            ))}
          </div>
        )}

        <div
          className="flex-1 min-w-0"
          style={{
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            fontSize: `${codeFontSize}px`,
            lineHeight: `${codeLineHeight}px`,
          }}
        >
          <NodeViewContent
            as={("pre" as any)}
            className="outline-none focus:outline-none bg-transparent p-0 m-0 border-0 block"
            style={{
              fontFamily: "inherit",
              fontSize: "inherit",
              lineHeight: `${codeLineHeight}px`,
              whiteSpace: "pre",
              margin: 0,
              padding: 0,
            }}
          />
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const CodeBlockNodeView = React.memo(CodeBlockNodeViewComponent, (prevProps, nextProps) => {
  return (
    prevProps.node.attrs.language === nextProps.node.attrs.language &&
    prevProps.node.textContent === nextProps.node.textContent &&
    prevProps.selected === nextProps.selected
  );
});

export default CodeBlockNodeView;
