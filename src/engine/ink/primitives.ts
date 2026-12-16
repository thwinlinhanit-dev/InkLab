import rough from "roughjs";
import type { InkAction } from "../beat-schema.ts";

const generator = rough.generator();

export interface RenderedInkPath {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill: string;
  isFillPath: boolean;
}

export interface CanvasElement {
  id: string;
  action: InkAction;
  paths: RenderedInkPath[];
  label?: {
    text: string;
    x: number;
    y: number;
    size: "sm" | "md" | "lg";
    color: string;
    anchor?: "start" | "middle";
  };
  bounds?: { x: number; y: number; w: number; h: number };
  highlightColor?: string;
  strikeColor?: string;
  createdAtMs: number;
}

function deterministicSeed(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 100000 + 1;
}

function drawableToPaths(
  drawable: ReturnType<typeof generator.rectangle>,
  defaultStroke: string,
  defaultStrokeWidth = 2.2,
): RenderedInkPath[] {
  const ops = generator.toPaths(drawable);
  return ops.map((op) => ({
    d: op.d,
    stroke: op.stroke === "none" ? "none" : op.stroke || defaultStroke,
    strokeWidth: op.strokeWidth ?? defaultStrokeWidth,
    fill: op.fill || "none",
    isFillPath: op.stroke === "none" && op.fill !== "none",
  }));
}

function hexWithAlpha(hex: string, alpha = "14"): string {
  if (/^#[0-9a-f]{6}$/i.test(hex)) return `${hex}${alpha}`;
  return hex;
}

function buildSmoothPath(points: Array<[number, number]>, closed = false): string {
  if (points.length === 2) {
    return `M ${points[0][0]} ${points[0][1]} L ${points[1][0]} ${points[1][1]}`;
  }
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [cx, cy] = points[i];
    const [nx, ny] = points[i + 1];
    const mx = (cx + nx) / 2;
    const my = (cy + ny) / 2;
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` T ${last[0]} ${last[1]}`;
  if (closed) d += " Z";
  return d;
}

export function buildCanvasElement(action: InkAction, createdAtMs: number): CanvasElement | null {
  if (action.tool === "clear_canvas" || action.tool === "highlight" || action.tool === "strike_through") {
    return null;
  }

  const seed = deterministicSeed("id" in action ? action.id : `${createdAtMs}`);

  if (action.tool === "background_image") {
    return {
      id: action.id,
      action,
      paths: [],
      bounds: { x: action.x, y: action.y, w: action.w, h: action.h },
      createdAtMs,
    };
  }

  if (action.tool === "draw_box") {
    const color = action.color || "#1e293b";
    const drawable = generator.rectangle(action.x, action.y, action.w, action.h, {
      stroke: color,
      strokeWidth: 2.4,
      roughness: 1.35,
      bowing: 1.2,
      fill: hexWithAlpha(color, "12"),
      fillStyle: "hachure",
      hachureGap: 10,
      seed,
    });

    return {
      id: action.id,
      action,
      paths: drawableToPaths(drawable, color, 2.4),
      bounds: { x: action.x, y: action.y, w: action.w, h: action.h },
      label: action.label
        ? {
            text: action.label,
            x: action.x + action.w / 2,
            y: action.y + action.h / 2 + 5,
            size: "md",
            color,
            anchor: "middle",
          }
        : undefined,
      createdAtMs,
    };
  }

  if (action.tool === "draw_arrow") {
    const [x1, y1] = action.from;
    const [x2, y2] = action.to;
    const color = action.color || "#0284c7";

    const shaft = generator.line(x1, y1, x2, y2, {
      stroke: color,
      strokeWidth: 2.6,
      roughness: 1.1,
      seed,
    });

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 15;
    const leftX = x2 - headLen * Math.cos(angle - Math.PI / 7);
    const leftY = y2 - headLen * Math.sin(angle - Math.PI / 7);
    const rightX = x2 - headLen * Math.cos(angle + Math.PI / 7);
    const rightY = y2 - headLen * Math.sin(angle + Math.PI / 7);

    const head1 = generator.line(x2, y2, leftX, leftY, {
      stroke: color,
      strokeWidth: 2.6,
      roughness: 0.9,
      seed: seed + 1,
    });
    const head2 = generator.line(x2, y2, rightX, rightY, {
      stroke: color,
      strokeWidth: 2.6,
      roughness: 0.9,
      seed: seed + 2,
    });

    const paths = [
      ...drawableToPaths(shaft, color, 2.6),
      ...drawableToPaths(head1, color, 2.6),
      ...drawableToPaths(head2, color, 2.6),
    ];

    return {
      id: action.id,
      action,
      paths,
      bounds: {
        x: Math.min(x1, x2) - 8,
        y: Math.min(y1, y2) - 8,
        w: Math.abs(x2 - x1) + 16,
        h: Math.abs(y2 - y1) + 16,
      },
      label: action.label
        ? {
            text: action.label,
            x: (x1 + x2) / 2,
            y: (y1 + y2) / 2 - 12,
            size: "sm",
            color,
            anchor: "middle",
          }
        : undefined,
      createdAtMs,
    };
  }

  if (action.tool === "draw_text") {
    return {
      id: action.id,
      action,
      paths: [],
      bounds: { x: action.x - 4, y: action.y - 24, w: Math.max(80, action.text.length * 10), h: 32 },
      label: {
        text: action.text,
        x: action.x,
        y: action.y,
        size: action.size ?? "md",
        color: action.color || "#0f172a",
        anchor: "start",
      },
      createdAtMs,
    };
  }

  if (action.tool === "draw_circle" || action.tool === "draw_ellipse") {
    const color = action.color || "#1e293b";
    const rx = action.tool === "draw_circle" ? action.radius : action.rx;
    const ry = action.tool === "draw_circle" ? action.radius : action.ry;
    const drawable = generator.ellipse(action.cx, action.cy, rx * 2, ry * 2, {
      stroke: color,
      strokeWidth: 2.4,
      roughness: 1.3,
      fill: action.fill ? hexWithAlpha(action.fill, "22") : hexWithAlpha(color, "10"),
      fillStyle: "hachure",
      hachureGap: 12,
      seed,
    });
    return {
      id: action.id,
      action,
      paths: drawableToPaths(drawable, color, 2.4),
      bounds: { x: action.cx - rx, y: action.cy - ry, w: rx * 2, h: ry * 2 },
      label: action.label
        ? {
            text: action.label,
            x: action.cx,
            y: action.cy + 6,
            size: "md",
            color: action.fill ? "#0f172a" : color,
            anchor: "middle",
          }
        : undefined,
      createdAtMs,
    };
  }

  if (action.tool === "draw_curve") {
    const color = action.color || "#7c3aed";
    const d = buildSmoothPath(action.points, Boolean(action.closed));
    const drawable = generator.path(d, {
      stroke: color,
      strokeWidth: 2.8,
      roughness: 1.25,
      bowing: 0.8,
      fill: action.fill ? hexWithAlpha(action.fill, "24") : undefined,
      fillStyle: "hachure",
      hachureGap: 12,
      seed,
    });
    const xs = action.points.map((p) => p[0]);
    const ys = action.points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      id: action.id,
      action,
      paths: drawableToPaths(drawable, color, 2.8),
      bounds: { x: minX, y: minY, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) },
      label: action.label
        ? {
            text: action.label,
            x: (minX + maxX) / 2,
            y: minY - 12,
            size: "sm",
            color,
            anchor: "middle",
          }
        : undefined,
      createdAtMs,
    };
  }

  return null;
}
