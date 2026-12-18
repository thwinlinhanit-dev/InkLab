import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import { CircleSliceWidget } from "./CircleSliceWidget.tsx";
import { CoordinateMathCanvas } from "./CoordinateMathCanvas.tsx";
import { CalculusCanvas } from "./CalculusCanvas.tsx";
import { evaluateMathCondition, type VisualMathMode, type VisualMathState } from "./math-conditions.ts";

interface VisualMathLabProps {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

function createInitialState(cfg: Record<string, unknown>): VisualMathState {
  const mode: VisualMathMode =
    cfg.mode === "linear-slope" ||
    cfg.mode === "unit-circle" ||
    cfg.mode === "calculus"
      ? cfg.mode
      : "circle-slice";
  return {
    mode,
    slices: typeof cfg.slices === "number" ? cfg.slices : 8,
    radius: typeof cfg.radius === "number" ? cfg.radius : 3,
    slope: typeof cfg.slope === "number" ? cfg.slope : 1.5,
    intercept: typeof cfg.intercept === "number" ? cfg.intercept : 1,
    angleDeg: typeof cfg.angleDeg === "number" ? cfg.angleDeg : 45,
    curveA: typeof cfg.curveA === "number" ? cfg.curveA : 1,
    pointX: typeof cfg.pointX === "number" ? cfg.pointX : 1,
    rectangles: typeof cfg.rectangles === "number" ? cfg.rectangles : 8,
  };
}
export function VisualMathLab({ topic, ref, onStateChange }: VisualMathLabProps) {
  const cfg = topic.initialLabConfig ?? {};
  const defaultMode: VisualMathMode = createInitialState(cfg).mode;

  const [state, setState] = useState<VisualMathState>(() => createInitialState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    let summaryText = "";
    if (state.mode === "circle-slice") {
      summaryText = `Circle Slice mode: N=${state.slices} wedges, radius r=${state.radius}, area=${(Math.PI * state.radius * state.radius).toFixed(2)}.`;
    } else if (state.mode === "linear-slope") {
      summaryText = `Linear Slope mode: y = ${state.slope.toFixed(1)}x + ${state.intercept.toFixed(1)}.`;
    } else if (state.mode === "unit-circle") {
      const rad = (state.angleDeg * Math.PI) / 180;
      summaryText = `Unit Circle mode: angle=${state.angleDeg} deg, cos=${Math.cos(rad).toFixed(3)}, sin=${Math.sin(rad).toFixed(3)}.`;
    } else {
      summaryText = `Calculus mode: f(x)=${state.curveA.toFixed(1)}x^2, point x=${state.pointX.toFixed(2)}, tangent slope=${(2 * state.curveA * state.pointX).toFixed(3)}, Riemann rectangles n=${state.rectangles}.`;
    }
    return {
      labId: "visual-math",
      summaryText,
      structuredState: { ...state },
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
        if (action === "restore_snapshot") {
          const snapshotPayload =
            payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
          const restored = snapshotPayload?.structuredState
            ? snapshotPayload.structuredState
            : payload;
          setState((prev) => ({ ...prev, ...restored } as VisualMathState));
          return;
        }
        setState((prev) => {
          if (action === "set_mode" && typeof payload.mode === "string") {
            if (
              payload.mode === "circle-slice" ||
              payload.mode === "linear-slope" ||
              payload.mode === "unit-circle" ||
              payload.mode === "calculus"
            ) {
              return { ...prev, mode: payload.mode };
            }
          }
          if (action === "set_function" && typeof payload.curveA === "number") {
            return { ...prev, curveA: Math.max(-2, Math.min(2, payload.curveA)) };
          }
          if (action === "set_point" && typeof payload.pointX === "number") {
            return { ...prev, pointX: Math.max(0, Math.min(2, payload.pointX)) };
          }
          if (action === "set_rectangles" && typeof payload.rectangles === "number") {
            return { ...prev, rectangles: Math.max(1, Math.min(64, Math.round(payload.rectangles))) };
          }
          if (action === "set_slices" && typeof payload.slices === "number") {
            return { ...prev, slices: Math.max(4, Math.min(64, payload.slices)) };
          }
          if (action === "set_radius" && typeof payload.radius === "number") {
            return { ...prev, radius: Math.max(1, Math.min(5, payload.radius)) };
          }
          if (action === "set_slope" && typeof payload.slope === "number") {
            return { ...prev, slope: Math.max(-4, Math.min(4, payload.slope)) };
          }
          if (action === "set_intercept" && typeof payload.intercept === "number") {
            return { ...prev, intercept: Math.max(-5, Math.min(5, payload.intercept)) };
          }
          if (action === "set_angle" && typeof payload.angleDeg === "number") {
            return { ...prev, angleDeg: Math.max(0, Math.min(360, payload.angleDeg)) };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateMathCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const resetDefaults = () => {
    setState(createInitialState(cfg));
    setLastAction("reset");
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Mode Switcher & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "circle-slice", label: "Circle Slices" },
              { id: "linear-slope", label: "Linear Slope" },
              { id: "unit-circle", label: "Unit Circle" },
              { id: "calculus", label: "Calculus (f, f', ∫)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setState((s) => ({ ...s, mode: tab.id }));
                setLastAction(`switch_mode:${tab.id}`);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                state.mode === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Parameters
        </button>
      </div>

      {/* Active Visual Math Canvas */}
      {state.mode === "circle-slice" ? (
        <CircleSliceWidget slices={state.slices} radius={state.radius} />
      ) : state.mode === "calculus" ? (
        <CalculusCanvas
          state={{
            curveA: state.curveA,
            pointX: state.pointX,
            rectangles: state.rectangles,
          }}
        />
      ) : (
        <CoordinateMathCanvas
          mode={state.mode}
          slope={state.slope}
          intercept={state.intercept}
          angleDeg={state.angleDeg}
        />
      )}

      {/* Quick Exploration Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">Presets:</span>
        {state.mode === "circle-slice" ? (
          <>
            {[
              { label: "Coarse (N=6)", slices: 6 },
              { label: "Medium (N=16)", slices: 16 },
              { label: "Rectangle Limit (N=48)", slices: 48 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, slices: p.slices }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : state.mode === "linear-slope" ? (
          <>
            {[
              { label: "Flat (m=0, b=2)", slope: 0, intercept: 2 },
              { label: "Steep Up (m=2.5, b=-1)", slope: 2.5, intercept: -1 },
              { label: "Falling (m=-1.5, b=2.5)", slope: -1.5, intercept: 2.5 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, slope: p.slope, intercept: p.intercept }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : state.mode === "unit-circle" ? (
          <>
            {[
              { label: "Q-I (45°)", angleDeg: 45 },
              { label: "Q-II (135°)", angleDeg: 135 },
              { label: "Q-III (225°)", angleDeg: 225 },
              { label: "Q-IV (315°)", angleDeg: 315 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, angleDeg: p.angleDeg }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : (
          <>
            {[
              { label: "f(x)=x² at x=1 (n=8)", curveA: 1, pointX: 1, rectangles: 8 },
              { label: "f(x)=2x² at x=1.5 (n=24)", curveA: 2, pointX: 1.5, rectangles: 24 },
              { label: "f(x)=-x² at x=1 (n=48)", curveA: -1, pointX: 1, rectangles: 48 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setState((s) => ({
                    ...s,
                    curveA: p.curveA,
                    pointX: p.pointX,
                    rectangles: p.rectangles,
                  }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Parameter Sliders */}
      <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
        {state.mode === "circle-slice" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-slices" className="font-medium text-slate-700">
                  Wedge Slices (N)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.slices} wedges
                </span>
              </div>
              <input
                id="slider-slices"
                type="range"
                min={4}
                max={64}
                step={2}
                value={state.slices}
                onChange={(e) => {
                  setState((s) => ({ ...s, slices: Number(e.target.value) }));
                  setLastAction("drag_slices");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-radius" className="font-medium text-slate-700">
                  Circle Radius (r)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.radius} units
                </span>
              </div>
              <input
                id="slider-radius"
                type="range"
                min={1}
                max={5}
                step={0.5}
                value={state.radius}
                onChange={(e) => {
                  setState((s) => ({ ...s, radius: Number(e.target.value) }));
                  setLastAction("drag_radius");
                }}
                className="w-full min-h-9 cursor-pointer accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </>
        ) : null}

        {state.mode === "linear-slope" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-slope" className="font-medium text-slate-700">
                  Slope (m)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  m = {state.slope.toFixed(1)}
                </span>
              </div>
              <input
                id="slider-slope"
                type="range"
                min={-4}
                max={4}
                step={0.5}
                value={state.slope}
                onChange={(e) => {
                  setState((s) => ({ ...s, slope: Number(e.target.value) }));
                  setLastAction("drag_slope");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-intercept" className="font-medium text-slate-700">
                  Y-Intercept (b)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  b = {state.intercept.toFixed(1)}
                </span>
              </div>
              <input
                id="slider-intercept"
                type="range"
                min={-4}
                max={4}
                step={0.5}
                value={state.intercept}
                onChange={(e) => {
                  setState((s) => ({ ...s, intercept: Number(e.target.value) }));
                  setLastAction("drag_intercept");
                }}
                className="w-full min-h-9 cursor-pointer accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </>
        ) : null}

        {state.mode === "calculus" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-curve-a" className="font-medium text-slate-700">
                  Function f(x) = a·x² — coefficient a
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  a = {state.curveA.toFixed(1)}
                </span>
              </div>
              <input
                id="slider-curve-a"
                type="range"
                min={-2}
                max={2}
                step={0.25}
                value={state.curveA}
                onChange={(e) => {
                  setState((s) => ({ ...s, curveA: Number(e.target.value) }));
                  setLastAction("drag_curve_a");
                }}
                className="w-full min-h-9 cursor-pointer accent-violet-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-point-x" className="font-medium text-slate-700">
                  Tangent point x
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  x = {state.pointX.toFixed(2)} · slope = {(2 * state.curveA * state.pointX).toFixed(2)}
                </span>
              </div>
              <input
                id="slider-point-x"
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={state.pointX}
                onChange={(e) => {
                  setState((s) => ({ ...s, pointX: Number(e.target.value) }));
                  setLastAction("drag_point_x");
                }}
                className="w-full min-h-9 cursor-pointer accent-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-rectangles" className="font-medium text-slate-700">
                  Riemann rectangles (n)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  n = {state.rectangles}
                </span>
              </div>
              <input
                id="slider-rectangles"
                type="range"
                min={1}
                max={64}
                step={1}
                value={state.rectangles}
                onChange={(e) => {
                  setState((s) => ({ ...s, rectangles: Number(e.target.value) }));
                  setLastAction("drag_rectangles");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </>
        ) : null}

        {state.mode === "unit-circle" ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-angle" className="font-medium text-slate-700">
                Angle (θ)
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {state.angleDeg}° ({((state.angleDeg * Math.PI) / 180).toFixed(2)} rad)
              </span>
            </div>
            <input
              id="slider-angle"
              type="range"
              min={0}
              max={360}
              step={5}
              value={state.angleDeg}
              onChange={(e) => {
                setState((s) => ({ ...s, angleDeg: Number(e.target.value) }));
                setLastAction("drag_angle");
              }}
              className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
        ) : null}
      </div>

      {/* Local Quick Checks */}
      {topic.quickChecks && topic.quickChecks.length > 0 ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluateMathCondition(state, qc.expectedCondition);
              return (
                <div
                  key={qc.id}
                  className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${
                    passed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      passed ? "text-success-700" : "text-slate-500"
                    }`}
                  />
                  <div>
                    <span className="font-medium">{qc.prompt}</span>
                    {passed ? (
                      <span className="ml-1.5 font-semibold text-emerald-700">Passed</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
