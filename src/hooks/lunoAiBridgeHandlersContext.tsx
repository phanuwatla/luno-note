import { createContext, useContext, type ReactNode } from "react";
import type { Note } from "@/hooks/useNotes";
import type { SettingsCategory } from "@/types/settingsCategory";

export interface LunoAiBridgeHandlers {
  getNotes: () => Note[];
  getActiveNote: () => Note | null;
  getOpenedFolderName: () => string | null;
  getOpenTabIds: () => string[];
  getSplitTabId: () => string | null;
  getSidebarOpen: () => boolean;
  getTrashCount: () => number;
  getIsGoogleDriveConnected: () => boolean;
  openTab: (tabId: string) => void;
  setSplitTabId: (tabId: string | null) => void;
  openSettings: (category?: SettingsCategory) => void;
  openWebTab: (url: string, options?: { openInSplit?: boolean }) => void;
  setSidebarOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  createNote: (fileName: string, content: string, folderPath?: string) => Promise<void> | void;
  createFolder: (parentFolderPath: string, folderName: string) => Promise<void> | void;
  appendToNote: (note: Note, content: string) => Promise<void> | void;
  updateNoteContent?: (note: Note, newContent: string) => Promise<void> | void;
  renameNote: (note: Note, newName: string) => Promise<void> | void;
  updateNoteMetadata: (noteId: string, patch: Partial<Note>) => Promise<void> | void;
  moveNoteToTrash: (noteId: string) => boolean;
}

const LunoAiBridgeHandlersContext = createContext<LunoAiBridgeHandlers | null>(null);

/**
 * Lightweight root provider that exposes app workspace handlers to Luno AI
 * without pulling heavy Luno AI action/context/browser modules into the initial startup bundle.
 */
export function LunoAiBridgeHandlersProvider({
  handlers,
  children,
}: {
  handlers: LunoAiBridgeHandlers;
  children: ReactNode;
}) {
  return (
    <LunoAiBridgeHandlersContext.Provider value={handlers}>
      {children}
    </LunoAiBridgeHandlersContext.Provider>
  );
}

export function useLunoAiBridgeHandlers(): LunoAiBridgeHandlers | null {
  return useContext(LunoAiBridgeHandlersContext);
}
