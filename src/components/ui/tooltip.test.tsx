import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

describe("Tooltip Portal behavior", () => {
  it("portals TooltipContent to document.body so overflow-hidden or transformed containers never clip it", () => {
    const { container } = render(
      <TooltipProvider delayDuration={0}>
        <div
          data-testid="clipped-card"
          className="overflow-hidden"
          style={{ transform: "scale(0.8)" }}
        >
          <Tooltip open>
            <TooltipTrigger asChild>
              <button type="button">Zoom to selection</button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6}>
              Zoom to selection
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    );

    const clippedCard = container.querySelector('[data-testid="clipped-card"]');
    expect(clippedCard).toBeInTheDocument();

    // TooltipContent must NOT live inside the overflow-hidden/transformed container
    expect(clippedCard?.querySelector('[data-tooltip-content="true"]')).toBeNull();

    // Instead it must be portaled into document.body at the Tooltip z-[70] tier
    const portaledTooltip = document.body.querySelector('[data-tooltip-content="true"]');
    expect(portaledTooltip).toBeInTheDocument();
    expect(portaledTooltip?.textContent).toContain("Zoom to selection");
    expect(portaledTooltip?.className).toContain("z-[70]");
  });
});
