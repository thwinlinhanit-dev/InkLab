import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { AlertTriangle, CheckCircle2, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  GATE_KINDS,
  LOGIC_PRESETS,
  MAX_GATES,
  createInitialLogicState,
  evaluateCircuit,
  evaluateLogicLabCondition,
  truthTableForCircuit,
  type GateKind,
  type GateNode,
  type LogicLabState,
  type LogicPreset,
} from "./logic-lab-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const PRESET_OPTIONS: ReadonlyArray<{ value: LogicPreset; label: string }> = [
  { value: "or_only", label: "Start: OR only" },
  { value: "xor_no_carry", label: "Start: XOR, no carry" },
  { value: "nand_xor_redundant", label: "Start: NAND XOR + extra" },
];

const SOURCE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "A", label: "Input A" },
  { value: "B", label: "Input B" },
];

function isGateKind(value: unknown): value is GateKind {
  return typeof value === "string" && (GATE_KINDS as readonly string[]).includes(value);
}

function wireLabel(source: string): string {
  return source === "A" ? "Input A" : source === "B" ? "Input B" : source;
}

function gateOutput(state: LogicLabState, id: string, a: boolean, b: boolean): string {
  const evaluation = evaluateCircuit({ ...state, inputA: a, inputB: b });
  if (evaluation.error) return "—";
  if (id === "A") return a ? "1" : "0";
  if (id === "B") return b ? "1" : "0";
  const value = evaluation.gateValues[id];
  return value === undefined ? "—" : value ? "1" : "0";
}

