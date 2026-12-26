import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { getToolbarIcon } from "@/lib/iconPacks";
import { Folder, FolderPlus, FolderOpen, FolderSearch, Loader2, ArrowLeft, RefreshCw, AlertTriangle, ShieldAlert, Cloud, CloudOff, Link2, Unlink2, LayoutGrid, List, ExternalLink } from "@/components/shared/AppIcon";
import { GoogleDriveIcon } from "@/components/icons/GoogleDriveIcon";
import { LunoLogoIcon } from "@/components/icons/LunoLogoIcon";
import { Button } from "./ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "./ui/tooltip";
import { isGoogleDriveConnected, requestGoogleDriveAuth, getStoredTokenInfo, getValidAccessToken } from "@/lib/googleDriveAuth";
import { listCloudWorkspaces, createCloudWorkspace, ensureWorkspacesRootOnly } from "@/lib/googleDriveApi";
import {
  CloudWorkspaceInfo,
  getLocalWorkspaceManifest,
  getAllKnownLocalManifests,
  calculateWorkspaceStatus,
} from "@/lib/workspaceIdentity";
import { APP_VERSION } from "@/lib/appVersion";

function formatModifiedDate(timeStr?: string, language: string = "en"): string {
  if (!timeStr) return "";
  try {
    const d = new Date(timeStr);
    const locale = language === "th" ? "th-TH" : "en-US";
    const formatted = d.toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return language === "th" ? formatted : formatted.toUpperCase();
  } catch {
    return "";
  }
}

interface WorkspaceLauncherProps {
  onOpenFolder: () => void | Promise<void>;
  onCreateWorkspace: (parentPath: string, workspaceName: string, includeWelcomeNote?: boolean) => void | Promise<void>;
  onConnectGoogleDrive: () => void | Promise<void>;
  onOpenCloudWorkspace?: (cloudWs: CloudWorkspaceInfo) => void | Promise<void>;
  onCreateCloudWorkspace?: (workspaceName: string, includeWelcomeNote?: boolean) => void | Promise<void>;
  isCreating?: boolean;
  onOpenWebTab?: (url: string, initialTitle?: string) => void;
}

