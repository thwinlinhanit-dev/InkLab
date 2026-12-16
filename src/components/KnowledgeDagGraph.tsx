import { CheckCircle2, Lock, Unlock } from "lucide-react";
import type { DependencyEdge, TopicNodeState } from "../curriculum/schema.ts";

interface KnowledgeDagGraphProps {
  nodes: TopicNodeState[];
  edges: DependencyEdge[];
  onOpenTopic: (slug: string) => void;
}

export function KnowledgeDagGraph({
  nodes,
  edges,
  onOpenTopic,
}: KnowledgeDagGraphProps) {
  // Compute topological depth (row 0 = no prerequisites, row 1+ = dependent)
  const depthMap = new Map<string, number>();
  for (const n of nodes) depthMap.set(n.topic.id, 0);

  for (let pass = 0; pass < nodes.length; pass++) {
    for (const e of edges) {
      const pDepth = depthMap.get(e.prerequisiteId) ?? 0;
      const cDepth = depthMap.get(e.topicId) ?? 0;
      if (pDepth + 1 > cDepth) {
        depthMap.set(e.topicId, pDepth + 1);
      }
    }
  }

  const rows = new Map<number, TopicNodeState[]>();
  for (const n of nodes) {
    const d = depthMap.get(n.topic.id) ?? 0;
    const list = rows.get(d) ?? [];
    list.push(n);
    rows.set(d, list);
  }

  const maxRow = Math.max(0, ...rows.keys());
  const maxColsInRow = Math.max(1, ...Array.from(rows.values()).map((r) => r.length));
  const cardW = 240;
  const cardH = 104;
  const svgWidth = Math.max(960, maxColsInRow * (cardW + 44) + 60);
  const rowHeight = 185;
  const svgHeight = Math.max(380, (maxRow + 1) * rowHeight + 40);

  const positions = new Map<string, { x: number; y: number }>();
  for (const [rowIdx, rowNodes] of rows.entries()) {
    const count = rowNodes.length;
    const spacing = svgWidth / (count + 1);
    rowNodes.forEach((node, idx) => {
      positions.set(node.topic.id, {
        x: spacing * (idx + 1) - cardW / 2,
        y: 36 + rowIdx * rowHeight,
      });
    });
  }

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-4 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs text-slate-500">
        <span>Click any unlocked or mastered node to open its interactive lab.</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-slate-700 inline-block" />
            Hard prerequisite
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 border-t-2 border-dashed border-slate-400 inline-block" />
            Soft background
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full min-w-[740px] h-auto"
        role="img"
        aria-label="Knowledge Tree prerequisite dependency graph"
      >
        <defs>
          <marker
            id="dag-arrow-hard"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
          </marker>
          <marker
            id="dag-arrow-soft"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
          </marker>
        </defs>

        {/* Dependency Edges */}
        {edges.map((edge) => {
          const from = positions.get(edge.prerequisiteId);
          const to = positions.get(edge.topicId);
          if (!from || !to) return null;

          const x1 = from.x + cardW / 2;
          const y1 = from.y + cardH;
          const x2 = to.x + cardW / 2;
          const y2 = to.y - 4;
          const midY = (y1 + y2) / 2;
          const pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

          const isHard = edge.strength === "hard";
          return (
            <path
              key={`${edge.prerequisiteId}->${edge.topicId}`}
              d={pathD}
              fill="none"
              stroke={isHard ? "#334155" : "#94a3b8"}
              strokeWidth={isHard ? 2 : 1.6}
              strokeDasharray={isHard ? undefined : "6 4"}
              markerEnd={isHard ? "url(#dag-arrow-hard)" : "url(#dag-arrow-soft)"}
            />
          );
        })}

        {/* Topic Nodes */}
        {nodes.map((node) => {
          const pos = positions.get(node.topic.id);
          if (!pos) return null;

          const isMastered = node.status === "mastered";
          const isLocked = node.status === "locked";

          return (
            <foreignObject
              key={node.topic.id}
              x={pos.x}
              y={pos.y}
              width={cardW}
              height={cardH}
            >
              <button
                type="button"
                onClick={() => {
                  if (!isLocked) {
                    onOpenTopic(node.topic.slug);
                  } else if (node.hardPrereqs[0]) {
                    const prereq = nodes.find(
                      (n) => n.topic.id === node.hardPrereqs[0].prerequisiteId,
                    );
                    if (prereq && prereq.status !== "locked") {
                      onOpenTopic(prereq.topic.slug);
                    }
                  }
                }}
                className={`w-full h-full text-left rounded-xl border p-3 flex flex-col justify-between transition-colors ${
                  isMastered
                    ? "border-emerald-300 bg-emerald-50/70 hover:border-emerald-400"
                    : isLocked
                      ? "border-slate-200 bg-slate-50 text-slate-500 cursor-pointer hover:border-slate-300"
                      : "border-sky-200 bg-white hover:border-sky-400 shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium capitalize text-slate-500">
                    {node.topic.subject} ·{" "}
                    {node.topic.labId === "python-trace"
                      ? "Python"
                      : node.topic.labId === "visual-math"
                        ? "Math"
                        : "Physics"}
                  </span>
                  {isMastered ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" />
                      Mastered
                    </span>
                  ) : isLocked ? (
                    <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                      <Unlock className="w-3 h-3" />
                      Unlocked
                    </span>
                  )}
                </div>
                <div className="font-display text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                  {node.topic.title}
                </div>
              </button>
            </foreignObject>
          );
        })}
      </svg>
    </div>
  );
}
