import fs from "node:fs";
import path from "node:path";
import React from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

describe("System-wide focus border consistency (no overlapping focus borders)", () => {
  const indexCssPath = path.resolve(process.cwd(), "src/index.css");
  const indexCss = fs.readFileSync(indexCssPath, "utf8");

  const inkoBridgePath = path.resolve(process.cwd(), "public/inko-viewer/luno-bridge.css");
  const inkoBridgeCss = fs.readFileSync(inkoBridgePath, "utf8");

  it("never uses [class*=\"border-0\"] on input/textarea focus-visible (which falsely matched file:border-0)", () => {
    expect(indexCss).not.toContain('input[class*="border-0"]');
    expect(indexCss).not.toContain('textarea[class*="border-0"]');
    expect(indexCss).toContain("input.border-0:not(.border):not(.border-2)");
    expect(indexCss).toContain("textarea.border-0:not(.border):not(.border-2)");
  });

  it("clears Tailwind ring shadows on focused fields and excludes bordered controls from aside/toolbar inset outlines", () => {
    expect(indexCss).toContain("--tw-ring-offset-shadow: 0 0 #0000 !important;");
    expect(indexCss).toContain("--tw-ring-shadow: 0 0 #0000 !important;");
    expect(indexCss).toContain('aside button:focus-visible:not([role="combobox"]):not([role="switch"]):not([role="checkbox"]):not([class*="border-border"])');
    expect(indexCss).toContain('[data-editor-toolbar="true"] button:focus-visible:not([role="combobox"]):not([role="switch"]):not([role="checkbox"]):not([class*="border-border"])');
  });

  it("keeps Input, Textarea, SelectTrigger, and outline Button free of overlapping focus-visible rings", () => {
    const { container } = render(
      <div>
        <Input aria-label="url" placeholder="https://example.com" />
        <Textarea aria-label="notes" />
        <Select>
          <SelectTrigger aria-label="ext">
            <SelectValue placeholder="md" />
          </SelectTrigger>
        </Select>
        <Button variant="outline">Cancel</Button>
      </div>
    );

    const inputEl = container.querySelector("input")!;
    const textareaEl = container.querySelector("textarea")!;
    const selectTriggerEl = container.querySelector('button[role="combobox"]')!;
    const outlineBtnEl = container.querySelector("button:not([role])")!;

    for (const el of [inputEl, textareaEl, selectTriggerEl, outlineBtnEl]) {
      expect(el.className).toContain("focus-visible:border-primary");
      expect(el.className).not.toContain("focus-visible:ring-2");
      expect(el.className).not.toContain("focus-visible:ring-offset-2");
    }
  });

  it("does not add box-shadow rings on Inko PDF focus-visible bordered controls", () => {
    const thumbMatch = inkoBridgeCss.match(/\.thumbnail-container:focus-visible[\s\S]*?\}/);
    const searchMatch = inkoBridgeCss.match(/\.pdf-search-bar input\.svelte-16aw3il:focus-visible[\s\S]*?\}/);

    expect(thumbMatch?.[0]).toContain("box-shadow: none !important;");
    expect(searchMatch?.[0]).toContain("box-shadow: none !important;");
  });
});
