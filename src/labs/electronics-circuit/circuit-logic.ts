import { evaluateConditionExpression } from "../condition-expression.ts";

export type ElectronicsMode = "dc" | "logic";
export type CircuitTopology = "series" | "parallel" | "mixed";
export type LogicGate = "AND" | "OR" | "XOR" | "NAND" | "HALF_ADDER";

export interface ElectronicsLabState {
  mode: ElectronicsMode;
  voltage: number;
  r1: number;
  r2: number;
  r3: number;
  topology: CircuitTopology;
  switchClosed: boolean;
  gate: LogicGate;
  inputA: boolean;
  inputB: boolean;
  verifiedTruthRows: number;
}

export const GATES: LogicGate[] = ["AND", "OR", "XOR", "NAND", "HALF_ADDER"];

export function computeDcCircuit(state: Pick<ElectronicsLabState, "voltage" | "r1" | "r2" | "r3" | "topology" | "switchClosed">) {
  const r1 = Math.max(1, state.r1);
  const r2 = Math.max(1, state.r2);
  const r3 = Math.max(1, state.r3);
  let equivalentR = r1;
  if (state.topology === "series") equivalentR = r1 + r2;
  else if (state.topology === "parallel") equivalentR = 1 / (1 / r1 + 1 / r2);
  else equivalentR = r1 + 1 / (1 / r2 + 1 / r3);
  equivalentR = Math.round(equivalentR * 1000) / 1000;
  const voltage = Math.max(0, state.voltage);
  const current = state.switchClosed ? voltage / equivalentR : 0;
  const power = voltage * current;
  const ledOn = state.switchClosed && current >= 0.005;
  const ledDropV = ledOn ? Math.min(voltage, 2) : 0;
  return {
    equivalentR,
    current,
    voltage,
    power,
    ledOn,
    ledDropV,
    resistorVoltage: current * r1,
  };
}

export function evaluateLogicGate(gate: LogicGate, a: boolean, b: boolean): { out: number; sum: number; carry: number; label: string } {
  let out = 0;
  if (gate === "AND") out = a && b ? 1 : 0;
  else if (gate === "OR") out = a || b ? 1 : 0;
  else if (gate === "XOR") out = a !== b ? 1 : 0;
  else if (gate === "NAND") out = a && b ? 0 : 1;
  else out = a !== b ? 1 : 0;
  const sum = gate === "HALF_ADDER" ? (a !== b ? 1 : 0) : out;
  const carry = gate === "HALF_ADDER" ? (a && b ? 1 : 0) : 0;
  return {
    out,
    sum,
    carry,
    label: gate === "HALF_ADDER" ? `SUM=${sum}, CARRY=${carry}` : `OUT=${out}`,
  };
}

export function createInitialElectronicsState(cfg: Record<string, unknown>): ElectronicsLabState {
  return {
    mode: cfg.mode === "logic" ? "logic" : "dc",
    voltage: typeof cfg.voltage === "number" ? cfg.voltage : 9,
    r1: typeof cfg.r1 === "number" ? cfg.r1 : 10,
    r2: typeof cfg.r2 === "number" ? cfg.r2 : 20,
    r3: typeof cfg.r3 === "number" ? cfg.r3 : 30,
    topology:
      cfg.topology === "parallel" || cfg.topology === "mixed" ? cfg.topology : "series",
    switchClosed: cfg.switchClosed !== false,
    gate: GATES.includes(cfg.gate as LogicGate) ? (cfg.gate as LogicGate) : "AND",
    inputA: cfg.inputA === true,
    inputB: cfg.inputB === true,
    verifiedTruthRows: 0,
  };
}

function evalSingleElectronicsCondition(state: ElectronicsLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const [kind, rawArg = ""] = trimmed.split(":");
  const dc = computeDcCircuit(state);
  const logic = evaluateLogicGate(state.gate, state.inputA, state.inputB);
  if (kind === "mode_is") return state.mode === rawArg;
  if (kind === "topology_is") return state.topology === rawArg;
  if (kind === "switch_closed") return state.switchClosed === (rawArg !== "false");
  if (kind === "led_on") return dc.ledOn === (rawArg !== "false");
  if (kind === "voltage_gte") return state.voltage >= Number(rawArg);
  if (kind === "voltage_lte") return state.voltage <= Number(rawArg);
  if (kind === "resistance_lte") return dc.equivalentR <= Number(rawArg);
  if (kind === "resistance_gte") return dc.equivalentR >= Number(rawArg);
  if (kind === "current_gte") return dc.current >= Number(rawArg);
  if (kind === "current_lte") return dc.current <= Number(rawArg);
  if (kind === "current_near") {
    const [target, tol] = rawArg.split(",").map(Number);
    return Math.abs(dc.current - target) <= (Number.isNaN(tol) ? 0.05 : tol);
  }
  if (kind === "gate_is") return state.gate === rawArg;
  if (kind === "input_a_is") return (state.inputA ? "1" : "0") === rawArg;
  if (kind === "input_b_is") return (state.inputB ? "1" : "0") === rawArg;
  if (kind === "output_is") {
    const target = Number(rawArg);
    if (state.gate === "HALF_ADDER") return logic.sum === target || logic.carry === target;
    return logic.out === target;
  }
  if (kind === "sum_is") return logic.sum === Number(rawArg);
  if (kind === "carry_is") return logic.carry === Number(rawArg);
  if (kind === "truth_table_complete") return state.verifiedTruthRows >= 4;
  if (kind === "truth_table_rows_gte") return state.verifiedTruthRows >= Number(rawArg);
  return false;
}

export function evaluateElectronicsCondition(
  state: ElectronicsLabState,
  expectedCondition: string,
): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) =>
    evalSingleElectronicsCondition(state, atom),
  );
}
