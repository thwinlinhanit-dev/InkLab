import { describe, it, expect } from "vitest";
import {
  createInitialLogicState,
  evaluateCircuit,
  evaluateLogicLabCondition,
  truthTableForCircuit,
  type GateNode,
  type LogicLabState,
} from "../../src/labs/digital-logic/logic-lab-logic.ts";

function stateWith(gates: GateNode[], wires: Record<string, string>, inputA = false, inputB = false): LogicLabState {
  const state: LogicLabState = {
    gates,
    wires,
    inputA,
    inputB,
    truthTable: [],
    truthTableComplete: false,
  };
  state.truthTable = truthTableForCircuit(state);
  return state;
}

function fullOutputs(state: Pick<LogicLabState, "gates" | "wires">) {
  const rows: Array<{ a: boolean; b: boolean; out: boolean; carry: boolean }> = [];
  for (const a of [false, true]) {
    for (const b of [false, true]) {
      const result = evaluateCircuit({ ...state, inputA: a, inputB: b });
      rows.push({ a, b, out: result.outputs?.out ?? false, carry: result.outputs?.carry ?? false });
    }
  }
  return rows;
}

const XOR_FROM_GATES: GateNode[] = [
  { id: "and1", kind: "AND", inputs: ["A", "B"] },
  { id: "not1", kind: "NOT", inputs: ["and1"] },
  { id: "or1", kind: "OR", inputs: ["A", "B"] },
  { id: "and2", kind: "AND", inputs: ["or1", "not1"] },
];

const HALF_ADDER_GATES: GateNode[] = [
  { id: "and1", kind: "AND", inputs: ["A", "B"] },
  { id: "not1", kind: "NOT", inputs: ["and1"] },
  { id: "or1", kind: "OR", inputs: ["A", "B"] },
  { id: "xor1", kind: "AND", inputs: ["or1", "not1"] },
  { id: "carry1", kind: "AND", inputs: ["A", "B"] },
];

const NAND_XOR_GATES: GateNode[] = [
  { id: "n1", kind: "NAND", inputs: ["A", "B"] },
  { id: "n2", kind: "NAND", inputs: ["A", "n1"] },
  { id: "n3", kind: "NAND", inputs: ["B", "n1"] },
  { id: "n4", kind: "NAND", inputs: ["n2", "n3"] },
];