export function DigitalLogicLab({ topic, ref, onStateChange, predictionUnlocked = true }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<LogicLabState>(() => createInitialLogicState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialLogicState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const evaluation = useMemo(() => evaluateCircuit(state), [state]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const outputs = evaluation.outputs;
    const summaryText = evaluation.error
      ? `Digital logic circuit error: ${evaluation.error}`
      : `Digital logic circuit: ${state.gates.length} gate(s); A=${state.inputA ? 1 : 0}, B=${state.inputB ? 1 : 0} → out=${outputs?.out ? 1 : 0}${state.wires.carry ? `, carry=${outputs?.carry ? 1 : 0}` : ""}; truth table ${state.truthTableComplete ? "verified" : "not verified"}.`;
    return {
      labId: "digital-logic",
      summaryText,
      structuredState: {
        gates: state.gates,
        wires: state.wires,
        inputA: state.inputA,
        inputB: state.inputB,
        truthTable: state.truthTable,
        truthTableComplete: state.truthTableComplete,
        out: outputs?.out ?? null,
        carry: outputs?.carry ?? null,
        error: evaluation.error,
      },
      lastUserAction: lastAction,
      error: evaluation.error,
    };
  }, [evaluation, lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  const refreshDerived = (next: LogicLabState, markEdited = true): LogicLabState => ({
    ...next,
    truthTable: truthTableForCircuit(next),
    truthTableComplete: markEdited ? false : next.truthTableComplete,
  });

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
            const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
            return createInitialLogicState({
              ...prev,
              ...restored,
              gates: Array.isArray(restored.gates) ? restored.gates : prev.gates,
              wires: restored.wires ?? prev.wires,
              truthTableComplete: restored.truthTableComplete === true,
            });
          }
          if (action === "set_preset") {
            const preset = payload.preset;
            if (typeof preset === "string" && (LOGIC_PRESETS as readonly string[]).includes(preset)) {
              return createInitialLogicState({ initialPreset: preset, inputA: prev.inputA, inputB: prev.inputB });
            }
            return prev;
          }
          if (action === "clear_circuit") {
            return refreshDerived({ ...prev, gates: [], wires: {} });
          }
          if (action === "add_gate") {
            const kind = isGateKind(payload.kind) ? payload.kind : "AND";
            const requestedId = typeof payload.id === "string" && payload.id.trim() ? payload.id.trim() : `g${prev.gates.length + 1}`;
            if (prev.gates.length >= MAX_GATES || prev.gates.some((g) => g.id === requestedId)) return prev;
            const inputs = Array.isArray(payload.inputs)
              ? payload.inputs.filter((item): item is string => typeof item === "string")
              : kind === "NOT"
                ? ["A"]
                : ["A", "B"];
            const normalizedInputs = kind === "NOT" ? inputs.slice(0, 1) : inputs.slice(0, 2);
            if (normalizedInputs.length === (kind === "NOT" ? 1 : 2)) {
              return refreshDerived({
                ...prev,
                gates: [...prev.gates, { id: requestedId, kind, inputs: normalizedInputs }],
              });
            }
            return prev;
          }
          if (action === "remove_gate" && typeof payload.id === "string") {
            const id = payload.id;
            return refreshDerived({
              ...prev,
              gates: prev.gates.filter((g) => g.id !== id),
              wires: {
                ...(prev.wires.out && prev.wires.out !== id ? { out: prev.wires.out } : {}),
                ...(prev.wires.carry && prev.wires.carry !== id ? { carry: prev.wires.carry } : {}),
              },
            });
          }
          if (action === "set_gate_kind" && typeof payload.id === "string" && isGateKind(payload.kind)) {
            return refreshDerived({
              ...prev,
              gates: prev.gates.map((gate) => {
                if (gate.id !== payload.id) return gate;
                const inputs = payload.kind === "NOT" ? [gate.inputs[0] ?? "A"] : [gate.inputs[0] ?? "A", gate.inputs[1] ?? gate.inputs[0] ?? "B"];
                return { ...gate, kind: payload.kind as GateKind, inputs };
              }),
            });
          }
          if (action === "set_gate_input" && typeof payload.id === "string" && typeof payload.source === "string") {
            const index = Number.isFinite(Number(payload.index)) ? Math.max(0, Math.trunc(Number(payload.index))) : 0;
            return refreshDerived({
              ...prev,
              gates: prev.gates.map((gate) => {
                if (gate.id !== payload.id) return gate;
                if (gate.kind === "NOT" && index > 0) return gate;
                const next = [...gate.inputs];
                next[index] = payload.source as string;
                return { ...gate, inputs: next };
              }),
            });
          }
          if (action === "set_wire" && (payload.name === "out" || payload.name === "carry")) {
            const source = typeof payload.source === "string" ? payload.source.trim() : "";
            const wires = { ...prev.wires };
            if (!source) delete wires[payload.name];
            else wires[payload.name] = source;
            return refreshDerived({ ...prev, wires }, false);
          }
          if (action === "set_input_a" || action === "toggle_input") {
            const nextA = action === "toggle_input" ? !prev.inputA : payload.value === true || payload.value === "1" || payload.value === 1;
            return refreshDerived({ ...prev, inputA: nextA }, false);
          }
          if (action === "set_input_b") {
            return refreshDerived({ ...prev, inputB: payload.value === true || payload.value === "1" || payload.value === 1 }, false);
          }
          if (action === "verify_truth_table") {
            return {
              ...prev,
              truthTable: truthTableForCircuit(prev),
              truthTableComplete: evaluateCircuit(prev).error === null && prev.gates.length > 0,
            };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateLogicLabCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, evaluation, state],
  );

  const update = (next: LogicLabState) => {
    setState(refreshDerived(next));
    setLastAction("edited_circuit");
  };

  const toggleInput = (which: "A" | "B") => {
    if (!predictionUnlocked) return;
    setState((prev) => refreshDerived({ ...prev, [which === "A" ? "inputA" : "inputB"]: !prev[which === "A" ? "inputA" : "inputB"] }, false));
    setLastAction(`toggle_input_${which}`);
  };

  const addGate = (kind: GateKind) => {
    if (!predictionUnlocked || state.gates.length >= MAX_GATES) return;
    let index = state.gates.length + 1;
    let id = `g${index}`;
    const existing = new Set(state.gates.map((g) => g.id));
    while (existing.has(id)) {
      index += 1;
      id = `g${index}`;
    }
    const gate: GateNode = { id, kind, inputs: kind === "NOT" ? ["A"] : ["A", "B"] };
    update({ ...state, gates: [...state.gates, gate] });
  };

  const sourceOptions = useMemo(() => {
    const sources = ["A", "B", ...state.gates.map((gate) => gate.id)];
    return [
      ...SOURCE_OPTIONS,
      ...sources.filter((s) => s !== "A" && s !== "B").map((s) => ({ value: s, label: `${s} (gate)` })),
    ];
  }, [state.gates]);

  const outputRows = [
    { row: "A=0, B=0", a: false, b: false },
    { row: "A=0, B=1", a: false, b: true },
    { row: "A=1, B=0", a: true, b: false },
    { row: "A=1, B=1", a: true, b: true },
  ];

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {GATE_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => addGate(kind)}
              disabled={!predictionUnlocked || state.gates.length >= MAX_GATES}
              className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add {kind}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                if (!predictionUnlocked) return;
                setState(createInitialLogicState({ initialPreset: option.value, inputA: state.inputA, inputB: state.inputB }));
                setLastAction(`preset:${option.value}`);
              }}
              disabled={!predictionUnlocked}
              className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (!predictionUnlocked) return;
              setState(createInitialLogicState({ gates: [], wires: {} }));
              setLastAction("clear_circuit");
            }}
            disabled={!predictionUnlocked}
            className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        {evaluation.error ? (
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            {evaluation.error}
          </span>
        ) : (
          <span>
            Inputs A={state.inputA ? 1 : 0}, B={state.inputB ? 1 : 0} → out={evaluation.outputs?.out ? 1 : 0}
            {state.wires.carry ? `, carry=${evaluation.outputs?.carry ? 1 : 0}` : ""}. Gates: {state.gates.length}/{MAX_GATES}. Truth table{" "}
            {state.truthTableComplete ? "verified" : "not verified yet"}.
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-4">
        <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Inputs and output wires</h3>
          <div className="flex flex-wrap gap-2">
            {(["A", "B"] as const).map((which) => {
              const value = which === "A" ? state.inputA : state.inputB;
              return (
                <button
                  key={which}
                  type="button"
                  onClick={() => toggleInput(which)}
                  disabled={!predictionUnlocked}
                  aria-pressed={value}
                  className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg border disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                    value ? "border-indigo-500 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  Input {which} = {value ? 1 : 0}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(["out", "carry"] as const).map((wireName) => (
              <label key={wireName} className="text-xs text-slate-700 space-y-1">
                <span className="block font-semibold capitalize">{wireName} wire</span>
                <select
                  aria-label={`${wireName} wire source`}
                  value={state.wires[wireName] ?? ""}
                  disabled={!predictionUnlocked}
                  onChange={(event) => update({ ...state, wires: { ...state.wires, [wireName]: event.target.value } })}
                  className="w-full min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 disabled:opacity-60"
                >
                  <option value="">Not connected</option>
                  {sourceOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!predictionUnlocked) return;
              setState((prev) => ({
                ...prev,
                truthTable: truthTableForCircuit(prev),
                truthTableComplete: evaluateCircuit(prev).error === null && prev.gates.length > 0,
              }));
              setLastAction("verify_truth_table");
            }}
            disabled={!predictionUnlocked}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Verify truth table
          </button>
        </section>

        <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Gates ({state.gates.length}/{MAX_GATES})</h3>
          {state.gates.length === 0 ? (
            <p className="text-xs text-slate-500">No gates yet. Add one from the palette above.</p>
          ) : (
            <ul className="space-y-2">
              {state.gates.map((gate) => (
                <li key={gate.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-800">
                      {gate.id} = {gate.kind}({gate.inputs.join(", ")}) → {gateOutput(state, gate.id, state.inputA, state.inputB)}
                    </span>
                    <button
                      type="button"
                      onClick={() => update({ ...state, gates: state.gates.filter((g) => g.id !== gate.id) })}
                      disabled={!predictionUnlocked}
                      aria-label={`Remove gate ${gate.id}`}
                      className="inline-flex items-center justify-center min-h-8 min-w-8 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-rose-700 disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="text-[11px] text-slate-600">
                      <span className="sr-only">Gate {gate.id} kind</span>
                      <select
                        aria-label={`Gate ${gate.id} kind`}
                        value={gate.kind}
                        disabled={!predictionUnlocked}
                        onChange={(event) =>
                          update({
                            ...state,
                            gates: state.gates.map((g) => {
                              if (g.id !== gate.id) return g;
                              const kind = event.target.value as GateKind;
                              const inputs = kind === "NOT" ? [g.inputs[0] ?? "A"] : [g.inputs[0] ?? "A", g.inputs[1] ?? g.inputs[0] ?? "B"];
                              return { ...g, kind, inputs };
                            }),
                          })
                        }
                        className="min-h-8 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {GATE_KINDS.map((kind) => (
                          <option key={kind} value={kind}>
                            {kind}
                          </option>
                        ))}
                      </select>
                    </label>
                    {gate.inputs.map((input, inputIndex) => (
                      <label key={inputIndex} className="text-[11px] text-slate-600">
                        <span className="sr-only">Gate {gate.id} input {inputIndex + 1}</span>
                        <select
                          aria-label={`Gate ${gate.id} input ${inputIndex + 1}`}
                          value={input}
                          disabled={!predictionUnlocked}
                          onChange={(event) =>
                            update({
                              ...state,
                              gates: state.gates.map((g) => {
                                if (g.id !== gate.id) return g;
                                const next = [...g.inputs];
                                next[inputIndex] = event.target.value;
                                return { ...g, inputs: next };
                              }),
                            })
                          }
                          className="min-h-8 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                        >
                          {sourceOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="border border-slate-200 rounded-xl bg-white p-3">
        <table className="w-full text-xs text-left">
          <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
            Truth table for the current circuit
          </caption>
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-1 pr-2 font-semibold">Row</th>
              <th scope="col" className="py-1 pr-2 font-semibold">Out</th>
              <th scope="col" className="py-1 pr-2 font-semibold">Carry</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {outputRows.map((row, index) => {
              const result = state.truthTable[index];
              return (
                <tr key={row.row}>
                  <th scope="row" className="py-1 pr-2 font-mono font-medium text-slate-700">{row.row}</th>
                  <td className="py-1 pr-2 font-mono">{result ? (result.out ? "1" : "0") : "—"}</td>
                  <td className="py-1 pr-2 font-mono">{state.wires.carry ? (result ? (result.carry ? "1" : "0") : "—") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Scope note: combinational circuits only (no clocks, flip-flops, or timing); up to {MAX_GATES} gates with inputs A and B,
        acyclic wiring only. Out and carry wires are evaluated for the selected inputs; the truth table shows all four rows.
      </p>
    </div>
  );
}
