import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Maximize2,
  Minimize,
  Repeat,
  PictureInPicture2,
  VideoOff,
  ExternalLink,
  X,
  RotateCcw,
  GripHorizontal,
  Copy,
  Scissors,
  Trash2,
  FolderOpen,
  Link as LinkIcon,
  Gauge,
  Download,
  Check,
  FileText,
  Folder,
} from "@/components/shared/AppIcon";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { VolumeHoverSlider } from "./VolumeHoverSlider";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuCheckboxItem,
} from "@/components/ui/context-menu";
import {
  copyTextToClipboard,
  copyMediaPath,
  openMediaFileInSystemApp,
  revealMediaFileInFolder,
  downloadMediaFile,
} from "./mediaContextMenuUtils";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettingsSafe } from "@/hooks/useAppSettings";
import { formatDisplayFileName, formatFileSize } from "@/lib/fileIconUtils";
import { getToolbarIcon } from "@/lib/iconPacks";
import { useActivePipVideo, videoPipStore } from "@/lib/videoPipStore";
import { cn } from "@/lib/utils";

function formatTime(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) return "00:00";
  const totalSecs = Math.round(seconds);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = Math.floor(totalSecs % 60);
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function safePlay(video: HTMLVideoElement | null | undefined): void {
  if (!video || typeof video.play !== "function") return;
  try {
    const res = video.play() as Promise<void> | undefined;
    if (res && typeof res.catch === "function") {
      void res.catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

export interface VideoPlayerProps {
  src: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  autoPlay?: boolean;
  width?: number | null;
  fitContainer?: boolean;
  selected?: boolean;
  isLoading?: boolean;
  fileSize?: number | null;
  formatLabel?: string;
  hideLoadingOverlay?: boolean;
  onLoadedMetadata?: (data: { width: number; height: number; duration: number }) => void;
  onReady?: () => void;
  onError?: () => void;
  onOpenInSystemApp?: () => void;

  // Global In-App PiP properties
  noteId?: string;
  instanceId?: string;
  isFloatingPip?: boolean;
  initialTime?: number;
  initialVolume?: number;
  initialMuted?: boolean;
  initialPlaybackRate?: number;
  initialLoop?: boolean;
  initialPos?: { x: number; y: number } | null;
  onPipPosChange?: (pos: { x: number; y: number } | null) => void;
  onPipReturn?: (currentTime: number, isPlaying: boolean) => void;
  onPipClose?: () => void;
  onPipTimeUpdate?: (currentTime: number, isPlaying: boolean) => void;

  // Context menu actions
  onDelete?: () => void;
  onResetSize?: (e: React.MouseEvent) => void;
  onViewFull?: () => void;
  dataRelativeSrc?: string;
}

const VideoPlayerComponent: React.FC<VideoPlayerProps> = ({
  src,
  title,
  className = "",
  style,
  autoPlay = false,
  width,
  fitContainer = false,
  selected = false,
  isLoading = false,
  fileSize,
  formatLabel,
  hideLoadingOverlay = false,
  onLoadedMetadata,
  onReady,
  onError,
  onOpenInSystemApp,
  noteId,
  instanceId,
  isFloatingPip = false,
  initialTime = 0,
  initialVolume,
  initialMuted,
  initialPlaybackRate,
  initialLoop,
  initialPos,
  onPipPosChange,
  onPipReturn,
  onPipClose,
  onPipTimeUpdate,
  onDelete,
  onResetSize,
  onViewFull,
  dataRelativeSrc,
}) => {
  const { t } = useTranslation();
  const appSettings = useAppSettingsSafe();
  const showFileExtensions = appSettings?.settings?.showFileExtensions === true;
  const formattedTitle = title ? formatDisplayFileName(title, showFileExtensions) : title;

  const onLoadedMetadataRef = useRef(onLoadedMetadata);
  onLoadedMetadataRef.current = onLoadedMetadata;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onPipTimeUpdateRef = useRef(onPipTimeUpdate);
  onPipTimeUpdateRef.current = onPipTimeUpdate;

  const originalParentRef = useRef<HTMLDivElement | null>(null);
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const hideControlsTimerRef = useRef<NodeJS.Timeout | null>(null);

  const effectiveInstanceIdRef = useRef<string | null>(null);
  if (!effectiveInstanceIdRef.current) {
    effectiveInstanceIdRef.current = instanceId || `vplay_${Math.random().toString(36).slice(2, 9)}_${Date.now()}`;
  }
  const effectiveId = instanceId || effectiveInstanceIdRef.current;

  const activePip = useActivePipVideo();
  const isThisVideoInPip =
    !isFloatingPip &&
    activePip !== null &&
    (activePip.instanceId ? activePip.instanceId === effectiveId : activePip.src === src);

  const [hasStarted, setHasStarted] = useState(autoPlay || initialTime > 0);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentTime, setCurrentTime] = useState(initialTime || 0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(initialVolume !== undefined ? initialVolume : 1);
  const [prevVolume, setPrevVolume] = useState(initialVolume !== undefined ? initialVolume : 1);
  const [isMuted, setIsMuted] = useState(initialMuted || false);
  const [playbackRate, setPlaybackRate] = useState<number>(initialPlaybackRate || 1);
  const [isLooping, setIsLooping] = useState(initialLoop || false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);
  const isSeekingRef = useRef(isSeeking);
  isSeekingRef.current = isSeeking;
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPosition, setHoverPosition] = useState<number | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isMediaReady, setIsMediaReady] = useState(false);
  const [splashState, setSplashState] = useState<"play" | "pause" | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{ width: number; height: number } | null>(null);

  // Draggable position state for In-App PiP window
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(initialPos || null);
  const isDraggingPipRef = useRef(false);
  const dragStartRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
  });

  const [containerWidth, setContainerWidth] = useState<number>(600);

  useEffect(() => {
    const el = playerWrapperRef.current;
    if (!el) return;

    const checkWidthAndMedia = (nextWidth: number) => {
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
        const video = videoRef.current;
        if (video && src && !hasError) {
          if (video.readyState >= 2 || !video.paused || video.currentTime > 0) {
            setIsMediaReady(true);
            if (onReadyRef.current) onReadyRef.current();
          } else if (
            video.readyState === 0 &&
            video.networkState === HTMLMediaElement.NETWORK_IDLE &&
            typeof video.load === "function"
          ) {
            video.load();
          }
        }
      }
    };

    if (el.offsetWidth > 0) {
      checkWidthAndMedia(el.offsetWidth);
    }

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          checkWidthAndMedia(entry.contentRect.width);
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [src, hasError, isFullscreen, isThisVideoInPip]);

  const isMini = isFloatingPip;
  const isCompact = !isFloatingPip && containerWidth < 420;
  const isVeryCompact = !isFloatingPip && containerWidth < 320;
  const isTiny = !isFloatingPip && containerWidth < 230;

  // Reset states only when src changes (never on autoPlay/initialTime/PiP position updates)
  useEffect(() => {
    setIsMediaReady(false);
    setVideoDimensions(null);
    setDuration(0);
    setBufferedEnd(0);
    if (!isFloatingPip) {
      setHasError(false);
      setHasStarted(autoPlay || initialTime > 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const currentTimeRef = useRef(currentTime);
  const isPlayingRef = useRef(isPlaying);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const playbackRateRef = useRef(playbackRate);
  const isLoopingRef = useRef(isLooping);
  const appliedInitialSrcRef = useRef<string | null>(null);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    isLoopingRef.current = isLooping;
  }, [isLooping]);

  // Video event handlers
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src || isThisVideoInPip) return;

    if (appliedInitialSrcRef.current !== src) {
      appliedInitialSrcRef.current = src;
      video.volume = initialVolume !== undefined ? initialVolume : volumeRef.current;
      video.muted = initialMuted !== undefined ? initialMuted : isMutedRef.current;
      video.playbackRate = initialPlaybackRate !== undefined ? initialPlaybackRate : playbackRateRef.current;
      video.loop = initialLoop !== undefined ? initialLoop : isLoopingRef.current;
    } else {
      video.volume = volumeRef.current;
      video.muted = isMutedRef.current;
      video.playbackRate = playbackRateRef.current;
      video.loop = isLoopingRef.current;
    }

    const isLocalSrc =
      src.startsWith("blob:") || src.startsWith("data:") || src.startsWith("luno-asset:");
    let metadataReadyTimer: ReturnType<typeof setTimeout> | null = null;
    let readyNotified = false;

    const markReady = () => {
      if (metadataReadyTimer) {
        clearTimeout(metadataReadyTimer);
        metadataReadyTimer = null;
      }
      setIsMediaReady(true);
      if (!readyNotified) {
        readyNotified = true;
        if (onReadyRef.current) onReadyRef.current();
      }
    };

    const syncMetadataAndReadiness = () => {
      if (video.duration && !isNaN(video.duration) && isFinite(video.duration)) {
        setDuration(video.duration);
      }
      const targetTime =
        initialTime && initialTime > 0 && currentTimeRef.current <= 0.1
          ? initialTime
          : currentTimeRef.current;
      if (targetTime > 0 && Math.abs(video.currentTime - targetTime) > 0.5) {
        try {
          video.currentTime = targetTime;
          setCurrentTime(targetTime);
        } catch {
          /* ignore if not seekable yet */
        }
      }
      if (isPlayingRef.current || autoPlay) {
        safePlay(video);
      }
      if (video.videoWidth && video.videoHeight) {
        setVideoDimensions({ width: video.videoWidth, height: video.videoHeight });
        if (onLoadedMetadataRef.current) {
          onLoadedMetadataRef.current({
            width: video.videoWidth,
            height: video.videoHeight,
            duration: video.duration || 0,
          });
        }
      }
      if (video.readyState >= 2 || !video.paused || video.currentTime > 0) {
        markReady();
      } else if (video.readyState >= 1 && !metadataReadyTimer) {
        // Metadata is loaded (readyState === 1) while browser paused frame 1 decoding
        // (e.g. preload="metadata", background tab, or multi-video contention).
        metadataReadyTimer = setTimeout(() => {
          metadataReadyTimer = null;
          if (video.readyState >= 1) {
            markReady();
          }
        }, isLocalSrc ? 500 : 900);
      }
    };

    const handleLoadedMetadata = () => {
      syncMetadataAndReadiness();
    };

    const handleLoadedData = () => {
      markReady();
    };

    const handleCanPlay = () => {
      markReady();
    };

    const handleCanPlayThrough = () => {
      markReady();
    };

    const handleSuspend = () => {
      if (video.readyState >= 1) {
        markReady();
      }
    };

    const handleTimeUpdate = () => {
      if (!readyNotified && (video.readyState >= 2 || video.currentTime > 0 || !video.paused)) {
        markReady();
      }
      if (!isSeekingRef.current) {
        setCurrentTime(video.currentTime);
      }
      if (video.buffered.length > 0) {
        setBufferedEnd(video.buffered.end(video.buffered.length - 1));
      }
      if (onPipTimeUpdateRef.current) {
        onPipTimeUpdateRef.current(video.currentTime, !video.paused);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsControlsVisible(true);
      if (onPipTimeUpdateRef.current) {
        onPipTimeUpdateRef.current(video.currentTime, false);
      }
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setHasStarted(true);
      if (video.readyState >= 1 || !video.paused) {
        markReady();
      }
      if (onPipTimeUpdateRef.current) {
        onPipTimeUpdateRef.current(video.currentTime, true);
      }
    };

    const handlePlaying = () => {
      markReady();
    };

    const handlePause = () => {
      setIsPlaying(false);
      setIsControlsVisible(true);
      if (onPipTimeUpdateRef.current) {
        onPipTimeUpdateRef.current(video.currentTime, false);
      }
    };

    const handleError = () => {
      const err = video.error;
      console.warn("VideoPlayer error loading src:", src, "code:", err?.code, "message:", err?.message);
      if (metadataReadyTimer) {
        clearTimeout(metadataReadyTimer);
        metadataReadyTimer = null;
      }
      setHasError(true);
      if (onErrorRef.current) onErrorRef.current();
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("loadeddata", handleLoadedData);
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("canplaythrough", handleCanPlayThrough);
    video.addEventListener("suspend", handleSuspend);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("play", handlePlay);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("pause", handlePause);
    video.addEventListener("error", handleError);

    if (video.readyState >= 1) {
      syncMetadataAndReadiness();
    } else if (autoPlay || isPlayingRef.current) {
      safePlay(video);
    }

    return () => {
      if (metadataReadyTimer) {
        clearTimeout(metadataReadyTimer);
        metadataReadyTimer = null;
      }
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("loadeddata", handleLoadedData);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("canplaythrough", handleCanPlayThrough);
      video.removeEventListener("suspend", handleSuspend);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("error", handleError);
    };
  }, [src, autoPlay, initialTime, initialVolume, initialMuted, initialPlaybackRate, initialLoop, isFullscreen, isThisVideoInPip]);

  // Auto-hide controls when mouse is inactive during playback
  const resetHideTimer = useCallback(() => {
    setIsControlsVisible(true);
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
    }
    if (isPlaying) {
      hideControlsTimerRef.current = setTimeout(() => {
        setIsControlsVisible(false);
      }, 2500);
    }
  }, [isPlaying]);

  // Fullscreen toggle handler
  const toggleFullscreen = useCallback(async () => {
    const container = playerWrapperRef.current;
    if (!container) return;

    const electronAPI = (window as unknown as {
      electronAPI?: {
        setFullScreen?: (flag: boolean) => void;
      };
    }).electronAPI;

    const isNativeFs = Boolean(
      document.fullscreenElement ||
      (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
    );

    const wasPlaying = isPlayingRef.current || (videoRef.current && !videoRef.current.paused);
    if (videoRef.current) {
      currentTimeRef.current = videoRef.current.currentTime;
      isPlayingRef.current = !videoRef.current.paused || isPlayingRef.current;
    }

    if (!isFullscreen && !isNativeFs) {
      const req =
        container.requestFullscreen ||
        (container as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen;

      if (req) {
        try {
          if (electronAPI?.setFullScreen) {
            electronAPI.setFullScreen(true);
          }
          await req.call(container);
          setIsFullscreen(true);
          if (wasPlaying && videoRef.current && videoRef.current.paused) {
            safePlay(videoRef.current);
          }
          resetHideTimer();
          return;
        } catch (err) {
          console.warn("Native fullscreen request rejected, using overlay fallback:", err);
        }
      }

      // Overlay fallback if native fullscreen is not supported or failed
      setIsFullscreen(true);
      if (wasPlaying && videoRef.current && videoRef.current.paused) {
        safePlay(videoRef.current);
      }
    } else {
      if (electronAPI?.setFullScreen) {
        electronAPI.setFullScreen(false);
      }
      try {
        if (
          document.fullscreenElement ||
          (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
        ) {
          const exit =
            document.exitFullscreen ||
            (document as unknown as { webkitExitFullscreen?: () => Promise<void> }).webkitExitFullscreen;
          if (exit) {
            await exit.call(document);
          }
        }
      } catch (err) {
        console.warn("Exit fullscreen error:", err);
      }
      setIsFullscreen(false);
      if (wasPlaying && videoRef.current && videoRef.current.paused) {
        safePlay(videoRef.current);
      }
    }
    resetHideTimer();
  }, [isFullscreen, resetHideTimer]);

  // Sync fullscreen change listener and handle ESC key
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isNativeFs = Boolean(
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
      );
      if (!isNativeFs && isFullscreen) {
        const electronAPI = (window as unknown as {
          electronAPI?: {
            setFullScreen?: (flag: boolean) => void;
          };
        }).electronAPI;
        if (electronAPI?.setFullScreen) {
          electronAPI.setFullScreen(false);
        }
        setIsFullscreen(false);
      } else if (isNativeFs && !isFullscreen) {
        setIsFullscreen(true);
      }

      // Maintain playback across fullscreen state changes
      if (isPlayingRef.current && videoRef.current && videoRef.current.paused) {
        safePlay(videoRef.current);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isFullscreen) {
          e.preventDefault();
          void toggleFullscreen();
        } else if (isFloatingPip) {
          e.preventDefault();
          if (onPipClose) {
            onPipClose();
          } else {
            videoPipStore.close();
          }
        }
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleGlobalKeyDown);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [isFullscreen, isFloatingPip, toggleFullscreen, onPipClose]);

  // Toggle Global In-App Picture-in-Picture
  const togglePiP = useCallback(() => {
    if (isFloatingPip) {
      if (onPipReturn) {
        onPipReturn(currentTimeRef.current, isPlayingRef.current);
      } else {
        videoPipStore.close();
      }
      return;
    }

    if (isThisVideoInPip) {
      // return to note
      if (videoRef.current && activePip) {
        videoRef.current.currentTime = activePip.currentTime;
        setCurrentTime(activePip.currentTime);
        if (activePip.isPlaying) {
          safePlay(videoRef.current);
          setIsPlaying(true);
        }
      }
      videoPipStore.close();
      return;
    }

    // Activate global PiP
    const video = videoRef.current;
    const curTime = video ? video.currentTime : currentTime;
    const playing = isPlaying;
    const vWidth = video?.videoWidth || videoDimensions?.width;
    const vHeight = video?.videoHeight || videoDimensions?.height;
    if (video) video.pause();
    setIsPlaying(false);

    videoPipStore.set({
      id: `${noteId || ""}_${effectiveId}`,
      instanceId: effectiveId,
      src,
      title,
      currentTime: curTime,
      duration,
      isPlaying: playing,
      playbackRate,
      volume,
      isMuted,
      isLooping,
      noteId,
      pos: pipPos,
      videoWidth: vWidth,
      videoHeight: vHeight,
      containerWidth: width || null,
    });
  }, [
    isFloatingPip,
    onPipReturn,
    isThisVideoInPip,
    activePip,
    currentTime,
    isPlaying,
    src,
    title,
    duration,
    playbackRate,
    volume,
    isMuted,
    isLooping,
    noteId,
    effectiveId,
    pipPos,
    videoDimensions,
    width,
  ]);

  // Pointer drag handlers for In-App PiP Window
  const handlePipHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;

    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const el = playerWrapperRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const curX = pipPos ? pipPos.x : rect.left;
    const curY = pipPos ? pipPos.y : rect.top;

    isDraggingPipRef.current = true;
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: curX,
      initialY: curY,
    };
  };

  const handlePipHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPipRef.current) return;
    e.preventDefault();

    const deltaX = e.clientX - dragStartRef.current.startX;
    const deltaY = e.clientY - dragStartRef.current.startY;

    const newX = dragStartRef.current.initialX + deltaX;
    const newY = dragStartRef.current.initialY + deltaY;

    const el = playerWrapperRef.current;
    const width = el ? el.offsetWidth : 380;
    const height = el ? el.offsetHeight : 240;
    const maxX = Math.max(10, window.innerWidth - width - 10);
    const maxY = Math.max(10, window.innerHeight - height - 10);

    const nextPos = {
      x: Math.max(10, Math.min(maxX, newX)),
      y: Math.max(10, Math.min(maxY, newY)),
    };
    setPipPos(nextPos);
    if (onPipPosChange) {
      onPipPosChange(nextPos);
    }
  };

  const handlePipHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingPipRef.current) {
      isDraggingPipRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch { /* ignore */ }
    }
  };

  const handleMouseMove = () => {
    resetHideTimer();
  };

  const handleMouseLeave = () => {
    if (!isSeeking) {
      setIsControlsVisible(false);
    }
    setHoverTime(null);
    setHoverPosition(null);
  };

  // Play / Pause toggle
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
      setSplashState("pause");
      setTimeout(() => setSplashState(null), 500);
    } else {
      setHasStarted(true);
      if (duration > 0 && (video.currentTime >= duration || video.ended)) {
        video.currentTime = 0;
        setCurrentTime(0);
      }
      Promise.resolve(video.play())
        .then(() => {
          setIsPlaying(true);
          setSplashState("play");
          setTimeout(() => setSplashState(null), 500);
        })
        .catch((err) => {
          console.warn("Video play error:", err);
          setIsPlaying(false);
        });
    }
    resetHideTimer();
  }, [isPlaying, duration, resetHideTimer]);

  // Debounce single click vs double click on video to prevent pausing on double click
  const videoClickTimerRef = useRef<number | null>(null);

  const handleVideoClick = useCallback(() => {
    if (videoClickTimerRef.current) {
      clearTimeout(videoClickTimerRef.current);
      videoClickTimerRef.current = null;
      return;
    }
    videoClickTimerRef.current = window.setTimeout(() => {
      videoClickTimerRef.current = null;
      togglePlay();
    }, 250);
  }, [togglePlay]);

  const handleVideoDoubleClick = useCallback(() => {
    if (videoClickTimerRef.current) {
      clearTimeout(videoClickTimerRef.current);
      videoClickTimerRef.current = null;
    }
    void toggleFullscreen();
  }, [toggleFullscreen]);

  useEffect(() => {
    return () => {
      if (videoClickTimerRef.current) {
        clearTimeout(videoClickTimerRef.current);
      }
    };
  }, []);

  // Scrubbing & Seeking
  const handleSeek = (clientX: number) => {
    const bar = progressBarRef.current;
    const video = videoRef.current;
    if (!bar || !video || !duration || duration <= 0) return;

    const rect = bar.getBoundingClientRect();
    const percent = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const newTime = percent * duration;
    setCurrentTime(newTime);
    video.currentTime = newTime;
  };

  const handleBarMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar || !duration || duration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const percent = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHoverTime(percent * duration);
    setHoverPosition(e.clientX - rect.left);
  };

  // Volume & Mute
  const handleVolumeChange = (newVol: number) => {
    const video = videoRef.current;
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    if (video) {
      video.volume = clamped;
      video.muted = clamped === 0;
    }
    resetHideTimer();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isMuted || volume === 0) {
      const restored = prevVolume > 0 ? prevVolume : 0.8;
      setVolume(restored);
      setIsMuted(false);
      video.muted = false;
      video.volume = restored;
    } else {
      setPrevVolume(volume);
      setVolume(0);
      setIsMuted(true);
      video.muted = true;
    }
    resetHideTimer();
  };

  // Speed Rate
  const handleSpeedChange = () => {
    const rates = [1, 1.25, 1.5, 2];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
    resetHideTimer();
  };

  // Loop toggle
  const toggleLoop = () => {
    const video = videoRef.current;
    const next = !isLooping;
    setIsLooping(next);
    if (video) video.loop = next;
    resetHideTimer();
  };

  // Keyboard Shortcuts inside player
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.key === " " || e.key === "k" || e.key === "K") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (videoRef.current) {
        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
      }
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (videoRef.current) {
        videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 5);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      handleVolumeChange(volume + 0.1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      handleVolumeChange(volume - 0.1);
    } else if (e.key === "m" || e.key === "M") {
      e.preventDefault();
      toggleMute();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      void toggleFullscreen();
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration > 0 ? (bufferedEnd / duration) * 100 : 0;

  if (hasError) {
    const effVideoWidth = videoDimensions?.width || activePip?.videoWidth;
    const effVideoHeight = videoDimensions?.height || activePip?.videoHeight;
    const effRatio = effVideoWidth && effVideoHeight ? effVideoWidth / effVideoHeight : 16 / 9;
    const fileNameFromSrc = (dataRelativeSrc || src || "").split("/").pop()?.split("\\").pop();
    const rawDisplayFileName = title || (fileNameFromSrc && !fileNameFromSrc.startsWith("blob:") && !fileNameFromSrc.startsWith("data:") ? decodeURIComponent(fileNameFromSrc) : undefined);
    const displayFileName = rawDisplayFileName
      ? formatDisplayFileName(rawDisplayFileName, showFileExtensions)
      : undefined;

    return (
      <div
        className={`relative inline-block max-w-full align-middle ${className}`}
        style={{
          fontFamily: "var(--app-font-family, sans-serif)",
          ...style,
          width: width ? `${width}px` : effVideoWidth ? `${effVideoWidth}px` : "100%",
          maxWidth: "100%",
        }}
      >
        <div
          className="flex flex-col items-center justify-center gap-3 p-4 sm:p-6 text-center rounded-xl border border-border/70 bg-muted/20 dark:bg-card/40 max-w-full overflow-hidden select-none"
          style={{
            aspectRatio: width ? undefined : `${effRatio}`,
            minHeight: "220px",
            maxHeight: "calc(100vh - 220px)",
            width: "100%",
          }}
        >
          <VideoOff className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 stroke-[1.5] text-muted-foreground/70" />
          <div className="flex flex-col items-center gap-1 text-center max-w-full px-2 overflow-hidden">
            {displayFileName ? (
              <>
                <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-full">
                  {displayFileName}
                </p>
                <div className="flex items-center gap-2 text-[11px] sm:text-xs text-muted-foreground truncate max-w-full">
                  <span>{t("editor.videoUnsupported")}</span>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-full">
                  {t("editor.videoLoadError")}
                </p>
                <div className="flex items-center gap-2 text-[11px] sm:text-xs text-muted-foreground truncate max-w-full">
                  <span>{t("editor.videoUnsupported")}</span>
                </div>
              </>
            )}
          </div>
          {onOpenInSystemApp && (
            <Button
              type="button"
              variant="outline"
              className="text-xs gap-1.5 cursor-pointer mt-1 h-8 px-3 shrink-0"
              onClick={onOpenInSystemApp}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t("editor.openInDefaultApp")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const isVideoLoading = !hasError && (Boolean(isLoading) || !src || !isMediaReady);
  const isLocalSrc = Boolean(
    src && (src.startsWith("blob:") || src.startsWith("data:") || src.startsWith("luno-asset:"))
  );

  const fileNameFromSrc = (dataRelativeSrc || src || "").split("/").pop()?.split("\\").pop();
  const rawLoadingFileName =
    title ||
    (fileNameFromSrc && !fileNameFromSrc.startsWith("blob:") && !fileNameFromSrc.startsWith("data:")
      ? (() => {
          try {
            return decodeURIComponent(fileNameFromSrc);
          } catch {
            return fileNameFromSrc;
          }
        })()
      : undefined);
  const loadingDisplayFileName = rawLoadingFileName
    ? formatDisplayFileName(rawLoadingFileName, showFileExtensions)
    : undefined;
  const effectiveFormatLabel = formatLabel || t("fileFormats.videoFile");
  const loadingTitle = loadingDisplayFileName || effectiveFormatLabel;
  const loadingSubtitle =
    [
      loadingDisplayFileName ? effectiveFormatLabel : null,
      !fitContainer && fileSize != null ? formatFileSize(fileSize) : null,
    ]
      .filter(Boolean)
      .join(" • ") || (!loadingDisplayFileName ? t("common.loading") : "");
  const VideoFileIcon = getToolbarIcon("fileVideo", appSettings?.settings?.iconPack || "lucide");

  // Determine computed style for draggable In-App PiP or Canvas container-fill mode
  const computedWrapperStyle: React.CSSProperties | undefined = isFullscreen
    ? undefined
    : isFloatingPip
    ? {
        position: "fixed",
        left: pipPos ? `${pipPos.x}px` : undefined,
        top: pipPos ? `${pipPos.y}px` : undefined,
        bottom: pipPos ? undefined : "24px",
        right: pipPos ? undefined : "24px",
        zIndex: 45,
        width: "380px",
        maxWidth: "calc(100vw - 32px)",
        minHeight: isVideoLoading && !videoDimensions ? "214px" : undefined,
      }
    : fitContainer
    ? {
        ...style,
        width: "100%",
        height: "100%",
        maxWidth: "100%",
        maxHeight: "100%",
      }
    : isVideoLoading && !videoDimensions
    ? {
        ...style,
        width: width ? `${width}px` : "480px",
        maxWidth: "100%",
        aspectRatio: "16 / 9",
        minHeight: width && width < 300 ? "140px" : "220px",
      }
    : {
        ...style,
        width: width ? `${width}px` : "fit-content",
        maxWidth: "100%",
      };

  const playerWrapperStyle: React.CSSProperties = {
    fontFamily: "var(--app-font-family, sans-serif)",
    ...computedWrapperStyle,
  };

  const dynamicVideoRadiusCls = isFullscreen || fitContainer ? "!rounded-none" : "rounded-xl";

  // The core player JSX
  const playerContent = (
    <ContextMenu>
      <ContextMenuTrigger asChild onContextMenu={(e) => e.stopPropagation()}>
        <div
          ref={playerWrapperRef}
          data-video-player="true"
          data-video-loading={isVideoLoading ? "true" : undefined}
          data-floating-pip={isFloatingPip ? "true" : undefined}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onMouseEnter={handleMouseMove}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={playerWrapperStyle}
          className={`relative ${fitContainer && !isFullscreen && !isFloatingPip ? "flex items-center justify-center w-full h-full" : "inline-block"} max-w-full ${dynamicVideoRadiusCls} overflow-hidden border border-border/80 shadow-sm ${
            isVideoLoading ? (fitContainer ? "bg-transparent" : "bg-card") : "bg-muted/20 dark:bg-black"
          } select-none outline-none group/player ${
        isFullscreen
          ? `!fixed !inset-0 !z-[90] !w-screen !h-screen !max-w-none !max-h-none !rounded-none !border-none !shadow-none !m-0 !p-0 flex flex-col items-center justify-center ${
              isVideoLoading ? "bg-background" : "bg-black"
            }`
          : isFloatingPip
          ? `!fixed !z-[45] border border-border ${isVideoLoading ? "bg-card" : "bg-black"} rounded-2xl shadow-lg`
          : ""
      } ${className}`}
    >
      {/* PiP Top Bar: File Name WITHOUT Background & with subtle drop-shadow */}
      {isMini && (
        <div
          onPointerDown={handlePipHeaderPointerDown}
          onPointerMove={handlePipHeaderPointerMove}
          onPointerUp={handlePipHeaderPointerUp}
          onPointerCancel={() => {
            isDraggingPipRef.current = false;
          }}
          onLostPointerCapture={() => {
            isDraggingPipRef.current = false;
          }}
          className="absolute top-2 left-2 right-2 z-40 flex items-center justify-between pointer-events-auto select-none touch-none cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-1.5 truncate max-w-[240px]">
            <GripHorizontal className="h-3.5 w-3.5 text-white/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] shrink-0" />
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="truncate text-[11px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] cursor-default"
                >
                  {formattedTitle || t("editor.videoPip")}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs max-w-xs break-all">
                {formattedTitle || t("editor.videoPip")}
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex items-center gap-1">
            {/* Return to Note Button with Tooltip (NO title attribute!) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("editor.videoReturnFromPip")}
                  onClick={() => {
                    if (onPipReturn) {
                      onPipReturn(currentTimeRef.current, isPlayingRef.current);
                    } else {
                      videoPipStore.close();
                    }
                  }}
                  className="p-1 rounded-md text-white/80 hover:text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:text-primary"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">
                {t("editor.videoReturnFromPip")}
              </TooltipContent>
            </Tooltip>

            {/* Close Button with Tooltip (NO title attribute!) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("editor.videoCloseFull")}
                  onClick={() => {
                    if (onPipClose) {
                      onPipClose();
                    } else {
                      videoPipStore.close();
                    }
                  }}
                  className="p-1 rounded-md text-white/80 hover:text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">
                {t("editor.videoCloseFull")}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}

      {/* HTML5 Video Element (Native browser controls disabled) */}
      <video
        ref={videoRef}
        src={src || undefined}
        preload={fitContainer || isLocalSrc ? "auto" : "metadata"}
        playsInline
        className={`!m-0 !p-0 block cursor-pointer object-contain transition-opacity duration-200 rounded-xl ${
          isVideoLoading ? "opacity-0 pointer-events-none" : "opacity-100"
        } ${
          isFullscreen
            ? "!w-full !h-full !max-w-full !max-h-screen !rounded-none"
            : isFloatingPip
            ? "!w-full h-auto max-h-[260px] !rounded-2xl"
            : fitContainer
            ? "!w-full !h-full !max-w-full !max-h-full !rounded-none"
            : "max-w-full max-h-[calc(100vh-220px)] h-auto rounded-xl"
        }`}
        style={
          isFullscreen || fitContainer
            ? { width: "100%", height: "100%", maxWidth: "100%", maxHeight: "100%" }
            : {
                width: width ? `${width}px` : "auto",
                maxWidth: "100%",
              }
        }
        onClick={handleVideoClick}
        onDoubleClick={handleVideoDoubleClick}
      />

      {/* File-preview styled Loading Overlay (Matches Canvas PDF / Binary file preview — file icon + title + format/size, no black screen) */}
      {isVideoLoading && !hideLoadingOverlay && (
        fitContainer && !isFullscreen ? (
          <div
            data-video-loading-placeholder="true"
            className="absolute inset-0 z-20 flex h-full w-full flex-col items-center justify-center gap-2 bg-muted/25 px-3 text-center text-muted-foreground select-none"
          >
            <VideoFileIcon className="h-7 w-7 opacity-75 animate-pulse shrink-0" strokeWidth={1.5} />
            <span className="max-w-full truncate text-[11px] font-medium">
              {loadingTitle}
            </span>
            {loadingSubtitle && (
              <span className="max-w-full truncate text-[10px] opacity-75">
                {loadingSubtitle}
              </span>
            )}
          </div>
        ) : (
          <div
            data-video-loading-placeholder="true"
            className={cn(
              "absolute inset-0 z-20 flex h-full w-full flex-col items-center justify-center gap-2.5 p-4 sm:p-6 text-center text-muted-foreground select-none",
              isFullscreen ? "bg-background" : "bg-muted/20 dark:bg-card/40"
            )}
          >
            <VideoFileIcon
              className={cn(
                "shrink-0 stroke-[1.5] text-muted-foreground/70 animate-pulse",
                isMini ? "h-6 w-6" : isFullscreen ? "h-9 w-9" : "h-8 w-8"
              )}
              strokeWidth={1.5}
            />
            <div className="flex flex-col items-center gap-1 text-center max-w-full px-2 min-w-0">
              <p className="text-sm font-semibold text-foreground truncate max-w-full">
                {loadingTitle}
              </p>
              {loadingSubtitle && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground truncate max-w-full">
                  <span className="truncate">{loadingSubtitle}</span>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* Center Splash Icon Animation (Play / Pause feedback) */}
      {splashState && !isVideoLoading && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
          <div className="h-12 w-12 rounded-full bg-black/60 text-white flex items-center justify-center animate-in zoom-in-50 fade-out-0 duration-500 shadow-md border border-white/20">
            {splashState === "play" ? (
              <Play className="h-6 w-6 fill-current ml-0.5" />
            ) : (
              <Pause className="h-6 w-6 fill-current" />
            )}
          </div>
        </div>
      )}

      {/* Center Play Button (Shown ONLY before video starts playing and after loading completes) */}
      {!hasStarted && !isVideoLoading && (
        <div
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center z-20 bg-black/20 hover:bg-black/30 transition-colors cursor-pointer"
        >
          <button
            type="button"
            className={`${
              isMini || isCompact ? "h-10 w-10" : "h-12 w-12"
            } rounded-full bg-primary text-primary-foreground shadow-md flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer border border-primary-foreground/20 focus:outline-none`}
          >
            <Play className={`${isMini || isCompact ? "h-4 w-4" : "h-5 w-5"} fill-current ml-0.5`} />
          </button>
        </div>
      )}

      {/* Floating Custom Control Bar - Shown ONLY after video has started, NO blur */}
      {hasStarted && !isVideoLoading && (
        <div
          className={`absolute z-30 transition-all duration-300 ${
            isMini ? "bottom-2 left-2 right-2" : "bottom-2.5 left-2.5 right-2.5"
          } ${
            isControlsVisible || isSeeking
              ? "opacity-100 translate-y-0 pointer-events-auto"
              : "opacity-0 translate-y-2 pointer-events-none"
          }`}
        >
          <div
            className={`flex items-center rounded-xl border border-border/80 bg-card text-card-foreground transition-colors ${
              isMini
                ? "px-2 py-1 gap-1.5 shadow-none"
                : isTiny
                ? "px-1.5 py-1 gap-1 shadow-sm"
                : isVeryCompact
                ? "px-2 py-1 gap-1.5 shadow-sm"
                : isCompact
                ? "px-2.5 py-1.5 gap-1.5 shadow-sm"
                : "px-3 py-1.5 gap-2 sm:gap-2.5 shadow-sm"
            }`}
          >
            {/* Play / Pause Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={togglePlay}
                  className={`${
                    isMini || isCompact ? "h-6 w-6" : "h-7 w-7"
                  } rounded-full bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 flex items-center justify-center transition-transform active:scale-95 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                >
                  {isPlaying ? (
                    <Pause className={isMini || isCompact ? "h-3 w-3 fill-current" : "h-3.5 w-3.5 fill-current"} />
                  ) : (
                    <Play className={isMini || isCompact ? "h-3 w-3 fill-current ml-0.5" : "h-3.5 w-3.5 fill-current ml-0.5"} />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                {isPlaying ? t("editor.videoPause") : t("editor.videoPlay")}
              </TooltipContent>
            </Tooltip>

            {/* Volume & Hover Slider */}
            {!isTiny && (
              <div className="group/vol flex items-center gap-1 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`${
                        isMini || isCompact ? "h-6 w-6" : "h-7 w-7"
                      } rounded-md text-muted-foreground hover:text-primary flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:text-primary`}
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className={isMini || isCompact ? "h-3 w-3" : "h-4 w-4"} />
                      ) : volume < 0.5 ? (
                        <Volume1 className={isMini || isCompact ? "h-3 w-3" : "h-4 w-4"} />
                      ) : (
                        <Volume2 className={isMini || isCompact ? "h-3 w-3" : "h-4 w-4"} />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {isMuted ? t("editor.videoUnmute") : t("editor.videoMute")}
                  </TooltipContent>
                </Tooltip>

                {/* Volume Slider on Hover */}
                {!isVeryCompact && (
                  <VolumeHoverSlider
                    volume={volume}
                    isMuted={isMuted}
                    onVolumeChange={handleVolumeChange}
                    compact={isMini}
                  />
                )}
              </div>
            )}

            {/* Time Display (Interface Font, No Mono!) */}
            <div className={`tabular-nums text-muted-foreground shrink-0 select-none ${isMini || isCompact ? "text-[10px]" : "text-[11px]"}`}>
              <span className="text-foreground font-medium">{formatTime(currentTime)}</span>
              {!isVeryCompact && (
                <>
                  <span className="mx-0.5 opacity-50">/</span>
                  <span>{formatTime(duration)}</span>
                </>
              )}
            </div>

            {/* Scrubber Progress Bar */}
            <div
              ref={progressBarRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsSeeking(true);
                handleSeek(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSeek(e.clientX);
                handleBarMouseMove(e);
              }}
              onPointerUp={() => setIsSeeking(false)}
              onMouseMove={handleBarMouseMove}
              onMouseLeave={() => {
                setHoverTime(null);
                setHoverPosition(null);
              }}
              className="group/bar relative flex-1 min-w-[20px] h-4 flex items-center cursor-pointer touch-none select-none mx-1"
            >
              {/* Hover Timestamp Tooltip */}
              {hoverTime !== null && hoverPosition !== null && (
                <div
                  className="absolute bottom-5 z-10 -translate-x-1/2 px-1.5 py-0.5 rounded bg-popover text-popover-foreground border border-border text-[10px] font-medium shadow-md pointer-events-none tabular-nums"
                  style={{ left: `${hoverPosition}px` }}
                >
                  {formatTime(hoverTime)}
                </div>
              )}

              {/* Progress Background Track */}
              <div className="relative w-full rounded-full bg-muted-foreground/20 overflow-hidden transition-all duration-150 h-1 group-hover/bar:h-1.5">
                {/* Buffered Progress */}
                <div
                  className="absolute left-0 top-0 bottom-0 bg-muted-foreground/35 transition-all"
                  style={{ width: `${bufferedPercent}%` }}
                />
                {/* Played Progress */}
                <div
                  className="absolute left-0 top-0 bottom-0 bg-primary transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Scrubber Head Thumb */}
              <div
                className="absolute rounded-full bg-primary border-2 border-card shadow-md scale-0 group-hover/bar:scale-100 transition-transform duration-150 h-2.5 w-2.5 -ml-1"
                style={{ left: `${progressPercent}%` }}
              />
            </div>

            {/* Right Action Buttons */}
            <div className={`flex items-center shrink-0 ${isMini || isCompact ? "gap-1" : "gap-1.5 sm:gap-2"}`}>
              {/* Playback Rate (Shown in floating player or when width >= 420px) */}
              {(isMini || !isCompact) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleSpeedChange}
                      className={`${
                        isMini ? "h-6 px-1 text-[10px]" : "h-7 px-1.5 text-[11px]"
                      } font-semibold rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        playbackRate !== 1
                          ? "text-primary hover:text-primary"
                          : "text-muted-foreground hover:text-primary"
                      }`}
                    >
                      {playbackRate}x
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {t("editor.videoSpeed")}
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Loop Toggle (Shown in floating player or when width >= 340px) */}
              {(isMini || containerWidth >= 340) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleLoop}
                      className={`${
                        isMini || isCompact ? "h-6 w-6" : "h-7 w-7"
                      } rounded-md flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        isLooping
                          ? "text-primary hover:text-primary"
                          : "text-muted-foreground hover:text-primary"
                      }`}
                    >
                      <Repeat className={isMini || isCompact ? "h-3 w-3" : "h-3.5 w-3.5"} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {t("editor.videoLoop")}
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Picture-in-Picture (Shown only in inline/editor player when !isTiny and not floating PiP) */}
              {!isFloatingPip && !isTiny && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={togglePiP}
                      className={`${
                        isCompact ? "h-6 w-6" : "h-7 w-7"
                      } rounded-md flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        isThisVideoInPip
                          ? "text-primary hover:text-primary"
                          : "text-muted-foreground hover:text-primary"
                      }`}
                    >
                      <PictureInPicture2 className={isCompact ? "h-3 w-3" : "h-3.5 w-3.5"} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {t("editor.videoPip")}
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Fullscreen Toggle */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    className={`${
                      isMini || isCompact ? "h-6 w-6" : "h-7 w-7"
                    } rounded-md text-muted-foreground hover:text-primary flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:text-primary`}
                  >
                    {isFullscreen ? (
                      <Minimize className={isMini || isCompact ? "h-3 w-3" : "h-4 w-4"} />
                    ) : (
                      <Maximize className={isMini || isCompact ? "h-3 w-3" : "h-4 w-4"} />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {isFullscreen
                    ? t("editor.videoExitFullscreen")
                    : t("editor.videoFullscreen")}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      )}
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent className="w-56 rounded-xl">
      <ContextMenuItem onClick={togglePlay} className="gap-2.5">
        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        <span>{isPlaying ? (t("editor.videoPause")) : (t("editor.videoPlay"))}</span>
      </ContextMenuItem>

      <ContextMenuItem
        onClick={() => {
          if (onViewFull) onViewFull();
          else void toggleFullscreen();
        }}
        className="gap-2.5"
      >
        <Maximize2 className="h-4 w-4" />
        <span>{t("editor.videoViewFull")}</span>
      </ContextMenuItem>

      {!isFloatingPip && (
        <ContextMenuItem onClick={togglePiP} className="gap-2.5">
          <PictureInPicture2 className="h-4 w-4" />
          <span>{t("editor.videoPip")}</span>
        </ContextMenuItem>
      )}

      <ContextMenuItem onClick={toggleMute} className="gap-2.5">
        {isMuted || volume === 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        <span>{isMuted || volume === 0 ? (t("editor.videoUnmute")) : (t("editor.videoMute"))}</span>
      </ContextMenuItem>

      <ContextMenuItem
        onClick={toggleLoop}
        className={`gap-2.5 cursor-pointer py-1.5 px-3 rounded-lg text-[13px] flex items-center justify-between ${
          isLooping
            ? "bg-primary/15 text-primary font-semibold data-[highlighted]:bg-primary/[0.18] hover:bg-primary/[0.18]"
            : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Repeat className={`h-4 w-4 shrink-0 ${isLooping ? "text-primary" : ""}`} />
          <span>{t("editor.videoLoop")}</span>
        </div>
        {isLooping && <Check className="h-4 w-4 stroke-[2.5] text-primary shrink-0" />}
      </ContextMenuItem>

      <ContextMenuSub>
        <ContextMenuSubTrigger className="gap-2.5">
          <Gauge className="h-4 w-4" />
          <span>{t("editor.videoSpeed")} ({playbackRate}x)</span>
        </ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-36 rounded-xl">
          {[1, 1.25, 1.5, 2].map((rate) => (
            <ContextMenuCheckboxItem
              key={rate}
              checked={playbackRate === rate}
              onClick={() => {
                setPlaybackRate(rate);
                if (videoRef.current) videoRef.current.playbackRate = rate;
              }}
            >
              {rate}x {rate === 1 && `(${t("editor.speedNormal")})`}
            </ContextMenuCheckboxItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuSeparator />

      <ContextMenuItem
        onClick={() => {
          if (onOpenInSystemApp) onOpenInSystemApp();
          else void openMediaFileInSystemApp(src, dataRelativeSrc);
        }}
        className="gap-2.5"
      >
        <ExternalLink className="h-4 w-4" />
        <span>{t("editor.openInDefaultApp")}</span>
      </ContextMenuItem>

      <ContextMenuItem
        onClick={() => void revealMediaFileInFolder(src, dataRelativeSrc)}
        className="gap-2.5"
      >
        <FolderOpen className="h-4 w-4" />
        <span>{t("editor.revealInFolder")}</span>
      </ContextMenuItem>

      <ContextMenuSub>
        <ContextMenuSubTrigger className="gap-2.5">
          <LinkIcon className="h-4 w-4" />
          <span>{t("editor.copyVideoPath")}</span>
        </ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-48 rounded-xl">
          <ContextMenuItem
            onClick={() => {
              void copyMediaPath(src, dataRelativeSrc, "relative", {
                title: t("editor.copiedRelativePath"),
              });
            }}
            className="gap-2.5 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            <span>{t("editor.copyRelativePath")}</span>
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => {
              void copyMediaPath(src, dataRelativeSrc, "full", {
                title: t("editor.copiedAbsolutePath"),
              });
            }}
            className="gap-2.5 cursor-pointer"
          >
            <Folder className="h-4 w-4" />
            <span>{t("editor.copyAbsolutePath")}</span>
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuItem onClick={() => downloadMediaFile(src, title || "video.mp4")} className="gap-2.5">
        <Download className="h-4 w-4" />
        <span>{t("editor.downloadVideo")}</span>
      </ContextMenuItem>

      {Boolean(width && onResetSize) && (
        <ContextMenuItem onClick={onResetSize} className="gap-2.5">
          <RotateCcw className="h-4 w-4" />
          <span>{t("editor.videoResetSize")}</span>
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      {onDelete && (
        <ContextMenuItem
          onClick={() => {
            const targetRel = dataRelativeSrc || (!src.startsWith("http") && !src.startsWith("blob:") && !src.startsWith("data:") ? src : null);
            const md = targetRel ? `<video src="${targetRel}" controls></video>` : `<video src="${src}" controls></video>`;
            void copyTextToClipboard(md, t("editor.copiedMarkdown"));
            onDelete();
          }}
          className="gap-2.5"
        >
          <Scissors className="h-4 w-4" />
          <span>{t("editor.cut")}</span>
          <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
        </ContextMenuItem>
      )}

      <ContextMenuItem
        onClick={() => {
          const targetRel = dataRelativeSrc || (!src.startsWith("http") && !src.startsWith("blob:") && !src.startsWith("data:") ? src : null);
          const md = targetRel ? `<video src="${targetRel}" controls></video>` : `<video src="${src}" controls></video>`;
          void copyTextToClipboard(md, t("editor.copiedMarkdown"));
        }}
        className="gap-2.5"
      >
        <Copy className="h-4 w-4" />
        <span>{t("editor.copyMarkdown")}</span>
        <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
      </ContextMenuItem>

      {onDelete && (
        <ContextMenuItem
          onClick={onDelete}
          variant="destructive"
          className="gap-2.5 text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          <span>{t("editor.deleteVideo")}</span>
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      )}
    </ContextMenuContent>
  </ContextMenu>
  );

  if (isFloatingPip) {
    return playerContent;
  }

  const effVideoWidth = videoDimensions?.width || activePip?.videoWidth;
  const effVideoHeight = videoDimensions?.height || activePip?.videoHeight;
  const effRatio = effVideoWidth && effVideoHeight ? effVideoWidth / effVideoHeight : 16 / 9;

  return (
    <>
      {isThisVideoInPip ? (
        <div
          ref={originalParentRef}
          className={`relative ${fitContainer ? "block w-full h-full" : "inline-block"} max-w-full align-middle ${className || ""}`}
          style={{
            fontFamily: "var(--app-font-family, sans-serif)",
            ...style,
            width: fitContainer ? "100%" : width ? `${width}px` : "fit-content",
            height: fitContainer ? "100%" : undefined,
            maxWidth: "100%",
          }}
        >
          {/* Placeholder shown in original note location when playing in In-App PiP */}
          <div
            className="flex flex-col items-center justify-center gap-3 p-4 sm:p-6 text-center rounded-xl border border-border/70 bg-muted/20 dark:bg-card/40 max-w-full overflow-hidden select-none"
            style={{
              aspectRatio: `${effRatio}`,
              width: width ? `${width}px` : effVideoWidth ? `${effVideoWidth}px` : "fit-content",
              maxWidth: "100%",
              maxHeight: "calc(100vh - 220px)",
            }}
          >
            <PictureInPicture2 className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 stroke-[1.5] text-muted-foreground/70" />
            <div className="flex flex-col items-center gap-1 text-center max-w-full px-2 overflow-hidden">
              {formattedTitle ? (
                <>
                  <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-full">{formattedTitle}</p>
                  <div className="flex items-center gap-2 text-[11px] sm:text-xs text-muted-foreground truncate max-w-full">
                    <span>{t("editor.videoPlayingInPip")}</span>
                  </div>
                </>
              ) : (
                <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-full">
                  {t("editor.videoPlayingInPip")}
                </p>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs gap-1.5 cursor-pointer mt-1 h-8 px-3 shrink-0"
              onClick={() => {
                if (activePip) {
                  currentTimeRef.current = activePip.currentTime;
                  setCurrentTime(activePip.currentTime);
                  isPlayingRef.current = activePip.isPlaying;
                  if (videoRef.current) {
                    videoRef.current.currentTime = activePip.currentTime;
                    if (activePip.isPlaying) {
                      safePlay(videoRef.current);
                      setIsPlaying(true);
                    }
                  }
                }
                videoPipStore.close();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("editor.videoReturnFromPip")}
            </Button>
          </div>
        </div>
      ) : isFullscreen && !(typeof document !== "undefined" && (document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement)) ? (
        <>
          <div
            ref={originalParentRef}
            className={`relative ${fitContainer ? "block w-full h-full" : "inline-block"} max-w-full align-middle ${className || ""}`}
            style={{
              ...style,
              width: fitContainer ? "100%" : width ? `${width}px` : "fit-content",
              height: fitContainer ? "100%" : undefined,
              maxWidth: "100%",
            }}
          />
          {typeof document !== "undefined" && createPortal(playerContent, document.body)}
        </>
      ) : (
        playerContent
      )}
    </>
  );
};

export const VideoPlayer = React.memo(VideoPlayerComponent);
export default VideoPlayer;
