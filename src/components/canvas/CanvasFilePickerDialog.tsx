import React, { useMemo, useState } from "react";
import { Search, Folder, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NoteIcon } from "@/components/shared/NoteIcon";
import { EmptyState } from "@/components/shared/EmptyState";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useTranslation } from "@/hooks/useTranslation";
import { getToolbarIcon } from "@/lib/iconPacks";
import type { Note } from "@/hooks/useNotes";
import { isVirtualTab } from "@/lib/systemTabs";
import { getFileFormatLabel, getNoteDisplayName } from "@/lib/fileIconUtils";

interface CanvasFilePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: Note[];
  currentNoteId: string;
  onSelectFile: (note: Note) => void;
}

export function CanvasFilePickerDialog({
  open,
  onOpenChange,
  notes,
  currentNoteId,
  onSelectFile,
}: CanvasFilePickerDialogProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings.iconPack || "lucide";
  const SearchIcon = getToolbarIcon("search", pack, Search);
  const FolderIcon = getToolbarIcon("folder", pack, Folder);
  const ClearIcon = getToolbarIcon("x", pack, X);
  const [query, setQuery] = useState("");

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => !isVirtualTab(n) && n.id !== currentNoteId && Boolean(n.fileName || n.title))
      .filter((n) => {
        if (!q) return true;
        const name = (n.fileName || n.title || "").toLowerCase();
        const folder = (n.folderPath || "").toLowerCase();
        return name.includes(q) || folder.includes(q);
      })
      .slice(0, 80);
  }, [notes, currentNoteId, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-md rounded-2xl p-5 gap-3.5 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("canvas.pickFileTitle")}</DialogTitle>
          <DialogDescription>{t("canvas.pickFileDescription")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1 min-w-0">
          <div className="relative min-w-0">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("canvas.searchFilesPlaceholder")}
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-8 py-2 text-[13px] text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors min-w-0"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("home.clearSearch")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <ClearIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className={`max-h-72 overflow-y-auto rounded-xl border border-border/60 bg-background/60 p-1.5 ${filteredNotes.length === 0 ? "min-h-[148px] flex flex-col" : "space-y-0.5"}`}>
            {filteredNotes.length === 0 ? (
              <EmptyState
                variant="compact"
                icon={<FolderIcon />}
                title={t("canvas.noMatchingFiles")}
                description={t("canvas.tryAnotherSearch")}
              />
            ) : (
              filteredNotes.map((item) => {
                const displayName = getNoteDisplayName(item, settings?.showFileExtensions !== false, t("editor.untitled"));
                const relFolder = item.folderPath || "";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectFile(item);
                      onOpenChange(false);
                      setQuery("");
                    }}
                    className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted/70 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <NoteIcon note={item} className="h-4 w-4" alwaysShow />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {displayName}
                        </div>
                        {relFolder && (
                          <div className="truncate text-[10.5px] text-muted-foreground">
                            {relFolder}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-border/50 bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {getFileFormatLabel(item)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
