import { useEffect, useMemo, useRef, useState } from "react";
import type { InkAction } from "../beat-schema.ts";
import { buildCanvasElement, type CanvasElement } from "./primitives.ts";

interface InkCanvasProps {
  elements: CanvasElement[];
  activeSpeech?: string;
  lessonTitle?: string;
  isPlaying?: boolean;
  emptyHeadline?: string;
  emptySubtitle?: string;
  /** Removes the bottom radius/border so playback controls can attach flush below. */
  attachedFooter?: boolean;
}

function AnimatedStrokePath({
  d,
  stroke,
  strokeWidth,
  fill,
  isFillPath,
  durationMs,
}: {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill: string;
  isFillPath: boolean;
  durationMs: number;
}) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const [length, setLength] = useState<number>(0);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = pathRef.current;
    if (!el) return;
    try {
      const total = el.getTotalLength();
      setLength(total || 1);
    } catch {
      setLength(1);
    }
    const raf = requestAnimationFrame(() => {
      setDrawn(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [d]);

  if (isFillPath) {
    return (
      <path
        d={d}
        fill={fill}
        stroke="none"
        style={{
          opacity: drawn ? 1 : 0,
          transition: `opacity ${Math.min(300, durationMs)}ms ease-out`,
        }}
      />
    );
  }

  const dashArray = length > 0 ? length : 1000;

  return (
    <path
      ref={pathRef}
      d={d}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        strokeDasharray: dashArray,
        strokeDashoffset: drawn ? 0 : dashArray,
        transition: `stroke-dashoffset ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      }}
    />
  );
}

export function applyInkActionsToElements(
  prev: CanvasElement[],
  actions: InkAction[],
  nowMs: number,
): CanvasElement[] {
  let next = [...prev];
  for (const action of actions) {
    if (action.tool === "clear_canvas") {
      next = [];
    } else if (action.tool === "highlight") {
      // Only highlight elements that actually exist earlier on the canvas.
      if (next.some((el) => el.id === action.targetId)) {
        next = next.map((el) =>
          el.id === action.targetId ? { ...el, highlightColor: action.color } : el,
        );
      }
    } else if (action.tool === "strike_through") {
      if (next.some((el) => el.id === action.targetId)) {
        next = next.map((el) =>
          el.id === action.targetId ? { ...el, strikeColor: action.color } : el,
        );
      }
    } else {
      const built = buildCanvasElement(action, nowMs);
      if (built) {
        const existingIndex = next.findIndex((el) => el.id === built.id);
        if (existingIndex >= 0) {
          next[existingIndex] = built;
        } else {
          next.push(built);
        }
      }
    }
  }
  return next;
}

export function InkCanvas({
  elements,
  activeSpeech,
  lessonTitle,
  isPlaying,
  emptyHeadline = "Visual Chalkboard Ready",
  emptySubtitle = "Play a guided explanation or ask a question below to sketch step-by-step diagrams synchronized with voice.",
  attachedFooter = false,
}: InkCanvasProps) {
  const fontSizeClass = useMemo(
    () => ({
      sm: 15,
      md: 19,
      lg: 25,
    }),
    [],
  );

  return (
    <div
      className={`relative flex h-full w-full min-h-[340px] flex-col overflow-hidden border border-slate-200 bg-white shadow-xs ${
        attachedFooter ? "rounded-t-xl border-b-0" : "rounded-xl"
      }`}
    >
      {/* Subtle stage bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="whitespace-nowrap text-xs font-medium text-slate-600">
            Sketch Stage
          </span>
          {lessonTitle ? (
            <>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="truncate text-xs font-semibold text-slate-800">
                {lessonTitle}
              </span>
            </>
          ) : null}
        </div>
        <span className="whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
          1000 × 600
        </span>
      </div>

      {/* Main 1000x600 SVG Stage */}
      <div className="relative flex-1 ink-grid-bg flex items-center justify-center p-2">
        <svg
          viewBox="0 0 1000 600"
          className="w-full h-full max-h-[460px] select-none"
          role="img"
          aria-label={lessonTitle ? `Ink sketch for ${lessonTitle}` : "Interactive ink sketch canvas"}
        >
          {elements.map((el) => {
            const duration =
              "durationMs" in el.action && typeof el.action.durationMs === "number"
                ? el.action.durationMs
                : 400;
            return (
              <g key={`${el.id}-${el.createdAtMs}`}>
                {el.action.tool === "background_image" ? (
                  <image
                    href={el.action.imageDataUrl}
                    x={el.action.x}
                    y={el.action.y}
                    width={el.action.w}
                    height={el.action.h}
                    opacity={el.action.opacity}
                    preserveAspectRatio="xMidYMid meet"
                  />
                ) : null}

                {el.highlightColor && el.bounds ? (
                  <rect
                    x={el.bounds.x - 8}
                    y={el.bounds.y - 8}
                    width={el.bounds.w + 16}
                    height={el.bounds.h + 16}
                    rx={10}
                    fill={el.highlightColor}
                    fillOpacity={0.18}
                    stroke={el.highlightColor}
                    strokeWidth={3}
                    strokeDasharray="8 6"
                  />
                ) : null}

                {el.paths.map((p, idx) => (
                  <AnimatedStrokePath
                    key={`${el.id}-p-${idx}`}
                    d={p.d}
                    stroke={p.stroke}
                    strokeWidth={p.strokeWidth}
                    fill={p.fill}
                    isFillPath={p.isFillPath}
                    durationMs={duration}
                  />
                ))}

                {el.label ? (
                  <text
                    x={el.label.x}
                    y={el.label.y}
                    textAnchor={el.label.anchor ?? "start"}
                    fill={el.label.color}
                    fontSize={fontSizeClass[el.label.size]}
                    fontWeight={el.label.size === "lg" ? 700 : 600}
                    fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                  >
                    {el.label.text}
                  </text>
                ) : null}

                {el.strikeColor && el.bounds ? (
                  <g stroke={el.strikeColor} strokeWidth={4} strokeLinecap="round">
                    <line
                      x1={el.bounds.x - 6}
                      y1={el.bounds.y + el.bounds.h / 2}
                      x2={el.bounds.x + el.bounds.w + 6}
                      y2={el.bounds.y + el.bounds.h / 2}
                    />
                    <line
                      x1={el.bounds.x - 2}
                      y1={el.bounds.y + el.bounds.h + 2}
                      x2={el.bounds.x + el.bounds.w + 2}
                      y2={el.bounds.y - 2}
                      strokeOpacity={0.65}
                    />
                  </g>
                ) : null}
              </g>
            );
          })}
        </svg>

        {elements.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
            <div className="max-w-md space-y-2 bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl px-6 py-5 shadow-xs">
              <p className="font-display text-base font-semibold text-slate-900">
                {emptyHeadline}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {emptySubtitle}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Synchronized Voice Subtitle Strip */}
      {activeSpeech ? (
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-900 text-slate-50">
          <div className="flex items-start gap-3">
            <span className="text-xs font-mono text-sky-400 shrink-0 pt-0.5">
              {isPlaying ? "Speaking" : "Paused"}
            </span>
            <p className="text-sm leading-relaxed text-slate-100">{activeSpeech}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
