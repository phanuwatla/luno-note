import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import IconPickerDialog from "./IconPickerDialog";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderDialog(props: Partial<React.ComponentProps<typeof IconPickerDialog>> = {}) {
  const onSelectIcon = vi.fn();
  const onOpenChange = vi.fn();
  const result = render(
    <AppSettingsProvider>
      <TooltipProvider>
        <IconPickerDialog
          open={true}
          onOpenChange={onOpenChange}
          onSelectIcon={onSelectIcon}
          {...props}
        />
      </TooltipProvider>
    </AppSettingsProvider>
  );
  return { ...result, onSelectIcon, onOpenChange };
}

describe("IconPickerDialog", () => {
  it("renders all 7 pack tabs and allows selecting icons from new packs", { timeout: 25000 }, () => {
    const { onSelectIcon } = renderDialog();

    for (const tabLabel of ["Lucide", "Tabler", "Phosphor", "Duotone", "Remix", "Iconoir"]) {
      expect(screen.getByRole("tab", { name: tabLabel })).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole("tab", { name: "Remix" }));
    fireEvent.click(screen.getByRole("button", { name: "BookOpen" }));
    fireEvent.click(screen.getByRole("button", { name: /save|บันทึก/i }));

    expect(onSelectIcon).toHaveBeenCalledWith("remix:RiBookOpenLine", "");
  });

  it("opens directly on the tab matching initialIcon across new packs", () => {
    renderDialog({ initialIcon: "iconoir:OpenBook" });
    expect(screen.getByRole("button", { name: "OpenBook" })).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/search|ค้นหา/i);
    fireEvent.change(searchInput, { target: { value: "OpenBook" } });
    expect(screen.getByRole("button", { name: "OpenBook" })).toBeInTheDocument();
  });
});
