import { evaluateConditionExpression } from "../condition-expression.ts";

export type GateKind = "AND" | "OR" | "NOT" | "NAND";
export type LogicSource = "A" | "B";

export interface GateNode {
  id: string;
  kind: GateKind;
  inputs: string[];
}

export interface LogicLabState {
  gates: GateNode[];
  /** Wire outputs: out is required, carry is optional. Each value is a source input (A/B) or a gate id. */
  wires: Record<string, string>;
  inputA: boolean;
  inputB: boolean;
  truthTable: Array<{ a: boolean; b: boolean; out: boolean; carry: boolean }>;
  truthTableComplete: boolean;
}

export const GATE_KINDS: readonly GateKind[] = ["AND", "OR", "NOT", "NAND"];
export const MAX_GATES = 6;
export const LOGIC_PRESETS = ["or_only", "xor_no_carry", "nand_xor_redundant"] as const;
export type LogicPreset = (typeof LOGIC_PRESETS)[number];

const INPUT_NAMES = ["A", "B"] as const;

export interface CircuitEvaluation {
  error: string | null;
  outputs: { out: boolean; carry: boolean } | null;
  gateValues: Record<string, boolean>;
  cycle: boolean;
}

function isGateKind(value: unknown): value is GateKind {
  return value === "AND" || value === "OR" || value === "NOT" || value === "NAND";
}

function normalizeGate(raw: unknown): GateNode | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || !obj.id.trim()) return null;
  if (!isGateKind(obj.kind)) return null;
  const inputs = Array.isArray(obj.inputs)
    ? obj.inputs.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, 2)
    : [];
  const expectedInputs = obj.kind === "NOT" ? 1 : 2;
  if (inputs.length !== expectedInputs) return null;
  return { id: obj.id.trim(), kind: obj.kind, inputs };
}

function normalizeWires(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if ((key === "out" || key === "carry") && typeof value === "string" && value.trim() !== "") {
      out[key] = value.trim();
    }
  }
  return out;
}

function presetCircuit(preset: LogicPreset, inputA: boolean, inputB: boolean): { gates: GateNode[]; wires: Record<string, string> } {
  if (preset === "or_only") {
    return {
      gates: [{ id: "or1", kind: "OR", inputs: ["A", "B"] }],
      wires: { out: "or1" },
    };
  }
  if (preset === "xor_no_carry") {
    return {
      gates: [
        { id: "and1", kind: "AND", inputs: ["A", "B"] },
        { id: "not1", kind: "NOT", inputs: ["and1"] },
        { id: "or1", kind: "OR", inputs: ["A", "B"] },
        { id: "and2", kind: "AND", inputs: ["or1", "not1"] },
      ],
      wires: { out: "and2" },
    };
  }
  if (preset === "nand_xor_redundant") {
    return {
      gates: [
        { id: "n1", kind: "NAND", inputs: ["A", "B"] },
        { id: "n2", kind: "NAND", inputs: ["A", "n1"] },
        { id: "n3", kind: "NAND", inputs: ["B", "n1"] },
        { id: "n4", kind: "NAND", inputs: ["n2", "n3"] },
        { id: "n5", kind: "NAND", inputs: ["A", "A"] },
      ],
      wires: { out: "n4" },
    };
  }
  return { gates: [], wires: {} };
}

/** Builds a starter circuit from an optional initialPreset; defaults to a blank circuit. */
export function createInitialLogicState(cfg: Record<string, unknown>): LogicLabState {
  const rawPreset = cfg.initialPreset;
  const preset = typeof rawPreset === "string" && (LOGIC_PRESETS as readonly string[]).includes(rawPreset)
    ? (rawPreset as LogicPreset)
    : null;
  const inputA = cfg.inputA === true;
  const inputB = cfg.inputB === true;
  const base = preset ? presetCircuit(preset, inputA, inputB) : { gates: [], wires: {} };
  const rawGates = Array.isArray(cfg.gates) ? cfg.gates : base.gates;
  const gates = rawGates
    .map(normalizeGate)
    .filter((gate: GateNode | null): gate is GateNode => gate !== null)
    .slice(0, MAX_GATES);
  const wires = normalizeWires(cfg.wires ?? base.wires);
  const state: LogicLabState = {
    gates,
    wires,
    inputA,
    inputB,
    truthTable: [],
    truthTableComplete: cfg.truthTableComplete === true,
  };
  state.truthTable = truthTableForCircuit(state);
  return state;
}

