import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import TabBar from "./TabBar";
import { AppSettingsProvider } from "@/hooks/useAppSettings";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Note } from "@/hooks/useNotes";

const sampleNote: Note = {
  id: "note-1",
  title: "Note 1",
  content: "",
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe("TabBar split & window controls", () => {
  const storageMap = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    storageMap.clear();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorageMock,
      writable: true,
      configurable: true,
    });
    window.electronAPI = {
      isElectron: true,
      minimize: vi.fn(),
      maximize: vi.fn(),
      close: vi.fn(),
      isMaximized: vi.fn().mockResolvedValue(false),
    } as unknown as Window["electronAPI"];
  });

  afterEach(() => {
    delete (window as { electronAPI?: Window["electronAPI"] }).electronAPI;
    storageMap.clear();
  });

  it("renders WindowControls by default and hides it when showWindowControls is false", () => {
    const { rerender } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(screen.getByRole("button", { name: /^Close$|^ปิด$/i })).toBeTruthy();

    rerender(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
            showWindowControls={false}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    expect(screen.queryByRole("button", { name: /^Close$|^ปิด$/i })).toBeNull();
  });

  it("renders Close Split button when onCloseSplit is provided and invokes it on click", () => {
    const onCloseSplit = vi.fn();

    render(
      <AppSettingsProvider>
        <TooltipProvider>
          <TabBar
            tabs={[sampleNote]}
            activeTabId="note-1"
            onSelectTab={vi.fn()}
            onCloseTab={vi.fn()}
            onCloseSplit={onCloseSplit}
          />
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const closeSplitBtn = screen.getByRole("button", { name: /Close split|ปิด Split/i });
    fireEvent.click(closeSplitBtn);
    expect(onCloseSplit).toHaveBeenCalledTimes(1);
  });

  it("supports dragging a tab from main TabBar onto right TabBar and vice versa with insertion index", () => {
    const noteA: Note = { ...sampleNote, id: "note-a", title: "Note A" };
    const noteB: Note = { ...sampleNote, id: "note-b", title: "Note B" };
    const noteC: Note = { ...sampleNote, id: "note-c", title: "Note C" };
    const onMoveToMain = vi.fn();
    const onMoveToRight = vi.fn();

    const { container } = render(
      <AppSettingsProvider>
        <TooltipProvider>
          <div>
            <TabBar
              paneId="main"
              tabs={[noteA, noteB]}
              activeTabId="note-a"
              onSelectTab={vi.fn()}
              onCloseTab={vi.fn()}
              onMoveTabFromPane={onMoveToMain}
              showWindowControls={false}
            />
            <TabBar
              paneId="right"
              tabs={[noteC]}
              activeTabId="note-c"
              onSelectTab={vi.fn()}
              onCloseTab={vi.fn()}
              onMoveTabFromPane={onMoveToRight}
              onCloseSplit={vi.fn()}
            />
          </div>
        </TooltipProvider>
      </AppSettingsProvider>
    );

    const store: Record<string, string> = {};
    const makeDataTransfer = () => ({
      effectAllowed: "",
      dropEffect: "",
      get types() {
        return Object.keys(store);
      },
      setData: (type: string, val: string) => {
        store[type] = val;
      },
      getData: (type: string) => store[type] ?? "",
    });

    const tabB = container.querySelector('[data-tab-id="note-b"]') as HTMLElement;
    const tabC = container.querySelector('[data-tab-id="note-c"]') as HTMLElement;
    const rightBar = container.querySelector('[data-tabbar-pane="right"]') as HTMLElement;
    const mainBar = container.querySelector('[data-tabbar-pane="main"]') as HTMLElement;

    vi.spyOn(tabC, "getBoundingClientRect").mockReturnValue({
      left: 500,
      right: 700,
      width: 200,
      top: 0,
      bottom: 40,
      height: 40,
      x: 500,
      y: 0,
      toJSON: () => ({}),
    });

    const dispatchDrag = (
      target: Element,
      type: "dragstart" | "dragover" | "drop" | "dragend",
      dataTransfer: ReturnType<typeof makeDataTransfer>,
      clientX?: number
    ) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "dataTransfer", { value: dataTransfer, configurable: true });
      if (clientX !== undefined) {
        Object.defineProperty(ev, "clientX", { value: clientX, configurable: true });
      }
      fireEvent(target, ev);
    };

    // 1. Drag Note B (main) -> left half of Note C (right) => insert at index 0 on right
    const dt1 = makeDataTransfer();
    dispatchDrag(tabB, "dragstart", dt1);
    dispatchDrag(tabC, "dragover", dt1, 520);
    expect(rightBar.getAttribute("data-tabbar-drop-active")).toBe("true");
    expect(tabC.getAttribute("data-drop-indicator")).toBe("left");

    // Hover right half of Note C => indicator moves to right edge (index 1)
    dispatchDrag(tabC, "dragover", dt1, 680);
    expect(tabC.getAttribute("data-drop-indicator")).toBe("right");

    // Back to left half and drop => moves Note B to index 0 on right
    dispatchDrag(tabC, "dragover", dt1, 520);
    dispatchDrag(tabC, "drop", dt1, 520);
    expect(onMoveToRight).toHaveBeenCalledWith("note-b", "main", 0);

    // 2. Drag Note C (right) -> empty area of main TabBar => insert at end (index 2) on main
    Object.keys(store).forEach((k) => delete store[k]);
    const dt2 = makeDataTransfer();
    dispatchDrag(tabC, "dragstart", dt2);
    dispatchDrag(mainBar, "dragover", dt2);
    expect(mainBar.getAttribute("data-tabbar-drop-active")).toBe("true");

    dispatchDrag(mainBar, "drop", dt2);
    expect(onMoveToMain).toHaveBeenCalledWith("note-c", "right", 2);
  });
});
