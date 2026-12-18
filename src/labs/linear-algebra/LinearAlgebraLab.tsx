import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import { NumericSlider, ToggleGroup } from "../../components/LabControls.tsx";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  LINEAR_ALGEBRA_RANGES,
  computeEigenDirections,
  computeLinearAlgebraDerived,
  createInitialLinearAlgebraState,
  describeLinearAlgebraState,
  evaluateLinearAlgebraCondition,
  type CompositionOrder,
  type LinearAlgebraMode,
  type LinearAlgebraState,
  type Matrix2x2,
} from "./linear-algebra-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{ value: LinearAlgebraMode; label: string }> = [
  { value: "transform", label: "Transform" },
  { value: "compose", label: "Compose" },
];

const ORDER_OPTIONS: ReadonlyArray<{ value: CompositionOrder; label: string }> = [
  { value: "MN", label: "MN (apply N first, then M)" },
  { value: "NM", label: "NM (apply M first, then N)" },
];

type EntryKey = "m00" | "m01" | "m10" | "m11" | "n00" | "n01" | "n10" | "n11";

const MATRIX_FIELDS: ReadonlyArray<{ key: EntryKey; label: string; hint: string }> = [
  { key: "m00", label: "m00 (row 1, col 1)", hint: "x-coordinate of M·e1" },
  { key: "m01", label: "m01 (row 1, col 2)", hint: "x-coordinate of M·e2" },
  { key: "m10", label: "m10 (row 2, col 1)", hint: "y-coordinate of M·e1" },
  { key: "m11", label: "m11 (row 2, col 2)", hint: "y-coordinate of M·e2" },
];

const SECOND_MATRIX_FIELDS: ReadonlyArray<{ key: EntryKey; label: string }> = [
  { key: "n00", label: "n00 (row 1, col 1)" },
  { key: "n01", label: "n01 (row 1, col 2)" },
  { key: "n10", label: "n10 (row 2, col 1)" },
  { key: "n11", label: "n11 (row 2, col 2)" },
];

const R = LINEAR_ALGEBRA_RANGES.entry;
const SCALE = 32;
const CENTER_X = 210;
const CENTER_Y = 160;

function toSvg(x: number, y: number): [number, number] {
  return [CENTER_X + x * SCALE, CENTER_Y - y * SCALE];
}

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

