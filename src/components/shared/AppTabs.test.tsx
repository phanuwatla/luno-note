import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { AppTabs } from "./AppTabs";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <AppSettingsProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("AppTabs", () => {
  it("renders underline tabs with proper ARIA roles and switches on click and arrow keys", () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <AppTabs<"first" | "second" | "third">
        variant="underline"
        ariaLabel="Panel tabs"
        value="first"
        onValueChange={onValueChange}
        items={[
          { id: "first", label: "First" },
          { id: "second", label: "Second" },
          { id: "third", label: "Third" },
        ]}
      />
    );

    const tablist = screen.getByRole("tablist", { name: "Panel tabs" });
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("tabindex", "0");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");
    expect(tabs[1]).toHaveAttribute("tabindex", "-1");

    fireEvent.click(tabs[1]);
    expect(onValueChange).toHaveBeenCalledWith("second");

    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(onValueChange).toHaveBeenCalledWith("second");

    fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
    expect(onValueChange).toHaveBeenCalledWith("third");

    fireEvent.keyDown(tabs[0], { key: "End" });
    expect(onValueChange).toHaveBeenCalledWith("third");
  });

  it("renders segmented tabs with sliding active state and proportional auto fit", () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <AppTabs<"attachments" | "all">
        variant="segmented"
        fit="auto"
        ariaLabel="Source tabs"
        value="attachments"
        onValueChange={onValueChange}
        items={[
          { id: "attachments", label: "Attachments (24)" },
          { id: "all", label: "All Workspace Images (120)" },
        ]}
      />
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0].className).toContain("flex-auto");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");

    fireEvent.click(tabs[1]);
    expect(onValueChange).toHaveBeenCalledWith("all");
  });

  it("strictly enforces underline variant when 4 or more tabs are passed to segmented", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderWithProviders(
      <AppTabs<"a" | "b" | "c" | "d">
        variant="segmented"
        ariaLabel="Four tabs"
        value="a"
        onValueChange={vi.fn()}
        items={[
          { id: "a", label: "A" },
          { id: "b", label: "B" },
          { id: "c", label: "C" },
          { id: "d", label: "D" },
        ]}
      />
    );

    const tablist = screen.getByRole("tablist", { name: "Four tabs" });
    expect(tablist.className).toContain("border-b");
    expect(tablist.className).not.toContain("bg-muted/60");
    expect(screen.getAllByRole("tab")[0].className).toContain("text-primary");
    warnSpy.mockRestore();
  });

  it("supports null active value (no tab selected) while keeping first tab keyboard-reachable", () => {
    renderWithProviders(
      <AppTabs<"a" | "b">
        variant="underline"
        ariaLabel="Categories"
        value={null}
        onValueChange={vi.fn()}
        items={[
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ]}
      />
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    expect(tabs[0]).toHaveAttribute("tabindex", "0");
    expect(tabs[1]).toHaveAttribute("tabindex", "-1");
  });
});
