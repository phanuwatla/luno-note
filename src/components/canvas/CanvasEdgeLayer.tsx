import React, { useMemo } from "react";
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
  draftEdge: DraftEdgePreview | null;
  isDark: boolean;
  onSelectEdge: (edgeId: string) => void;
  onDoubleClickEdge: (edgeId: string) => void;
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
  draftEdge,
  isDark,
  onSelectEdge,
  onDoubleClickEdge,
}: CanvasEdgeLayerProps) {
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
      aria-hidden="true"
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
            <g key={edge.id} className="pointer-events-auto cursor-pointer">
              {/* Wide invisible hit target for easy selection */}
              <path
                d={geom.path}
                fill="none"
                stroke="transparent"
                strokeWidth={hitStrokeWidth}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onDoubleClickEdge(edge.id);
                }}
              />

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

              {/* Optional inline edge label */}
              {edge.label && (
                <g
                  transform={`translate(${geom.midPoint.x}, ${geom.midPoint.y})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onDoubleClickEdge(edge.id);
                  }}
                >
                  <foreignObject
                    x={-130}
                    y={-18}
                    width={260}
                    height={36}
                    className="overflow-visible"
                  >
                    <div className="flex h-full w-full items-center justify-center">
                      <span
                        style={{ fontFamily: "var(--app-font-family, inherit)" }}
                        className={`max-w-[240px] truncate rounded-md bg-background px-2 py-0.5 text-[13px] font-medium ${
                          isSelected ? "text-primary" : "text-foreground/90"
                        }`}
                      >
                        {edge.label}
                      </span>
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
