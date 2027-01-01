import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  GitFork,
  Search,
  Shuffle,
  Link,
  Unlink,
  Tag,
  TagX,
  X,
  ChevronDown,
  ChevronUp,
  Info,
  ImageIcon,
  ImageOff,
} from "@/components/shared/AppIcon";
import type { Note } from "@/hooks/useNotes";
import { buildNoteGraph, wrapNodeText, getNodeBaseRadius, type GraphNode, type GraphEdge } from "@/lib/graphUtils";
import { formatDisplayFileName } from "@/lib/fileIconUtils";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings, FONT_FAMILY_CSS, type AppTheme } from "@/hooks/useAppSettings";
import { resolveAccentHsl } from "@/lib/visualThemeHarmony";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StatusZoomControl } from "@/components/shared/StatusZoomControl";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface RelationsViewProps {
  notes: Note[];
  onSelectNote?: (id: string, node?: GraphNode) => void;
  activeNoteId?: string | null;
  isMobile?: boolean;
}

const DEFAULT_INTERFACE_FONT_FAMILY =
  `'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

function resolveInterfaceFontFamily(
  computed: CSSStyleDeclaration,
  fontFamilyOption?: string
): string {
  const hasBuiltInFont = Boolean(
    fontFamilyOption &&
      Object.prototype.hasOwnProperty.call(FONT_FAMILY_CSS, fontFamilyOption)
  );
  const cssVarFont = computed.getPropertyValue("--app-font-family").trim().replace(/;$/, "");
  const activeDomFont =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-app-font")
      : null;

  if (cssVarFont && (!hasBuiltInFont || !fontFamilyOption || activeDomFont === fontFamilyOption)) {
    return cssVarFont;
  }
  if (hasBuiltInFont && fontFamilyOption) {
    return FONT_FAMILY_CSS[fontFamilyOption];
  }
  if (cssVarFont) {
    return cssVarFont;
  }
  const rootFont = computed.fontFamily?.trim().replace(/;$/, "");
  if (rootFont) {
    return rootFont;
  }
  return DEFAULT_INTERFACE_FONT_FAMILY;
}

interface ParsedHsl {
  h: number;
  s: number;
  l: number;
  raw: string;
}

interface HarmonizedNodePalette {
  noteNodeColor: string;
  dimmedNodeColor: string;
  imageNodeColor: string;
  videoNodeColor: string;
  audioNodeColor: string;
  fileNodeColor: string;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapHue(hue: number): number {
  return ((Math.round(hue) % 360) + 360) % 360;
}

function parsePrimaryHslTriplet(raw: string): ParsedHsl | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
  if (!match) return null;
  return {
    h: wrapHue(parseFloat(match[1])),
    s: clampNumber(parseFloat(match[2]), 0, 100),
    l: clampNumber(parseFloat(match[3]), 0, 100),
    raw: trimmed,
  };
}

function resolvePrimaryColor(
  computed: CSSStyleDeclaration,
  theme: AppTheme | undefined,
  customAccentColor: string | undefined,
  isDark: boolean
): ParsedHsl {
  const domTheme =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-app-theme")
      : null;
  const domCustomAccent =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-custom-accent-color")
      : null;
  const cssPrimary = parsePrimaryHslTriplet(computed.getPropertyValue("--primary"));

  const domMatchesSetting =
    !theme ||
    (domTheme === theme &&
      (theme !== "custom" || !customAccentColor || domCustomAccent === customAccentColor));

  if (cssPrimary && domMatchesSetting) {
    return cssPrimary;
  }

  const resolved = resolveAccentHsl(
    theme || "emerald",
    customAccentColor,
    isDark ? "dark" : "light"
  );
  const effS =
    theme === "custom" && isDark ? Math.min(Math.round(resolved.s) + 5, 100) : Math.round(resolved.s);
  const effL =
    theme === "custom" && isDark
      ? clampNumber(Math.round(resolved.l), 55, 70)
      : Math.round(resolved.l);
  const h = wrapHue(resolved.h);
  return { h, s: effS, l: effL, raw: `${h} ${effS}% ${effL}%` };
}

/**
 * Derives a cohesive, primary-harmonized node palette for Relations graph nodes.
 * Keeps notes and media types visually distinguishable while harmonizing every node color
 * with the active primary/accent color in both light and dark modes.
 */
function deriveHarmonizedNodeColors(primary: ParsedHsl, isDark: boolean): HarmonizedNodePalette {
  const { h, s, l } = primary;
  const isNeutral = s < 12;
  const baseHue = wrapHue(h);

  // Resting Note node: subtle primary-tinted neutral so hovered/selected primary accent pops clearly
  const noteSat = isNeutral ? Math.round(s * 0.5) : clampNumber(Math.round(s * 0.26), 10, 24);
  const noteLight = isDark ? 58 : 50;

  // Image node: primary hue anchor (slightly softer than full-chroma hover accent)
  const imgSat = isNeutral ? Math.round(s) : clampNumber(Math.round(s * 0.78), 18, 76);
  const imgLight = isDark ? clampNumber(Math.round(l + 6), 54, 68) : clampNumber(Math.round(l + 6), 44, 58);

  // File node: analogous +26deg neighbor
  const fileHue = isNeutral ? baseHue : wrapHue(h + 26);
  const fileSat = isNeutral ? Math.round(s * 0.85) : clampNumber(Math.round(s * 0.72), 16, 72);
  const fileLight = isDark ? clampNumber(Math.round(l + 10), 58, 72) : clampNumber(Math.round(l + 2), 42, 55);

  // Video node: analogous -32deg companion
  const videoHue = isNeutral ? baseHue : wrapHue(h - 32);
  const videoSat = isNeutral ? Math.round(s * 0.9) : clampNumber(Math.round(s * 0.76), 16, 74);
  const videoLight = isDark ? clampNumber(Math.round(l + 2), 50, 64) : clampNumber(Math.round(l - 4), 36, 50);

  // Audio node: soft harmonic +56deg companion
  const audioHue = isNeutral ? baseHue : wrapHue(h + 56);
  const audioSat = isNeutral ? Math.round(s * 0.7) : clampNumber(Math.round(s * 0.66), 14, 66);
  const audioLight = isDark ? clampNumber(Math.round(l + 14), 62, 76) : clampNumber(Math.round(l + 10), 48, 60);

  return {
    noteNodeColor: `hsl(${baseHue} ${noteSat}% ${noteLight}%)`,
    dimmedNodeColor: `hsla(${baseHue} ${noteSat}% ${noteLight}% / 0.22)`,
    imageNodeColor: `hsl(${baseHue} ${imgSat}% ${imgLight}%)`,
    videoNodeColor: `hsl(${videoHue} ${videoSat}% ${videoLight}%)`,
    audioNodeColor: `hsl(${audioHue} ${audioSat}% ${audioLight}%)`,
    fileNodeColor: `hsl(${fileHue} ${fileSat}% ${fileLight}%)`,
  };
}

/**
 * Force-directed physics step for graph simulation.
 */
function stepSimulation(
  nodes: GraphNode[],
  edges: GraphEdge[],
  visibleNodeMap: Map<string, boolean>,
  alpha: number,
  draggedNodeId: string | null = null,
  effectiveDegreeMap?: Map<string, number>
) {
  if (alpha <= 0.001 || nodes.length === 0) return;

  const nodeMap = new Map<string, GraphNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));
  const getDegree = (n: GraphNode) =>
    effectiveDegreeMap ? (effectiveDegreeMap.get(n.id) ?? 0) : n.degree;

  // 1. Repulsion between visible node pairs (Stronger for orphan nodes)
  for (let i = 0; i < nodes.length; i++) {
    const n1 = nodes[i];
    if (visibleNodeMap.get(n1.id) === false) continue;

    for (let j = i + 1; j < nodes.length; j++) {
      const n2 = nodes[j];
      if (visibleNodeMap.get(n2.id) === false) continue;

      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const distSq = Math.max(dx * dx + dy * dy, 350);
      const dist = Math.sqrt(distSq);

      const isOrphanPair = getDegree(n1) === 0 || getDegree(n2) === 0;
      const repFactor = isOrphanPair ? 2200 : 1350;
      const force = (alpha * repFactor) / distSq;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;

      if (draggedNodeId !== n1.id) {
        n1.vx -= fx;
        n1.vy -= fy;
      }
      if (draggedNodeId !== n2.id) {
        n2.vx += fx;
        n2.vy += fy;
      }
    }
  }

  // 2. Attraction along edges (Natural spring pull towards idealDist = 115px)
  const idealDist = 115;
  const springStrength = 0.06 * alpha;

  edges.forEach((edge) => {
    const n1 = nodeMap.get(edge.source);
    const n2 = nodeMap.get(edge.target);
    if (!n1 || !n2 || visibleNodeMap.get(n1.id) === false || visibleNodeMap.get(n2.id) === false) return;

    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const displacement = dist - idealDist;
    const force = displacement * springStrength;

    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;

    if (draggedNodeId !== n1.id) {
      n1.vx += fx;
      n1.vy += fy;
    }
    if (draggedNodeId !== n2.id) {
      n2.vx -= fx;
      n2.vy -= fy;
    }
  });

  // 3. Push orphan nodes away from edge lines so they never intersect connection lines
  edges.forEach((edge) => {
    const n1 = nodeMap.get(edge.source);
    const n2 = nodeMap.get(edge.target);
    if (!n1 || !n2 || visibleNodeMap.get(n1.id) === false || visibleNodeMap.get(n2.id) === false) return;

    nodes.forEach((n) => {
      if (visibleNodeMap.get(n.id) === false || n.id === n1.id || n.id === n2.id || getDegree(n) > 0) return;

      const segDx = n2.x - n1.x;
      const segDy = n2.y - n1.y;
      const l2 = segDx * segDx + segDy * segDy;
      if (l2 === 0) return;

      let t = ((n.x - n1.x) * segDx + (n.y - n1.y) * segDy) / l2;
      t = Math.max(0, Math.min(1, t));
      const projX = n1.x + t * segDx;
      const projY = n1.y + t * segDy;

      const dx = n.x - projX;
      const dy = n.y - projY;
      const distSq = Math.max(dx * dx + dy * dy, 150);
      if (distSq < 10000) {
        const dist = Math.sqrt(distSq);
        const lineForce = (alpha * 800) / distSq;
        const fx = (dx / dist) * lineForce;
        const fy = (dy / dist) * lineForce;

        if (draggedNodeId !== n.id) {
          n.vx += fx;
          n.vy += fy;
        }
      }
    });
  });

  // 4. Center Gravity & Damping (gentle inward pull)
  const gravity = 0.006 * alpha;
  nodes.forEach((n) => {
    if (visibleNodeMap.get(n.id) === false) return;

    if (draggedNodeId !== n.id) {
      n.vx -= n.x * gravity;
      n.vy -= n.y * gravity;

      // Friction
      n.vx *= 0.80;
      n.vy *= 0.80;

      n.x += n.vx;
      n.y += n.vy;
    } else {
      n.vx = 0;
      n.vy = 0;
    }
  });
}

export function RelationsView({
  notes,
  onSelectNote,
  activeNoteId,
  isMobile = false,
}: RelationsViewProps) {
  const { t } = useTranslation();
  const { settings } = useAppSettings();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [showOrphans, setShowOrphans] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showImages, setShowImages] = useState(() => {
    try {
      const stored = localStorage.getItem("luno:relations_show_images");
      return stored !== null ? stored === "true" : true;
    } catch {
      return true;
    }
  });

  const handleToggleImages = useCallback(() => {
    setShowImages((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("luno:relations_show_images", String(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(activeNoteId || null);

  // Transform: Pan (x, y) and Zoom (k), with baseFitScale tracking 100% full fit scale
  const baseFitScaleRef = useRef<number>(1.0);
  const transformRef = useRef<{ x: number; y: number; k: number }>({ x: 0, y: 0, k: 1.0 });
  const targetTransformRef = useRef<{ x: number; y: number; k: number }>({ x: 0, y: 0, k: 1.0 });
  const [zoomLevel, setZoomLevel] = useState(1);
  const hasInitialCenteredRef = useRef(false);

  // Per-node hover progress for smooth hover animations
  const hoverProgressMap = useRef<Map<string, number>>(new Map());

  // Graph Simulation State
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);
  const simAnimFrameRef = useRef<number | null>(null);
  const isDraggingCanvasRef = useRef(false);
  const isDraggingNodeRef = useRef<GraphNode | null>(null);
  const dragStartMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hasMovedSignificantlyRef = useRef(false);
  const simulationAlphaRef = useRef(1);
  const wakeLoopRef = useRef<() => void>(() => {});

  // Reheat physics slightly when filters change so nodes gracefully rearrange
  useEffect(() => {
    simulationAlphaRef.current = Math.max(simulationAlphaRef.current, 0.4);
    wakeLoopRef.current();
  }, [showImages, showOrphans]);

  // Animation flag from global app settings
  const enableAnimations = settings?.enableAnimations !== false;

  // Build raw graph data from notes
  const rawGraph = useMemo(() => buildNoteGraph(notes), [notes]);

  // Compute effective degree counting only edges whose endpoints pass the active media filter
  const effectiveDegreeMap = useMemo(() => {
    const degMap = new Map<string, number>();
    const allowedIds = new Set<string>();
    rawGraph.nodes.forEach((node) => {
      if (!showImages && node.nodeType && node.nodeType !== "note") return;
      allowedIds.add(node.id);
      degMap.set(node.id, 0);
    });
    rawGraph.edges.forEach((edge) => {
      if (allowedIds.has(edge.source) && allowedIds.has(edge.target)) {
        degMap.set(edge.source, (degMap.get(edge.source) ?? 0) + 1);
        degMap.set(edge.target, (degMap.get(edge.target) ?? 0) + 1);
      }
    });
    return degMap;
  }, [rawGraph, showImages]);

  // Visible nodes filtered by media toggle and effective unlinked (orphan) status
  const visibleNodeMap = useMemo(() => {
    const map = new Map<string, boolean>();
    rawGraph.nodes.forEach((node) => {
      if (!showImages && node.nodeType && node.nodeType !== "note") {
        map.set(node.id, false);
        return;
      }
      if (!showOrphans && (effectiveDegreeMap.get(node.id) ?? 0) === 0) {
        map.set(node.id, false);
        return;
      }
      map.set(node.id, true);
    });
    return map;
  }, [rawGraph, showOrphans, showImages, effectiveDegreeMap]);

  const noteCount = useMemo(
    () =>
      rawGraph.nodes.filter(
        (n) => (n.nodeType === "note" || !n.nodeType) && visibleNodeMap.get(n.id) !== false
      ).length,
    [rawGraph.nodes, visibleNodeMap]
  );
  const imageCount = useMemo(
    () => rawGraph.nodes.filter((n) => n.nodeType === "image" && visibleNodeMap.get(n.id) !== false).length,
    [rawGraph.nodes, visibleNodeMap]
  );
  const videoCount = useMemo(
    () => rawGraph.nodes.filter((n) => n.nodeType === "video" && visibleNodeMap.get(n.id) !== false).length,
    [rawGraph.nodes, visibleNodeMap]
  );
  const audioCount = useMemo(
    () => rawGraph.nodes.filter((n) => n.nodeType === "audio" && visibleNodeMap.get(n.id) !== false).length,
    [rawGraph.nodes, visibleNodeMap]
  );
  const fileCount = useMemo(
    () => rawGraph.nodes.filter((n) => n.nodeType === "file" && visibleNodeMap.get(n.id) !== false).length,
    [rawGraph.nodes, visibleNodeMap]
  );
  const visibleEdgesCount = useMemo(
    () =>
      rawGraph.edges.filter(
        (edge) => visibleNodeMap.get(edge.source) !== false && visibleNodeMap.get(edge.target) !== false
      ).length,
    [rawGraph.edges, visibleNodeMap]
  );

  const matchedNodes = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    const currentNodes = nodesRef.current.length > 0 ? nodesRef.current : rawGraph.nodes;
    return currentNodes.filter((node) => {
      if (visibleNodeMap.get(node.id) === false) return false;
      return (
        node.title.toLowerCase().includes(q) ||
        node.label.toLowerCase().includes(q) ||
        node.tags?.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, visibleNodeMap, rawGraph]);

  const searchMatchedNodeIds = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return new Set(matchedNodes.map((n) => n.id));
  }, [searchQuery, matchedNodes]);

  const [currentMatchIndex, setCurrentMatchIndex] = useState<number>(-1);

  useEffect(() => {
    setCurrentMatchIndex(matchedNodes.length > 0 ? 0 : -1);
  }, [searchQuery, matchedNodes.length]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const currentNodes = nodesRef.current.length > 0 ? nodesRef.current : rawGraph.nodes;
      const targetNode = currentNodes.find((n) => n.id === nodeId);
      const container = containerRef.current;
      if (targetNode && container) {
        const { clientWidth, clientHeight } = container;
        const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
        const currentK = Math.max(targetTransformRef.current.k, baseK * 1.5);
        targetTransformRef.current = {
          x: clientWidth / 2 - targetNode.x * currentK,
          y: clientHeight / 2 - targetNode.y * currentK,
          k: currentK,
        };
        if (!enableAnimations) {
          transformRef.current = { ...targetTransformRef.current };
        }
        setZoomLevel(currentK / baseK);
        setSelectedNodeId(nodeId);
        wakeLoopRef.current();
      }
    },
    [enableAnimations, rawGraph.nodes]
  );

  const handleNextMatch = useCallback(() => {
    if (matchedNodes.length === 0) return;
    const nextIdx = currentMatchIndex < 0 ? 0 : (currentMatchIndex + 1) % matchedNodes.length;
    setCurrentMatchIndex(nextIdx);
    focusNode(matchedNodes[nextIdx].id);
  }, [matchedNodes, currentMatchIndex, focusNode]);

  const handlePrevMatch = useCallback(() => {
    if (matchedNodes.length === 0) return;
    const prevIdx = currentMatchIndex <= 0 ? matchedNodes.length - 1 : currentMatchIndex - 1;
    setCurrentMatchIndex(prevIdx);
    focusNode(matchedNodes[prevIdx].id);
  }, [matchedNodes, currentMatchIndex, focusNode]);

  // Center Graph with automatic bounding-box fitting (100% fits entire graph neatly into viewport)
  const centerGraph = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const { clientWidth, clientHeight } = container;
    if (clientWidth <= 50 || clientHeight <= 50) return;

    const currentNodes = nodesRef.current.length > 0 ? nodesRef.current : rawGraph.nodes;
    const visibleNodes = currentNodes.filter((n) => visibleNodeMap.get(n.id) !== false);

    if (visibleNodes.length === 0) {
      baseFitScaleRef.current = 1.0;
      targetTransformRef.current = { x: clientWidth / 2, y: clientHeight / 2, k: 1.0 };
      if (!enableAnimations) {
        transformRef.current = { x: clientWidth / 2, y: clientHeight / 2, k: 1.0 };
      }
      setZoomLevel(1);
      hasInitialCenteredRef.current = true;
      wakeLoopRef.current();
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    visibleNodes.forEach((n) => {
      if (isNaN(n.x) || isNaN(n.y)) return;
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    });

    if (!isFinite(minX) || !isFinite(maxX) || !isFinite(minY) || !isFinite(maxY)) {
      baseFitScaleRef.current = 1.0;
      targetTransformRef.current = { x: clientWidth / 2, y: clientHeight / 2, k: 1.0 };
      if (!enableAnimations) {
        transformRef.current = { x: clientWidth / 2, y: clientHeight / 2, k: 1.0 };
      }
      setZoomLevel(1);
      wakeLoopRef.current();
      return;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const totalVisible = visibleNodes.length;

    // Responsive padding based on note count and viewport size:
    // Small graphs (1-6 nodes) receive ample breathing room, while larger graphs use compact padding.
    const horizontalPadding =
      totalVisible <= 3
        ? Math.max(120, clientWidth * 0.22)
        : totalVisible <= 6
        ? Math.max(90, clientWidth * 0.16)
        : totalVisible <= 15
        ? Math.max(75, clientWidth * 0.1)
        : 65;

    const verticalPadding =
      totalVisible <= 3
        ? Math.max(100, clientHeight * 0.22)
        : totalVisible <= 6
        ? Math.max(80, clientHeight * 0.16)
        : totalVisible <= 15
        ? Math.max(70, clientHeight * 0.1)
        : 65;

    const availW = Math.max(clientWidth - horizontalPadding * 2, 100);
    const availH = Math.max(clientHeight - verticalPadding * 2, 100);

    const graphW = Math.max(maxX - minX, 80);
    const graphH = Math.max(maxY - minY, 80);

    const fitScale = Math.min(availW / graphW, availH / graphH);

    // Dynamic upper bound based on total visible node count:
    // - 1-2 nodes: comfortable scale around 2.2
    // - 3-6 nodes (e.g. 5 notes): allow up to 3.2x so the graph nicely fills the viewport (Image 2)
    // - 7-15 nodes: allow up to 2.4x
    // - > 15 nodes: allow up to 1.8x
    const maxFitScale =
      totalVisible <= 2 ? 2.2 : totalVisible <= 6 ? 3.2 : totalVisible <= 15 ? 2.4 : 1.8;
    const minFitScale = 0.08;

    const fitK = Math.max(minFitScale, Math.min(maxFitScale, fitScale));

    baseFitScaleRef.current = fitK;

    const newTarget = {
      x: clientWidth / 2 - cx * fitK,
      y: clientHeight / 2 - cy * fitK,
      k: fitK,
    };

    targetTransformRef.current = newTarget;

    if (!enableAnimations || !hasInitialCenteredRef.current || transformRef.current.x === 0) {
      transformRef.current = { ...newTarget };
    }
    setZoomLevel(1);
    hasInitialCenteredRef.current = true;
    wakeLoopRef.current();
  }, [visibleNodeMap, rawGraph.nodes, enableAnimations]);

  // Sync / Initialize nodes and positions preserving existing coordinates
  useEffect(() => {
    const existingMap = new Map<string, { x: number; y: number; vx: number; vy: number }>();
    nodesRef.current.forEach((n) => {
      if (!isNaN(n.x) && !isNaN(n.y)) {
        existingMap.set(n.id, { x: n.x, y: n.y, vx: n.vx || 0, vy: n.vy || 0 });
      }
    });

    const isInitial = existingMap.size === 0;

    const updatedNodes = rawGraph.nodes.map((n) => {
      const prev = existingMap.get(n.id);
      if (prev) {
        return { ...n, x: prev.x, y: prev.y, vx: prev.vx, vy: prev.vy };
      }
      return { ...n };
    });

    nodesRef.current = updatedNodes;
    edgesRef.current = rawGraph.edges;

    if (isInitial) {
      const vMap = new Map<string, boolean>();
      updatedNodes.forEach((n) => vMap.set(n.id, true));

      let warmupAlpha = 1.0;
      for (let step = 0; step < 25; step++) {
        stepSimulation(updatedNodes, rawGraph.edges, vMap, warmupAlpha);
        warmupAlpha *= 0.90;
      }
      simulationAlphaRef.current = enableAnimations ? 0.35 : 0;
    } else {
      simulationAlphaRef.current = enableAnimations ? 0.6 : 0;
    }
    wakeLoopRef.current();

    if (!hasInitialCenteredRef.current) {
      centerGraph();
      const timer = setTimeout(() => {
        centerGraph();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [rawGraph, centerGraph, enableAnimations]);

  // Auto-centering via ResizeObserver on initial mount once container size becomes valid
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 50 && height > 50) {
          if (!hasInitialCenteredRef.current) {
            centerGraph();
          }
          wakeLoopRef.current();
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [centerGraph]);

  // When activeNoteId changes, select node
  useEffect(() => {
    if (activeNoteId) {
      setSelectedNodeId(activeNoteId);
    }
  }, [activeNoteId]);

  // Keyboard shortcut (Ctrl+F, Cmd+F, Ctrl+K, Cmd+K) to open and focus search when in Relations view
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const code = e.code;

      if (isCmdOrCtrl && !e.shiftKey && (key === "f" || key === "k" || key === "า" || key === "ด" || code === "KeyF" || code === "KeyK")) {
        const active = document.activeElement;
        const isEditing =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active?.getAttribute("contenteditable") === "true";

        if (!isEditing) {
          e.preventDefault();
          e.stopPropagation();
          setIsSearchOpen(true);
          setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 50);
        }
      }
    };

    const handleFocusSearchEvent = () => {
      setIsSearchOpen(true);
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 50);
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("luno:focus-relations-search", handleFocusSearchEvent);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("luno:focus-relations-search", handleFocusSearchEvent);
    };
  }, []);

  // Zoom controls
  const applyZoomScale = useCallback((computeNewK: (currentK: number, baseK: number) => number) => {
    const container = containerRef.current;
    if (!container) return;
    const { clientWidth, clientHeight } = container;
    const cx = clientWidth / 2;
    const cy = clientHeight / 2;
    const current = targetTransformRef.current.k > 0 ? targetTransformRef.current : transformRef.current;
    const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
    const minK = 0.08 * baseK;
    const maxK = 35.0 * baseK;
    const newK = Math.max(minK, Math.min(maxK, computeNewK(current.k, baseK)));

    const newX = cx - (cx - current.x) * (newK / current.k);
    const newY = cy - (cy - current.y) * (newK / current.k);

    targetTransformRef.current = { x: newX, y: newY, k: newK };
    if (!enableAnimations) {
      transformRef.current = { x: newX, y: newY, k: newK };
    }
    setZoomLevel(newK / baseK);
    wakeLoopRef.current();
  }, [enableAnimations]);

  const handleZoom = useCallback(
    (factor: number) => applyZoomScale((currentK) => currentK * factor),
    [applyZoomScale]
  );

  const handleSetZoomRatio = useCallback(
    (targetRatio: number) => applyZoomScale((_currentK, baseK) => targetRatio * baseK),
    [applyZoomScale]
  );

  // Re-organize/Rearrange graph: in case user moved nodes around, resets back to pristine initial layout like when opened
  const handleRearrange = useCallback(() => {
    isDraggingNodeRef.current = null;
    isDraggingCanvasRef.current = false;

    // 1. Generate clean default positions from buildNoteGraph
    const freshGraph = buildNoteGraph(notes);
    const freshMap = new Map<string, GraphNode>();
    freshGraph.nodes.forEach((n) => freshMap.set(n.id, n));

    // Reset current node positions and velocities
    nodesRef.current.forEach((n) => {
      const fresh = freshMap.get(n.id);
      if (fresh) {
        n.x = fresh.x;
        n.y = fresh.y;
        n.vx = 0;
        n.vy = 0;
      }
    });
    edgesRef.current = freshGraph.edges;

    // 2. Stable physics warmup (smooth and deterministic settling)
    const vMap = new Map<string, boolean>();
    nodesRef.current.forEach((n) => vMap.set(n.id, visibleNodeMap.get(n.id) !== false));
    let warmupAlpha = 1.0;
    for (let step = 0; step < 25; step++) {
      stepSimulation(nodesRef.current, edgesRef.current, vMap, warmupAlpha, null, effectiveDegreeMap);
      warmupAlpha *= 0.90;
    }
    simulationAlphaRef.current = enableAnimations ? 0.35 : 0;

    // 3. Center graph at 100% zoom and centered
    centerGraph();
    wakeLoopRef.current();
  }, [notes, visibleNodeMap, effectiveDegreeMap, centerGraph, enableAnimations]);

  // Main Simulation & Render Loop (Demand-driven: sleeps at 0% CPU when hidden or converged)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let isRunning = true;
    let isFrameScheduled = false;

    const readThemePalette = () => {
      const isDark = document.documentElement.classList.contains("dark") || settings?.colorScheme === "dark";
      const computed = getComputedStyle(document.documentElement);
      const primaryColor = resolvePrimaryColor(computed, settings?.theme, settings?.customAccentColor, isDark);
      const rawPrimary = primaryColor.raw;
      const rawBg = computed.getPropertyValue("--background").trim();
      const rawMutedFg = computed.getPropertyValue("--muted-foreground").trim() || (isDark ? "215 12% 55%" : "215 14% 46%");
      const rawFg = computed.getPropertyValue("--foreground").trim() || (isDark ? "220 13% 92%" : "220 26% 14%");
      const rawBorder = computed.getPropertyValue("--border").trim() || (isDark ? "222 14% 18%" : "220 13% 91%");
      const interfaceFontFamily = resolveInterfaceFontFamily(computed, settings?.fontFamily);
      const nodeColors = deriveHarmonizedNodeColors(primaryColor, isDark);
      return {
        isDark,
        accentHsl: `hsl(${rawPrimary})`,
        accentEdge: `hsla(${rawPrimary} / 0.85)`,
        canvasBg: rawBg ? `hsl(${rawBg})` : isDark ? "#090d16" : "#ffffff",
        rawMutedFg,
        rawFg,
        rawBorder,
        interfaceFontFamily,
        imageNodeColor: nodeColors.imageNodeColor,
        videoNodeColor: nodeColors.videoNodeColor,
        audioNodeColor: nodeColors.audioNodeColor,
        fileNodeColor: nodeColors.fileNodeColor,
        noteNodeColor: nodeColors.noteNodeColor,
        dimmedNodeColor: nodeColors.dimmedNodeColor,
      };
    };

    let cachedPalette = readThemePalette();
    const themeObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            cachedPalette = readThemePalette();
            scheduleFrame();
          })
        : null;
    themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        "class",
        "style",
        "data-app-style",
        "data-app-style-tone",
        "data-app-theme",
        "data-custom-accent-color",
        "data-app-font",
      ],
    });

    const scheduleFrame = () => {
      if (!isRunning || isFrameScheduled) return;
      if (typeof document !== "undefined" && document.hidden) return;
      isFrameScheduled = true;
      simAnimFrameRef.current = requestAnimationFrame(render);
    };

    wakeLoopRef.current = scheduleFrame;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        cachedPalette = readThemePalette();
        scheduleFrame();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handleFontChange = () => {
      if (!isRunning) return;
      cachedPalette = readThemePalette();
      scheduleFrame();
    };
    window.addEventListener("luno:custom-fonts-changed", handleFontChange);
    const fontSet = typeof document !== "undefined" ? document.fonts : undefined;
    fontSet?.addEventListener?.("loadingdone", handleFontChange);
    fontSet?.ready?.then(handleFontChange).catch(() => {});

    const render = () => {
      isFrameScheduled = false;
      if (!isRunning) return;
      if (typeof document !== "undefined" && document.hidden) return;

      const dpr = window.devicePixelRatio || 1;
      const width = container.clientWidth;
      const height = container.clientHeight;

      if (width > 0 && height > 0) {
        const targetW = Math.round(width * dpr);
        const targetH = Math.round(height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          canvas.style.width = `${width}px`;
          canvas.style.height = `${height}px`;
        }
      }

      const ctx = canvas.getContext("2d");
      // Pause animation loop when tab is hidden in background (ResizeObserver wakes it when shown)
      if (!ctx || width <= 0 || height <= 0) {
        return;
      }

      let hasActiveMotion = Boolean(isDraggingCanvasRef.current || isDraggingNodeRef.current);

      // Initial auto-center if camera not yet placed
      if (!hasInitialCenteredRef.current && width > 50 && height > 50) {
        centerGraph();
      } else if (transformRef.current.x === 0 && transformRef.current.y === 0) {
        const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
        transformRef.current = { x: width / 2, y: height / 2, k: baseK };
        targetTransformRef.current = { x: width / 2, y: height / 2, k: baseK };
      }

      // Smooth camera interpolation when animations enabled
      if (enableAnimations && !isDraggingCanvasRef.current && !isDraggingNodeRef.current) {
        const t = transformRef.current;
        const target = targetTransformRef.current;
        const dx = target.x - t.x;
        const dy = target.y - t.y;
        const dk = target.k - t.k;
        if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3 || Math.abs(dk) > 0.001) {
          t.x += dx * 0.16;
          t.y += dy * 0.16;
          t.k += dk * 0.16;
          hasActiveMotion = true;
        } else {
          t.x = target.x;
          t.y = target.y;
          t.k = target.k;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Physics Simulation Step
      if (simulationAlphaRef.current > 0.003) {
        stepSimulation(
          nodesRef.current,
          edgesRef.current,
          visibleNodeMap,
          simulationAlphaRef.current,
          isDraggingNodeRef.current?.id || null,
          effectiveDegreeMap
        );
        simulationAlphaRef.current *= enableAnimations ? 0.982 : 0.92;
        if (simulationAlphaRef.current > 0.003) {
          hasActiveMotion = true;
        } else {
          simulationAlphaRef.current = 0;
        }
      }

      const {
        isDark,
        accentHsl,
        accentEdge,
        canvasBg,
        rawMutedFg,
        rawFg,
        rawBorder,
        interfaceFontFamily,
        imageNodeColor,
        videoNodeColor,
        audioNodeColor,
        fileNodeColor,
        noteNodeColor,
        dimmedNodeColor,
      } = cachedPalette;

      // Drawing Graph
      const { x: panX, y: panY, k } = transformRef.current;
      ctx.translate(panX, panY);
      ctx.scale(k, k);

      // Determine active highlight state
      const hoveredNode = hoveredNodeId ? nodesRef.current.find((n) => n.id === hoveredNodeId) : null;
      const hoveredNeighbors = hoveredNode ? hoveredNode.connectionIds : null;

      const currentNodes = nodesRef.current.length > 0 ? nodesRef.current : rawGraph.nodes;
      const visibleNodesCount = currentNodes.filter((n) => visibleNodeMap.get(n.id) !== false).length;
      const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
      const currentZoomRatio = k / baseK;
      // Smooth sub-linear zoom growth factor so nodes stay sleek while scaling gracefully at deep zoom
      const zoomGrowthFactor = Math.max(0.85, Math.min(3.2, Math.pow(Math.max(0.2, currentZoomRatio), 0.25)));

      // Draw Edges (Trimmed to node borders so lines never pass inside node bodies)
      const nodeMap = new Map<string, GraphNode>();
      nodesRef.current.forEach((n) => nodeMap.set(n.id, n));

      edgesRef.current.forEach((edge) => {
        const n1 = nodeMap.get(edge.source);
        const n2 = nodeMap.get(edge.target);
        if (!n1 || !n2 || visibleNodeMap.get(n1.id) === false || visibleNodeMap.get(n2.id) === false) return;

        const isHighlighted =
          hoveredNode &&
          (edge.source === hoveredNode.id || edge.target === hoveredNode.id);

        const isDimmed = hoveredNode && !isHighlighted;

        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const d1 = effectiveDegreeMap.get(n1.id) ?? n1.degree;
        const d2 = effectiveDegreeMap.get(n2.id) ?? n2.degree;
        const r1 = (getNodeBaseRadius(d1) * zoomGrowthFactor) / k;
        const r2 = (getNodeBaseRadius(d2) * zoomGrowthFactor) / k;

        // Draw only the visible segment between the two node perimeters
        if (dist > r1 + r2) {
          const sx = n1.x + (dx / dist) * r1;
          const sy = n1.y + (dy / dist) * r1;
          const ex = n2.x - (dx / dist) * r2;
          const ey = n2.y - (dy / dist) * r2;

          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);

          if (isHighlighted) {
            ctx.strokeStyle = accentEdge;
            ctx.lineWidth = 0.85 / k;
          } else if (isDimmed) {
            ctx.strokeStyle = `hsla(${rawBorder} / 0.18)`;
            ctx.lineWidth = 0.825 / k;
          } else {
            ctx.strokeStyle = `hsla(${rawBorder} / ${isDark ? "0.65" : "0.75"})`;
            ctx.lineWidth = 1.125 / k;
          }
          ctx.stroke();
        }
      });

      // Draw Nodes
      // Zoom-based label visibility: hide labels when zoomed out on dense graphs, show when zoomed in
      const isZoomedInEnough = currentZoomRatio >= 1.35 || (visibleNodesCount <= 20 && currentZoomRatio >= 0.9);

      currentNodes.forEach((node) => {
        if (visibleNodeMap.get(node.id) === false) return;

        const isHovered = node.id === hoveredNodeId;
        const isNeighbor = hoveredNeighbors ? hoveredNeighbors.has(node.id) : false;
        const isSearchMatched = searchMatchedNodeIds ? searchMatchedNodeIds.has(node.id) : true;
        const isSelected = node.id === selectedNodeId;

        const isHighlighted = isHovered || isNeighbor;
        const isDimmed =
          !isHighlighted &&
          Boolean(
            (hoveredNode && node.id !== hoveredNode.id) ||
            (searchMatchedNodeIds && !isSearchMatched)
          );

        // Smooth per-node hover progress interpolation
        const targetProgress = isHovered ? 1.0 : 0.0;
        let currentProgress = hoverProgressMap.current.get(node.id) ?? 0.0;
        if (enableAnimations && Math.abs(targetProgress - currentProgress) > 0.005) {
          currentProgress += (targetProgress - currentProgress) * 0.22;
          hasActiveMotion = true;
        } else {
          currentProgress = targetProgress;
        }
        hoverProgressMap.current.set(node.id, currentProgress);

        const effectiveDegree = effectiveDegreeMap.get(node.id) ?? node.degree;
        const rScreen = getNodeBaseRadius(effectiveDegree) * zoomGrowthFactor;
        const radiusWorld = (rScreen * (1 + currentProgress * 0.35)) / k;

        // 1. Solid Background Mask (Prevents ANY background/connection lines from shining through)
        ctx.beginPath();
        ctx.arc(node.x, node.y, radiusWorld, 0, Math.PI * 2);
        ctx.fillStyle = canvasBg;
        ctx.fill();

        // 2. Main Node Circle (Clean borderless antialiased circle)
        ctx.beginPath();
        ctx.arc(node.x, node.y, radiusWorld, 0, Math.PI * 2);

        if (isDimmed) {
          ctx.fillStyle = dimmedNodeColor;
        } else if (isHighlighted || isSelected) {
          ctx.fillStyle = accentHsl; // Dynamic Accent color from active system theme
        } else if (node.nodeType === "image") {
          ctx.fillStyle = imageNodeColor; // Primary-harmonized image node
        } else if (node.nodeType === "video") {
          ctx.fillStyle = videoNodeColor; // Primary-harmonized video node
        } else if (node.nodeType === "audio") {
          ctx.fillStyle = audioNodeColor; // Primary-harmonized audio node
        } else if (node.nodeType === "file") {
          ctx.fillStyle = fileNodeColor; // Primary-harmonized file node
        } else {
          ctx.fillStyle = noteNodeColor; // Primary-harmonized note node
        }
        ctx.fill();

        // 3. Draw Labels (Clean typography that scales smoothly with zoom)
        const shouldShowLabel =
          isHighlighted ||
          isSelected ||
          (searchMatchedNodeIds && isSearchMatched) ||
          (showLabels && isZoomedInEnough);

        if (shouldShowLabel) {
          const screenFontSize = Math.min(26.0, Math.max(11.0, 11.0 + Math.log2(Math.max(1, currentZoomRatio)) * 2.6));
          const worldFontSize = screenFontSize / k;
          ctx.font = `400 ${worldFontSize}px ${interfaceFontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";

          // Smooth label gap expansion on hover & zoom
          const labelGapScreen = Math.min(14, 4.5 + Math.log2(Math.max(1, currentZoomRatio)) * 1.5 + currentProgress * 3.5);
          const labelGapWorld = labelGapScreen / k;
          const textY = node.y + radiusWorld + labelGapWorld;
          const maxLabelWidthScreen = Math.min(360, 140 + Math.log2(Math.max(1, currentZoomRatio)) * 36);
          const maxLabelWidthWorld = maxLabelWidthScreen / k;
          const displayLabel =
            node.nodeType && node.nodeType !== "note"
              ? formatDisplayFileName(node.label, settings?.showFileExtensions === true)
              : node.label;
          const lines = wrapNodeText(ctx, displayLabel, maxLabelWidthWorld, 2);
          const lineHeightWorld = worldFontSize * 1.24;

          if (isDimmed) {
            ctx.fillStyle = `hsla(${rawMutedFg} / 0.25)`;
          } else if (isHighlighted || isSelected) {
            ctx.fillStyle = `hsl(${rawFg})`;
          } else {
            ctx.fillStyle = isDark ? `hsla(${rawFg} / 0.92)` : `hsl(${rawFg})`;
          }

          lines.forEach((line, idx) => {
            ctx.fillText(line, node.x, textY + idx * lineHeightWorld);
          });
        }
      });

      ctx.restore();

      if (hasActiveMotion) {
        scheduleFrame();
      }
    };

    scheduleFrame();

    return () => {
      isRunning = false;
      isFrameScheduled = false;
      themeObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("luno:custom-fonts-changed", handleFontChange);
      fontSet?.removeEventListener?.("loadingdone", handleFontChange);
      if (simAnimFrameRef.current) {
        cancelAnimationFrame(simAnimFrameRef.current);
      }
    };
  }, [visibleNodeMap, effectiveDegreeMap, hoveredNodeId, selectedNodeId, searchMatchedNodeIds, showLabels, settings?.colorScheme, settings?.appearanceStyle, settings?.appearanceStyleTone, settings?.theme, settings?.customAccentColor, settings?.fontFamily, settings?.showFileExtensions, rawGraph, centerGraph, enableAnimations]);

  // Mouse / Pointer Event Handlers
  const screenToWorld = useCallback((screenX: number, screenY: number) => {
    const canvas = canvasRef.current || containerRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const px = screenX - rect.left;
    const py = screenY - rect.top;
    const { x, y, k } = transformRef.current;
    return {
      x: (px - x) / k,
      y: (py - y) / k,
    };
  }, []);

  const findNodeAtPosition = useCallback(
    (screenX: number, screenY: number): GraphNode | null => {
      const canvas = canvasRef.current || containerRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const px = screenX - rect.left;
      const py = screenY - rect.top;
      const { x: panX, y: panY, k } = transformRef.current;
      if (k <= 0) return null;

      const currentNodes = nodesRef.current.length > 0 ? nodesRef.current : rawGraph.nodes;
      const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
      const currentZoomRatio = k / baseK;
      const zoomGrowthFactor = Math.max(0.85, Math.min(3.2, Math.pow(Math.max(0.2, currentZoomRatio), 0.25)));

      // Step 1: Check node circle hits directly in SCREEN PIXELS.
      // Pick the node whose circle center is closest to the cursor within its hit radius.
      let closestNode: GraphNode | null = null;
      let minCircleDist = Infinity;

      for (let i = 0; i < currentNodes.length; i++) {
        const node = currentNodes[i];
        if (visibleNodeMap.get(node.id) === false) continue;

        const screenNodeX = node.x * k + panX;
        const screenNodeY = node.y * k + panY;
        const dist = Math.hypot(px - screenNodeX, py - screenNodeY);

        const rScreen = getNodeBaseRadius(effectiveDegreeMap.get(node.id) ?? node.degree) * zoomGrowthFactor;
        // Generous screen hit radius: node radius + 6px (minimum 14px for effortless targeting)
        const hitRadiusScreen = Math.max(rScreen + 6, 14);

        if (dist <= hitRadiusScreen && dist < minCircleDist) {
          minCircleDist = dist;
          closestNode = node;
        }
      }

      if (closestNode) {
        return closestNode;
      }

      // Step 2: Only if no node circle was hit, check if mouse is on a currently-visible text label
      const visibleNodesCount = currentNodes.filter((n) => visibleNodeMap.get(n.id) !== false).length;
      const isZoomedInEnough = currentZoomRatio >= 1.35 || (visibleNodesCount <= 20 && currentZoomRatio >= 0.9);

      let closestLabelNode: GraphNode | null = null;
      let minLabelDist = Infinity;

      const screenFontSize = Math.min(26.0, Math.max(11.0, 11.0 + Math.log2(Math.max(1, currentZoomRatio)) * 2.6));

      for (let i = 0; i < currentNodes.length; i++) {
        const node = currentNodes[i];
        if (visibleNodeMap.get(node.id) === false) continue;

        const isLabelVisible =
          (searchMatchedNodeIds && searchMatchedNodeIds.has(node.id)) ||
          node.id === selectedNodeId ||
          (showLabels && isZoomedInEnough);

        if (!isLabelVisible) continue;

        const screenNodeX = node.x * k + panX;
        const screenNodeY = node.y * k + panY;
        const rScreen = getNodeBaseRadius(effectiveDegreeMap.get(node.id) ?? node.degree) * zoomGrowthFactor;

        // Label box in screen pixels
        const labelHalfWidthScreen = Math.min(180, (node.label.length * (screenFontSize * 0.6)) / 2 + 8);
        const labelTopScreen = screenNodeY + rScreen + 2;
        const labelBottomScreen = labelTopScreen + screenFontSize * 1.35;

        if (
          Math.abs(px - screenNodeX) <= labelHalfWidthScreen &&
          py >= labelTopScreen &&
          py <= labelBottomScreen
        ) {
          const dist = Math.hypot(px - screenNodeX, py - (labelTopScreen + screenFontSize * 0.5));
          if (dist < minLabelDist) {
            minLabelDist = dist;
            closestLabelNode = node;
          }
        }
      }

      return closestLabelNode;
    },
    [visibleNodeMap, effectiveDegreeMap, rawGraph.nodes, showLabels, searchMatchedNodeIds, selectedNodeId]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return; // Only left click

      dragStartMouseRef.current = { x: e.clientX, y: e.clientY };
      hasMovedSignificantlyRef.current = false;

      const hitNode = findNodeAtPosition(e.clientX, e.clientY);
      if (hitNode) {
        isDraggingNodeRef.current = hitNode;
        isDraggingCanvasRef.current = false;
        simulationAlphaRef.current = 0.8;
      } else {
        isDraggingNodeRef.current = null;
        isDraggingCanvasRef.current = true;
      }
      wakeLoopRef.current();
    },
    [findNodeAtPosition]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const dx = e.clientX - dragStartMouseRef.current.x;
      const dy = e.clientY - dragStartMouseRef.current.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        hasMovedSignificantlyRef.current = true;
      }

      if (isDraggingNodeRef.current) {
        const { x: wx, y: wy } = screenToWorld(e.clientX, e.clientY);
        isDraggingNodeRef.current.x = wx;
        isDraggingNodeRef.current.y = wy;
        simulationAlphaRef.current = 0.5;
        wakeLoopRef.current();
        return;
      }

      if (isDraggingCanvasRef.current) {
        transformRef.current.x += dx;
        transformRef.current.y += dy;
        targetTransformRef.current.x = transformRef.current.x;
        targetTransformRef.current.y = transformRef.current.y;
        dragStartMouseRef.current = { x: e.clientX, y: e.clientY };
        wakeLoopRef.current();
        return;
      }

      // Hover detection
      const hitNode = findNodeAtPosition(e.clientX, e.clientY);
      setHoveredNodeId(hitNode ? hitNode.id : null);
    },
    [screenToWorld, findNodeAtPosition]
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!hasMovedSignificantlyRef.current && isDraggingNodeRef.current) {
        const clickedNode = isDraggingNodeRef.current;
        setSelectedNodeId(clickedNode.id);
        onSelectNote?.(clickedNode.id, clickedNode);
      }

      isDraggingNodeRef.current = null;
      isDraggingCanvasRef.current = false;
      wakeLoopRef.current();
    },
    [onSelectNote]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const targetElement = canvasRef.current || containerRef.current;
      if (!targetElement) return;

      const rect = targetElement.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const zoomFactor = Math.exp(-e.deltaY * 0.0015);
      const current = transformRef.current;
      const baseK = baseFitScaleRef.current > 0 ? baseFitScaleRef.current : 1.0;
      const minK = 0.08 * baseK;
      const maxK = 35.0 * baseK;
      const newK = Math.max(minK, Math.min(maxK, current.k * zoomFactor));

      const newX = mouseX - (mouseX - current.x) * (newK / current.k);
      const newY = mouseY - (mouseY - current.y) * (newK / current.k);

      transformRef.current = { x: newX, y: newY, k: newK };
      targetTransformRef.current = { x: newX, y: newY, k: newK };
      setZoomLevel(newK / baseK);
      wakeLoopRef.current();
    },
    []
  );

  return (
    <div
      data-relations-view="true"
      className="relative flex-1 w-full h-full min-h-0 min-w-0 bg-background overflow-hidden select-none flex flex-col"
    >
      {/* Top Breadcrumb Toolbar (Matching Editor Breadcrumb Style) */}
      <div
        data-relations-header="true"
        className="flex items-center justify-between bg-transparent px-3.5 h-9 text-[12.5px] leading-tight text-muted-foreground select-none min-w-0 w-full gap-2 border-b border-border/40 shrink-0"
      >
        {/* Left: Breadcrumb Title */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden py-0.5">
          <span className="font-semibold text-foreground truncate min-w-0 px-0.5 leading-none flex items-center gap-1.5 text-[12.5px]">
            <GitFork className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate">{t("relations.title")}</span>
          </span>
        </div>

        {/* Right: Search & Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Search Button with Floating Popover Menu */}
          <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span className="sr-only">{t("sidebar.searchShortPlaceholder")}</span>
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("sidebar.searchShortPlaceholder")}
              </TooltipContent>
            </Tooltip>

            <PopoverContent
              data-relations-search-popover="true"
              align="end"
              sideOffset={6}
              className="w-64 sm:w-72 p-2 rounded-2xl shadow-xl border border-border/80 bg-popover/95 backdrop-blur-md select-text"
            >
              <div data-search-box="true" className="flex items-center gap-2 rounded-xl bg-muted/60 px-2.5 py-1.5 border border-border/60 focus-within:border-primary transition-colors">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground pointer-events-none" />
                <input
                  ref={searchInputRef}
                  data-relations-search="true"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (e.shiftKey) {
                        handlePrevMatch();
                      } else {
                        handleNextMatch();
                      }
                    } else if (e.key === "Escape") {
                      if (searchQuery) {
                        setSearchQuery("");
                      } else {
                        setIsSearchOpen(false);
                      }
                    }
                  }}
                  placeholder={t("sidebar.searchPlaceholder")}
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none font-normal"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t("webViewer.clear")}
                    className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

                {searchQuery.trim() && (
                  <div className="mt-2 px-1 text-[11px] text-muted-foreground flex items-center justify-between border-t border-border/40 pt-1.5">
                    <span>
                      {matchedNodes.length > 0
                        ? t(matchedNodes.length === 1 ? "relations.foundNotesOne" : "relations.foundNotesMany", {
                            total: matchedNodes.length,
                            progress: currentMatchIndex >= 0 ? ` (${currentMatchIndex + 1}/${matchedNodes.length})` : "",
                          })
                        : t("relations.noMatchingNotes")}
                    </span>
                    {matchedNodes.length > 0 && (
                      <div className="flex items-center gap-0.5">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={handlePrevMatch}
                              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span className="sr-only">{t("uiMisc.previousNote")}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {t("relations.previousMatchShiftEnter")}
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={handleNextMatch}
                              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span className="sr-only">{t("uiMisc.nextNote")}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {t("relations.nextMatchEnter")}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                )}
              </PopoverContent>
            </Popover>

            <div className="h-3.5 w-[1px] bg-border/60 mx-0.5" />

            {/* Toggle Orphan Nodes (Link / Unlink) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowOrphans((prev) => !prev)}
                  className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                >
                  {showOrphans ? (
                    <Unlink className="h-3.5 w-3.5" />
                  ) : (
                    <Link className="h-3.5 w-3.5" />
                  )}
                  <span className="sr-only">
                    {showOrphans
                      ? (t("relations.hideOrphans"))
                      : (t("relations.showOrphans"))}
                  </span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {showOrphans
                  ? (t("relations.hideOrphans"))
                  : (t("relations.showOrphans"))}
              </TooltipContent>
            </Tooltip>

            {/* Toggle Labels (Tag / TagX) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowLabels((prev) => !prev)}
                  className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                >
                  {showLabels ? (
                    <TagX className="h-3.5 w-3.5" />
                  ) : (
                    <Tag className="h-3.5 w-3.5" />
                  )}
                  <span className="sr-only">
                    {showLabels
                      ? (t("relations.hideLabels"))
                      : (t("relations.showLabels"))}
                  </span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {showLabels
                  ? (t("relations.hideLabels"))
                  : (t("relations.showLabels"))}
              </TooltipContent>
            </Tooltip>

            {/* Toggle Media Nodes (Images, Videos, Audio, Files) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleToggleImages}
                  aria-label={
                    showImages
                      ? (t("relations.hideMedia"))
                      : (t("relations.showMedia"))
                  }
                  className="h-auto w-auto p-1 rounded text-muted-foreground/80 hover:text-foreground hover:bg-muted transition-colors [&_svg]:size-3.5 cursor-pointer"
                >
                  {showImages ? (
                    <ImageOff className="h-3.5 w-3.5" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" />
                  )}
                  <span className="sr-only">
                    {showImages
                      ? (t("relations.hideMedia"))
                      : (t("relations.showMedia"))}
                  </span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {showImages
                  ? (t("relations.hideMedia"))
                  : (t("relations.showMedia"))}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Canvas Workspace Area */}
        <div
          ref={containerRef}
          className="relative flex-1 w-full h-full min-h-0 min-w-0 bg-transparent overflow-hidden"
        >
          {/* Empty State when no notes */}
          {rawGraph.nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <EmptyState
                icon={<GitFork className="text-primary/50" />}
                title={t("relations.noNotesInWorkspace")}
                description={t("relations.createNotesAndLinkThem")}
                className="max-w-sm"
              />
            </div>
          )}

          {/* Interactive Canvas */}
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            onDoubleClick={centerGraph}
            className="w-full h-full block cursor-grab active:cursor-grabbing outline-none"
            style={{ touchAction: "none" }}
          />
        </div>

        {/* Bottom Status Bar (Matching Image Preview & Editor Bottom Bar) */}
        <div
          data-relations-statusbar="true"
          className="@container flex h-7 w-full min-w-0 shrink-0 items-center justify-between border-t border-border/60 bg-card/60 dark:bg-card/40 px-3 text-[11px] text-muted-foreground select-none overflow-hidden"
        >
          {/* Left side: Notes count | Links count | Hint */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
              {noteCount} {t("relations.notes")}
            </span>

            {imageCount > 0 && showImages && (
              <>
                <div className="h-3 w-[1px] bg-border/60" />
                <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
                  {imageCount} {t("relations.images")}
                </span>
              </>
            )}

            {videoCount > 0 && showImages && (
              <>
                <div className="h-3 w-[1px] bg-border/60" />
                <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
                  {videoCount} {t("relations.videos")}
                </span>
              </>
            )}

            {audioCount > 0 && showImages && (
              <>
                <div className="h-3 w-[1px] bg-border/60" />
                <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
                  {audioCount} {t("relations.audio")}
                </span>
              </>
            )}

            {fileCount > 0 && showImages && (
              <>
                <div className="h-3 w-[1px] bg-border/60" />
                <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
                  {fileCount} {t("relations.files")}
                </span>
              </>
            )}

            <div className="h-3 w-[1px] bg-border/60" />

            <span className="font-normal text-muted-foreground cursor-default hover:text-foreground transition-colors">
              {visibleEdgesCount} {t("relations.connections")}
            </span>

            <div className="h-3 w-[1px] bg-border/60 hidden @sm:block" />

            <span className="hidden @sm:inline text-muted-foreground/70">
              {t("relations.scrollToZoomDragTo")}
            </span>
          </div>

          {/* Right side: Zoom Out | % Dropdown | Zoom In | Fit */}
          <div className="flex items-center gap-1 shrink-0">
            {(() => {
              const zoomPct = Math.round(zoomLevel * 100);
              return (
                <StatusZoomControl
                  displayLabel={`${zoomPct}%`}
                  activePercent={zoomPct}
                  onZoomOut={() => handleZoom(0.8)}
                  onZoomIn={() => handleZoom(1.25)}
                  onSelectPreset={(pct) => handleSetZoomRatio(pct / 100)}
                  topAction={{
                    label: t("relations.resetZoomCenter"),
                    onSelect: centerGraph,
                  }}
                  iconPack={settings.iconPack}
                  zoomOutLabel={t("relations.zoomOut")}
                  zoomInLabel={t("relations.zoomIn")}
                  zoomOutTooltip={t("relations.zoomOut2")}
                  zoomInTooltip={t("relations.zoomIn2")}
                  optionsTooltip={t("editor.zoomOptions")}
                  menuWidthClassName="w-44"
                />
              );
            })()}

            <div className="h-3 w-[1px] bg-border/60 mx-0.5" />

            {/* Rearrange / Re-simulate Physics button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleRearrange}
                  className="flex h-5 w-5 items-center justify-center rounded hover:bg-muted/80 hover:text-foreground text-muted-foreground transition-colors cursor-pointer"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span className="sr-only">{t("relations.rearrangeGraph")}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">{t("relations.rearrangeGraph")}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
  );
}

export default React.memo(RelationsView);