function sourceValue(source: string, inputA: boolean, inputB: boolean, gateValues: Record<string, boolean>): boolean | null {
  if (source === "A") return inputA;
  if (source === "B") return inputB;
  if (source in gateValues) return gateValues[source];
  return null;
}

function applyGate(kind: GateKind, a: boolean, b: boolean): boolean {
  if (kind === "AND") return a && b;
  if (kind === "OR") return a || b;
  if (kind === "NAND") return !(a && b);
  return !a;
}

/**
 * Deterministically evaluates the gate graph. Rejects unknown inputs, unknown gate
 * references, missing wires, duplicate/unknown ids, over-capacity graphs, and cycles.
 */
export function evaluateCircuit(state: Pick<LogicLabState, "gates" | "wires" | "inputA" | "inputB">): CircuitEvaluation {
  if (state.gates.length > MAX_GATES) {
    return { error: `At most ${MAX_GATES} gates are supported in v1.`, outputs: null, gateValues: {}, cycle: false };
  }
  const gateById = new Map<string, GateNode>();
  for (const gate of state.gates) {
    if (gate.id === "A" || gate.id === "B") {
      return { error: `Gate id "${gate.id}" conflicts with an input name.`, outputs: null, gateValues: {}, cycle: false };
    }
    if (gateById.has(gate.id)) {
      return { error: `Duplicate gate id "${gate.id}".`, outputs: null, gateValues: {}, cycle: false };
    }
    gateById.set(gate.id, gate);
  }

  const validSources = new Set<string>([...INPUT_NAMES, ...state.gates.map((gate) => gate.id)]);
  for (const gate of state.gates) {
    const expected = gate.kind === "NOT" ? 1 : 2;
    if (gate.inputs.length !== expected) {
      return {
        error: `${gate.kind} gate "${gate.id}" needs ${expected} input${expected === 1 ? "" : "s"}.`,
        outputs: null,
        gateValues: {},
        cycle: false,
      };
    }
    for (const input of gate.inputs) {
      if (!validSources.has(input)) {
        return { error: `Gate "${gate.id}" refers to unknown source "${input}".`, outputs: null, gateValues: {}, cycle: false };
      }
    }
  }
  const outWire = state.wires.out;
  if (!outWire || !validSources.has(outWire)) {
    return { error: outWire ? `Output wire refers to unknown source "${outWire}".` : "Connect the out wire to a source or gate.", outputs: null, gateValues: {}, cycle: false };
  }
  if (state.wires.carry !== undefined && !validSources.has(state.wires.carry)) {
    return { error: `Carry wire refers to unknown source "${state.wires.carry}".`, outputs: null, gateValues: {}, cycle: false };
  }

  const gateValues: Record<string, boolean> = {};
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const evaluateGate = (id: string): { value: boolean | null; error: string | null; cycle: boolean } => {
    if (id in gateValues) return { value: gateValues[id], error: null, cycle: false };
    if (id === "A") return { value: state.inputA, error: null, cycle: false };
    if (id === "B") return { value: state.inputB, error: null, cycle: false };
    const gate = gateById.get(id);
    if (!gate) return { value: null, error: `Unknown source "${id}".`, cycle: false };
    if (visiting.has(id)) {
      return { value: null, error: `Combinational loop detected at gate "${id}".`, cycle: true };
    }
    visiting.add(id);
    const values: boolean[] = [];
    for (const input of gate.inputs) {
      if (input === id || visiting.has(input)) {
        visiting.delete(id);
        return { value: null, error: `Combinational loop detected at gate "${id}".`, cycle: true };
      }
      const result = evaluateGate(input);
      if (result.error !== null) {
        visiting.delete(id);
        return result;
      }
      values.push(result.value as boolean);
    }
    visiting.delete(id);
    visited.add(id);
    const value = applyGate(gate.kind, values[0] ?? false, values[1] ?? values[0] ?? false);
    gateValues[id] = value;
    return { value, error: null, cycle: false };
  };

  for (const gate of state.gates) {
    const result = evaluateGate(gate.id);
    if (result.error !== null) {
      return { error: result.error, outputs: null, gateValues, cycle: result.cycle };
    }
  }

  const out = sourceValue(outWire, state.inputA, state.inputB, gateValues);
  const carry = state.wires.carry
    ? sourceValue(state.wires.carry, state.inputA, state.inputB, gateValues)
    : false;
  if (out === null || carry === null) {
    return { error: "Output wire refers to an unknown source.", outputs: null, gateValues, cycle: false };
  }
  return { error: null, outputs: { out, carry }, gateValues, cycle: false };
}

