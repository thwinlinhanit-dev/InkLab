import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  COL_ACTIONS,
  ROW_ACTIONS,
  computeGameTheory,
  computeSupplyDemand,
  createInitialEconomicsState,
  evaluateEconomicsCondition,
  type EconomicsLabState,
} from "./economics-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

type PayoffKey = keyof Pick<
  EconomicsLabState,
  | "rowConfessColConfess"
  | "rowConfessColSilent"
  | "rowSilentColConfess"
  | "rowSilentColSilent"
  | "colConfessColConfess"
  | "colConfessColSilent"
  | "colSilentColConfess"
  | "colSilentColSilent"
>;

const ROW_PAYOFF_KEYS: [[PayoffKey, PayoffKey], [PayoffKey, PayoffKey]] = [
  ["rowConfessColConfess", "rowConfessColSilent"],
  ["rowSilentColConfess", "rowSilentColSilent"],
];
const COL_PAYOFF_KEYS: [[PayoffKey, PayoffKey], [PayoffKey, PayoffKey]] = [
  ["colSilentColSilent", "colSilentColConfess"],
  ["colConfessColSilent", "colConfessColConfess"],
];

const GAME_PRESETS = [
  {
    label: "Prisoner's Dilemma",
    values: {
      rowSilentColSilent: 3, rowSilentColConfess: -2, rowConfessColSilent: 5, rowConfessColConfess: 1,
      colSilentColSilent: 3, colSilentColConfess: 5, colConfessColSilent: -2, colConfessColConfess: 1,
    },
  },
  {
    label: "Coordination (Stag Hunt)",
    values: {
      rowSilentColSilent: 4, rowSilentColConfess: 0, rowConfessColSilent: 3, rowConfessColConfess: 3,
      colSilentColSilent: 4, colSilentColConfess: 3, colConfessColSilent: 0, colConfessColConfess: 3,
    },
  },
  {
    label: "Zero-sum Matching",
    values: {
      rowSilentColSilent: 1, rowSilentColConfess: -1, rowConfessColSilent: -1, rowConfessColConfess: 1,
      colSilentColSilent: -1, colSilentColConfess: 1, colConfessColSilent: 1, colConfessColConfess: -1,
    },
  },
] as const;