export const WorkspaceLauncher: React.FC<WorkspaceLauncherProps> = ({
  onOpenFolder,
  onCreateWorkspace,
  onConnectGoogleDrive,
  onOpenCloudWorkspace,
  onCreateCloudWorkspace,
  isCreating = false,
  onOpenWebTab,
}) => {
  const { t, language } = useTranslation();
  const { settings } = useAppSettings();
  const pack = settings?.iconPack || "lucide";
  const FolderPlusIcon = getToolbarIcon("folderPlus", pack);
  const FolderOpenIcon = getToolbarIcon("folderOpen", pack);

  // Local Workspace Creation State
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("Untitled Workspace");
  const [parentPath, setParentPath] = useState("");
  const [defaultDocsPath, setDefaultDocsPath] = useState("");
  const [pathError, setPathError] = useState("");
  const [includeWelcomeNote, setIncludeWelcomeNote] = useState(true);

  // Cloud Workspaces View State
  const [showCloudView, setShowCloudView] = useState(false);
  const [cloudWorkspaces, setCloudWorkspaces] = useState<CloudWorkspaceInfo[]>([]);
  const [workspacesFolderId, setWorkspacesFolderId] = useState<string | null>(null);
  const [isLoadingCloudWorkspaces, setIsLoadingCloudWorkspaces] = useState(false);
  const [createCloudDialogOpen, setCreateCloudDialogOpen] = useState(false);
  const [cloudWorkspaceName, setCloudWorkspaceName] = useState("Untitled Workspace");
  const [cloudNameError, setCloudNameError] = useState("");
  const [includeCloudWelcomeNote, setIncludeCloudWelcomeNote] = useState(true);
  const [layoutMode, setLayoutMode] = useState<"list" | "grid">("list");

  // Load default Documents directory path for local workspaces
  useEffect(() => {
    const electronAPI = window.electronAPI;
    if (electronAPI?.getDocumentsPath) {
      void electronAPI.getDocumentsPath().then((docsPath: string) => {
        if (docsPath) {
          setDefaultDocsPath(docsPath);
          setParentPath((prev) => prev || docsPath);
        }
      });
    }
  }, []);

  // Safety Confirmation & Warning Dialogs State
  const [pendingCloudWs, setPendingCloudWs] = useState<CloudWorkspaceInfo | null>(null);
  const [confirmConnectedOpen, setConfirmConnectedOpen] = useState(false);
  const [confirmDiffersOpen, setConfirmDiffersOpen] = useState(false);

  // Fetch Cloud Workspaces from Google Drive
  const fetchCloudWorkspacesList = useCallback(async () => {
    if (!isGoogleDriveConnected()) return;
    setIsLoadingCloudWorkspaces(true);
    try {
      const accessToken = await getValidAccessToken();
      if (!accessToken) return;

      const [cloudList, localManifests, wsFolderId] = await Promise.all([
        listCloudWorkspaces(accessToken),
        getAllKnownLocalManifests(),
        ensureWorkspacesRootOnly(accessToken).catch(() => null),
      ]);

      if (wsFolderId) {
        setWorkspacesFolderId(wsFolderId);
      }

      const evaluatedList: CloudWorkspaceInfo[] = cloudList.map((cw) => {
        const status = calculateWorkspaceStatus(cw, localManifests);

        return {
          id: cw.folderId,
          name: cw.name,
          workspaceId: cw.workspaceId,
          status,
          modifiedTime: cw.modifiedTime,
        };
      });

      setCloudWorkspaces(evaluatedList);
    } catch (err) {
      console.warn("Failed to list cloud workspaces:", err);
    } finally {
      setIsLoadingCloudWorkspaces(false);
    }
  }, []);

  useEffect(() => {
    if (showCloudView && isGoogleDriveConnected()) {
      void fetchCloudWorkspacesList();
    }
  }, [showCloudView, fetchCloudWorkspacesList]);

  // Handle clicking Google Drive Sync Option in Launcher
  const handleSignInGoogleDrive = async () => {
    if (isGoogleDriveConnected()) {
      setShowCloudView(true);
      void fetchCloudWorkspacesList();
      return;
    }

    try {
      await requestGoogleDriveAuth();
      if (isGoogleDriveConnected()) {
        setShowCloudView(true);
        void fetchCloudWorkspacesList();
      }
    } catch (err) {
      console.warn("Google Drive sign in canceled or failed:", err);
      if (onConnectGoogleDrive) {
        void onConnectGoogleDrive();
      }
    }
  };

  // Handle selecting a Cloud Workspace
  const handleSelectCloudWorkspace = (cloudWs: CloudWorkspaceInfo) => {
    if (cloudWs.status === "connected") {
      setPendingCloudWs(cloudWs);
      setConfirmConnectedOpen(true);
      return;
    }

    if (cloudWs.status === "differs") {
      setPendingCloudWs(cloudWs);
      setConfirmDiffersOpen(true);
      return;
    }

    // "cloud_only" opens directly without warning
    if (onOpenCloudWorkspace) {
      void onOpenCloudWorkspace(cloudWs);
    }
  };

  // Confirm Editing Cloud Version of Connected Workspace
  const handleConfirmEditConnected = () => {
    if (pendingCloudWs && onOpenCloudWorkspace) {
      void onOpenCloudWorkspace(pendingCloudWs);
    }
    setConfirmConnectedOpen(false);
    setPendingCloudWs(null);
  };

  // Confirm Editing Cloud Version of Differing Workspace
  const handleConfirmEditDiffers = () => {
    if (pendingCloudWs && onOpenCloudWorkspace) {
      void onOpenCloudWorkspace(pendingCloudWs);
    }
    setConfirmDiffersOpen(false);
    setPendingCloudWs(null);
  };

  // Create New Cloud Workspace
  const handleConfirmCreateCloudWorkspace = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!cloudWorkspaceName.trim()) {
      setCloudNameError(t("launcher.nameRequired"));
      return;
    }
    setCloudNameError("");
    if (onCreateCloudWorkspace) {
      await onCreateCloudWorkspace(cloudWorkspaceName.trim(), includeCloudWelcomeNote);
      setCreateCloudDialogOpen(false);
    }
  };

  // Local Browse Location Handler
  const handleBrowseLocation = async () => {
    try {
      const electronAPI = window.electronAPI;
      if (electronAPI?.selectDirectoryDialog) {
        const selected = await electronAPI.selectDirectoryDialog(
          t("launcher.selectLocationTitle"),
          parentPath || defaultDocsPath
        );
        if (selected) {
          setParentPath(selected);
          setPathError("");
        }
      } else if ("showDirectoryPicker" in window) {
        const handle = await (window as unknown as { showDirectoryPicker: (opts?: unknown) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({
          startIn: "documents",
        });
        if (handle?.name) {
          setParentPath(handle.name);
          setPathError("");
        }
      }
    } catch (err) {
      console.warn("Browse location canceled or failed:", err);
    }
  };

  const handleConfirmCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!workspaceName.trim()) {
      setPathError(t("launcher.nameRequired"));
      return;
    }
    if (!parentPath.trim()) {
      setPathError(t("launcher.locationRequired"));
      return;
    }
    setPathError("");
    await onCreateWorkspace(parentPath.trim(), workspaceName.trim(), includeWelcomeNote);
    setCreateDialogOpen(false);
  };

  return (
      <div
        data-workspace-launcher="true"
        className="@container flex min-h-full w-full flex-col items-center justify-center bg-background px-4 py-8 text-foreground select-none"
      >
      <div className="w-full max-w-[512px] flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-200">
        {/* App Logo & Title Branding */}
        <div className="flex flex-col items-center text-center gap-2 mb-0.5">
          <LunoLogoIcon aria-label="Luno Logo" className="h-14 w-14 select-none drop-shadow-sm" />
          <h1 className="font-krona text-xl @md:text-2xl font-semibold tracking-tight text-foreground">
            Luno
          </h1>
          <p className="text-xs text-muted-foreground font-medium">
            {t("launcher.version", { version: APP_VERSION })}
          </p>
        </div>

        {/* Cloud Workspaces View */}
        {showCloudView ? (
          <div
            data-launcher-card="true"
            className="w-full rounded-2xl border border-border/70 bg-card p-2 @sm:p-2.5 shadow-sm divide-y divide-border/60 luno-section-enter"
          >
            {/* Header with Back button and Refresh */}
            <div className="flex items-center justify-between gap-2 p-3 @sm:p-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setShowCloudView(false)}
                      className="h-8 w-8 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span className="sr-only">{t("launcher.back")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("launcher.back")}</TooltipContent>
                </Tooltip>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-foreground flex items-center gap-1.5 truncate">
                    <GoogleDriveIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{t("launcher.cloudWorkspacesTitle")}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {t("launcher.cloudWorkspacesDesc")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setLayoutMode((prev) => (prev === "list" ? "grid" : "list"))}
                      className="h-8 w-8 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer shrink-0"
                    >
                      {layoutMode === "list" ? (
                        <LayoutGrid className="h-3.5 w-3.5" />
                      ) : (
                        <List className="h-3.5 w-3.5" />
                      )}
                      <span className="sr-only">
                        {layoutMode === "list"
                          ? t("launcher.gridView")
                          : t("launcher.listView")}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {layoutMode === "list"
                      ? t("launcher.gridView")
                      : t("launcher.listView")}
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={isLoadingCloudWorkspaces}
                      onClick={() => void fetchCloudWorkspacesList()}
                      className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isLoadingCloudWorkspaces ? "animate-spin" : ""}`} />
                      <span className="sr-only">{t("launcher.refresh")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("launcher.refresh")}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={async () => {
                        let targetFolderId = workspacesFolderId;
                        if (!targetFolderId) {
                          try {
                            const accessToken = await getValidAccessToken();
                            if (accessToken) {
                              targetFolderId = await ensureWorkspacesRootOnly(accessToken);
                              setWorkspacesFolderId(targetFolderId);
                            }
                          } catch { /* ignore */ }
                        }
                        const driveUrl = targetFolderId
                          ? `https://drive.google.com/drive/folders/${targetFolderId}`
                          : "https://drive.google.com";
                        if (onOpenWebTab) {
                          onOpenWebTab(driveUrl, "Google Drive - Workspaces");
                        } else {
                          window.open(driveUrl, "_blank", "noopener,noreferrer");
                        }
                      }}
                      className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span className="sr-only">{t("settings.openFolder")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("settings.openFolder")}</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* List / Grid of Cloud Workspaces */}
            <div className={`max-h-[340px] overflow-y-auto no-scrollbar ${isLoadingCloudWorkspaces || cloudWorkspaces.length === 0 ? "min-h-[140px] flex flex-col" : ""}`}>
              {isLoadingCloudWorkspaces ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span>{t("launcher.loadingCloudWorkspaces")}</span>
                </div>
              ) : cloudWorkspaces.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<Cloud />}
                  title={t("launcher.noCloudWorkspaces")}
                />
              ) : layoutMode === "grid" ? (
                <div className="grid grid-cols-2 @xs:grid-cols-3 @md:grid-cols-4 gap-2 p-2.5 luno-section-enter">
                  {cloudWorkspaces.map((cw) => (
                    <div
                      key={cw.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectCloudWorkspace(cw)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectCloudWorkspace(cw);
                        }
                      }}
                      className="group relative flex flex-col items-center text-center p-2 rounded-xl border border-border/60 bg-muted/25 hover:bg-muted/40 hover:border-primary hover:shadow-sm active:scale-[0.98] focus:outline-none focus-visible:border-primary transition-all duration-150 cursor-pointer"
                    >
                      {/* Top Preview / Folder Icon */}
                      <div className="w-full h-12 @sm:h-14 flex items-center justify-center p-1 mb-0.5 group-hover:scale-105 transition-transform duration-150">
                        <Folder className="h-8 w-8 @sm:h-9 @sm:w-9 text-primary transition-colors" />
                      </div>

                      {/* Name */}
                      <span className="text-[11.5px] @sm:text-xs font-semibold text-foreground truncate w-full group-hover:text-primary transition-colors block mb-0.5">
                        {cw.name}
                      </span>

                      {/* Subtitle / Metadata (No ID) */}
                      <div className="flex flex-col items-center gap-0.5 w-full text-[10px] text-muted-foreground uppercase font-medium tracking-wider">
                        {cw.status === "connected" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-muted text-muted-foreground border border-border/60 group-hover:border-primary/30 transition-colors">
                            <Link2 className="h-2.5 w-2.5" />
                            <span>{t("launcher.statusConnected")}</span>
                          </span>
                        )}
                        {cw.status === "cloud_only" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-muted text-muted-foreground border border-border/60 group-hover:border-primary/30 transition-colors">
                            <Cloud className="h-2.5 w-2.5" />
                            <span>{t("launcher.statusCloudOnly")}</span>
                          </span>
                        )}
                        {cw.status === "differs" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-muted text-muted-foreground border border-border/60 group-hover:border-primary/30 transition-colors">
                            <Unlink2 className="h-2.5 w-2.5" />
                            <span>{t("launcher.statusDiffers")}</span>
                          </span>
                        )}

                        {cw.modifiedTime && <span className="opacity-90 group-hover:opacity-100 transition-opacity">{formatModifiedDate(cw.modifiedTime, language)}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-border/40">
                  {cloudWorkspaces.map((cw) => (
                    <div
                      key={cw.id}
                      onClick={() => handleSelectCloudWorkspace(cw)}
                      className="group flex items-center justify-between gap-2.5 p-2 @sm:p-2.5 hover:bg-muted/40 transition-colors duration-150 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Folder Icon */}
                        <div className="h-7 w-7 @sm:h-8 @sm:w-8 flex items-center justify-center text-primary shrink-0 group-hover:scale-105 transition-transform duration-150">
                          <Folder className="h-4 w-4 @sm:h-5 @sm:w-5" />
                        </div>

                        {/* Title & Metadata (No ID) */}
                        <div className="space-y-0.5 min-w-0 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                              {cw.name}
                            </span>
                            {/* Status Badges */}
                            {cw.status === "connected" && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border/60 shrink-0">
                                <Link2 className="h-2.5 w-2.5" />
                                <span>{t("launcher.statusConnected")}</span>
                              </span>
                            )}
                            {cw.status === "cloud_only" && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border/60 shrink-0">
                                <Cloud className="h-2.5 w-2.5" />
                                <span>{t("launcher.statusCloudOnly")}</span>
                              </span>
                            )}
                            {cw.status === "differs" && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border/60 shrink-0">
                                <Unlink2 className="h-2.5 w-2.5" />
                                <span>{t("launcher.statusDiffers")}</span>
                              </span>
                            )}
                          </div>
                          {cw.modifiedTime && (
                            <div className="text-[10px] text-muted-foreground uppercase font-medium tracking-wider">
                              {formatModifiedDate(cw.modifiedTime, language)}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectCloudWorkspace(cw);
                        }}
                        className="w-[68px] h-8 rounded-lg border border-border/80 bg-background hover:bg-muted hover:text-foreground text-foreground text-[11px] font-semibold flex items-center justify-center cursor-pointer transition-all active:scale-95 disabled:opacity-50 shrink-0"
                      >
                        {t("launcher.openCloudBtn")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Option: Create New Workspace on Google Drive */}
            <div className="flex items-center justify-between gap-3.5 p-3.5">
              <div className="space-y-0.5 min-w-0 pr-2">
                <div className="text-[13px] font-semibold text-foreground flex items-center gap-2">
                  <FolderPlusIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("launcher.createNewCloudWorkspace")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("launcher.createCloudDialogSubtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCloudWorkspaceName("Untitled Workspace");
                  setCloudNameError("");
                  setIncludeCloudWelcomeNote(true);
                  setCreateCloudDialogOpen(true);
                }}
                className="w-[82px] h-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all disabled:opacity-50 shrink-0"
              >
                {t("launcher.createBtn")}
              </button>
            </div>
          </div>
        ) : (
          /* Standard Launcher Card with Dividers */
          <div
            data-launcher-card="true"
            className="w-full rounded-2xl border border-border/70 bg-card p-2 @sm:p-2.5 shadow-sm divide-y divide-border/60 luno-section-enter"
          >
            {/* Option 1: Create New Workspace */}
            <div className="flex items-center justify-between gap-3.5 p-3.5">
              <div className="space-y-0.5 min-w-0 pr-2">
                <div className="text-[13px] font-semibold text-foreground flex items-center gap-2">
                  <FolderPlusIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("launcher.createTitle")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("launcher.createDesc")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceName("Untitled Workspace");
                  setPathError("");
                  setIncludeWelcomeNote(true);
                  if (!parentPath && defaultDocsPath) {
                    setParentPath(defaultDocsPath);
                  }
                  setCreateDialogOpen(true);
                }}
                className="w-[82px] h-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all disabled:opacity-50 shrink-0"
              >
                {t("launcher.createBtn")}
              </button>
            </div>

            {/* Option 2: Open Folder as Workspace */}
            <div className="flex items-center justify-between gap-3.5 p-3.5">
              <div className="space-y-0.5 min-w-0 pr-2">
                <div className="text-[13px] font-semibold text-foreground flex items-center gap-2">
                  <FolderOpenIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("launcher.openTitle")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("launcher.openDesc")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onOpenFolder()}
                className="w-[82px] h-9 rounded-xl border border-border/80 bg-background hover:bg-muted hover:text-foreground text-foreground text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 shrink-0"
              >
                {t("launcher.openBtn")}
              </button>
            </div>

            {/* Option 3: Google Drive Workspaces */}
            <div className="flex items-center justify-between gap-3.5 p-3.5">
              <div className="space-y-0.5 min-w-0 pr-2">
                <div className="text-[13px] font-semibold text-foreground flex items-center gap-2">
                  <GoogleDriveIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("launcher.driveTitle")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("launcher.driveDesc")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignInGoogleDrive()}
                className="w-[82px] h-9 rounded-xl border border-border/80 bg-background hover:bg-muted hover:text-foreground text-foreground text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 shrink-0"
              >
                {t("launcher.driveBtn")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Local Workspace Modal Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("launcher.createDialogTitle")}</DialogTitle>
            <DialogDescription>{t("launcher.createDialogSubtitle")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-1.5">
            <div>
              <label htmlFor="workspace-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
                {t("launcher.workspaceNameLabel")}
              </label>
              <input
                id="workspace-name"
                type="text"
                value={workspaceName}
                onChange={(e) => {
                  setWorkspaceName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"));
                  if (pathError) setPathError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!isCreating && workspaceName.trim() && parentPath.trim()) {
                      handleConfirmCreate();
                    }
                  }
                }}
                placeholder="Untitled Workspace"
                className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="workspace-location" className="mb-1.5 block text-[13px] font-medium text-foreground">
                {t("launcher.locationLabel")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="workspace-location"
                  type="text"
                  value={parentPath}
                  onChange={(e) => {
                    setParentPath(e.target.value);
                    if (pathError) setPathError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (!isCreating && workspaceName.trim() && parentPath.trim()) {
                        handleConfirmCreate();
                      }
                    }
                  }}
                  placeholder={t("launcher.locationPlaceholder")}
                  className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors truncate"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBrowseLocation}
                  className="shrink-0 h-9 px-3.5 rounded-xl font-medium flex items-center gap-1.5"
                >
                  <FolderSearch className="h-3.5 w-3.5" />
                  <span>{t("launcher.browseBtn")}</span>
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <input
                id="include-welcome-note"
                type="checkbox"
                checked={includeWelcomeNote}
                onChange={(e) => setIncludeWelcomeNote(e.target.checked)}
                className="luno-editor-checkbox cursor-pointer"
              />
              <label htmlFor="include-welcome-note" className="text-xs text-muted-foreground select-none cursor-pointer">
                {t("launcher.includeWelcomeNote")}
              </label>
            </div>

            {pathError && (
              <p className="text-xs text-destructive font-medium">
                {pathError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={isCreating || !workspaceName.trim() || !parentPath.trim()}
              onClick={handleConfirmCreate}
            >
              {isCreating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  <span>{t("launcher.creating")}</span>
                </>
              ) : (
                <span>{t("launcher.createConfirm")}</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Cloud Workspace Modal Dialog */}
      <Dialog open={createCloudDialogOpen} onOpenChange={setCreateCloudDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("launcher.createCloudDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("launcher.createCloudDialogSubtitle")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmCreateCloudWorkspace} className="space-y-3.5 py-1.5">
            <div>
              <label htmlFor="cloud-workspace-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
                {t("launcher.workspaceNameLabel")}
              </label>
              <input
                id="cloud-workspace-name"
                type="text"
                value={cloudWorkspaceName}
                onChange={(e) => {
                  setCloudWorkspaceName(e.target.value.replace(/[\\/:*?"<>|]/g, "_"));
                  if (cloudNameError) setCloudNameError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!isCreating && cloudWorkspaceName.trim()) {
                      handleConfirmCreateCloudWorkspace(e);
                    }
                  }
                }}
                placeholder="Untitled Workspace"
                className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                autoFocus
              />
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <input
                id="include-cloud-welcome-note"
                type="checkbox"
                checked={includeCloudWelcomeNote}
                onChange={(e) => setIncludeCloudWelcomeNote(e.target.checked)}
                className="luno-editor-checkbox cursor-pointer"
              />
              <label htmlFor="include-cloud-welcome-note" className="text-xs text-muted-foreground select-none cursor-pointer">
                {t("launcher.includeWelcomeNote")}
              </label>
            </div>

            {cloudNameError && (
              <p className="text-xs text-destructive font-medium">
                {cloudNameError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateCloudDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isCreating || !cloudWorkspaceName.trim()}
              >
                {isCreating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span>{t("launcher.creating")}</span>
                  </>
                ) : (
                  <span>{t("launcher.createCloudConfirm")}</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Connected Workspace Confirmation Dialog */}
      <AlertDialog open={confirmConnectedOpen} onOpenChange={setConfirmConnectedOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-primary mb-0.5">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <AlertDialogTitle>
                {t("launcher.connectedDialogTitle")}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              {t("launcher.connectedDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setConfirmConnectedOpen(false);
                setPendingCloudWs(null);
              }}
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmEditConnected}>
              {t("launcher.editCloudVersionBtn")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cloud version differs Warning Dialog */}
      <AlertDialog open={confirmDiffersOpen} onOpenChange={setConfirmDiffersOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 mb-0.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <AlertDialogTitle>
                {t("launcher.differsDialogTitle")}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              {t("launcher.differsDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setConfirmDiffersOpen(false);
                setPendingCloudWs(null);
              }}
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmEditDiffers}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("launcher.editCloudVersionBtn")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
