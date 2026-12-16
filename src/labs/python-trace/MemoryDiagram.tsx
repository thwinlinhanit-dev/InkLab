import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HeapObject, TraceFrame, TraceStep } from "./trace-types.ts";

interface MemoryDiagramProps {
  step: TraceStep | undefined;
}

interface ArrowLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "alias" | "local" | "nested";
}

const CONTAINER_TYPES = new Set(["list", "tuple", "dict", "set", "function"]);

function describeHeapValue(obj: HeapObject | undefined): string {
  if (!obj) return "?";
  if (obj.items && obj.items.length > 0) return `${obj.repr}`;
  return obj.repr;
}

export function MemoryDiagram({ step }: MemoryDiagramProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const heapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const nestedRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [arrows, setArrows] = useState<ArrowLine[]>([]);

  const frames: TraceFrame[] = step
    ? step.frames && step.frames.length > 0
      ? step.frames
      : [{ fnName: "<module>", line: step.lineNumber, locals: step.locals }]
    : [];

  // Collect heap objects reachable from every visible frame.
  const heapObjects: HeapObject[] = [];
  if (step) {
    const visited = new Set<string>();
    const collect = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      const obj = step.heap[id];
      if (!obj) return;
      heapObjects.push(obj);
      for (const child of obj.refs ?? []) collect(child);
    };
    for (const frame of frames) {
      for (const id of Object.values(frame.locals)) collect(id);
    }
  }

  const ownersByHeapId: Record<string, string[]> = {};
  frames.forEach((frame, frameIdx) => {
    for (const [name, id] of Object.entries(frame.locals)) {
      const label = frames.length > 1 ? `${frameIdx}:${name}` : name;
      (ownersByHeapId[id] ??= []).push(label);
    }
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || !step) {
      setArrows([]);
      return;
    }
    const cRect = container.getBoundingClientRect();
    const next: ArrowLine[] = [];

    frames.forEach((frame, frameIdx) => {
      for (const [name, heapId] of Object.entries(frame.locals)) {
        const localEl = localRefs.current[`${frameIdx}:${name}`];
        const heapEl = heapRefs.current[heapId];
        if (!localEl || !heapEl) continue;
        const vRect = localEl.getBoundingClientRect();
        const hRect = heapEl.getBoundingClientRect();
        next.push({
          key: `local:${frameIdx}:${name}->${heapId}`,
          x1: vRect.right - cRect.left,
          y1: vRect.top + vRect.height / 2 - cRect.top,
          x2: hRect.left - cRect.left,
          y2: hRect.top + Math.min(28, hRect.height / 2) - cRect.top,
          kind: (ownersByHeapId[heapId]?.length ?? 0) > 1 ? "alias" : "local",
        });
      }
    });

    for (const obj of heapObjects) {
      (obj.refs ?? []).forEach((childId, idx) => {
        if (childId === obj.id) return;
        const childObj = step.heap[childId];
        if (!childObj || !CONTAINER_TYPES.has(childObj.type)) return;
        const childAnchor = nestedRefs.current[`${obj.id}:${idx}`];
        const targetEl = heapRefs.current[childId];
        if (!childAnchor || !targetEl) return;
        const aRect = childAnchor.getBoundingClientRect();
        const tRect = targetEl.getBoundingClientRect();
        next.push({
          key: `nested:${obj.id}:${idx}->${childId}`,
          x1: aRect.right - cRect.left,
          y1: aRect.top + aRect.height / 2 - cRect.top,
          x2: tRect.left - cRect.left,
          y2: tRect.top + 18 - cRect.top,
          kind: "nested",
        });
      });
    }
    setArrows(next);
  }, [step]);

  useEffect(() => {
    const onResize = () => setArrows((prev) => [...prev]);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Recompute when layout changes after step updates or fonts load.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setArrows((prev) => [...prev]);
    }, 30);
    return () => window.clearTimeout(id);
  }, [step]);

  if (!step || frames.length === 0) {
    return (
      <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-6 text-center text-sm text-slate-500">
        Run or step through code to inspect stack frames and heap object references.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative border border-slate-200 rounded-xl bg-white p-4 overflow-hidden"
    >
      <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          {[
            ["mem-arrow-sky", "#0284c7"],
            ["mem-arrow-amber", "#d97706"],
            ["mem-arrow-violet", "#7c3aed"],
          ].map(([id, color]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
            </marker>
          ))}
        </defs>
        {arrows.map((a) => {
          const dx = Math.max(18, Math.abs(a.x2 - a.x1) * 0.45);
          const pathD =
            a.kind === "nested"
              ? `M ${a.x1} ${a.y1} C ${a.x1 + dx} ${a.y1}, ${a.x2 - dx} ${a.y2}, ${a.x2 - 4} ${a.y2}`
              : `M ${a.x1} ${a.y1} C ${a.x1 + dx} ${a.y1}, ${a.x2 - dx} ${a.y2}, ${a.x2 - 4} ${a.y2}`;
          const stroke =
            a.kind === "alias" ? "#d97706" : a.kind === "nested" ? "#7c3aed" : "#0284c7";
          const marker =
            a.kind === "alias"
              ? "url(#mem-arrow-amber)"
              : a.kind === "nested"
                ? "url(#mem-arrow-violet)"
                : "url(#mem-arrow-sky)";
          return (
            <path
              key={a.key}
              d={pathD}
              fill="none"
              stroke={stroke}
              strokeWidth={a.kind === "alias" ? 2.4 : 2}
              strokeDasharray={a.kind === "nested" ? "5 3" : undefined}
              markerEnd={marker}
            />
          );
        })}
      </svg>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
        {/* Stack Frames Column */}
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-2">
            Call Stack ({frames.length} {frames.length === 1 ? "frame" : "frames"})
          </div>
          <div className="space-y-2.5">
            {frames.map((frame, frameIdx) => (
              <div
                key={`${frame.fnName}-${frameIdx}`}
                className={`rounded-xl border p-2.5 ${
                  frameIdx === frames.length - 1
                    ? "border-sky-300 bg-sky-50/40"
                    : "border-slate-200 bg-slate-50/70"
                }`}
                style={{ marginLeft: `${Math.min(frameIdx * 8, 24)}px` }}
              >
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-mono font-semibold text-slate-800">
                    {frame.fnName}()
                  </span>
                  <span className="font-mono text-slate-500">line {frame.line}</span>
                </div>
                {Object.keys(frame.locals).length === 0 ? (
                  <div className="text-[11px] text-slate-400 italic">no local variables</div>
                ) : (
                  <div className="space-y-1.5">
                    {Object.entries(frame.locals).map(([varName, heapId]) => {
                      const ownerCount = ownersByHeapId[heapId]?.length ?? 0;
                      const aliased = ownerCount > 1;
                      return (
                        <div
                          key={varName}
                          ref={(el) => {
                            localRefs.current[`${frameIdx}:${varName}`] = el;
                          }}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-mono ${
                            aliased
                              ? "border-amber-300 bg-amber-50/70 text-slate-900"
                              : "border-slate-200 bg-white text-slate-900"
                          }`}
                        >
                          <span className="font-semibold">{varName}</span>
                          <span className="text-[10px] text-slate-500 tabular-nums">{heapId}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Heap Column */}
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-2">
            Heap Memory ({heapObjects.length} objects)
          </div>
          <div className="space-y-2.5">
            {heapObjects.map((obj) => {
              const owners = ownersByHeapId[obj.id] ?? [];
              const isAliased = owners.length > 1;
              const isContainer = CONTAINER_TYPES.has(obj.type);
              return (
                <div
                  key={obj.id}
                  ref={(el) => {
                    heapRefs.current[obj.id] = el;
                  }}
                  className={`px-3 py-2 rounded-lg border ${
                    isAliased
                      ? "border-amber-400 bg-amber-50/80"
                      : isContainer
                        ? "border-violet-200 bg-violet-50/40"
                        : "border-sky-200 bg-sky-50/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span className="font-mono">
                      {obj.type} @ {obj.id}
                    </span>
                    {isAliased ? (
                      <span className="font-medium text-amber-800">
                        Shared by {owners.join(" & ")}
                      </span>
                    ) : null}
                  </div>
                  <div className="font-mono text-xs font-medium text-slate-900 break-all">
                    {describeHeapValue(obj)}
                  </div>
                  {(obj.refs ?? []).length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(obj.refs ?? []).map((childId, idx) => {
                        const child = step.heap[childId];
                        const isNestedContainer = Boolean(child && CONTAINER_TYPES.has(child.type));
                        return (
                          <span
                            key={`${childId}-${idx}`}
                            ref={(el) => {
                              nestedRefs.current[`${obj.id}:${idx}`] = el;
                            }}
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                              isNestedContainer
                                ? "border-violet-300 bg-white text-violet-800"
                                : "border-slate-200 bg-white/70 text-slate-500"
                            }`}
                          >
                            {isNestedContainer ? `→ ${childId}` : child?.repr ?? childId}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