function matrixFromState(state: LinearAlgebraState): Matrix2x2 {
  return { m00: state.m00, m01: state.m01, m10: state.m10, m11: state.m11 };
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function clampEntry(value: number): number {
  return Math.max(R.min, Math.min(R.max, value));
}

export function LinearAlgebraLab({
  topic,
  ref,
  onStateChange,
  predictionUnlocked = true,
}: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<LinearAlgebraState>(() => createInitialLinearAlgebraState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");
  const [showEigenvectors, setShowEigenvectors] = useState(true);

  useEffect(() => {
    setState(createInitialLinearAlgebraState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const derived = useMemo(() => computeLinearAlgebraDerived(state), [state]);
  const activeMatrix = useMemo<Matrix2x2>(
    () => (state.mode === "compose" ? derived.composition : matrixFromState(state)),
    [derived.composition, state],
  );
  const activeDerived = useMemo(() => {
    const det = activeMatrix.m00 * activeMatrix.m11 - activeMatrix.m01 * activeMatrix.m10;
    const trace = activeMatrix.m00 + activeMatrix.m11;
    const disc = trace * trace - 4 * det;
    return {
      determinant: det,
      trace,
      unitSquareArea: Math.abs(det),
      basisIndependent: Math.abs(det) > 1e-9,
      eigenReal: disc >= -1e-9,
      discriminant: disc,
    };
  }, [activeMatrix]);
  const eigenDirections = useMemo(
    () => (activeDerived.eigenReal ? computeEigenDirections(activeMatrix) : []),
    [activeDerived.eigenReal, activeMatrix],
  );

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    return {
      labId: "linear-algebra",
      summaryText: describeLinearAlgebraState(state),
      structuredState: {
        ...state,
        ...derived,
        unit_square_area: derived.unitSquareArea,
        basis_independent: derived.basisIndependent,
        eigen_real: derived.eigenReal,
        composition_order: derived.compositionOrder,
        activeMatrix,
        activeDeterminant: activeDerived.determinant,
        activeTrace: activeDerived.trace,
        activeUnitSquareArea: activeDerived.unitSquareArea,
        activeBasisIndependent: activeDerived.basisIndependent,
        activeEigenReal: activeDerived.eigenReal,
      },
      lastUserAction: lastAction,
      error: null,
    };
  }, [activeDerived, activeMatrix, derived, lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        if (!predictionUnlocked) return;
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap =
              payload.snapshot && typeof payload.snapshot === "object"
                ? (payload.snapshot as { structuredState?: Record<string, unknown> })
                : null;
            const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
            return createInitialLinearAlgebraState({ ...prev, ...restored });
          }
          if (action === "set_mode") {
            if (payload.mode === "transform" || payload.mode === "compose") {
              return { ...prev, mode: payload.mode };
            }
            return prev;
          }
          if (action === "set_order") {
            const order = payload.order ?? payload.value;
            if (order === "MN" || order === "NM") return { ...prev, order };
            return prev;
          }
          const entryActions: Record<string, EntryKey> = {
            set_m00: "m00",
            set_m01: "m01",
            set_m10: "m10",
            set_m11: "m11",
            set_n00: "n00",
            set_n01: "n01",
            set_n10: "n10",
            set_n11: "n11",
          };
          const key = entryActions[action];
          if (key) {
            const value = parseFiniteNumber(payload[key] ?? payload.value);
            if (value === null) return prev;
            return createInitialLinearAlgebraState({ ...prev, [key]: clampEntry(value) });
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateLinearAlgebraCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, predictionUnlocked, state],
  );

  const setEntry = (key: EntryKey, value: number) => {
    if (!predictionUnlocked) return;
    setLastAction(`set_${key}`);
    setState((prev) => createInitialLinearAlgebraState({ ...prev, [key]: value }));
  };

  const resetTransform = () => {
    if (!predictionUnlocked) return;
    setLastAction("reset_transform");
    setState(createInitialLinearAlgebraState(cfg));
  };

  const applyTransform = (matrix: Matrix2x2, x: number, y: number): [number, number] => [
    matrix.m00 * x + matrix.m01 * y,
    matrix.m10 * x + matrix.m11 * y,
  ];

  const origin = toSvg(0, 0);
  const unitSquareOriginal: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const transformedSquare: Array<[number, number]> = [
    [0, 0],
    [activeMatrix.m00, activeMatrix.m10],
    [activeMatrix.m00 + activeMatrix.m01, activeMatrix.m10 + activeMatrix.m11],
    [activeMatrix.m01, activeMatrix.m11],
  ];
  const polygonPoints = transformedSquare
    .map(([x, y]) => toSvg(x, y).join(","))
    .join(" ");
  const originalPoints = unitSquareOriginal.map(([x, y]) => toSvg(x, y).join(",")).join(" ");
  const e1 = applyTransform(activeMatrix, 1, 0);
  const e2 = applyTransform(activeMatrix, 0, 1);
  const e1Svg = toSvg(e1[0], e1[1]);
  const e2Svg = toSvg(e2[0], e2[1]);
  const e1Label = toSvg(e1[0] * 0.72, e1[1] * 0.72);
  const e2Label = toSvg(e2[0] * 0.72, e2[1] * 0.72);
  const aSvg = toSvg(activeMatrix.m00, activeMatrix.m10);
  const bSvg = toSvg(activeMatrix.m01, activeMatrix.m11);

  const gridLines: Array<{ x1: number; y1: number; x2: number; y2: number; strong: boolean }> = [];
  for (let i = -6; i <= 6; i += 1) {
    gridLines.push({
      x1: toSvg(i, -5)[0],
      y1: toSvg(i, -5)[1],
      x2: toSvg(i, 5)[0],
      y2: toSvg(i, 5)[1],
      strong: i === 0,
    });
  }
  for (let j = -5; j <= 5; j += 1) {
    gridLines.push({
      x1: toSvg(-6, j)[0],
      y1: toSvg(-6, j)[1],
      x2: toSvg(6, j)[0],
      y2: toSvg(6, j)[1],
      strong: j === 0,
    });
  }

  const punnettEntries = MATRIX_FIELDS.map((field) => ({
    label: field.label,
    value: state[field.key],
    key: field.key,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Move the plane by changing M, or compose two transforms and watch the unit square move.
        </p>
        <button
          type="button"
          onClick={resetTransform}
          disabled={!predictionUnlocked}
          className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset transform
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-4">
        <div className="space-y-4">
          <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
            <h3 className="text-sm font-semibold text-slate-800">Matrix controls</h3>
            <ToggleGroup
              label="Lab mode"
              value={state.mode}
              options={MODE_OPTIONS}
              onChange={(mode) => {
                if (!predictionUnlocked) return;
                setLastAction("set_mode");
                setState((prev) => ({ ...prev, mode }));
              }}
              disabled={!predictionUnlocked}
            />
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700">Matrix M</div>
              {MATRIX_FIELDS.map((field) => (
                <NumericSlider
                  key={field.key}
                  label={field.label}
                  hint={field.hint}
                  value={state[field.key]}
                  min={R.min}
                  max={R.max}
                  step={R.step}
                  numberStep={R.numberStep}
                  decimals={2}
                  onChange={(value) => setEntry(field.key, value)}
                  disabled={!predictionUnlocked}
                />
              ))}
            </div>

            {state.mode === "compose" ? (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-700">Matrix N (second transform)</div>
                {SECOND_MATRIX_FIELDS.map((field) => (
                  <NumericSlider
                    key={field.key}
                    label={field.label}
                    value={state[field.key]}
                    min={R.min}
                    max={R.max}
                    step={R.step}
                    numberStep={R.numberStep}
                    decimals={2}
                    onChange={(value) => setEntry(field.key, value)}
                    disabled={!predictionUnlocked}
                  />
                ))}
                <ToggleGroup
                  label="Composition order"
                  value={state.order}
                  options={ORDER_OPTIONS}
                  onChange={(order) => {
                    if (!predictionUnlocked) return;
                    setLastAction("set_order");
                    setState((prev) => ({ ...prev, order }));
                  }}
                  disabled={!predictionUnlocked}
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
                Compose mode lets you multiply M by a second matrix N and compare MN with NM.
              </p>
            )}

            <label className="flex items-center gap-2 min-h-9 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={showEigenvectors}
                disabled={!predictionUnlocked}
                onChange={(event) => setShowEigenvectors(event.target.checked)}
                className="h-6 w-6 accent-indigo-600 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
              Show real eigenvector directions
            </label>
          </section>
        </div>

        <div className="space-y-4">
          <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
            <figcaption className="text-xs font-semibold text-slate-800">
              {state.mode === "compose" ? `Composition ${state.order} acting on the plane` : "Matrix M acting on the plane"}
            </figcaption>
            <svg
              viewBox="0 0 420 320"
              role="img"
              aria-labelledby="linalg-figure-title linalg-figure-desc"
              className="w-full h-auto border border-slate-100 rounded-lg bg-slate-50"
            >
              <title id="linalg-figure-title">Transformed unit square and basis vectors</title>
              <desc id="linalg-figure-desc">
                {`Active matrix [[${fmt(activeMatrix.m00)}, ${fmt(activeMatrix.m01)}], [${fmt(activeMatrix.m10)}, ${fmt(activeMatrix.m11)}]]. Determinant ${fmt(activeDerived.determinant, 3)}, trace ${fmt(activeDerived.trace, 3)}, unit-square area scale ${fmt(activeDerived.unitSquareArea, 3)}. Basis vectors are ${activeDerived.basisIndependent ? "independent" : "dependent (collapsed)"}. ${activeDerived.eigenReal ? "Real eigenvector directions are drawn as dotted lines." : "Eigenvalues are complex; no real eigenvector lines are drawn."} Exact values are listed in the table below.`}
              </desc>
              {gridLines.map((line, index) => (
                <line
                  key={index}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke={line.strong ? "#94a3b8" : "#e2e8f0"}
                  strokeWidth={line.strong ? 1.4 : 1}
                />
              ))}
              <polygon
                points={originalPoints}
                fill="none"
                stroke="#64748b"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <polygon
                points={polygonPoints}
                fill={activeDerived.basisIndependent ? "rgba(79, 70, 229, 0.16)" : "rgba(190, 18, 60, 0.13)"}
                stroke={activeDerived.basisIndependent ? "#4338ca" : "#be123c"}
                strokeWidth={2}
              />
              <line
                x1={origin[0]}
                y1={origin[1]}
                x2={e1Svg[0]}
                y2={e1Svg[1]}
                stroke="#047857"
                strokeWidth={2.5}
              />
              <line
                x1={origin[0]}
                y1={origin[1]}
                x2={e2Svg[0]}
                y2={e2Svg[1]}
                stroke="#b45309"
                strokeWidth={2.5}
                strokeDasharray="7 3"
              />
              <circle cx={aSvg[0]} cy={aSvg[1]} r={3.5} fill="#047857" />
              <circle cx={bSvg[0]} cy={bSvg[1]} r={3.5} fill="#b45309" />
              <text x={e1Label[0]} y={e1Label[1]} className="fill-emerald-800 text-[10px] font-mono font-semibold">
                e1&apos;
              </text>
              <text x={e2Label[0]} y={e2Label[1]} className="fill-amber-800 text-[10px] font-mono font-semibold">
                e2&apos;
              </text>
              {showEigenvectors && activeDerived.eigenReal
                ? eigenDirections.flatMap((direction, index) => {
                    const [x1, y1] = toSvg(-5 * direction.x, -5 * direction.y);
                    const [x2, y2] = toSvg(5 * direction.x, 5 * direction.y);
                    const labelPoint = toSvg(3.4 * direction.x, 3.4 * direction.y);
                    return [
                      <line
                        key={`eigen-line-${index}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#7c3aed"
                        strokeWidth={1.8}
                        strokeDasharray="2 5"
                      />,
                      <text
                        key={`eigen-label-${index}`}
                        x={labelPoint[0]}
                        y={labelPoint[1]}
                        className="fill-violet-800 text-[10px] font-mono"
                      >
                        λ={fmt(direction.eigenvalue, 2)}
                      </text>,
                    ];
                  })
                : null}
              <text x={10} y={310} className="fill-slate-600 text-[9px]">
                Dashed square = original unit square; colored polygon = transformed unit square
              </text>
            </svg>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>e1&apos; = first column of active matrix (solid green)</span>
              <span>e2&apos; = second column (dashed amber)</span>
              <span>Dotted violet = real eigenvector directions</span>
            </div>
          </figure>

          <div
            role="status"
            aria-live="polite"
            className="border border-indigo-200 rounded-xl bg-indigo-50/70 p-3 text-xs text-indigo-950 leading-relaxed"
          >
            <div className="font-semibold text-indigo-900 mb-0.5">Current result</div>
            <div className="font-mono text-xs mb-1">
              det(M) = {fmt(derived.determinant, 3)} · trace(M) = {fmt(derived.trace, 3)} · |det| area scale ={" "}
              {fmt(derived.unitSquareArea, 3)}
            </div>
            <p className="mb-1">
              Basis {derived.basisIndependent ? "independent (non-collapsed square)" : "dependent (unit square collapsed to a line or point)"};{" "}
              {derived.eigenReal
                ? `real eigenvalues ${derived.eigenvalues.map((value) => fmt(value, 3)).join(", ")}`
                : "complex eigenvalues (no real eigenvectors)"}.
            </p>
            <p>{describeLinearAlgebraState(state)}</p>
          </div>

          <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto space-y-3">
            <table className="w-full text-xs text-left">
              <caption className="text-left text-xs font-semibold text-slate-700 mb-1.5">
                Matrix values and transform properties (text alternative to the plane diagram)
              </caption>
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="py-1 pr-2 font-semibold">Quantity</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Value</th>
                  <th scope="col" className="py-1 font-semibold">Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {punnettEntries.map((entry) => (
                  <tr key={entry.key}>
                    <th scope="row" className="py-1 pr-2 font-mono font-medium text-slate-700">
                      {entry.key}
                    </th>
                    <td className="py-1 pr-2 font-mono">{fmt(entry.value)}</td>
                    <td className="py-1 text-slate-600">Matrix M entry</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-700">det(M)</th>
                  <td className="py-1 pr-2 font-mono">{fmt(derived.determinant, 3)}</td>
                  <td className="py-1 text-slate-600">Signed area scaling; negative flips orientation</td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-700">trace(M)</th>
                  <td className="py-1 pr-2 font-mono">{fmt(derived.trace, 3)}</td>
                  <td className="py-1 text-slate-600">Sum of diagonal entries = sum of eigenvalues</td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Unit-square area scale</th>
                  <td className="py-1 pr-2 font-mono">{fmt(derived.unitSquareArea, 3)}</td>
                  <td className="py-1 text-slate-600">|det(M)|; zero means collapsed</td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Basis independent</th>
                  <td className="py-1 pr-2 font-mono">{derived.basisIndependent ? "true" : "false"}</td>
                  <td className="py-1 text-slate-600">Columns span the plane (det ≠ 0)</td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Real eigenvalues</th>
                  <td className="py-1 pr-2 font-mono">
                    {derived.eigenReal
                      ? derived.eigenvalues.map((value) => fmt(value, 3)).join(", ")
                      : "none (complex)"}
                  </td>
                  <td className="py-1 text-slate-600">Real iff trace² − 4·det ≥ 0</td>
                </tr>
              </tbody>
            </table>

            {state.mode === "compose" ? (
              <table className="w-full text-xs text-left">
                <caption className="text-left text-xs font-semibold text-slate-700 mb-1.5">
                  Composition matrices for order {state.order}
                </caption>
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="py-1 pr-2 font-semibold">Matrix</th>
                    <th scope="col" className="py-1 pr-2 font-semibold">Row 1</th>
                    <th scope="col" className="py-1 font-semibold">Row 2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <th scope="row" className="py-1 pr-2 font-medium text-slate-700">M</th>
                    <td className="py-1 pr-2 font-mono">[{fmt(state.m00)}, {fmt(state.m01)}]</td>
                    <td className="py-1 font-mono">[{fmt(state.m10)}, {fmt(state.m11)}]</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-1 pr-2 font-medium text-slate-700">N</th>
                    <td className="py-1 pr-2 font-mono">[{fmt(state.n00)}, {fmt(state.n01)}]</td>
                    <td className="py-1 font-mono">[{fmt(state.n10)}, {fmt(state.n11)}]</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-1 pr-2 font-medium text-slate-700">
                      {state.order === "MN" ? "M·N (N first, then M)" : "N·M (M first, then N)"}
                    </th>
                    <td className="py-1 pr-2 font-mono">
                      [{fmt(derived.composition.m00, 3)}, {fmt(derived.composition.m01, 3)}]
                    </td>
                    <td className="py-1 font-mono">
                      [{fmt(derived.composition.m10, 3)}, {fmt(derived.composition.m11, 3)}]
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500 leading-relaxed">
        Scope note: 2×2 real matrices acting on R². det, trace, unit-square area, independence, and eigenvalue reality
        always refer to matrix M; compose mode applies N first for order MN (M·N) or M first for order NM (N·M).
        Real eigenvalues can repeat, in which case one eigendirection is shown. The signed area scale of the active
        diagram is {fmt(activeDerived.determinant, 3)}.
      </p>
    </div>
  );
}
