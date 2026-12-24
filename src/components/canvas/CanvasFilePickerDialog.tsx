import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  WorkspaceFolderTree,
  WorkspacePickerSearchBox,
} from "@/components/shared/WorkspaceFolderTree";
import { useTranslation } from "@/hooks/useTranslation";
import type { Note } from "@/hooks/useNotes";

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
  const [query, setQuery] = useState("");

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) setQuery("");
      }}
    >
      <DialogContent className="w-[calc(100vw-2rem)] sm:w-full max-w-md rounded-2xl p-4 gap-3 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-base font-bold">{t("canvas.pickFileTitle")}</DialogTitle>
          <DialogDescription className="sr-only">{t("canvas.pickFileDescription")}</DialogDescription>
        </DialogHeader>

        <WorkspacePickerSearchBox
          value={query}
          onChange={setQuery}
          placeholder={t("canvas.searchFilesPlaceholder")}
          autoFocus
        />

        <div className="max-h-60 overflow-y-auto pr-1 py-1">
          <WorkspaceFolderTree
            notes={notes}
            searchQuery={query}
            excludeNoteIds={[currentNoteId]}
            actionType="attach"
            emptyTitle={t("canvas.noMatchingFiles")}
            emptyDescription={t("canvas.tryAnotherSearch")}
            onSelectNote={(item) => {
              onSelectFile(item);
              onOpenChange(false);
              setQuery("");
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
