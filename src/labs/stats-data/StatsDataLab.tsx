import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  computeLinearRegression,
  computeNormalStats,
  createInitialStatsState,
  evaluateStatsCondition,
  normalPdf,
  type ScatterPoint,
  type StatsLabState,
} from "./stats-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

const REGRESSION_PRESETS = [
  { label: "Strong positive", points: [
    { id: "p1", x: 1, y: 2 }, { id: "p2", x: 2, y: 4.2 }, { id: "p3", x: 3, y: 5.9 },
    { id: "p4", x: 4, y: 8.1 }, { id: "p5", x: 5, y: 10 },
  ] },
  { label: "Flat / no correlation", points: [
    { id: "p1", x: 1, y: 6 }, { id: "p2", x: 2, y: 3 }, { id: "p3", x: 3, y: 7 },
    { id: "p4", x: 4, y: 4 }, { id: "p5", x: 5, y: 5 },
  ] },
  { label: "Negative + outlier", points: [
    { id: "p1", x: 1, y: 9 }, { id: "p2", x: 2, y: 8 }, { id: "p3", x: 3, y: 6.9 },
    { id: "p4", x: 4, y: 5.8 }, { id: "p5", x: 9, y: 9.5 },
  ] },
] as const;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function StatsDataLab({ topic, ref, onStateChange }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<StatsLabState>(() => createInitialStatsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");
  const [dragId, setDragId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setState(createInitialStatsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const norm = computeNormalStats(state.mu, state.sigma, state.z);
    const reg = computeLinearRegression(state.points);
    const summaryText =
      state.mode === "normal"
        ? `Normal distribution: mu=${state.mu.toFixed(2)}, sigma=${state.sigma.toFixed(2)}, z=${state.z.toFixed(2)}, x=${norm.x.toFixed(2)}, left tail P(Z<=z)=${(norm.leftTail * 100).toFixed(2)}%.`
        : `Linear regression: ${reg.n} points, y=${reg.intercept.toFixed(3)}+${reg.slope.toFixed(3)}x, R^2=${reg.r2.toFixed(3)}, r=${reg.correlation.toFixed(3)}.`;
    return {
      labId: "stats-data",
      summaryText,
      structuredState: { ...state, regression: state.mode === "regression" ? reg : undefined },
      lastUserAction: lastAction,
      error: null,
    };
  }, [lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap = payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
            const restored = (snap?.structuredState ?? payload) as Partial<StatsLabState>;
            return { ...prev, ...restored };
          }
          if (action === "set_mode" && (payload.mode === "normal" || payload.mode === "regression")) {
            return { ...prev, mode: payload.mode };
          }
          if (action === "set_mu" && typeof payload.mu === "number") {
            return { ...prev, mu: clamp(payload.mu, -4, 4) };
          }
          if (action === "set_sigma" && typeof payload.sigma === "number") {
            return { ...prev, sigma: clamp(payload.sigma, 0.2, 3) };
          }
          if (action === "set_z" && typeof payload.z === "number") {
            return { ...prev, z: clamp(payload.z, -4, 4) };
          }
          if (action === "add_point" || action === "add_outlier") {
            const rx = Number(payload.x);
            const ry = Number(payload.y);
            const fallback = action === "add_outlier" ? [9, 2.2] : [6, 6];
            const x = clamp(Number.isFinite(rx) ? rx : fallback[0], 0, 10);
            const y = clamp(Number.isFinite(ry) ? ry : fallback[1], 0, 10);
            const id = `p${prev.nextPointId}`;
            return {
              ...prev,
              points: [...prev.points, { id, x, y }].slice(0, 30),
              nextPointId: prev.nextPointId + 1,
            };
          }
          if (action === "remove_point" && typeof payload.id === "string") {
            return {
              ...prev,
              points: prev.points.filter((p) => p.id !== payload.id),
            };
          }
          if (action === "reset_points") {
            return { ...prev, points: createInitialStatsState({}).points, nextPointId: 6 };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateStatsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const norm = computeNormalStats(state.mu, state.sigma, state.z);
  const reg = computeLinearRegression(state.points);

  const bell = useMemo(() => {
    const xs: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 160; i += 1) {
      const x = -4 + (8 * i) / 160;
      xs.push({ x, y: normalPdf(x) });
    }
    return xs;
  }, []);

  const plot = { left: 58, right: 612, top: 36, bottom: 336, width: 554, height: 300 };
  const bellToX = (x: number) => plot.left + ((x + 4) / 8) * plot.width;
  const bellToY = (y: number) => plot.bottom - (y / 0.45) * plot.height;
  const bellLine = bell
    .map((p, i) => `${i === 0 ? "M" : "L"}${bellToX(p.x).toFixed(1)},${bellToY(p.y).toFixed(1)}`)
    .join(" ");
  const tailPoints = bell
    .filter((p) => p.x <= state.z)
    .map((p) => `${bellToX(p.x).toFixed(1)},${bellToY(p.y).toFixed(1)}`);
  const tailPath =
    tailPoints.length > 0
      ? `M${bellToX(-4)},${plot.bottom} L${tailPoints.join(" L")} L${bellToX(
          Math.min(state.z, 4),
        )},${plot.bottom} Z`
      : "";
  const zPx = bellToX(clamp(state.z, -4, 4));
  const zPy = bellToY(normalPdf(state.z));

  const regToX = (x: number) => plot.left + (clamp(x, 0, 10) / 10) * plot.width;
  const regToY = (y: number) => plot.bottom - (clamp(y, 0, 10) / 10) * plot.height;
  const lineStart = regToX(0);
  const lineEnd = regToX(10);

  const pointerToData = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * 640;
    const svgY = ((clientY - rect.top) / rect.height) * 400;
    return {
      x: clamp(((svgX - plot.left) / plot.width) * 10, 0, 10),
      y: clamp(((plot.bottom - svgY) / plot.height) * 10, 0, 10),
    };
  };

  const updatePoint = (id: string, clientX: number, clientY: number) => {
    const data = pointerToData(clientX, clientY);
    if (!data) return;
    setState((prev) => ({
      ...prev,
      points: prev.points.map((p) =>
        p.id === id ? { ...p, x: Math.round(data.x * 100) / 100, y: Math.round(data.y * 100) / 100 } : p,
      ),
    }));
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            { id: "normal", label: "Normal & Z-Score" },
            { id: "regression", label: "Linear Regression" },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setState((s) => ({ ...s, mode: tab.id }));
                setLastAction(`switch_mode:${tab.id}`);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                state.mode === tab.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setState(createInitialStatsState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {state.mode === "normal" ? (
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">Standard Normal Distribution &amp; Z-Score</span>
            <span className="font-mono text-slate-600">
              x = μ + zσ = {norm.x.toFixed(2)} · P(Z ≤ z) = {(norm.leftTail * 100).toFixed(2)}%
            </span>
          </div>
          <svg viewBox="0 0 640 400" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="Normal distribution curve with shaded left tail">
            <line x1={plot.left} y1={plot.bottom} x2={plot.right + 10} y2={plot.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            <line x1={plot.left} y1={plot.top} x2={plot.left} y2={plot.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((tick) => (
              <g key={tick}>
                <line x1={bellToX(tick)} y1={plot.bottom} x2={bellToX(tick)} y2={plot.bottom + 5} stroke="#64748B" />
                <text x={bellToX(tick)} y={plot.bottom + 20} textAnchor="middle" className="fill-slate-500 text-[11px] font-mono">
                  {tick === 0 ? "μ" : `${tick > 0 ? "+" : ""}${tick}σ`}
                </text>
              </g>
            ))}
            {tailPath ? <path d={tailPath} fill="#38BDF8" fillOpacity={0.45} stroke="none" /> : null}
            <path d={bellLine} fill="none" stroke="#0F172A" strokeWidth={2.5} />
            <line x1={zPx} y1={zPy} x2={zPx} y2={plot.bottom} stroke="#DC2626" strokeWidth={2} strokeDasharray="5 4" />
            <circle cx={zPx} cy={zPy} r={5} fill="#DC2626" />
            <text x={clamp(zPx + 8, 100, 560)} y={Math.max(plot.top + 16, zPy - 10)} className="fill-red-700 text-[12px] font-mono font-semibold">
              z = {state.z.toFixed(2)}
            </text>
            <text x={112} y={plot.top + 14} className="fill-sky-800 text-[12px] font-mono">
              Shaded left tail: {(norm.leftTail * 100).toFixed(2)}%
            </text>
          </svg>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([
              { key: "mu" as const, label: "Mean (μ)", value: state.mu, min: -3, max: 3, step: 0.1 },
              { key: "sigma" as const, label: "Std Dev (σ)", value: state.sigma, min: 0.2, max: 3, step: 0.1 },
              { key: "z" as const, label: "Z-Score (z)", value: state.z, min: -4, max: 4, step: 0.05 },
            ]).map((sl) => (
              <div key={sl.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`stats-${sl.key}`} className="font-medium text-slate-700">{sl.label}</label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{sl.value.toFixed(2)}</span>
                </div>
                <input
                  id={`stats-${sl.key}`}
                  type="range"
                  min={sl.min}
                  max={sl.max}
                  step={sl.step}
                  value={sl.value}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setState((s) => ({ ...s, [sl.key]: next }));
                    setLastAction(`drag_${sl.key}`);
                  }}
                  className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 tabular-nums">
            <div><span className="text-slate-500 font-sans">Raw x: </span>{norm.x.toFixed(2)}</div>
            <div><span className="text-slate-500 font-sans">Left tail: </span>{(norm.leftTail * 100).toFixed(2)}%</div>
            <div><span className="text-slate-500 font-sans">Right tail: </span>{(norm.rightTail * 100).toFixed(2)}%</div>
            <div><span className="text-slate-500 font-sans">|Z| within: </span>{(norm.betweenNegZAndZ * 100).toFixed(2)}%</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "95% central (|z| ≤ 1.96)", z: 1.96, mu: 0, sigma: 1 },
              { label: "Right-tail 5% (z = 1.645)", z: 1.645, mu: 0, sigma: 1 },
              { label: "Shifted μ = 2, σ = 0.5, z = -1", z: -1, mu: 2, sigma: 0.5 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, z: p.z, mu: p.mu, sigma: p.sigma }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">Interactive Least-Squares Regression</span>
            <span className="font-mono text-slate-600">
              ŷ = {reg.intercept.toFixed(2)} + {reg.slope.toFixed(2)}x · R² = {reg.r2.toFixed(3)}
            </span>
          </div>
          <svg
            ref={svgRef}
            viewBox="0 0 640 400"
            className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD] touch-none select-none cursor-crosshair"
            role="img"
            aria-label="Scatter plot with regression line; click to add a point or drag points"
            onPointerDown={(e) => {
              if (dragId) return;
              if ((e.target as Element).closest?.("[data-point]")) return;
              const data = pointerToData(e.clientX, e.clientY);
              if (!data) return;
              setState((prev) => {
                const id = `p${prev.nextPointId}`;
                return {
                  ...prev,
                  points: [...prev.points, { id, x: Math.round(data.x * 100) / 100, y: Math.round(data.y * 100) / 100 }].slice(0, 30),
                  nextPointId: prev.nextPointId + 1,
                };
              });
              setLastAction("click_add_point");
            }}
            onPointerMove={(e) => {
              if (dragId) updatePoint(dragId, e.clientX, e.clientY);
            }}
            onPointerUp={() => setDragId(null)}
            onPointerLeave={() => setDragId(null)}
          >
            {[0, 2, 4, 6, 8, 10].map((tick) => (
              <g key={tick}>
                <line x1={plot.left} y1={regToY(tick)} x2={plot.right} y2={regToY(tick)} stroke="#E2E8F0" />
                <line x1={regToX(tick)} y1={plot.top} x2={regToX(tick)} y2={plot.bottom} stroke="#E2E8F0" />
                <text x={plot.left - 10} y={regToY(tick) + 4} textAnchor="end" className="fill-slate-500 text-[11px] font-mono">{tick}</text>
                <text x={regToX(tick)} y={plot.bottom + 18} textAnchor="middle" className="fill-slate-500 text-[11px] font-mono">{tick}</text>
              </g>
            ))}
            <line x1={plot.left} y1={plot.bottom} x2={plot.right} y2={plot.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            <line x1={plot.left} y1={plot.top} x2={plot.left} y2={plot.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            <text x={plot.right - 6} y={plot.bottom + 34} textAnchor="end" className="fill-slate-600 text-[12px] font-semibold">x</text>
            <text x={plot.left - 38} y={plot.top + 4} className="fill-slate-600 text-[12px] font-semibold">y</text>
            <line
              x1={lineStart}
              y1={regToY(clamp(reg.intercept, 0, 10))}
              x2={lineEnd}
              y2={regToY(clamp(reg.intercept + reg.slope * 10, 0, 10))}
              stroke="#0284C7"
              strokeWidth={2.5}
              strokeDasharray="7 4"
            />
            {state.points.map((p: ScatterPoint) => (
              <circle
                key={p.id}
                data-point={p.id}
                cx={regToX(p.x)}
                cy={regToY(p.y)}
                r={dragId === p.id ? 9 : 7}
                fill={dragId === p.id ? "#F59E0B" : "#0F172A"}
                stroke="#FFFFFF"
                strokeWidth={2}
                className="cursor-grab"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragId(p.id);
                  setLastAction("drag_point");
                }}
              />
            ))}
            <text x={plot.left + 8} y={plot.top + 12} className="fill-slate-500 text-[11px]">
              Click anywhere to add a point · Drag any point to move it
            </text>
          </svg>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 tabular-nums">
            <div><span className="text-slate-500 font-sans">Slope: </span>{reg.slope.toFixed(3)}</div>
            <div><span className="text-slate-500 font-sans">Intercept: </span>{reg.intercept.toFixed(3)}</div>
            <div><span className="text-slate-500 font-sans">R²: </span>{reg.r2.toFixed(3)}</div>
            <div><span className="text-slate-500 font-sans">Points: </span>{reg.n}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {REGRESSION_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, points: preset.points.map((p) => ({ ...p })), nextPointId: preset.points.length + 1 }));
                  setLastAction(`preset:${preset.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setState((s) => ({
                  ...s,
                  points: [...s.points, { id: `p${s.nextPointId}`, x: 9, y: 2 }].slice(0, 30),
                  nextPointId: s.nextPointId + 1,
                }));
                setLastAction("add_outlier");
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            >
              Add Outlier (9, 2)
            </button>
            <button
              type="button"
              onClick={() => {
                setState((s) => ({ ...s, points: createInitialStatsState({}).points, nextPointId: 6 }));
                setLastAction("reset_points");
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              Reset Points
            </button>
          </div>
        </div>
      )}

      {topic.quickChecks?.length ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluateStatsCondition(state, qc.expectedCondition);
              return (
                <div key={qc.id} className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${passed ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                  <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${passed ? "text-success-700" : "text-slate-500"}`} />
                  <div><span className="font-medium">{qc.prompt}</span>{passed ? <span className="ml-1.5 font-semibold text-emerald-700">Passed</span> : null}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
