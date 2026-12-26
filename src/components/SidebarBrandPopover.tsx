import React, { useState } from "react";
import { Loader2 } from "@/components/shared/AppIcon";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useTranslation } from "@/hooks/useTranslation";
import { APP_NAME, APP_VERSION } from "@/lib/appVersion";
import { getToolbarIcon } from "@/lib/iconPacks";

export interface SidebarBrandPopoverProps {
  onOpenWhatsNew: () => void;
}

const POPOVER_ACTION_CLASS =
  "group flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-foreground text-left outline-none transition-colors cursor-pointer select-none hover:bg-primary/[0.08] hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary disabled:pointer-events-none disabled:opacity-50";

const POPOVER_ACTION_ICON_CLASS =
  "h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary group-focus-visible:text-primary";

export function SidebarBrandPopover({ onOpenWhatsNew }: SidebarBrandPopoverProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();
  const appUpdate = useAppUpdate();
  const [open, setOpen] = useState(false);

  const pack = settings.iconPack || "lucide";
  const ChevronDownIcon = getToolbarIcon("chevronDown", pack);
  const RefreshIcon = getToolbarIcon("refresh", pack);
  const DownloadIcon = getToolbarIcon("download", pack);
  const SparklesIcon = getToolbarIcon("sparkles", pack);

  const displayVersion = appUpdate.currentAppVersion || APP_VERSION;

  const handleOpenWhatsNew = () => {
    setOpen(false);
    onOpenWhatsNew();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("sidebar.brandMenuLabel")}
          className="group flex items-center gap-1.5 -ml-1.5 px-1.5 py-1 rounded-lg text-left transition-colors hover:bg-sidebar-accent/70 data-[state=open]:bg-sidebar-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer select-none min-w-0"
        >
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-[20px] w-[20px] items-center justify-center shrink-0">
              <LunoLogoIcon
                data-sidebar-app-logo="true"
                className="h-[20px] w-[20px] shrink-0 text-primary transition-colors duration-200"
              />
            </div>
            <span className="font-krona text-[15px] font-normal tracking-tight text-foreground">
              Luno
            </span>
          </div>
          <ChevronDownIcon
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 text-muted-foreground/80 group-hover:text-foreground transition-transform duration-150 ${
              open ? "rotate-180 text-foreground" : ""
            }`}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" side="bottom" sideOffset={6} className="w-48 p-1.5 rounded-xl">
        {/* Version Header */}
        <div className="px-2.5 py-1.5 space-y-1">
          <div className="flex items-center gap-2 min-w-0">
            <LunoLogoIcon className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-foreground leading-tight truncate">
                {APP_NAME}
              </div>
              <div className="text-[11.5px] text-muted-foreground leading-tight mt-0.5 tabular-nums">
                {t("launcher.version", { version: displayVersion })}
              </div>
            </div>
          </div>

          {appUpdate.isAvailable && appUpdate.updateInfo?.version && (
            <p className="text-[11.5px] font-medium text-primary tabular-nums pt-0.5">
              {t("settings.updateAvailable")}: v{appUpdate.updateInfo.version}
            </p>
          )}

          {appUpdate.isDownloaded && (
            <p className="text-[11.5px] font-medium text-primary pt-0.5">
              {t("settings.updateDownloaded")}
            </p>
          )}

          {appUpdate.isDownloading && appUpdate.progress && (
            <div className="pt-1 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{t("settings.downloadingUpdate")}</span>
                <span className="font-medium text-foreground tabular-nums">
                  {appUpdate.progress.percent}%
                </span>
              </div>
              <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${appUpdate.progress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="my-1 h-px bg-border/60" />

        {/* Actions */}
        <div className="space-y-0.5">
          {appUpdate.isDownloaded ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void appUpdate.quitAndInstall();
              }}
              className={POPOVER_ACTION_CLASS}
            >
              <RefreshIcon className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{t("settings.installAndRestart")}</span>
            </button>
          ) : appUpdate.isAvailable ? (
            <button
              type="button"
              disabled={appUpdate.isDownloading}
              onClick={() => {
                void appUpdate.downloadUpdate();
              }}
              className={POPOVER_ACTION_CLASS}
            >
              <DownloadIcon className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{t("settings.downloadUpdate")}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={appUpdate.isChecking || appUpdate.isDownloading}
              onClick={() => {
                void appUpdate.checkForUpdates(true);
              }}
              className={POPOVER_ACTION_CLASS}
            >
              {appUpdate.isChecking ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
              ) : (
                <RefreshIcon className={POPOVER_ACTION_ICON_CLASS} />
              )}
              <span className="truncate">
                {appUpdate.isChecking
                  ? t("settings.checkingForUpdates")
                  : t("settings.checkUpdatesNow")}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenWhatsNew}
            className={POPOVER_ACTION_CLASS}
          >
            <SparklesIcon className={POPOVER_ACTION_ICON_CLASS} />
            <span className="truncate">{t("sidebar.whatsNew")}</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default SidebarBrandPopover;