describe("digital logic gates and truth tables", () => {
  it("evaluates AND, OR, NOT, and NAND truth tables", () => {
    const and = fullOutputs({ gates: [{ id: "g1", kind: "AND", inputs: ["A", "B"] }], wires: { out: "g1" } });
    expect(and.map((r) => r.out)).toEqual([false, false, false, true]);
    const or = fullOutputs({ gates: [{ id: "g1", kind: "OR", inputs: ["A", "B"] }], wires: { out: "g1" } });
    expect(or.map((r) => r.out)).toEqual([false, true, true, true]);
    const not = fullOutputs({ gates: [{ id: "g1", kind: "NOT", inputs: ["A"] }], wires: { out: "g1" } });
    expect(not.map((r) => r.out)).toEqual([true, true, false, false]);
    const nand = fullOutputs({ gates: [{ id: "g1", kind: "NAND", inputs: ["A", "B"] }], wires: { out: "g1" } });
    expect(nand.map((r) => r.out)).toEqual([true, true, true, false]);
  });

  it("builds XOR from OR, NAND, NOT, and AND", () => {
    const xor = fullOutputs({ gates: XOR_FROM_GATES, wires: { out: "and2" } });
    expect(xor.map((r) => r.out)).toEqual([false, true, true, false]);
    const state = stateWith(XOR_FROM_GATES, { out: "and2" });
    expect(evaluateLogicLabCondition(state, "implements_xor")).toBe(true);
    expect(evaluateLogicLabCondition(state, "implements_half_adder")).toBe(false);
    expect(evaluateLogicLabCondition(state, "nand_only")).toBe(false);
  });

  it("builds XOR from exactly four NAND gates and passes nand_only", () => {
    const xor = fullOutputs({ gates: NAND_XOR_GATES, wires: { out: "n4" } });
    expect(xor.map((r) => r.out)).toEqual([false, true, true, false]);
    const state = stateWith(NAND_XOR_GATES, { out: "n4" });
    expect(evaluateLogicLabCondition(state, "implements_xor")).toBe(true);
    expect(evaluateLogicLabCondition(state, "nand_only")).toBe(true);
    expect(evaluateLogicLabCondition(state, "gate_count_lte:4")).toBe(true);
  });

  it("builds a half adder with sum and carry, and fails when carry is missing", () => {
    const noCarry = stateWith(XOR_FROM_GATES, { out: "and2" });
    expect(evaluateLogicLabCondition(noCarry, "implements_half_adder")).toBe(false);
    const halfAdder = stateWith(HALF_ADDER_GATES, { out: "xor1", carry: "carry1" });
    const rows = fullOutputs(halfAdder);
    expect(rows.map((r) => [r.out, r.carry])).toEqual([
      [false, false],
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(evaluateLogicLabCondition(halfAdder, "implements_half_adder")).toBe(true);
  });

  it("detects combinational cycles", () => {
    const cycle = stateWith(
      [
        { id: "g1", kind: "AND", inputs: ["g2", "A"] },
        { id: "g2", kind: "OR", inputs: ["g1", "B"] },
      ],
      { out: "g1" },
    );
    const evaluation = evaluateCircuit(cycle);
    expect(evaluation.cycle).toBe(true);
    expect(evaluation.error).toMatch(/loop/i);
    expect(evaluateLogicLabCondition(cycle, "has_cycle")).toBe(true);
    const acyclic = stateWith(XOR_FROM_GATES, { out: "and2" });
    expect(evaluateLogicLabCondition(acyclic, "has_cycle")).toBe(false);
  });
});

describe("digital logic verbs and seed starters", () => {
  it("covers every verb with a true and false vector", () => {
    const xor = stateWith(XOR_FROM_GATES, { out: "and2" }, false, false);
    xor.truthTableComplete = true;
    expect(evaluateLogicLabCondition(xor, "implements_xor")).toBe(true);
    expect(evaluateLogicLabCondition(xor, "implements_half_adder")).toBe(false);
    expect(evaluateLogicLabCondition(xor, "nand_only")).toBe(false);
    expect(evaluateLogicLabCondition(stateWith(NAND_XOR_GATES, { out: "n4" }), "nand_only")).toBe(true);
    expect(evaluateLogicLabCondition(xor, "gate_count_lte:4")).toBe(true);
    expect(evaluateLogicLabCondition(xor, "gate_count_lte:3")).toBe(false);
    expect(evaluateLogicLabCondition(xor, "truth_table_complete")).toBe(true);
    expect(evaluateLogicLabCondition(stateWith(XOR_FROM_GATES, { out: "and2" }), "truth_table_complete")).toBe(false);
    expect(evaluateLogicLabCondition(xor, "has_cycle")).toBe(false);
    expect(evaluateLogicLabCondition(xor, "inputs_gte:2")).toBe(true);
    expect(evaluateLogicLabCondition(xor, "inputs_gte:3")).toBe(false);
    expect(evaluateLogicLabCondition(xor, "output_is:0")).toBe(true);
    expect(evaluateLogicLabCondition(xor, "output_is:1")).toBe(false);
    expect(evaluateLogicLabCondition({ ...xor, inputA: true, inputB: false }, "output_is:1")).toBe(true);
  });

  it("starts each seed below its target and reaches the target with reference edits", () => {
    const xorSeed = createInitialLogicState({ initialPreset: "or_only", inputA: false, inputB: false });
    expect(evaluateLogicLabCondition(xorSeed, "implements_xor&&truth_table_complete")).toBe(false);
    const xorSolved = stateWith(XOR_FROM_GATES, { out: "and2" });
    xorSolved.truthTableComplete = true;
    expect(evaluateLogicLabCondition(xorSolved, "implements_xor&&truth_table_complete")).toBe(true);

    const halfSeed = createInitialLogicState({ initialPreset: "xor_no_carry", inputA: false, inputB: false });
    expect(evaluateLogicLabCondition(halfSeed, "implements_half_adder&&truth_table_complete")).toBe(false);
    const halfSolved = stateWith(HALF_ADDER_GATES, { out: "xor1", carry: "carry1" });
    halfSolved.truthTableComplete = true;
    expect(evaluateLogicLabCondition(halfSolved, "implements_half_adder&&truth_table_complete")).toBe(true);

    const nandSeed = createInitialLogicState({ initialPreset: "nand_xor_redundant", inputA: false, inputB: false });
    expect(nandSeed.gates).toHaveLength(5);
    expect(
      evaluateLogicLabCondition(nandSeed, "implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete"),
    ).toBe(false);
    const nandSolved = stateWith(NAND_XOR_GATES, { out: "n4" });
    nandSolved.truthTableComplete = true;
    expect(
      evaluateLogicLabCondition(nandSolved, "implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete"),
    ).toBe(true);
  });

  it("rejects unknown sources, duplicate ids, and over-capacity circuits", () => {
    const unknown = stateWith([{ id: "g1", kind: "AND", inputs: ["A", "X"] }], { out: "g1" });
    expect(evaluateCircuit(unknown).error).toMatch(/unknown source/i);
    const duplicate = stateWith(
      [
        { id: "g1", kind: "AND", inputs: ["A", "B"] },
        { id: "g1", kind: "OR", inputs: ["A", "B"] },
      ],
      { out: "g1" },
    );
    expect(evaluateCircuit(duplicate).error).toMatch(/duplicate/i);
    const seven = Array.from({ length: 7 }, (_, i) => ({
      id: `g${i + 1}`,
      kind: "AND" as const,
      inputs: ["A", "B"] as [string, string],
    }));
    expect(evaluateCircuit({ gates: seven, wires: { out: "g1" }, inputA: false, inputB: false }).error).toMatch(/at most/i);
  });
});

