import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeSide,
  CanvasPoint,
  CanvasViewport,
} from "@/lib/canvas/canvasTypes";
import {
  computeEdgeGeometry,
  getNodeAnchorPoint,
  resolveAutoEdgeSides,
  resolveCanvasColorToken,
} from "@/lib/canvas/canvasGeometry";
import { useTranslation } from "@/hooks/useTranslation";

const EDGE_STROKE_WIDTH = 2;
const SELECTED_EDGE_STROKE_WIDTH = 2.8;
const EDGE_ARROW_POINTS = "-8,-3.8 0,0 -8,3.8";
const EDGE_ARROW_TRIM = 5.4;

export interface DraftEdgePreview {
  fromNodeId: string;
  fromSide: CanvasNodeSide;
  toWorldPoint: CanvasPoint;
  snapNodeId?: string;
  snapSide?: CanvasNodeSide;
}

interface CanvasEdgeLayerProps {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: CanvasViewport;
  groupRef?: React.RefObject<SVGGElement | null>;
  selectedEdgeId: string | null;
  editingEdgeId?: string | null;
  draftEdge: DraftEdgePreview | null;
  isDark: boolean;
  interactive?: boolean;
  onSelectEdge: (edgeId: string) => void;
  onDoubleClickEdge: (edgeId: string) => void;
  onCommitEdgeLabel?: (edgeId: string, nextLabel: string) => void;
  onCancelEdgeLabel?: () => void;
}

/**
 * Renders interactive SVG connectors, arrows, labels, and live edge-creation wires.
 */
