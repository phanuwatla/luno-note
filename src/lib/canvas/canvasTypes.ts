/**
 * JSON Canvas 1.0 + Luno Note extension types.
 * Compatible with the open JSON Canvas specification (https://jsoncanvas.org/spec/1.0/).
 */

export type CanvasPresetColor = "1" | "2" | "3" | "4" | "5" | "6";
export type CanvasColor = CanvasPresetColor | string;

export type CanvasNodeSide = "top" | "right" | "bottom" | "left";
export type CanvasEdgeEnd = "none" | "arrow";
export type CanvasEdgeStyle = "bezier" | "straight" | "step";
export type CanvasNodeShape =
  | "card"
  | "sticky"
  | "rect"
  | "pill"
  | "diamond"
  | "parallelogram"
  | "hexagon"
  | "cylinder"
  | "document"
  | "circle"
  | "triangle"
  | "cloud";
export type CanvasGridStyle = "dots" | "lines" | "none";
export type CanvasGroupBackgroundStyle = "cover" | "ratio" | "repeat";
export type CanvasTextAlign = "left" | "center" | "right";
export type CanvasVerticalAlign = "top" | "middle" | "bottom";

export interface CanvasBaseNode {
  id: string;
  type: "text" | "file" | "link" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: CanvasColor;
  /** Luno Note optional shape styling (backward-compatible with JSON Canvas 1.0). */
  shape?: CanvasNodeShape;
  /** Optional custom font scale factor inside text cards (0.5..3.5). */
  fontScale?: number;
  /** Optional custom font family ID inside text/shape cards (matches FONT_FAMILY_CSS / custom fonts). */
  fontFamily?: string;
  /** Optional custom text color inside text/shape cards (aligned with PDF Editor). */
  textColor?: CanvasColor;
  /** Optional horizontal text alignment inside text/shape cards (defaults to "center"). */
  textAlign?: CanvasTextAlign;
  /** Optional vertical text alignment inside text/shape cards (defaults to "middle"). */
  verticalAlign?: CanvasVerticalAlign;
  /** Optional custom border color for shape cards. */
  borderColor?: CanvasColor;
  /** Optional border width (1..24px) for shape cards. */
  borderWidth?: number;
  /** Optional borderless toggle for shape cards. */
  noStroke?: boolean;
  /** Optional custom interior fill color ("none" = transparent) for shape cards. */
  fillColor?: CanvasColor;
  /** Optional interior fill opacity (10..100) for shape cards. */
  fillOpacity?: number;
  /** Optional rotation angle in degrees around node center (e.g., for Canvas stickers). */
  rotation?: number;
}

export interface CanvasTextNode extends CanvasBaseNode {
  type: "text";
  text: string;
}

export interface CanvasFileNode extends CanvasBaseNode {
  type: "file";
  file: string;
  subpath?: string;
}

export interface CanvasLinkNode extends CanvasBaseNode {
  type: "link";
  url: string;
  title?: string;
}

export interface CanvasGroupNode extends CanvasBaseNode {
  type: "group";
  label?: string;
  background?: string;
  backgroundStyle?: CanvasGroupBackgroundStyle;
}

export type CanvasNode =
  | CanvasTextNode
  | CanvasFileNode
  | CanvasLinkNode
  | CanvasGroupNode;

export interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: CanvasNodeSide;
  fromEnd?: CanvasEdgeEnd;
  toNode: string;
  toSide?: CanvasNodeSide;
  toEnd?: CanvasEdgeEnd;
  color?: CanvasColor;
  label?: string;
  /** Luno Note optional routing style (defaults to "bezier"). */
  style?: CanvasEdgeStyle;
  /** Luno Note optional dashed stroke toggle. */
  dashed?: boolean;
}

export interface CanvasPoint {
  x: number;
  y: number;
  p?: number;
}

export type CanvasStrokeTool =
  | "pen"
  | "highlighter"
  | "rectangle"
  | "circle"
  | "line"
  | "arrow";

export interface CanvasStroke {
  id: string;
  tool: CanvasStrokeTool;
  color: CanvasColor;
  width: number;
  opacity?: number;
  /** Optional interior fill color for closed vector shapes ("rectangle" | "circle"). */
  fillColor?: CanvasColor | null;
  /** Optional interior fill opacity (10..100) for closed vector shapes. */
  fillOpacity?: number;
  /** Optional borderless toggle for closed vector shapes ("rectangle" | "circle"). */
  noStroke?: boolean;
  /** Optional rotation angle in degrees around bounding-box center. */
  rotation?: number;
  points: CanvasPoint[];
}

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasLunoMetadata {
  version: number;
  viewport?: CanvasViewport;
  grid?: CanvasGridStyle;
  snapToGrid?: boolean;
  strokes?: CanvasStroke[];
}

export interface CanvasDocument {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  luno?: CanvasLunoMetadata;
}

export interface CanvasSummary {
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  textCount: number;
  fileCount: number;
  linkCount: number;
  strokeCount: number;
}

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasAlignmentGuide {
  axis: "x" | "y";
  position: number;
  start: number;
  end: number;
}
