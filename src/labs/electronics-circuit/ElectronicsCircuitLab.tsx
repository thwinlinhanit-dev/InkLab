import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  GATES,
  computeDcCircuit,
  createInitialElectronicsState,
  evaluateElectronicsCondition,
  evaluateLogicGate,
  type CircuitTopology,
  type ElectronicsLabState,
  type LogicGate,
} from "./circuit-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

const TRUTH_ROWS: Array<[boolean, boolean]> = [
  [false, false],
  [false, true],
  [true, false],
  [true, true],
];

export function ElectronicsCircuitLab({ topic, ref, onStateChange }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<ElectronicsLabState>(() => createInitialElectronicsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialElectronicsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const dc = computeDcCircuit(state);
    const logic = evaluateLogicGate(state.gate, state.inputA, state.inputB);
    const summaryText =
      state.mode === "dc"
        ? `DC circuit (${state.topology}, switch ${state.switchClosed ? "closed" : "open"}): V=${state.voltage.toFixed(1)}V, Req=${dc.equivalentR.toFixed(2)}Ω, I=${dc.current.toFixed(3)}A, LED=${dc.ledOn ? "ON" : "OFF"}.`
        : `Logic mode: gate=${state.gate}, A=${state.inputA ? 1 : 0}, B=${state.inputB ? 1 : 0} → ${logic.label}. Truth rows verified ${state.verifiedTruthRows}/4.`;
    return {
      labId: "electronics-circuit",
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
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap = payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
            const restored = snap?.structuredState ?? payload;
            return { ...prev, ...(restored as Partial<ElectronicsLabState>) };
          }
          if (action === "set_mode" && (payload.mode === "dc" || payload.mode === "logic")) {
            return { ...prev, mode: payload.mode };
          }
          if (action === "set_voltage" && typeof payload.voltage === "number") {
            return { ...prev, voltage: Math.max(1, Math.min(24, payload.voltage)) };
          }
          for (const key of ["r1", "r2", "r3"] as const) {
            if (action === `set_${key}` && typeof payload[key] === "number") {
              return { ...prev, [key]: Math.max(1, Math.min(100, payload[key] as number)) };
            }
          }
          if (action === "set_topology" && typeof payload.topology === "string") {
            const t = payload.topology as CircuitTopology;
            if (t === "series" || t === "parallel" || t === "mixed") {
              return { ...prev, topology: t };
            }
          }
          if (action === "toggle_switch") return { ...prev, switchClosed: !prev.switchClosed };
          if (action === "set_switch") return { ...prev, switchClosed: payload.closed !== false };
          if (action === "set_gate" && GATES.includes(payload.gate as LogicGate)) {
            return { ...prev, gate: payload.gate as LogicGate, verifiedTruthRows: 0 };
          }
          if (action === "set_input_a") {
            return typeof payload.value === "boolean"
              ? { ...prev, inputA: payload.value }
              : { ...prev, inputA: !prev.inputA };
          }
          if (action === "set_input_b") {
            return typeof payload.value === "boolean"
              ? { ...prev, inputB: payload.value }
              : { ...prev, inputB: !prev.inputB };
          }
          if (action === "verify_truth_row") {
            const next = Math.min(4, prev.verifiedTruthRows + 1);
            const [a, b] = TRUTH_ROWS[next - 1] ?? [prev.inputA, prev.inputB];
            return { ...prev, inputA: a, inputB: b, verifiedTruthRows: next };
          }
          if (action === "reset_truth_table") return { ...prev, verifiedTruthRows: 0 };
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateElectronicsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const dc = computeDcCircuit(state);
  const logic = evaluateLogicGate(state.gate, state.inputA, state.inputB);
  const gateNode = (cx: number, value: string, active: boolean) => (
    <g>
      <rect x={cx - 70} y={90} width={140} height={90} rx={14} fill={active ? "#E0F2FE" : "#F8FAFC"} stroke="#334155" strokeWidth={2.5} />
      <text x={cx} y={118} textAnchor="middle" className="fill-slate-500 text-xs font-mono">Gate</text>
      <text x={cx} y={155} textAnchor="middle" className="fill-slate-900 text-[22px] font-bold font-mono">{value}</text>
    </g>
  );

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            { id: "dc", label: "DC Circuit Sandbox" },
            { id: "logic", label: "Logic Gates & Truth Table" },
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
            setState(createInitialElectronicsState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {state.mode === "dc" ? (
        <>
          <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">DC Series / Parallel Circuit Solver</span>
              <span className="font-mono text-slate-600">R_eq = {dc.equivalentR.toFixed(2)} Ω · I = {dc.current.toFixed(3)} A</span>
            </div>
            <svg viewBox="0 0 1000 280" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="DC circuit diagram">
              <rect x={90} y={80} width={230} height={120} rx={10} fill="#EFF6FF" stroke="#0284C7" strokeWidth={2.5} />
              <text x={205} y={52} textAnchor="middle" className="fill-sky-800 text-[13px] font-semibold">Battery {state.voltage.toFixed(1)} V</text>
              <line x1={90} y1={140} x2={30} y2={140} stroke="#0F172A" strokeWidth={3} />
              <line x1={30} y1={140} x2={30} y2={240} stroke="#0F172A" strokeWidth={3} />
              <line x1={320} y1={140} x2={760} y2={140} stroke="#0F172A" strokeWidth={3} />
              <g onClick={() => setState((s) => ({ ...s, switchClosed: !s.switchClosed }))} className="cursor-pointer">
                <line x1={360} y1={140} x2={440} y2={state.switchClosed ? 140 : 100} stroke="#0F172A" strokeWidth={4} strokeLinecap="round" />
                <circle cx={360} cy={140} r={6} fill="#334155" />
                <circle cx={440} cy={140} r={6} fill="#334155" />
                <text x={400} y={95} textAnchor="middle" className="fill-slate-600 text-[12px] font-mono">Switch {state.switchClosed ? "CLOSED" : "OPEN"}</text>
              </g>
              {[
                { x: 520, label: "R1", val: state.r1 },
                { x: 650, label: "R2", val: state.r2 },
                { x: 780, label: "R3", val: state.r3 },
              ].map((r, i) => (
                <g key={r.label}>
                  <rect x={r.x - 40} y={118} width={80} height={44} rx={6} fill={i === 0 || state.topology === "series" ? "#FEF3C7" : "#F1F5F9"} stroke="#64748B" strokeWidth={2} />
                  <text x={r.x} y={145} textAnchor="middle" className="fill-slate-800 text-[12px] font-mono font-semibold">{r.label} {r.val}Ω</text>
                </g>
              ))}
              <line x1={860} y1={140} x2={930} y2={140} stroke="#0F172A" strokeWidth={3} />
              <circle cx={870} cy={140} r={18} fill={dc.ledOn ? "#22C55E" : "#CBD5E1"} stroke="#0F172A" strokeWidth={2} />
              <text x={870} y={105} textAnchor="middle" className="fill-slate-700 text-[12px] font-mono">LED {dc.ledOn ? "ON" : "OFF"}</text>
              <line x1={930} y1={140} x2={930} y2={240} stroke="#0F172A" strokeWidth={3} />
              <line x1={30} y1={240} x2={930} y2={240} stroke="#0F172A" strokeWidth={3} />
              <text x={500} y={236} textAnchor="middle" className="fill-slate-600 text-[12px] font-mono">I = {dc.current.toFixed(3)} A · P = {dc.power.toFixed(2)} W</text>
              {dc.ledOn ? <circle cx={520} cy={140} r={5} fill="#22C55E" className="animate-pulse" /> : null}
            </svg>
            <div className="flex flex-wrap gap-2">
              {(["series", "parallel", "mixed"] as const).map((topo) => (
                <button
                  key={topo}
                  type="button"
                  onClick={() => setState((s) => ({ ...s, topology: topo }))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                    state.topology === topo ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {topo[0].toUpperCase() + topo.slice(1)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setState((s) => ({ ...s, switchClosed: !s.switchClosed }))}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {state.switchClosed ? "Open Switch" : "Close Switch"}
              </button>
            </div>
            {[
              { key: "voltage" as const, label: "Battery Voltage (V)", value: state.voltage, min: 1, max: 24, step: 0.5, unit: "V" },
              { key: "r1" as const, label: "Resistor R1", value: state.r1, min: 1, max: 100, step: 1, unit: "Ω" },
              { key: "r2" as const, label: "Resistor R2", value: state.r2, min: 1, max: 100, step: 1, unit: "Ω" },
              { key: "r3" as const, label: "Resistor R3 (mixed)", value: state.r3, min: 1, max: 100, step: 1, unit: "Ω" },
            ].map((sl) => (
              <div key={sl.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`elec-${sl.key}`} className="font-medium text-slate-700">{sl.label}</label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{sl.value.toFixed(1)} {sl.unit}</span>
                </div>
                <input
                  id={`elec-${sl.key}`}
                  type="range"
                  min={sl.min}
                  max={sl.max}
                  step={sl.step}
                  value={sl.value}
                  onChange={(e) => setState((s) => ({ ...s, [sl.key]: Number(e.target.value) }))}
                  className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
              </div>
            ))}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div><span className="text-slate-500 font-sans">Req: </span>{dc.equivalentR.toFixed(2)} Ω</div>
              <div><span className="text-slate-500 font-sans">I: </span>{dc.current.toFixed(3)} A</div>
              <div><span className="text-slate-500 font-sans">VR1: </span>{dc.resistorVoltage.toFixed(2)} V</div>
              <div><span className="text-slate-500 font-sans">Power: </span>{dc.power.toFixed(2)} W</div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">Logic Gate: {state.gate}</span>
              <span className="font-mono text-slate-600">A={state.inputA ? 1 : 0} · B={state.inputB ? 1 : 0} → {logic.label}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {GATES.map((gate) => (
                <button
                  key={gate}
                  type="button"
                  onClick={() => setState((s) => ({ ...s, gate, verifiedTruthRows: 0 }))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                    state.gate === gate ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {gate === "HALF_ADDER" ? "Half Adder" : gate}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setState((s) => ({ ...s, inputA: !s.inputA }))}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${state.inputA ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700"}`}
              >
                Input A = {state.inputA ? 1 : 0}
              </button>
              <button
                type="button"
                onClick={() => setState((s) => ({ ...s, inputB: !s.inputB }))}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${state.inputB ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700"}`}
              >
                Input B = {state.inputB ? 1 : 0}
              </button>
            </div>
            <svg viewBox="0 0 1000 280" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="Logic gate wiring diagram">
              <line x1={40} y1={120} x2={250} y2={120} stroke={state.inputA ? "#16A34A" : "#94A3B8"} strokeWidth={3} />
              <text x={40} y={108} className="fill-slate-700 text-[13px] font-mono">A = {state.inputA ? 1 : 0}</text>
              <line x1={40} y1={190} x2={250} y2={190} stroke={state.inputB ? "#16A34A" : "#94A3B8"} strokeWidth={3} />
              <text x={40} y={178} className="fill-slate-700 text-[13px] font-mono">B = {state.inputB ? 1 : 0}</text>
              {gateNode(340, logic.label, logic.out === 1)}
              <line x1={410} y1={135} x2={640} y2={135} stroke={logic.out === 1 ? "#16A34A" : "#94A3B8"} strokeWidth={3} />
              {logic.carry === 1 ? (
                <>
                  <line x1={410} y1={155} x2={640} y2={205} stroke="#16A34A" strokeWidth={3} />
                  <text x={690} y={215} className="fill-emerald-700 text-[13px] font-mono font-semibold">CARRY = 1</text>
                </>
              ) : null}
              <text x={670} y={142} className="fill-slate-900 text-[14px] font-mono font-semibold">OUT = {logic.out}</text>
              <text x={70} y={30} className="fill-slate-600 text-[13px] font-mono">Gate: {state.gate} · Active wires are green</text>
            </svg>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left">A</th>
                    <th className="px-3 py-2 text-left">B</th>
                    <th className="px-3 py-2 text-left">{state.gate === "HALF_ADDER" ? "SUM" : "OUT"}</th>
                    {state.gate === "HALF_ADDER" ? <th className="px-3 py-2 text-left">CARRY</th> : null}
                    <th className="px-3 py-2 text-left">Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {TRUTH_ROWS.map(([a, b], idx) => {
                    const row = evaluateLogicGate(state.gate, a, b);
                    const active = a === state.inputA && b === state.inputB;
                    const verified = idx < state.verifiedTruthRows;
                    return (
                      <tr key={`${a}-${b}`} className={active ? "bg-sky-50 font-semibold" : idx % 2 ? "bg-slate-50/60" : "bg-white"}>
                        <td className="px-3 py-1.5">{a ? 1 : 0}</td>
                        <td className="px-3 py-1.5">{b ? 1 : 0}</td>
                        <td className="px-3 py-1.5">{state.gate === "HALF_ADDER" ? row.sum : row.out}</td>
                        {state.gate === "HALF_ADDER" ? <td className="px-3 py-1.5">{row.carry}</td> : null}
                        <td className="px-3 py-1.5">{verified ? <CheckCircle2 className="w-4 h-4 text-emerald-600 inline" /> : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setState((s) => {
                    const next = Math.min(4, s.verifiedTruthRows + 1);
                    const [a, b] = TRUTH_ROWS[next - 1] ?? [s.inputA, s.inputB];
                    return { ...s, inputA: a, inputB: b, verifiedTruthRows: next };
                  });
                  setLastAction("verify_truth_row");
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800"
              >
                Verify Next Truth Row ({state.verifiedTruthRows}/4)
              </button>
              <button
                type="button"
                onClick={() => setState((s) => ({ ...s, verifiedTruthRows: 0 }))}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                Reset Truth Table
              </button>
            </div>
          </div>
        </>
      )}

      {topic.quickChecks?.length ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluateElectronicsCondition(state, qc.expectedCondition);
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
