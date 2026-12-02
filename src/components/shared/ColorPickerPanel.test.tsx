import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { ColorPickerPanel } from "./ColorPickerPanel";

function renderWithTooltip(ui: React.ReactElement) {
  return render(
    <AppSettingsProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </AppSettingsProvider>
  );
}

describe("ColorPickerPanel", () => {
  it("renders SV pad, hue slider, hex input, and presets without native <input type='color'>", () => {
    const onChange = vi.fn();
    const { container } = renderWithTooltip(
      <ColorPickerPanel
        title="Stroke Color"
        value="#3b82f6"
        onChange={onChange}
        presets={["#000000", "#3b82f6", "#ffffff"]}
        showPresetsLabel
      />
    );

    expect(container.querySelector('input[type="color"]')).toBeNull();
    expect(screen.getByTestId("color-picker-sv-pad")).toBeInTheDocument();
    expect(screen.getByTestId("color-picker-hue-slider")).toBeInTheDocument();

    const hexInput = screen.getByRole("textbox");
    expect(hexInput).toHaveValue("#3B82F6");

    // Clicking a preset commits immediately
    fireEvent.click(screen.getByRole("button", { name: "#000000" }));
    expect(onChange).toHaveBeenCalledWith("#000000");
  });

  it("commits once on pointer release in default release mode while firing live preview during drag", () => {
    const onChange = vi.fn();
    const onLiveChange = vi.fn();
    renderWithTooltip(
      <ColorPickerPanel
        value="#ff0000"
        onChange={onChange}
        onLiveChange={onLiveChange}
        commitMode="release"
      />
    );

    const svPad = screen.getByTestId("color-picker-sv-pad");
    vi.spyOn(svPad, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Drag across multiple points — onChange should NOT spam during drag
    fireEvent.pointerDown(svPad, { button: 0, clientX: 100, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(svPad, { clientX: 150, clientY: 25, pointerId: 1 });
    fireEvent.pointerMove(svPad, { clientX: 200, clientY: 100, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();

    // Pointer release commits exact final color once (bottom-right = black)
    fireEvent.pointerUp(svPad, { clientX: 200, clientY: 100, pointerId: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("#000000");
  });

  it("supports free hex typing, 3-digit shorthand commit on blur, and reset action", () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    renderWithTooltip(
      <ColorPickerPanel
        value="#26a295"
        onChange={onChange}
        resetAction={{ label: "Reset", onClick: onReset }}
      />
    );

    const hexInput = screen.getByRole("textbox");
    fireEvent.change(hexInput, { target: { value: "#0af" } });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.blur(hexInput);
    expect(onChange).toHaveBeenCalledWith("#00aaff");

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("supports keyboard adjustment on hue slider", () => {
    const onChange = vi.fn();
    renderWithTooltip(<ColorPickerPanel value="#ff0000" onChange={onChange} />);

    const hueSlider = screen.getByTestId("color-picker-hue-slider");
    fireEvent.keyDown(hueSlider, { key: "ArrowRight", shiftKey: true });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatch(/^#[0-9a-f]{6}$/);
  });
});