export const CanvasEdgeLayer = React.memo(function CanvasEdgeLayer({
  nodes,
  edges,
  viewport,
  groupRef,
  selectedEdgeId,
  editingEdgeId = null,
  draftEdge,
  isDark,
  interactive = true,
  onSelectEdge,
  onDoubleClickEdge,
  onCommitEdgeLabel,
  onCancelEdgeLabel,
}: CanvasEdgeLayerProps) {
  const { t } = useTranslation();
  const [draftLabel, setDraftLabel] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  useEffect(() => {
    if (!editingEdgeId) return;
    const target = edgesRef.current.find((e) => e.id === editingEdgeId);
    setDraftLabel(target?.label || "");
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [editingEdgeId]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const edgeItems = useMemo(() => {
    return edges
      .map((edge) => {
        const fromNode = nodeMap.get(edge.fromNode);
        const toNode = nodeMap.get(edge.toNode);
        if (!fromNode || !toNode) return null;

        const sides = resolveAutoEdgeSides(fromNode, toNode, edge.fromSide, edge.toSide);
        const fromPt = getNodeAnchorPoint(fromNode, sides.fromSide);
        const toPt = getNodeAnchorPoint(toNode, sides.toSide);
        const hasEndArrow = edge.toEnd !== "none";
        const hasStartArrow = edge.fromEnd === "arrow";
        const geom = computeEdgeGeometry(
          fromPt,
          sides.fromSide,
          toPt,
          sides.toSide,
          edge.style || "bezier",
          {
            trimStart: hasStartArrow ? EDGE_ARROW_TRIM : 0,
            trimEnd: hasEndArrow ? EDGE_ARROW_TRIM : 0,
          }
        );
        const palette = resolveCanvasColorToken(edge.color, isDark);

        return {
          edge,
          fromPt,
          toPt,
          hasEndArrow,
          hasStartArrow,
          geom,
          accentColor: palette?.accent,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [edges, nodeMap, isDark]);

  const draftGeometry = useMemo(() => {
    if (!draftEdge) return null;
    const fromNode = nodeMap.get(draftEdge.fromNodeId);
    if (!fromNode) return null;
    const fromPoint = getNodeAnchorPoint(fromNode, draftEdge.fromSide);
    let toPoint = draftEdge.toWorldPoint;
    let toSide: CanvasNodeSide = "left";

    if (draftEdge.snapNodeId && draftEdge.snapSide) {
      const targetNode = nodeMap.get(draftEdge.snapNodeId);
      if (targetNode) {
        toPoint = getNodeAnchorPoint(targetNode, draftEdge.snapSide);
        toSide = draftEdge.snapSide;
      }
    } else {
      const dx = toPoint.x - fromPoint.x;
      const dy = toPoint.y - fromPoint.y;
      if (Math.abs(dx) >= Math.abs(dy)) {
        toSide = dx >= 0 ? "left" : "right";
      } else {
        toSide = dy >= 0 ? "top" : "bottom";
      }
    }

    return computeEdgeGeometry(fromPoint, draftEdge.fromSide, toPoint, toSide, "bezier", {
      trimEnd: EDGE_ARROW_TRIM,
    });
  }, [draftEdge, nodeMap]);

  const hitStrokeWidth = Math.max(14, 16 / Math.max(0.4, viewport.zoom));

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden={editingEdgeId ? undefined : "true"}
    >
      <g ref={groupRef} transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
        {edgeItems.map(({ edge, fromPt, toPt, hasEndArrow, hasStartArrow, geom, accentColor }) => {
          const isSelected = selectedEdgeId === edge.id;
          // Always paint stroke & arrow opaquely inside an SVG group opacity wrapper so
          // overlapping segments never double-darken the arrowhead interior.
          const solidStrokeColor = isSelected
            ? "hsl(var(--primary))"
            : accentColor || "hsl(var(--muted-foreground))";
          const groupOpacity = isSelected || accentColor ? 1 : 0.65;

          return (
            <g
              key={edge.id}
              className={interactive ? "pointer-events-auto cursor-pointer" : "pointer-events-none"}
            >
              {/* Wide invisible hit target for easy selection */}
              {interactive && (
                <path
                  d={geom.path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={hitStrokeWidth}
                  onPointerDown={(e) => {
                    if (e.button === 1) return;
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onDoubleClickEdge(edge.id);
                  }}
                />
              )}

              <g opacity={groupOpacity} className="pointer-events-none">
                {/* Visible edge stroke */}
                <path
                  d={geom.path}
                  fill="none"
                  stroke={solidStrokeColor}
                  strokeWidth={isSelected ? SELECTED_EDGE_STROKE_WIDTH : EDGE_STROKE_WIDTH}
                  strokeDasharray={edge.dashed ? "6 4.5" : undefined}
                  strokeLinecap={hasEndArrow || hasStartArrow ? "butt" : "round"}
                />

                {/* End arrow (default on JSON Canvas unless "none") */}
                {hasEndArrow && (
                  <polygon
                    points={EDGE_ARROW_POINTS}
                    fill={solidStrokeColor}
                    transform={`translate(${toPt.x}, ${toPt.y}) rotate(${geom.toAngleDeg})`}
                  />
                )}

                {/* Optional start arrow */}
                {hasStartArrow && (
                  <polygon
                    points={EDGE_ARROW_POINTS}
                    fill={solidStrokeColor}
                    transform={`translate(${fromPt.x}, ${fromPt.y}) rotate(${geom.fromAngleDeg})`}
                  />
                )}
              </g>

              {/* Optional inline edge label & inline editor (matches Group Label editing) */}
              {(edge.label || editingEdgeId === edge.id) && (
                <g
                  transform={`translate(${geom.midPoint.x}, ${geom.midPoint.y})`}
                  onPointerDown={
                    interactive && editingEdgeId !== edge.id
                      ? (e) => {
                          if (e.button === 1) return;
                          e.stopPropagation();
                          onSelectEdge(edge.id);
                        }
                      : undefined
                  }
                  onDoubleClick={
                    interactive && editingEdgeId !== edge.id
                      ? (e) => {
                          e.stopPropagation();
                          onDoubleClickEdge(edge.id);
                        }
                      : undefined
                  }
                >
                  <foreignObject
                    x={-160}
                    y={-22}
                    width={320}
                    height={44}
                    className="overflow-visible"
                  >
                    <div className="flex h-full w-full items-center justify-center">
                      {editingEdgeId === edge.id ? (
                        <div
                          data-canvas-edge-label-editor="true"
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          className="inline-grid w-max min-w-[48px] max-w-[280px] grid-cols-[minmax(0,1fr)] items-center overflow-hidden rounded bg-background px-1.5 py-0.5 text-[13px] font-medium leading-tight text-foreground"
                          style={{
                            fontFamily: "var(--app-font-family, inherit)",
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="invisible col-start-1 row-start-1 whitespace-pre pr-1 text-[13px] font-medium leading-tight"
                          >
                            {draftLabel || t("canvas.edgeLabelPlaceholder")}
                          </span>
                          <input
                            ref={inputRef}
                            autoFocus
                            size={1}
                            value={draftLabel}
                            placeholder={t("canvas.edgeLabelPlaceholder")}
                            aria-label={t("canvas.editEdgeLabel")}
                            onChange={(e) => setDraftLabel(e.target.value)}
                            onBlur={() => onCommitEdgeLabel?.(edge.id, draftLabel)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") {
                                e.preventDefault();
                                onCommitEdgeLabel?.(edge.id, draftLabel);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                onCancelEdgeLabel?.();
                              }
                            }}
                            onPointerDown={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                            className="col-start-1 row-start-1 w-full min-w-0 overflow-hidden bg-transparent text-center text-[13px] font-medium leading-tight text-foreground placeholder:text-muted-foreground/60 outline-none selection:bg-primary/20"
                          />
                        </div>
                      ) : (
                        <span
                          data-canvas-edge-label="true"
                          style={{ fontFamily: "var(--app-font-family, inherit)" }}
                          className={`max-w-[240px] truncate rounded bg-background px-1.5 py-0.5 text-[13px] font-medium ${
                            isSelected ? "text-primary" : "text-foreground/90"
                          }`}
                        >
                          {edge.label}
                        </span>
                      )}
                    </div>
                  </foreignObject>
                </g>
              )}
            </g>
          );
        })}

        {/* Live connection preview wire */}
        {draftGeometry && (
          <g className="pointer-events-none">
            <path
              d={draftGeometry.path}
              fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth={EDGE_STROKE_WIDTH}
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
            <polygon
              points={EDGE_ARROW_POINTS}
              fill="hsl(var(--primary))"
              transform={`translate(${draftGeometry.toPoint.x}, ${draftGeometry.toPoint.y}) rotate(${draftGeometry.toAngleDeg})`}
            />
          </g>
        )}
      </g>
    </svg>
  );
});
