import React from "react";
import { Check, Copy, ExternalLink, GlobeOff, Loader2 } from "@/components/shared/AppIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/hooks/useTranslation";

export type DriveShareTargetKind = "file" | "folder";

export interface DriveShareDialogProps {
  targetKind: DriveShareTargetKind;
  targetName?: string;
  syncDialogOpen: boolean;
  onSyncDialogOpenChange: (open: boolean) => void;
  successDialogOpen: boolean;
  onSuccessDialogOpenChange: (open: boolean) => void;
  shareLink: string;
  copiedShareLink: boolean;
  isSharingLoading: boolean;
  isRevokingShare: boolean;
  canRevoke?: boolean;
  onConfirmSyncAndShare: () => unknown;
  onCopyShareLink: () => unknown;
  onRevokeShare: () => unknown;
  onOpenDriveLink: () => void;
}

/**
 * Unified Google Drive Share Dialogs (`AlertDialog` for Drive sync confirmation + `Dialog` for link management).
 * Shared across Editor file sharing and Sidebar folder/file sharing (`LN-REUSE-01`).
 */
export function DriveShareDialog({
  targetKind,
  targetName,
  syncDialogOpen,
  onSyncDialogOpenChange,
  successDialogOpen,
  onSuccessDialogOpenChange,
  shareLink,
  copiedShareLink,
  isSharingLoading,
  isRevokingShare,
  canRevoke = true,
  onConfirmSyncAndShare,
  onCopyShareLink,
  onRevokeShare,
  onOpenDriveLink,
}: DriveShareDialogProps) {
  const { t } = useTranslation();
  const isFolder = targetKind === "folder";

  return (
    <>
      {/* Share Dialog 1: Confirm workspace sync to Google Drive before generating share link */}
      <AlertDialog open={syncDialogOpen} onOpenChange={onSyncDialogOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <GoogleDriveIcon className="h-5 w-5 shrink-0" />
              <span>{t("shareDialog.syncRequiredTitle")}</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isFolder ? t("shareDialog.folderSyncRequiredDesc") : t("shareDialog.syncRequiredDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isSharingLoading}
              onClick={() => onSyncDialogOpenChange(false)}
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isSharingLoading}
              onClick={(e) => {
                e.preventDefault();
                void onConfirmSyncAndShare();
              }}
              className="gap-1.5"
            >
              {isSharingLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t("shareDialog.syncing")}</span>
                </>
              ) : (
                <>
                  <GoogleDriveIcon className="h-3.5 w-3.5" />
                  <span>
                    {isFolder ? t("shareDialog.syncAndShareFolderBtn") : t("shareDialog.syncAndShareBtn")}
                  </span>
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Share Dialog 2: Share link generated / active sharing controls */}
      <Dialog open={successDialogOpen} onOpenChange={onSuccessDialogOpenChange}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:w-full sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <GoogleDriveIcon className="h-5 w-5 shrink-0" />
              <span className="truncate">
                {isFolder ? t("shareDialog.folderShareLinkTitle") : t("shareDialog.shareLinkTitle")}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground pt-1 leading-relaxed">
              {targetName ? (
                <span className="block font-medium text-foreground truncate mb-1">{targetName}</span>
              ) : null}
              {isFolder ? t("shareDialog.folderShareLinkDesc") : t("shareDialog.shareLinkDesc")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 pt-2">
            <Input
              readOnly
              value={shareLink}
              className="text-xs select-all rounded-xl"
            />
            <Button
              type="button"
              size="sm"
              disabled={!shareLink}
              onClick={() => void onCopyShareLink()}
              className="rounded-xl shrink-0 gap-1.5 text-xs cursor-pointer"
            >
              {copiedShareLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-primary-foreground stroke-[2.5]" />
                  <span>{t("common.copied")}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{t("shareDialog.copyLink")}</span>
                </>
              )}
            </Button>
          </div>

          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onSuccessDialogOpenChange(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              {t("common.close")}
            </Button>

            <div className="flex items-center gap-2">
              {canRevoke && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isRevokingShare}
                  onClick={() => void onRevokeShare()}
                  className="rounded-xl text-xs cursor-pointer gap-1.5"
                >
                  {isRevokingShare ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>{t("shareDialog.revoking")}</span>
                    </>
                  ) : (
                    <>
                      <GlobeOff className="h-3.5 w-3.5" />
                      <span>{t("shareDialog.revokeShare")}</span>
                    </>
                  )}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={!shareLink}
                onClick={onOpenDriveLink}
                className="rounded-xl text-xs gap-1.5 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t("shareDialog.openDrive")}</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default DriveShareDialog;