export function EconomicsSimLab({ topic, ref, onStateChange }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<EconomicsLabState>(() => createInitialEconomicsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialEconomicsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const sd = computeSupplyDemand(state.demandShift, state.supplyShift);
    const gt = computeGameTheory(state);
    const summaryText =
      state.mode === "supply-demand"
        ? `Supply & demand: demand shift=${state.demandShift}, supply shift=${state.supplyShift}, equilibrium price=${sd.price.toFixed(2)}, quantity=${sd.quantity.toFixed(2)}, consumer surplus=${sd.consumerSurplus.toFixed(2)}, producer surplus=${sd.producerSurplus.toFixed(2)}.`
        : `2x2 game theory: payoff matrix (${gt.rowPayoffs[0].join(",")} / ${gt.rowPayoffs[1].join(",")}), Nash equilibria=${gt.nashEquilibria.map((n) => `(${n.row},${n.col})`).join(" ") || "none"}.`;
    return {
      labId: "economics-sim",
      summaryText,
      structuredState: { ...state, supplyDemand: state.mode === "supply-demand" ? sd : undefined },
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
            const restored = (snap?.structuredState ?? payload) as Partial<EconomicsLabState>;
            return { ...prev, ...restored };
          }
          if (action === "set_mode" && (payload.mode === "supply-demand" || payload.mode === "game-theory")) {
            return { ...prev, mode: payload.mode };
          }
          if (action === "set_demand_shift" && typeof payload.demandShift === "number") {
            return { ...prev, demandShift: Math.max(-40, Math.min(40, payload.demandShift)) };
          }
          if (action === "set_supply_shift" && typeof payload.supplyShift === "number") {
            return { ...prev, supplyShift: Math.max(-40, Math.min(40, payload.supplyShift)) };
          }
          if (action === "set_payoff" && typeof payload.value === "number") {
            const r = payload.row === 1 ? 1 : 0;
            const c = payload.col === 1 ? 1 : 0;
            const key = payload.player === "col" ? COL_PAYOFF_KEYS[r][c] : ROW_PAYOFF_KEYS[r][c];
            return { ...prev, [key]: Math.max(-20, Math.min(20, payload.value)) };
          }
          if (action === "set_payoffs") {
            const rp = Array.isArray(payload.rowPayoffs) ? payload.rowPayoffs : null;
            const cp = Array.isArray(payload.colPayoffs) ? payload.colPayoffs : null;
            const next = { ...prev };
            if (rp) {
              ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).forEach(([r, c]) => {
                const row = Array.isArray(rp[r]) ? (rp[r] as unknown[]) : null;
                if (row && typeof row[c] === "number") {
                  next[ROW_PAYOFF_KEYS[r][c]] = Math.max(-20, Math.min(20, row[c] as number));
                }
              });
            }
            if (cp) {
              ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).forEach(([r, c]) => {
                const row = Array.isArray(cp[r]) ? (cp[r] as unknown[]) : null;
                if (row && typeof row[c] === "number") {
                  next[COL_PAYOFF_KEYS[r][c]] = Math.max(-20, Math.min(20, row[c] as number));
                }
              });
            }
            return next;
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateEconomicsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const sd = computeSupplyDemand(state.demandShift, state.supplyShift);
  const gt = computeGameTheory(state);

  const graph = useMemo(() => {
    const left = 62, right = 612, top = 30, bottom = 332, maxQ = 130, maxP = 72;
    const x = (q: number) => left + (Math.max(0, Math.min(maxQ, q)) / maxQ) * (right - left);
    const y = (p: number) => bottom - (Math.max(0, Math.min(maxP, p)) / maxP) * (bottom - top);
    const demand = (q: number) => (120 + state.demandShift - q) / 2;
    const supply = (q: number) => (q - 10 - state.supplyShift) / 3;
    const makePath = (fn: (q: number) => number) => {
      const pts: string[] = [];
      for (let i = 0; i <= 130; i += 2) {
        pts.push(`${x(i).toFixed(1)},${y(fn(i)).toFixed(1)}`);
      }
      return `M${pts.join(" L")}`;
    };
    return {
      left, right, top, bottom,
      demandPath: makePath(demand),
      supplyPath: makePath(supply),
      eqX: x(sd.quantity),
      eqY: y(sd.price),
      csPath: `M${x(0)},${y(sd.demandChokePrice)} L${x(sd.quantity)},${y(sd.price)} L${x(0)},${y(sd.price)} Z`,
      psPath: `M${x(0)},${y(sd.supplyFloorPrice)} L${x(sd.quantity)},${y(sd.price)} L${x(0)},${y(sd.price)} Z`,
      demandQs: [0, 20, 40, 60, 80, 100, 120].map((q) => ({ q, p: demand(q) })),
      supplyQs: [0, 20, 40, 60, 80, 100, 120].map((q) => ({ q, p: supply(q) })),
    };
  }, [sd.demandChokePrice, sd.price, sd.quantity, sd.supplyFloorPrice, state.demandShift, state.supplyShift]);

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            { id: "supply-demand", label: "Supply & Demand" },
            { id: "game-theory", label: "2×2 Game Theory" },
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
            setState(createInitialEconomicsState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {state.mode === "supply-demand" ? (
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">Market Equilibrium &amp; Surplus</span>
            <span className="font-mono text-slate-600">
              P* = ${sd.price.toFixed(2)} · Q* = {sd.quantity.toFixed(1)} units
            </span>
          </div>
          <svg viewBox="0 0 640 400" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="Supply and demand diagram with equilibrium and surplus shading">
            <defs>
              <clipPath id="econ-clip"><rect x={graph.left} y={graph.top} width={graph.right - graph.left} height={graph.bottom - graph.top} /></clipPath>
            </defs>
            {[0, 20, 40, 60, 80, 100, 120].map((tick) => (
              <g key={tick}>
                <line x1={graph.left} y1={graph.bottom - (tick / 72) * (graph.bottom - graph.top)} x2={graph.right} y2={graph.bottom - (tick / 72) * (graph.bottom - graph.top)} stroke="#E2E8F0" />
                <line x1={graph.left + (tick / 130) * (graph.right - graph.left)} y1={graph.top} x2={graph.left + (tick / 130) * (graph.right - graph.left)} y2={graph.bottom} stroke="#EEF2F6" />
                <text x={graph.left - 10} y={graph.bottom - (tick / 72) * (graph.bottom - graph.top) + 4} textAnchor="end" className="fill-slate-500 text-[11px] font-mono">{tick}</text>
                <text x={graph.left + (tick / 130) * (graph.right - graph.left)} y={graph.bottom + 18} textAnchor="middle" className="fill-slate-500 text-[11px] font-mono">{tick}</text>
              </g>
            ))}
            <line x1={graph.left} y1={graph.bottom} x2={graph.right} y2={graph.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            <line x1={graph.left} y1={graph.top} x2={graph.left} y2={graph.bottom} stroke="#94A3B8" strokeWidth={1.5} />
            <text x={graph.right} y={graph.bottom + 36} textAnchor="end" className="fill-slate-600 text-[12px] font-semibold">Quantity (Q)</text>
            <text x={graph.left - 42} y={graph.top + 8} className="fill-slate-600 text-[12px] font-semibold">Price (P)</text>
            <g clipPath="url(#econ-clip)">
              <path d={graph.psPath} fill="#F59E0B" fillOpacity={0.22} />
              <path d={graph.csPath} fill="#0EA5E9" fillOpacity={0.22} />
              <path d={graph.demandPath} fill="none" stroke="#0284C7" strokeWidth={3} />
              <path d={graph.supplyPath} fill="none" stroke="#D97706" strokeWidth={3} />
              <line x1={graph.eqX} y1={graph.eqY} x2={graph.eqX} y2={graph.bottom} stroke="#0F172A" strokeWidth={1.6} strokeDasharray="5 4" />
              <line x1={graph.left} y1={graph.eqY} x2={graph.eqX} y2={graph.eqY} stroke="#0F172A" strokeWidth={1.6} strokeDasharray="5 4" />
              <circle cx={graph.eqX} cy={graph.eqY} r={6} fill="#0F172A" stroke="#FFFFFF" strokeWidth={2} />
            </g>
            <text x={graph.left + 16} y={graph.bottom - 16} className="fill-sky-800 text-[11px] font-mono">CS = {sd.consumerSurplus.toFixed(1)}</text>
            <text x={graph.left + 16} y={graph.bottom - 34} className="fill-amber-800 text-[11px] font-mono">PS = {sd.producerSurplus.toFixed(1)}</text>
            <text x={Math.min(graph.eqX + 10, 520)} y={Math.max(graph.eqY - 10, 48)} className="fill-slate-900 text-[12px] font-mono font-semibold">
              E* ({sd.quantity.toFixed(1)}, ${sd.price.toFixed(2)})
            </text>
          </svg>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {([
              { key: "demandShift" as const, label: "Demand Shift (→ right)", value: state.demandShift, color: "accent-sky-600" },
              { key: "supplyShift" as const, label: "Supply Shift (→ right)", value: state.supplyShift, color: "accent-amber-600" },
            ]).map((sl) => (
              <div key={sl.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`econ-${sl.key}`} className="font-medium text-slate-700">{sl.label}</label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{sl.value > 0 ? `+${sl.value}` : sl.value}</span>
                </div>
                <input
                  id={`econ-${sl.key}`}
                  type="range"
                  min={-30}
                  max={30}
                  step={1}
                  value={sl.value}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setState((s) => ({ ...s, [sl.key]: next }));
                    setLastAction(`drag_${sl.key}`);
                  }}
                  className={`min-h-9 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${sl.color}`}
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 tabular-nums">
            <div><span className="text-slate-500 font-sans">Price: </span>${sd.price.toFixed(2)}</div>
            <div><span className="text-slate-500 font-sans">Quantity: </span>{sd.quantity.toFixed(1)}</div>
            <div><span className="text-slate-500 font-sans">Consumer surplus: </span>{sd.consumerSurplus.toFixed(2)}</div>
            <div><span className="text-slate-500 font-sans">Producer surplus: </span>{sd.producerSurplus.toFixed(2)}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Demand boom (+20)", demandShift: 20, supplyShift: 0 },
              { label: "Supply shock (+20)", demandShift: 0, supplyShift: 20 },
              { label: "Both expand (+15)", demandShift: 15, supplyShift: 15 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, demandShift: preset.demandShift, supplyShift: preset.supplyShift }));
                  setLastAction(`preset:${preset.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">2×2 Normal-Form Game · Best Responses &amp; Nash Equilibrium</span>
            <span className="font-mono text-slate-600">
              Nash: {gt.nashEquilibria.length === 0 ? "none" : gt.nashEquilibria.map((n) => `(${ROW_ACTIONS[n.row]}, ${COL_ACTIONS[n.col]})`).join(", ")}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Row / Col</th>
                  {COL_ACTIONS.map((action) => (
                    <th key={action} className="px-3 py-2 text-center font-semibold">
                      {action}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROW_ACTIONS.map((rowAction, row) => (
                  <tr key={rowAction} className="border-t border-slate-200">
                    <th className="px-3 py-2 text-left bg-slate-50 font-semibold">
                      {rowAction}
                    </th>
                    {COL_ACTIONS.map((colAction, col) => {
                      const isNash = gt.nashEquilibria.some((eq) => eq.row === row && eq.col === col);
                      const rowBRHere = gt.rowBestResponse[col] === row;
                      const colBRHere = gt.colBestResponse[row] === col;
                      return (
                        <td key={colAction} className="p-2 align-top">
                          <div className={`rounded-lg border p-2.5 space-y-1.5 ${isNash ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200" : "border-slate-200 bg-slate-50/60"}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-900">
                                ({gt.rowPayoffs[row][col]}, {gt.colPayoffs[row][col]})
                              </span>
                              {isNash ? <span className="px-1.5 py-0.5 rounded bg-success-700 text-white text-xs font-semibold">Nash</span> : null}
                            </div>
                            <div className="flex flex-wrap gap-1 text-xs">
                              <span className={`px-1.5 py-0.5 rounded border ${rowBRHere ? "border-sky-300 bg-sky-50 text-sky-800 font-semibold" : "border-slate-200 bg-white text-slate-600"}`}>
                                Row BR {rowBRHere ? "✓" : "—"}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${colBRHere ? "border-amber-300 bg-amber-50 text-amber-800 font-semibold" : "border-slate-200 bg-white text-slate-600"}`}>
                                Col BR {colBRHere ? "✓" : "—"}
                              </span>
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[0, 1].flatMap((row) =>
              [0, 1].map((col) => (
                <div key={`${row}-${col}`} className="border border-slate-100 rounded-lg p-2.5 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    ({ROW_ACTIONS[row]}, {COL_ACTIONS[col]})
                  </div>
                  {(["row", "col"] as const).map((player) => {
                    const key = player === "col" ? COL_PAYOFF_KEYS[row][col] : ROW_PAYOFF_KEYS[row][col];
                    const value = state[key];
                    return (
                      <div key={player} className="flex items-center gap-2 text-xs">
                        <label htmlFor={`payoff-${player}-${row}-${col}`} className="w-9 text-slate-500 capitalize">{player}</label>
                        <input
                          id={`payoff-${player}-${row}-${col}`}
                          type="range"
                          min={-10}
                          max={10}
                          step={0.5}
                          value={value}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setState((s) => ({ ...s, [key]: next }));
                            setLastAction("drag_payoff");
                          }}
                          className="min-h-9 flex-1 cursor-pointer accent-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        />
                        <span className="w-9 text-right font-mono font-semibold text-slate-900 tabular-nums">{value}</span>
                      </div>
                    );
                  })}
                </div>
              )),
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {GAME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setState((s) => ({ ...s, ...preset.values }));
                  setLastAction(`preset:${preset.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {topic.quickChecks?.length ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluateEconomicsCondition(state, qc.expectedCondition);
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
