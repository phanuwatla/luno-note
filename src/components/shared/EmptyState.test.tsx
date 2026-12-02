import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Search } from "lucide-react";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("centers content vertically and horizontally and renders default icon without a background container", () => {
    const { container } = render(
      <EmptyState
        icon={<Search />}
        title="No matching items"
        description="Try another query"
      />
    );

    const root = container.querySelector('[data-empty-state="true"]') as HTMLElement;
    expect(root).toBeInTheDocument();
    expect(root.className).toContain("items-center");
    expect(root.className).toContain("justify-center");
    expect(root.className).toContain("flex-1");
    expect(root.className).toContain("w-full");

    const iconWrap = container.querySelector('[data-empty-state-icon="true"]') as HTMLElement;
    expect(iconWrap).toBeInTheDocument();
    expect(iconWrap.className).not.toMatch(/\bbg-(muted|card|accent|primary|secondary|background)\b/);
    expect(iconWrap.className).not.toMatch(/\brounded-/);
    expect(iconWrap.className).not.toMatch(/\bborder\b/);

    expect(screen.getByText("No matching items")).toBeInTheDocument();
    expect(screen.getByText("Try another query")).toBeInTheDocument();
  });

  it("renders compact variant centered without an icon background container", () => {
    const { container } = render(
      <EmptyState
        variant="compact"
        icon={<Search />}
        title="No results"
      />
    );

    const root = container.querySelector('[data-empty-state="true"]') as HTMLElement;
    expect(root.className).toContain("items-center");
    expect(root.className).toContain("justify-center");
    expect(root.className).toContain("flex-1");

    const iconWrap = container.querySelector('[data-empty-state-icon="true"]') as HTMLElement;
    expect(iconWrap).toBeInTheDocument();
    expect(iconWrap.className).not.toMatch(/\bbg-/);
    expect(iconWrap.className).not.toMatch(/\brounded-/);
  });
});
