import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useTranslation } from "@/hooks/useTranslation";
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastTitle,
} from "@/components/ui/toast";
import {
  Download,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "@/components/shared/AppIcon";

export function AppUpdateToastItem() {
  const { t } = useTranslation();
  const {
    status,
    updateInfo,
    progress,
    errorMessage,
    showToast,
    dismissToast,
    checkForUpdates,
    downloadUpdate,
    quitAndInstall,
    isDownloading,
    isDownloaded,
    isAvailable,
  } = useAppUpdate();

  const isError = status === "error";

  if (
    !showToast ||
    status === "idle" ||
    status === "checking" ||
    status === "not-available" ||
    (!isAvailable && !isDownloading && !isDownloaded && !isError)
  ) {
    return null;
  }

  return (
    <Toast
      open={showToast}
      onOpenChange={(open) => {
        if (!open) dismissToast();
      }}
      duration={Infinity}
      className="flex-col items-stretch gap-2.5 p-3.5 pr-7 min-w-[290px] max-w-[390px]"
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="grid gap-0.5 min-w-0 flex-1">
          {isAvailable && (
            <>
              <ToastTitle className="flex items-center gap-1.5 text-[13px] font-bold text-foreground leading-tight">
                <Download className="h-4 w-4 text-primary shrink-0" />
                <span>{t("settings.updateAvailable")}</span>
              </ToastTitle>
              <ToastDescription className="text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-2 max-w-full">
                {t("settings.newVersion")} {updateInfo?.version || ""} {t("settings.isReadyToDownload")}
              </ToastDescription>
            </>
          )}

          {isDownloading && (
            <>
              <ToastTitle className="flex items-center gap-1.5 text-[13px] font-bold text-foreground leading-tight">
                <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                <span>{t("settings.downloadingUpdate")}</span>
              </ToastTitle>
              <ToastDescription className="text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-2 max-w-full">
                {t("settings.downloadingUpdateDesc")}
              </ToastDescription>
            </>
          )}

          {isDownloaded && (
            <>
              <ToastTitle className="flex items-center gap-1.5 text-[13px] font-bold text-foreground leading-tight">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>{t("settings.updateDownloaded")}</span>
              </ToastTitle>
              <ToastDescription className="text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-2 max-w-full">
                {t("settings.restartToInstallDesc")}
              </ToastDescription>
            </>
          )}

          {isError && (
            <>
              <ToastTitle className="flex items-center gap-1.5 text-[13px] font-bold text-foreground leading-tight">
                <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                <span>{t("settings.updateError")}</span>
              </ToastTitle>
              <ToastDescription className="text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-2 max-w-full">
                {errorMessage || t("settings.downloadFailed")}
              </ToastDescription>
            </>
          )}
        </div>

        {/* Action Button: Matches trash undo button style (<ToastAction>) */}
        {isAvailable && (
          <ToastAction
            altText={t("settings.downloadUpdate")}
            onClick={() => {
              downloadUpdate(true);
            }}
            className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground border-transparent gap-1.5 shadow-sm font-medium cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t("settings.updateNow")}</span>
          </ToastAction>
        )}

        {isDownloaded && (
          <ToastAction
            altText={t("settings.installAndRestart")}
            onClick={() => {
              quitAndInstall();
            }}
            className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground border-transparent gap-1.5 shadow-sm font-medium cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("settings.installAndRestart")}</span>
          </ToastAction>
        )}

        {isError && (
          <ToastAction
            altText={t("settings.retry")}
            onClick={() => {
              if (updateInfo) {
                downloadUpdate(true);
              } else {
                checkForUpdates(false);
              }
            }}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("settings.retry")}</span>
          </ToastAction>
        )}
      </div>

      {/* Show download progress if downloading */}
      {isDownloading && (
        <div className="space-y-1.5 w-full">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {updateInfo?.version ? `${t("settings.newVersion")} ${updateInfo.version}` : ""}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {progress ? `${progress.percent}%` : "0%"}
            </span>
          </div>
          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-200"
              style={{ width: `${progress?.percent ?? 0}%` }}
            />
          </div>
        </div>
      )}

      <ToastClose onClick={dismissToast} />
    </Toast>
  );
}