export function truthTableForCircuit(
  state: Pick<LogicLabState, "gates" | "wires" | "inputA" | "inputB">,
): Array<{ a: boolean; b: boolean; out: boolean; carry: boolean }> {
  const rows: Array<{ a: boolean; b: boolean; out: boolean; carry: boolean }> = [];
  for (const a of [false, true]) {
    for (const b of [false, true]) {
      const evaluation = evaluateCircuit({ ...state, inputA: a, inputB: b });
      rows.push({
        a,
        b,
        out: evaluation.outputs?.out ?? false,
        carry: evaluation.outputs?.carry ?? false,
      });
    }
  }
  return rows;
}

/**
 * Verifies the wired output against the target function across all four input
 * rows. For half-adder checks, the carry wire must also exist and match A AND B.
 */
export function circuitMatchesTarget(
  state: Pick<LogicLabState, "gates" | "wires">,
  target: "xor" | "half_adder",
): boolean {
  if (state.gates.length === 0) return false;
  if (target === "half_adder" && !state.wires.carry) return false;
  for (const a of [false, true]) {
    for (const b of [false, true]) {
      const evaluation = evaluateCircuit({ ...state, inputA: a, inputB: b });
      if (!evaluation.outputs) return false;
      if (evaluation.outputs.out !== (a !== b)) return false;
      if (target === "half_adder" && evaluation.outputs.carry !== (a && b)) return false;
    }
  }
  return true;
}

/** Deterministic boolean conditions currently supported by the digital-logic manifest. */
export function evaluateLogicLabCondition(state: LogicLabState, expectedCondition: string): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) => {
    const trimmed = atom.trim();
    if (!trimmed) return false;
    const colon = trimmed.indexOf(":");
    const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
    const rawArg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
    if (kind === "implements_xor") return circuitMatchesTarget(state, "xor");
    if (kind === "implements_half_adder") return circuitMatchesTarget(state, "half_adder");
    if (kind === "nand_only") {
      return state.gates.length > 0 && state.gates.every((gate) => gate.kind === "NAND");
    }
    if (kind === "gate_count_lte") return state.gates.length <= Number(rawArg);
    if (kind === "truth_table_complete") return state.truthTableComplete;
    if (kind === "has_cycle") {
      const evaluation = evaluateCircuit(state);
      return evaluation.cycle === true;
    }
    if (kind === "inputs_gte") return 2 >= Number(rawArg);
    if (kind === "output_is") {
      const evaluation = evaluateCircuit(state);
      if (!evaluation.outputs) return false;
      return evaluation.outputs.out === (rawArg === "1" || rawArg === "true");
    }
    return false;
  });
}
